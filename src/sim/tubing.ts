import { MM_WATER, SUB } from '../chem/registry';
import { emptyContents, gasMoles, liquidVolumeML, mergeInto, polarMassG, polarVolumeML, takeLiquid, type Contents } from './contents';
import { chamberBox, chamberVolumeL, EQUIP, type ContainerDef, type DeviceDef } from './equipment';
import { addGasMix, cellFraction, cellIndex, takeGas } from './gasgrid';
import { pointInPoly, toWorld, type Pt } from './geometry';
import { chamberPressure } from './chamber';
import { headPressure, RL } from './physics';
import { addDrop, event, headspaceL, liquidLevelY, mergeMaterial, objName, rand, T_AMB, vesselPoly, type WObj, type World } from './world';

// Gas handling: rubber tubing between ports, driven by pressure differences.
//
// A tube joins two ends. An end is either linked to a port (cylinder regulator, the tubes of a two-hole bung, a pump,
// a syringe, a balloon, a condenser outlet) or loose: a loose end exchanges gas with whatever it lies in (a vessel's
// headspace, the liquid in it, or room air). Flow through a tube is proportional to the pressure difference across
// it, limited by valves and pump speed and never overshooting equalisation. Gas cannot leave through an opening that
// is under liquid: the liquid is pushed through instead (suck-back).
//
// A tube that has liquid in it (primed: by suck-back, by pressure pushing liquid up a dip tube, or by hand) carries
// liquid instead of gas: the flow follows the pressure at its two openings plus the weight of the liquid column
// between them, so it siphons downhill. Water from a tap runs through tubing to a condenser jacket and on to a sink
// (or wherever the far end lies). A pinch clamp shuts a tube completely.

export interface TubeEnd {
  x: number;
  y: number;
  link?: { id: number; port: string };
}

export interface Port {
  name: string;
  pos: Pt;
  /** Inner end of a bung tube (the dip tube's tip for 'in'). */
  inner?: Pt;
}

/** Tube conductance, mol/(s·atm): a 6 mm bore tube moves ≈ 250 mL/s per atm of difference. */
const C_TUBE = 0.01;
/** Pump speed, L/s (a small rotary vane pump, ≈ 1.4 m³/h). */
const PUMP_SPEED = 0.4;
const PUMP_ULTIMATE = 0.01;
export const SYRINGE_CAP = 0.1; // L
const BALLOON_BURST = 5; // L
const BALLOON_P = 1.04; // atm: rubber tension
const VALVE_MAX = 50 / 24465; // mol/s at a fully open valve (50 mL/s)
/** Liquid conductance of a 6 mm primed tube, mL/(s·atm): laminar for small heads; 100 mm of head moves ≈ 30 mL/s. */
const L_LIQ = 3000;
const LIQ_MAX = 80; // mL/s: a 6 mm bore under a big pressure difference
/** Hydrostatic pressure of 1 mm of water, atm. */
const ATM_PER_MM = 9.68e-5;
/** Fully open tap, mL/s (≈ 1.2 L/min). */
export const TAP_MAX = 20;
/** Peristaltic pump at full rate, mL/s (240 mL/min). */
export const PERI_MAX_ML_S = 4;
export const T_TAP = 288.15;
/** Pressure of a full gas cylinder, atm (what you get with the regulator bypassed). */
export const CYLINDER_P = 150;
/** Ports that carry cooling water rather than gas. */
const WATER_PORTS = new Set(['win', 'wout']);

function def(o: WObj) {
  return EQUIP.get(o.type)!;
}

/** Ports of an object, in world coordinates. */
export function portsOf(o: WObj): Port[] {
  const d = def(o);
  const W = (pts: Pt[]) => toWorld(pts, o.x, o.y, o.angle);
  if (d.kind === 'container') {
    if (!d.absorber && ((o.seal !== 'bung2' && o.seal !== 'gascap') || !d.necked)) return [];
    const [l] = [d.interior[0]];
    const n = Math.abs(l[0]);
    const top = l[1];
    const [inTop, inTip, outTop, outTip] = W([[-n * 0.45, top - 16], [-n * 0.45, -6], [n * 0.45, top - 12], [n * 0.45, top + 14]]);
    const ps: Port[] = [
      { name: 'in', pos: inTop, inner: inTip },
      { name: 'out', pos: outTop, inner: outTip },
    ];
    if (d.absorber) {
      // liquid feed at the top (a nozzle over the packing) and the sump drain at the bottom
      const [lin, drain] = W([[0, top - 18], [n + 8, -16]]);
      ps.push({ name: 'lin', pos: lin }, { name: 'drain', pos: drain });
    }
    return ps;
  }
  if (d.kind === 'cylinder') return [{ name: 'out', pos: W([[0, -178]])[0] }];
  if (d.kind === 'pump') return [{ name: 'in', pos: W([[d.w / 2 - 18, -d.h - 10]])[0] }];
  if (d.kind === 'peristaltic') return [{ name: 'in', pos: W([[-d.w / 2 + 18, -d.h - 10]])[0] }, { name: 'out', pos: W([[d.w / 2 - 18, -d.h - 10]])[0] }];
  if (d.kind === 'syringe') return [{ name: 'in', pos: W([[-d.w / 2 - 6, -d.h / 2]])[0] }];
  if (d.kind === 'balloon') return [{ name: 'in', pos: W([[0, 4]])[0] }];
  if (d.kind === 'condenser') {
    const L = d.length ?? d.w;
    // jacket nipples: water in at the low (outlet) end, out at the high (flask) end
    const [out, win, wout] = W([[L + 6, 0], [L - 34, 24], [34, -24]]);
    return [{ name: 'out', pos: out }, { name: 'win', pos: win }, { name: 'wout', pos: wout }];
  }
  if (d.kind === 'chamber') {
    const b = chamberBox(o, d);
    return [{ name: 'gin', pos: [b.x0 - 8, b.itop + 36] }, { name: 'gout', pos: [b.x1 + 8, b.itop + 36] }];
  }
  if (d.kind === 'tap') return [{ name: 'out', pos: W([[27, -164]])[0] }];
  if (d.kind === 'sink') return [{ name: 'in', pos: W([[d.w / 2 + 8, -36]])[0] }];
  return [];
}

export function tubes(w: World): WObj[] {
  return w.objects.filter((o) => o.tube);
}

/** The tube end linked to a given port, if any. */
export function linkAt(w: World, id: number, port: string): { tube: WObj; end: 0 | 1 } | null {
  for (const t of w.objects) {
    if (!t.tube) continue;
    for (const e of [0, 1] as const) {
      const l = t.tube[e].link;
      if (l && l.id === id && l.port === port) return { tube: t, end: e };
    }
  }
  return null;
}

/** Drops links whose object or port is gone and moves linked ends to their ports. */
export function resolveEnds(w: World) {
  const byId = new Map(w.objects.map((o) => [o.id, o]));
  for (const t of w.objects) {
    if (!t.tube) continue;
    for (const end of t.tube) {
      if (!end.link) continue;
      const o = byId.get(end.link.id);
      const p = o && portsOf(o).find((q) => q.name === end.link!.port);
      if (!p) {
        end.link = undefined;
        continue;
      }
      end.x = p.pos[0];
      end.y = p.pos[1];
    }
    t.x = (t.tube[0].x + t.tube[1].x) / 2;
    t.y = (t.tube[0].y + t.tube[1].y) / 2;
  }
}

/** Snaps a tube end to the nearest free port. */
export function snapEnd(w: World, t: WObj, e: 0 | 1) {
  const end = t.tube![e];
  let best: { id: number; port: string } | null = null;
  let bestD = 26;
  for (const o of w.objects) {
    if (o.tube) continue;
    for (const p of portsOf(o)) {
      const used = linkAt(w, o.id, p.name);
      if (used && !(used.tube === t && used.end === e)) continue;
      if (t.tube![1 - e].link?.id === o.id && t.tube![1 - e].link?.port === p.name) continue;
      const d = Math.hypot(p.pos[0] - end.x, p.pos[1] - end.y);
      if (d < bestD) {
        bestD = d;
        best = { id: o.id, port: p.name };
      }
    }
  }
  if (best) {
    end.link = best;
    resolveEnds(w);
  }
}

// ───────── Endpoints ─────────

export interface Endpoint {
  kind: 'vessel' | 'room' | 'source' | 'pump' | 'store' | 'closed';
  P: number;
  /** Gas volume, L (Infinity: the pressure does not change as gas moves). */
  V: number;
  T: number;
  avail: number;
  pos: Pt;
  take(n: number): Record<string, number>;
  give(gas: Record<string, number>): void;
  /** Cap on outflow, mol/s (valves). */
  maxOut?: number;
  /** Cap on inflow given the upstream pressure, mol/s (pump speed). */
  maxIn?: (Pup: number) => number;
  vessel?: WObj;
  vdef?: ContainerDef;
  /** The opening is under liquid: gas entering bubbles, and liquid leaves instead of gas. */
  submerged?: boolean;
  obj?: WObj;
}

const closed = (pos: Pt): Endpoint => ({ kind: 'closed', P: 1, V: Infinity, T: T_AMB, avail: 0, pos, take: () => ({}), give: () => {} });

function takeMap(map: Record<string, number>, n: number): Record<string, number> {
  let tot = 0;
  for (const k in map) tot += map[k];
  const out: Record<string, number> = {};
  if (tot <= 0) return out;
  const f = Math.min(1, n / tot);
  for (const k in map) {
    out[k] = map[k] * f;
    map[k] -= out[k];
    if (map[k] < 1e-15) delete map[k];
  }
  return out;
}

function giveMap(map: Record<string, number>, gas: Record<string, number>) {
  for (const k in gas) if (gas[k] > 0) map[k] = (map[k] ?? 0) + gas[k];
}

function submergedAt(v: WObj, vd: ContainerDef, p: Pt): boolean {
  if (liquidVolumeML(v.contents!) < 0.3) return false;
  return p[1] > liquidLevelY(v, vd) + 0.5;
}

function vesselEP(v: WObj, vd: ContainerDef, pos: Pt, submerged: boolean): Endpoint {
  const c = v.contents!;
  const Vh = headspaceL(v, vd);
  // an open vessel cannot hold pressure: to a tube it is always at room pressure
  const open = !v.seal || v.seal === 'open' || !!v.cracked;
  return {
    kind: 'vessel', P: open ? 1 : headPressure(c, v.T, Vh), V: open ? Infinity : Vh, T: v.T, avail: gasMoles(c), pos, vessel: v, vdef: vd, submerged,
    take: (n) => takeMap(c.gas, n),
    give: (gas) => giveMap(c.gas, gas),
  };
}

function roomEP(w: World, pos: Pt): Endpoint {
  const g = w.grid;
  const idx = cellIndex(g, pos[0], pos[1]);
  return {
    kind: 'room', P: 1, V: Infinity, T: T_AMB, avail: Infinity, pos,
    take: (n) => {
      const out: Record<string, number> = {};
      let other = 0;
      if (idx >= 0) for (const k in g.sp) {
        const x = cellFraction(g, idx, k);
        if (x <= 0) continue;
        const got = takeGas(g, idx, k, n * x);
        if (got > 0) out[k] = got;
        other += got;
      }
      const air = Math.max(0, n - other);
      out.N2 = (out.N2 ?? 0) + 0.79 * air;
      out.O2 = (out.O2 ?? 0) + 0.21 * air;
      return out;
    },
    give: (gas) => {
      addGasMix(g, idx, gas);
    },
  };
}

function storeOf(o: WObj): Record<string, number> {
  return (o.store ??= {});
}

export function storeMoles(o: WObj): number {
  let n = 0;
  for (const k in o.store ?? {}) n += o.store![k];
  return n;
}

/** Gas volume of a syringe or balloon at its own pressure (L). */
export function storeVolume(o: WObj): number {
  const n = storeMoles(o);
  const d = def(o);
  if (d.kind === 'syringe') return Math.min(SYRINGE_CAP, (n * RL * T_AMB) / (o.expel ? 1.5 : 1));
  return (n * RL * T_AMB) / BALLOON_P;
}

function endpointOf(w: World, t: WObj, e: 0 | 1): Endpoint {
  const end = t.tube![e];
  const pos: Pt = [end.x, end.y];
  if (end.link) {
    const o = w.objects.find((q) => q.id === end.link!.id);
    if (!o) return roomEP(w, pos);
    const d = def(o);
    if (d.kind === 'container') {
      const p = portsOf(o).find((q) => q.name === end.link!.port);
      const sub = end.link.port === 'in' && !!p?.inner && submergedAt(o, d, p.inner);
      return vesselEP(o, d, p?.inner ?? pos, sub);
    }
    if (d.kind === 'cylinder') {
      if (!o.gasSub || !((o.level ?? 0) > 0)) return closed(pos);
      const sub = o.gasSub;
      return {
        kind: 'source', P: o.bypass ? CYLINDER_P : o.reg ?? 2, V: Infinity, T: T_AMB, avail: Infinity, pos, obj: o, maxOut: (o.level ?? 0) * VALVE_MAX,
        take: (n) => ({ [sub]: n }),
        give: () => {},
      };
    }
    if (d.kind === 'pump') {
      if (!o.on) return closed(pos);
      const ex = roomEP(w, toWorld([[-(d as DeviceDef).w / 2 - 4, -20]], o.x, o.y, o.angle)[0]);
      return {
        kind: 'pump', P: PUMP_ULTIMATE, V: Infinity, T: T_AMB, avail: 0, pos, obj: o,
        maxIn: (Pup) => (PUMP_SPEED * Math.max(0, Pup - PUMP_ULTIMATE)) / (RL * T_AMB),
        take: () => ({}),
        give: (gas) => ex.give(gas),
      };
    }
    if (d.kind === 'chamber') {
      const s = storeOf(o);
      return {
        kind: 'store', P: chamberPressure(o, d as DeviceDef), V: chamberVolumeL(o, d), T: o.plateT ?? T_AMB, avail: storeMoles(o), pos, obj: o,
        take: (k) => takeMap(s, k),
        give: (gas) => giveMap(s, gas),
      };
    }
    if (d.kind === 'syringe' || d.kind === 'balloon') {
      const s = storeOf(o);
      const n = storeMoles(o);
      let P: number;
      let V = Infinity;
      if (d.kind === 'syringe') {
        if (o.expel && n > 1e-7) P = 1.5;
        else if (n * RL * T_AMB < SYRINGE_CAP) P = 1;
        else {
          P = (n * RL * T_AMB) / SYRINGE_CAP;
          V = SYRINGE_CAP;
        }
      } else P = BALLOON_P;
      return {
        kind: 'store', P, V, T: T_AMB, avail: n, pos, obj: o,
        take: (k) => takeMap(s, k),
        give: (gas) => giveMap(s, gas),
      };
    }
    if (d.kind === 'condenser' || d.kind === 'tap' || d.kind === 'sink') return closed(pos); // trains and water are handled separately
    if (d.kind === 'peristaltic') return closed(pos); // moves liquid only: stepPeristaltic does the work
    return roomEP(w, pos);
  }
  // Loose end: inside a vessel, or in the room.
  for (const v of w.objects) {
    const vd = def(v);
    if (vd.kind !== 'container' || !v.contents) continue;
    if (pointInPoly(pos, vesselPoly(v, vd))) return vesselEP(v, vd, pos, submergedAt(v, vd, pos));
  }
  return roomEP(w, pos);
}

/** Largest amount (mol) that may move from `up` to `down` this step. */
function transferCap(up: Endpoint, down: Endpoint, dt: number): number {
  const dP = up.P - down.P;
  if (dP <= 1e-7) return 0;
  let F = C_TUBE * dP;
  if (up.maxOut !== undefined) F = Math.min(F, up.maxOut);
  if (down.maxIn) F = Math.min(F, down.maxIn(up.P));
  let dn = F * dt;
  const RT = RL * 0.5 * (up.T + down.T);
  const inv = (Number.isFinite(up.V) ? 1 / up.V : 0) + (Number.isFinite(down.V) ? 1 / down.V : 0);
  if (inv > 0) dn = Math.min(dn, (0.5 * dP) / (RT * inv));
  return Math.max(0, Math.min(dn, up.avail * 0.95));
}

/** Moves gas (or, from under a liquid, the liquid itself) from `up` to `down`. Returns mol of gas moved. */
function transfer(w: World, t: WObj | null, up: Endpoint, down: Endpoint, dt: number): number {
  if (up.kind === 'closed' || down.kind === 'closed' || up.kind === 'pump' || down.kind === 'source') return 0;
  const dn = transferCap(up, down, dt);
  if (dn <= 0) return 0;
  if (up.submerged && up.vessel) {
    suckBack(w, t, up, down, dn, dt);
    return 0;
  }
  const gas = up.take(dn);
  down.give(gas);
  if (down.submerged && down.vessel) {
    // gas bubbling up through liquid dissolves as if at a full atmosphere (scrubbing, bubbled CO₂)
    const bub = (down.vessel.contents!.bub ??= {});
    for (const k in gas) if (gas[k] > 0) bub[k] = 1;
    const s = (w.sparge ??= {});
    const prev = s[down.vessel.id];
    s[down.vessel.id] = { x: down.pos[0], y: down.pos[1], rate: (prev?.rate ?? 0) + dn / dt };
  }
  return dn;
}

/** Liquid pushed back up a tube whose far end has lower pressure. */
function suckBack(w: World, t: WObj | null, up: Endpoint, down: Endpoint, dn: number, dt: number) {
  const v = up.vessel!;
  const c = v.contents!;
  // an empty tube first has to lift the liquid from its surface up over the top of the vessel
  let top = Infinity;
  for (const p of vesselPoly(v, up.vdef!)) top = Math.min(top, p[1]);
  const lift = Math.max(0, liquidLevelY(v, up.vdef!) - top);
  if (up.P - down.P < liquidDensity(c) * ATM_PER_MM * lift) return;
  const volML = Math.min(((dn * RL * up.T) / Math.max(up.P, 0.01)) * 1000, 25 * dt, liquidVolumeML(c) - 0.1);
  if (volML <= 0.01) return;
  const portion = takeLiquid(c, volML, false);
  if (t) t.primed = true;
  if (down.kind === 'vessel' && down.vessel) mergeMaterial(w, down.vessel, down.vdef!, portion, v.T);
  else if (down.kind === 'room') addDrop(w, portion, v.T, down.pos[0], down.pos[1], (rand(w) - 0.5) * 40, 20);
  // pumps and syringes swallow it
  if (t && w.time - (t.suckT ?? -99) > 8) {
    t.suckT = w.time;
    const into = down.vessel ? objName(down.vessel) : down.obj ? objName(down.obj) : 'the open end of the tube';
    const why =
      down.kind === 'pump'
        ? 'The pump lowered the pressure on the other side, so the liquid was drawn up the tube and into the pump (this ruins pump oil: use a trap).'
        : `The pressure on the other side dropped below the ${up.P.toFixed(2)} atm here (for example a very soluble gas like ammonia or hydrogen chloride dissolving, or a hot flask cooling), so atmospheric pressure pushed the liquid back up the tube into ${into}. Lift the tube out of the liquid before stopping the gas, or put an empty trap flask in between.`;
    event(w, 'suckback', up.pos[0], up.pos[1], 'Suck-back', `Liquid from the ${objName(v)} ran back through the tubing. ${why}`, true, v.id);
  }
}

/** Where gas leaving a distillation train through its condenser outlet goes, if tubing is attached there. */
export function trainExhaust(w: World, condenser: WObj): Endpoint | null {
  const l = linkAt(w, condenser.id, 'out');
  if (!l) return null;
  if (l.tube.pinched) return closed([l.tube.tube![l.end].x, l.tube.tube![l.end].y]);
  return endpointOf(w, l.tube, (1 - l.end) as 0 | 1);
}

/** Gas pushed from a train (or pulled into it) through its exhaust, capped by the tube. */
export function trainFlow(w: World, ex: Endpoint, flaskP: number, flaskV: number, T: number, want: number, dt: number): number {
  const up: Endpoint = { kind: 'vessel', P: flaskP, V: flaskV, T, avail: Infinity, pos: ex.pos, take: () => ({}), give: () => {} };
  if (want > 0) return ex.kind === 'source' ? 0 : Math.min(want, transferCap(up, ex, dt));
  if (ex.kind === 'pump' || ex.kind === 'closed') return 0;
  return -Math.min(-want, transferCap(ex, up, dt));
}

/** Open ports of a two-hole bung: an unconnected outlet tube vents; the dip tube vents unless it is under liquid. */
export function bungState(w: World, v: WObj, vd: ContainerDef): { open: boolean; piped: boolean } {
  if (v.seal !== 'bung2' && v.seal !== 'gascap') return { open: false, piped: false };
  let open = false;
  let piped = false;
  for (const p of portsOf(v)) {
    if (vd.absorber && (p.name === 'lin' || p.name === 'drain')) continue; // liquid ports
    if (linkAt(w, v.id, p.name)) piped = true;
    else if (v.seal === 'gascap' && !(vd.absorber && p.name === 'out')) continue; // (an absorber's outlet vents to the room when unconnected) // a pressure cap's ports have shut-off valves: unconnected ports stay closed
    else if (p.name === 'out' || !submergedAt(v, vd, p.inner!)) open = true;
  }
  return { open, piped };
}

// ───────── Step ─────────

export function stepTubing(w: World, dt: number, burners: { x: number; top: number; L: number }[]) {
  resolveEnds(w);
  w.sparge = {};
  stepWater(w, dt);
  for (const t of w.objects) {
    if (!t.tube) continue;
    const [la, lb] = [t.tube[0].link, t.tube[1].link];
    if (isWaterLine(w, t)) {
      t.flow = 0;
      continue;
    }
    // an absorber's liquid ports carry liquid only (drain overflows via stepAbsorbers; lin feeds the top nozzle)
    if ([la, lb].some((l) => l && (l.port === 'drain' || l.port === 'lin') && !!containerOf(w, l.id)?.absorber)) {
      t.flow = 0;
      t.liq = 0;
      continue;
    }
    const onCondenser = [la, lb].some((l) => l && l.port === 'out' && def(w.objects.find((o) => o.id === l.id)!).kind === 'condenser');
    if (onCondenser) {
      t.flow = t.pinched ? 0 : t.trainFlow ?? 0;
      t.trainFlow = 0;
      t.liq = 0;
      continue;
    }
    if (t.pinched) {
      t.flow = 0;
      t.liq = 0;
      continue;
    }
    const a = endpointOf(w, t, 0);
    const b = endpointOf(w, t, 1);
    if (a.vessel && a.vessel === b.vessel) {
      t.flow = 0;
      t.liq = 0;
      continue;
    }
    if (liquidStep(w, t, a, b, dt)) {
      t.flow = 0;
      continue;
    }
    t.liq = 0;
    let f = transfer(w, t, a, b, dt);
    if (f === 0) f = -transfer(w, t, b, a, dt);
    t.flow = f / dt;
  }
  stepPeristaltic(w, dt);
  stepAbsorbers(w, dt);
  // Syringes and balloons
  for (const o of [...w.objects]) {
    const d = def(o);
    if (d.kind === 'syringe') {
      const n = storeMoles(o);
      if (o.expel && n < 1e-7) o.expel = false;
      const linked = !!linkAt(w, o.id, 'in');
      if (o.expel && !linked) {
        // pushing the plunger with nothing attached empties it into the room
        const port = portsOf(o)[0].pos;
        roomEP(w, port).give(takeMap(storeOf(o), Math.min(n, (40 / 24465) * dt)));
      }
      const over = n - SYRINGE_CAP / (RL * T_AMB);
      if (over > 0 && !o.expel) {
        // the plunger is at its stop: gas leaks past it
        const tail = toWorld([[d.w / 2 + 10, -d.h / 2]], o.x, o.y, o.angle)[0];
        roomEP(w, tail).give(takeMap(storeOf(o), over * Math.min(1, dt / 0.3)));
        if (w.time - (o.suckT ?? -99) > 10) {
          o.suckT = w.time;
          event(w, 'syringe', tail[0], tail[1], 'Syringe full', `The ${objName(o)} reached its 100 mL stop; further gas escapes past the plunger.`, false, o.id);
        }
      }
    }
    if (d.kind === 'balloon') balloonStep(w, o, d, dt, burners);
  }
}

/** Peristaltic pump: lifts liquid from the vessel at the far end of its inlet tube (which must be under the liquid) and
 *  delivers it to the far end of its outlet tube (a vessel, or the room). Both tubes must be connected to the pump. */
function stepPeristaltic(w: World, dt: number) {
  for (const o of w.objects) {
    if (def(o).kind !== 'peristaltic') continue;
    const inL = linkAt(w, o.id, 'in');
    const outL = linkAt(w, o.id, 'out');
    if (!inL || !outL || !o.on || !((o.level ?? 0) > 0) || inL.tube.pinched || outL.tube.pinched) continue;
    const src = endpointOf(w, inL.tube, (1 - inL.end) as 0 | 1);
    const dst = endpointOf(w, outL.tube, (1 - outL.end) as 0 | 1);
    if (src.kind !== 'vessel' || !src.submerged || !src.vessel || !src.vdef) continue;
    if (dst.kind !== 'vessel' && dst.kind !== 'room') continue;
    if (dst.vessel === src.vessel) continue;
    const c = src.vessel.contents!;
    const vol = Math.min((o.level ?? 0) * PERI_MAX_ML_S * dt, liquidVolumeML(c) - 0.1);
    if (vol <= 1e-6) continue;
    deliverLiquid(w, o, dst, takeLiquid(c, vol, false), src.vessel.T);
    // the tube shows the flow: positive runs from end 0 to end 1
    inL.tube.liq = ((inL.end === 1 ? 1 : -1) * vol) / dt;
    outL.tube.liq = ((outL.end === 0 ? 1 : -1) * vol) / dt;
  }
}

function containerOf(w: World, id: number): ContainerDef | null {
  const o = w.objects.find((q) => q.id === id);
  const d = o && def(o);
  return d && d.kind === 'container' ? d : null;
}

/** Fastest the drain pipe of an absorber's sump can run, mL/s. */
const DRAIN_MAX = 60;

/**
 * Packed absorption columns: liquid fed in at the top runs down the packing and collects in the sump; above the weir level
 * the excess leaves through the drain port (down a connected hose into a vessel or sink, or, with nothing connected, as drops
 * under the column). The drain is a liquid seal, so no gas goes out with it.
 */
function stepAbsorbers(w: World, dt: number) {
  for (const v of [...w.objects]) {
    const d = def(v);
    if (d.kind !== 'container' || !d.absorber || !v.contents) continue;
    const c = v.contents;
    const excess = liquidVolumeML(c) - d.absorber.sump;
    v.drainFlow = 0;
    if (excess <= 0.01) continue;
    const mL = Math.min(excess, DRAIN_MAX * dt);
    const port = portsOf(v).find((p) => p.name === 'drain')!;
    const l = linkAt(w, v.id, 'drain');
    if (!l) {
      const portion = takeLiquid(c, mL, false);
      dripAt(w, v, port.pos, portion, v.T);
      v.drainFlow = mL / dt;
      continue;
    }
    if (l.tube.pinched) continue;
    const farEnd = (1 - l.end) as 0 | 1;
    const far = l.tube.tube![farEnd].link;
    const farObj = far && w.objects.find((q) => q.id === far.id);
    if (farObj && def(farObj).kind === 'sink') {
      takeLiquid(c, mL, false); // down the drain
    } else {
      const dst = endpointOf(w, l.tube, farEnd);
      if (dst.kind !== 'vessel' && dst.kind !== 'room') continue;
      deliverLiquid(w, l.tube, dst, takeLiquid(c, mL, false), v.T);
    }
    l.tube.liq = ((l.end === 0 ? 1 : -1) * mL) / dt;
    v.drainFlow = mL / dt;
  }
}

function balloonStep(w: World, o: WObj, d: DeviceDef, dt: number, burners: { x: number; top: number; L: number }[]) {
  const n = storeMoles(o);
  const V = storeVolume(o);
  const r = balloonRadius(V);
  const centre = toWorld([[0, -10 - r]], o.x, o.y, o.angle)[0];
  let cause = '';
  const stretched = V > BALLOON_BURST;
  if (stretched) cause = `it was stretched past its limit (${V.toFixed(1)} L)`;
  for (const b of burners) {
    if (Math.abs(centre[0] - b.x) < r + 14 && centre[1] + r > b.top - b.L - 10 && centre[1] - r < b.top + 10) cause = 'the flame melted the rubber';
  }
  const idx = cellIndex(w.grid, centre[0], centre[1]);
  if (idx >= 0 && w.grid.fire[idx] > 0.25) cause = 'fire reached it';
  if (cause) {
    const g = w.grid;
    const gas = takeMap(storeOf(o), n);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const k = cellIndex(g, centre[0] + dx * g.cell, centre[1] + dy * g.cell);
      addGasMix(g, k, gas, 1 / 9);
    }
    for (let i = 0; i < 8; i++) {
      const a = rand(w) * Math.PI * 2;
      w.particles.push({ id: w.nextId++, kind: 'shard', x: centre[0], y: centre[1], vx: Math.cos(a) * 500, vy: Math.sin(a) * 500, rot: rand(w) * 6, vrot: (rand(w) - 0.5) * 30, size: 3 + rand(w) * 4, life: 6, T: T_AMB, age: 0, color: o.color ?? '#e0505a' });
    }
    const comp = describeGas(gas);
    const fuel = (gas.H2 ?? 0) + (gas.CH4 ?? 0) > 0.2 * n;
    event(w, 'pop', centre[0], centre[1], 'Balloon popped',
      `The balloon burst because ${cause}, releasing ${(V * 1000).toFixed(0)} mL of ${comp}.${fuel && !stretched ? ' Next to a flame a flammable gas ignites as it mixes with air.' : ''}`, true, o.id);
    w.objects.splice(w.objects.indexOf(o), 1);
    return;
  }
  // Buoyancy: a disconnected balloon of light gas rises (rubber ≈ 1.5 g).
  if (!linkAt(w, o.id, 'in') && n > 0 && !o.held) {
    let m = 0;
    for (const k in o.store) m += o.store[k] * (k === 'water' ? 18 : SUB.get(k)?.mm ?? 29);
    const lift = V * 1.184 - m - 1.5; // g
    if (lift > 0) {
      o.y = Math.max(-1800 + r * 2, o.y - Math.min(250, 60 * lift) * dt);
      o.angle *= Math.exp(-dt);
    }
  }
  void d;
}

export function balloonRadius(V: number): number {
  return Math.max(7, Math.cbrt((Math.max(0, V) * 1e6 * 3) / (4 * Math.PI)));
}

export function describeGas(gas: Record<string, number>): string {
  let tot = 0;
  for (const k in gas) tot += gas[k];
  if (tot <= 0) return 'nothing';
  const parts = Object.entries(gas).filter(([, n]) => n / tot > 0.05).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return parts.map(([k, n]) => `${((100 * n) / tot).toFixed(0)} % ${SUB.get(k)?.name.toLowerCase() ?? k}`).join(', ');
}

// ───────── Liquid in tubes ─────────

function liquidDensity(c: Contents): number {
  const v = polarVolumeML(c);
  return v > 0.01 ? polarMassG(c) / v : 1;
}

/** Pressure at a tube opening: the gas above it plus the liquid over it when submerged. */
function openingP(ep: Endpoint): number {
  if (!ep.submerged || !ep.vessel) return ep.P;
  const depth = Math.max(0, ep.pos[1] - liquidLevelY(ep.vessel, ep.vdef!));
  return ep.P + liquidDensity(ep.vessel.contents!) * ATM_PER_MM * depth;
}

/** A primed tube moves liquid between its openings. Returns true if the tube is full of liquid (no gas passes). */
function liquidStep(w: World, t: WObj, a: Endpoint, b: Endpoint, dt: number): boolean {
  const subA = !!a.submerged && !!a.vessel;
  const subB = !!b.submerged && !!b.vessel;
  if (!subA && !subB) {
    // both openings in gas: whatever liquid was in the tube runs out
    t.primed = false;
    return false;
  }
  if (!t.primed) return false;
  const rho = liquidDensity((subA ? a : b).vessel!.contents!);
  // inside the full tube the pressure changes with height like in any column of liquid
  const drive = openingP(a) - openingP(b) + rho * ATM_PER_MM * (b.pos[1] - a.pos[1]);
  const fwd = drive > 0;
  const src = fwd ? a : b;
  const dst = fwd ? b : a;
  if (!src.submerged || !src.vessel) {
    // the liquid would run back out of the high end: air gets in and the siphon breaks
    t.primed = false;
    t.liq = 0;
    return false;
  }
  if (dst.kind === 'closed' || dst.kind === 'source') {
    t.liq = 0;
    return true;
  }
  const c = src.vessel.contents!;
  const vol = Math.min(L_LIQ * Math.abs(drive) * dt, LIQ_MAX * dt, liquidVolumeML(c) - 0.1);
  if (vol <= 1e-5) {
    t.liq = 0;
    return true;
  }
  const portion = takeLiquid(c, vol, false);
  deliverLiquid(w, t, dst, portion, src.vessel.T);
  t.liq = ((fwd ? 1 : -1) * vol) / dt;
  return true;
}

function deliverLiquid(w: World, owner: WObj, dst: Endpoint, portion: Contents, T: number) {
  if (dst.kind === 'vessel' && dst.vessel) mergeMaterial(w, dst.vessel, dst.vdef!, portion, T);
  else if (dst.kind === 'room') dripAt(w, owner, dst.pos, portion, T);
  // pumps and syringes swallow it
}

/** Collects liquid leaving an open tube end into drops (so a trickle does not make a particle every frame). */
function dripAt(w: World, owner: WObj, pos: Pt, portion: Contents, T: number) {
  const buf = (owner.drip ??= emptyContents());
  mergeInto(buf, portion);
  if (liquidVolumeML(buf) > 0.4) {
    addDrop(w, buf, T, pos[0], pos[1] + 2, (rand(w) - 0.5) * 10, 60, owner.id);
    owner.drip = emptyContents();
  }
}

// ───────── Water: taps, condenser jackets, sinks ─────────

function waterML(mL: number): Contents {
  const c = emptyContents();
  c.W = (mL * 0.997) / MM_WATER;
  return c;
}

function isWaterPort(w: World, l: { id: number; port: string } | undefined): boolean {
  if (!l) return false;
  const o = w.objects.find((q) => q.id === l.id);
  if (!o) return false;
  const k = def(o).kind;
  return k === 'tap' || k === 'sink' || (k === 'condenser' && WATER_PORTS.has(l.port));
}

export function isWaterLine(w: World, t: WObj): boolean {
  return !!t.tube && (isWaterPort(w, t.tube[0].link) || isWaterPort(w, t.tube[1].link));
}

/** Puts water at a point: into the vessel there, down a sink, or as drops. */
function waterAt(w: World, owner: WObj, pos: Pt, mL: number) {
  if (mL <= 0) return;
  for (const o of w.objects) {
    const d = def(o);
    if (d.kind === 'container' && o.contents && pointInPoly(pos, vesselPoly(o, d))) {
      mergeMaterial(w, o, d, waterML(mL), T_TAP);
      return;
    }
    if (d.kind === 'sink' && Math.abs(pos[0] - o.x) < d.w / 2 && pos[1] > o.y - d.h - 30 && pos[1] < o.y) return;
  }
  dripAt(w, owner, pos, waterML(mL), T_TAP);
}

/** Water sent into one end of a tube comes out of the other. Returns false if the tube is clamped. */
function sendThrough(w: World, t: WObj, inEnd: 0 | 1, mL: number, dt: number): boolean {
  if (t.pinched) {
    t.liq = 0;
    return false;
  }
  t.liq = ((inEnd === 0 ? 1 : -1) * mL) / dt;
  const far = t.tube![(1 - inEnd) as 0 | 1];
  const l = far.link;
  const o = l && w.objects.find((q) => q.id === l.id);
  if (!o) {
    waterAt(w, t, [far.x, far.y], mL);
    return true;
  }
  const d = def(o);
  if (d.kind === 'condenser' && WATER_PORTS.has(l!.port)) {
    o.coolIn = (o.coolIn ?? 0) + mL / dt;
    o.coolRev = l!.port === 'wout';
  } else if (d.kind === 'sink') {
    // down the drain
  } else if (d.kind === 'container' && o.contents) {
    mergeMaterial(w, o, d, waterML(mL), T_TAP);
  } else waterAt(w, t, [far.x, far.y], mL);
  return true;
}

function stepWater(w: World, dt: number) {
  for (const o of w.objects) {
    if (def(o).kind === 'condenser') o.coolIn = 0;
    if (o.tube && isWaterLine(w, o)) o.liq = 0;
  }
  for (const o of w.objects) {
    const d = def(o);
    if (d.kind !== 'tap' || !((o.level ?? 0) > 0)) continue;
    const mL = (o.level ?? 0) * TAP_MAX * dt;
    const l = linkAt(w, o.id, 'out');
    if (!l) waterAt(w, o, portsOf(o)[0].pos, mL);
    else sendThrough(w, l.tube, l.end, mL, dt);
  }
  // A jacket passes the water on through whichever nipple is not the inlet.
  for (const o of w.objects) {
    const d = def(o);
    if (d.kind !== 'condenser') continue;
    const lin = linkAt(w, o.id, 'win');
    const lout = linkAt(w, o.id, 'wout');
    o.plumbed = !!lin || !!lout;
    const q = o.coolIn ?? 0;
    o.coolBlocked = false;
    if (q <= 0) {
      o.coolFlow = 0;
      continue;
    }
    const exitPort = o.coolRev ? 'win' : 'wout';
    const ex = o.coolRev ? lin : lout;
    const mL = q * dt;
    if (!ex) {
      waterAt(w, o, portsOf(o).find((p) => p.name === exitPort)!.pos, mL);
      o.coolFlow = q;
    } else if (sendThrough(w, ex.tube, ex.end, mL, dt)) o.coolFlow = q;
    else {
      // the outlet hose is clamped: the jacket fills and the flow stops
      o.coolFlow = 0;
      o.coolBlocked = true;
      const inl = o.coolRev ? lout : lin;
      if (inl) inl.tube.liq = 0;
    }
  }
}
