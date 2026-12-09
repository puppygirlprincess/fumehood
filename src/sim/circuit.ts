import { SUB } from '../chem/registry';
import { liquidVolumeML } from './contents';
import { EQUIP, MATERIALS, containerDef, type DeviceDef } from './equipment';
import { addGas, cellIndex, type GasGrid, type Ignition } from './gasgrid';
import { pointInPoly, toWorld } from './geometry';
import { event, liquidLevelY, vesselPoly, type WObj, type World } from './world';

// Circuits outside the beaker. A bench supply has two terminals; test leads clip onto them and their free ends go
// wherever you put them: into a liquid (an electrode, see electrochem.ts), onto the two ends of a solid, onto the
// dummy, or just into the air. What lies between the two free ends decides what happens:
//   solid   Ohm's law with the material's resistivity, Joule heating, fuse wires melt, insulators break down
//   body    the dummy's resistance; current through a person is dangerous long before it is large
//   air     nothing until the field exceeds what air can stand (~2 kV/mm for points), then an arc
// The supply regulates: constant voltage up to its current limit, then constant current.

export interface SolidMat {
  name: string;
  /** Resistivity at 20 °C, Ω·m, and its temperature coefficient per K. */
  rho: number;
  alpha: number;
  /** Melting or failure temperature, K. */
  mp: number;
  /** Heat capacity J/(g·K), density g/cm³. */
  cp: number;
  dens: number;
  /** Physical diameter, mm, if it differs from the drawing (a fuse wire is far thinner than it looks). */
  dia?: number;
  /** Insulators: surface flashover field along the piece, V/mm. */
  bd?: number;
  color: string;
}

export const SOLIDS: Record<string, SolidMat> = {
  fusewire: { name: 'copper fuse wire (0.1 mm)', rho: 1.7e-8, alpha: 0.0039, mp: 1358, cp: 0.385, dens: 8.96, dia: 0.1, color: '#c77b4a' },
  curod: { name: 'copper rod', rho: 1.7e-8, alpha: 0.0039, mp: 1358, cp: 0.385, dens: 8.96, color: '#c77b4a' },
  carbonrod: { name: 'graphite rod', rho: 1.2e-5, alpha: -0.0005, mp: 3900, cp: 0.71, dens: 2.2, color: '#2f3237' },
  saltblock: { name: 'rock-salt block', rho: 1e12, alpha: 0, mp: 1074, cp: 0.86, dens: 2.16, bd: 2000, color: '#e8e8ee' },
  glassrod: { name: 'glass rod', rho: 1e13, alpha: 0, mp: 1100, cp: 0.84, dens: 2.5, bd: 3000, color: '#bfe2ea' },
  woodblock: { name: 'dry wood block', rho: 1e10, alpha: 0, mp: 520, cp: 1.7, dens: 0.6, bd: 1000, color: '#a67c52' },
};

export interface CircuitState {
  kind: 'open' | 'solid' | 'body' | 'air' | 'arc' | 'cell' | 'short';
  note: string;
  /** Voltage across the load and current through it. */
  V: number;
  I: number;
  limited: boolean;
  arc?: [number, number, number, number];
}

const dev = (o: WObj) => EQUIP.get(o.type) as DeviceDef;
/** Resistivity of conductive solids, Ω·m. */
const RHO: Record<string, number> = {
  Au: 2.2e-8, Cu: 1.7e-8, Ag: 1.6e-8, Al: 2.7e-8, Zn: 5.9e-8, Fe: 1e-7, steel_wool: 1e-7, Ni: 7e-8, Pb: 2.1e-7, Sn: 1.1e-7, Mg: 4.4e-8, graphite: 1e-5, carbon_foam: 1e-4,
};

/** Resistance of the conductive solids lying between two points in a dry vessel, Ω, and their heat capacity incl. the vessel, J/K. */
function pileOf(v: WObj, Lcm: number): { R: number; Cp: number } | null {
  const c = v.contents;
  const def = containerDef(v.type);
  if (!c || !def) return null;
  let G = 0;
  let Cp = def.mass * MATERIALS[def.material].cp;
  for (const k in c.solids) {
    const s = SUB.get(k);
    const e = c.solids[k];
    const n = e.n + e.nl;
    if (!s || n <= 0) continue;
    Cp += n * s.mm * 0.4;
    const rho = RHO[k] ?? (s.classes.includes('metal') ? 1e-7 : 0);
    if (!rho) continue;
    const vol = (n * s.mm) / (s.density ?? 2);
    G += vol / (rho * 100 * Lcm * Lcm);
  }
  // grains touch each other with some contact resistance
  return G > 0 ? { R: 1 / G + 0.05, Cp } : null;
}

export const RAW_R = 2;
export const RAW_MAX = 5000;
export const terminalOf = (p: WObj, pole: '+' | '-'): [number, number] => {
  const d = dev(p);
  return [p.x - d.w / 2 + (pole === '+' ? 24 : 52), p.y - 14];
};

export function solidEnds(o: WObj): [[number, number], [number, number]] {
  const d = dev(o);
  const [a, b] = toWorld([[-d.w / 2, -d.h / 2], [d.w / 2, -d.h / 2]], o.x, o.y, o.angle);
  return [[a[0], a[1]], [b[0], b[1]]];
}

type Contact =
  | { kind: 'solid'; o: WObj; end: 0 | 1 }
  | { kind: 'body'; o: WObj }
  | { kind: 'liquid'; v: WObj }
  | { kind: 'air' };

function contactAt(w: World, p: [number, number]): Contact {
  for (const o of w.objects) {
    const d = EQUIP.get(o.type);
    if (!d) continue;
    if (d.kind === 'solid') {
      const ends = solidEnds(o);
      for (const e of [0, 1] as const) if (Math.hypot(ends[e][0] - p[0], ends[e][1] - p[1]) < 14) return { kind: 'solid', o, end: e };
    } else if (d.kind === 'dummy') {
      if (Math.abs(p[0] - o.x) < dev(o).w / 2 && p[1] > o.y - dev(o).h && p[1] < o.y) return { kind: 'body', o };
    } else if (d.kind === 'container' && o.contents) {
      const def = containerDef(o.type)!;
      if (pointInPoly(p, vesselPoly(o, def)) && (p[1] > liquidLevelY(o, def) || (Object.keys(o.contents.solids).length > 0 && p[1] > o.y - 25))) return { kind: 'liquid', v: o };
    }
  }
  return { kind: 'air' };
}

/** Which supply terminal each lead is clipped to, and where its free end is. */
function connectLeads(w: World) {
  for (const l of w.objects) {
    if (!l.wire) continue;
    l.src = undefined;
    l.conn = [false, false];
    for (const p of w.objects) {
      if (EQUIP.get(p.type)?.kind !== 'psu') continue;
      for (const pole of ['+', '-'] as const) {
        const t = terminalOf(p, pole);
        for (const k of [0, 1] as const) {
          if (Math.hypot(l.wire[k].x - t[0], l.wire[k].y - t[1]) < 16 && !l.src) {
            l.src = { psu: p.id, pole, free: (1 - k) as 0 | 1 };
            l.conn[k] = true;
          }
        }
      }
    }
  }
}

export function leadTip(l: WObj): [number, number] | null {
  if (!l.wire || !l.src) return null;
  const e = l.wire[l.src.free];
  return [e.x, e.y];
}

export function stepCircuit(w: World, dt: number, grid: GasGrid, ignitions: Ignition[]) {
  connectLeads(w);
  // solids cool towards the room
  for (const o of w.objects) if (EQUIP.get(o.type)?.kind === 'solid') o.T += (295 - o.T) * Math.min(1, dt / 25);
  for (const p of w.objects) {
    if (EQUIP.get(p.type)?.kind !== 'psu') continue;
    p.cir = undefined;
    if (!p.on) continue;
    const plus = w.objects.find((l) => l.src?.psu === p.id && l.src.pole === '+');
    const minus = w.objects.find((l) => l.src?.psu === p.id && l.src.pole === '-');
    if (!plus || !minus) continue;
    const t1 = leadTip(plus)!;
    const t2 = leadTip(minus)!;
    const V = p.volts ?? 0;
    // a raw source has no current regulation: only its own 2 Ω and a 5 kA breaker hold it back
    const Rint = p.raw ? RAW_R : 0;
    const lim = p.raw ? RAW_MAX : p.ilim ?? 1;
    const c1 = contactAt(w, t1);
    const c2 = contactAt(w, t2);
    if (plus.conn) plus.conn[plus.src!.free] = c1.kind !== 'air';
    if (minus.conn) minus.conn[minus.src!.free] = c2.kind !== 'air';
    const dmm = Math.hypot(t1[0] - t2[0], t1[1] - t2[1]);
    if (c1.kind === 'liquid' && c2.kind === 'liquid' && c1.v === c2.v) {
      const v = c1.v;
      if (liquidVolumeML(v.contents!) > 0.5) {
        p.cir = { kind: 'cell', note: 'current flows through the liquid between the lead tips', V: 0, I: 0, limited: false };
        continue;
      }
      // dry vessel: the current goes through whatever conductive solid lies between the tips
      const pile = pileOf(v, Math.max(0.5, dmm / 10));
      if (!pile) {
        p.cir = { kind: 'open', note: 'nothing between the tips conducts: no liquid and no metal or graphite', V, I: 0, limited: false };
        continue;
      }
      const Ifree = V / (pile.R + Rint);
      const I = Math.min(lim, Ifree);
      const P = Math.min(2e7, I * I * pile.R);
      v.T += (P * dt) / pile.Cp;
      p.cir = {
        kind: 'solid', V: I * pile.R, I, limited: Ifree > lim,
        note: `through the solids in ${v.label ?? 'the vessel'}: ${pile.R >= 1 ? pile.R.toFixed(2) + ' Ω' : (pile.R * 1000).toFixed(1) + ' mΩ'}, ${P >= 1000 ? (P / 1000).toFixed(1) + ' kW' : P.toFixed(1) + ' W'}`,
      };
      continue;
    }
    // a solid clipped across its two ends
    if (c1.kind === 'solid' && c2.kind === 'solid' && c1.o === c2.o && c1.end !== c2.end) {
      const s = c1.o;
      const m = SOLIDS[s.type];
      const d = dev(s);
      const dia = (m.dia ?? d.h) / 1000;
      const A = (Math.PI * dia * dia) / 4;
      const L = d.w / 1000;
      let rho = m.rho * (1 + m.alpha * (s.T - 293));
      if (s.type === 'saltblock' && s.T > m.mp) rho = 3e-3;
      let R = s.blown ? 1e15 : (rho * L) / A;
      if (m.bd && !s.charred && !s.blown && V >= m.bd * d.w) {
        s.charred = true;
        event(w, 'breakdown', s.x, s.y - d.h, `${m.name} broke down`, `The field was more than the material can stand. A conducting track burned through it, and it now conducts: insulators fail suddenly, not gradually.`, true);
      }
      if (s.charred) R = Math.min(R, 800);
      const Ifree = V / (R + Rint);
      const I = Math.min(lim, Ifree);
      const Vl = I * R;
      const P = I * I * R;
      const mass = m.dens * (Math.PI * (m.dia ?? d.h) ** 2 / 4 / 100) * (d.w / 10); // g (dia in mm → cm² via /100)
      s.T += (P * dt) / Math.max(1e-6, mass * m.cp);
      if (P > 5 && s.T > 600) {
        const mid = toWorld([[0, -d.h]], s.x, s.y, s.angle)[0];
        ignitions.push({ idx: cellIndex(grid, mid[0], mid[1]), T: Math.min(s.T, 1500) });
      }
      if (!s.blown && s.T >= m.mp && (s.type === 'fusewire' || s.type === 'woodblock')) {
        s.blown = true;
        event(w, 'fuse', s.x, s.y - d.h, s.type === 'fusewire' ? 'Fuse wire blew' : 'Wood caught fire', s.type === 'fusewire' ? 'The wire got hot enough to melt through (I²R heating), so the circuit opened. This is how a fuse protects a circuit.' : 'Current tracked through the wood, heated it and set it alight.', true);
      }
      p.cir = {
        kind: s.blown ? 'open' : 'solid', V: Vl, I, limited: Ifree > lim,
        note: s.blown ? 'the conductor failed: circuit open' : `${m.name}: ${R >= 1e6 ? (R / 1e6).toFixed(1) + ' MΩ' : R >= 1 ? R.toFixed(2) + ' Ω' : (R * 1000).toFixed(2) + ' mΩ'}, ${P.toFixed(1)} W, ${(s.T - 273.15).toFixed(0)} °C`,
      };
      continue;
    }
    // the dummy as part of the circuit
    if (c1.kind === 'body' && c2.kind === 'body') {
      const R = 6500;
      const I = Math.min(lim, V / (R + Rint));
      p.cir = { kind: 'body', V: I * R, I, limited: V / R > lim, note: `through the dummy: ${(I * 1000).toFixed(1)} mA` };
      shock(w, c1.o, I, I * R, dt);
      continue;
    }
    // otherwise whatever is between the tips is air (or a gap left by a blown conductor)
    if (dmm < 1.5) {
      const I = V > 0 ? Math.min(lim, V / (0.01 + Rint)) : 0;
      p.cir = { kind: 'short', V: I * 0.01, I, limited: true, note: 'the leads touch: a short circuit, held at the current limit' };
      continue;
    }
    const prev = p.cir as CircuitState | undefined;
    const Vb = Math.max(330, 2100 * dmm);
    const Varc = 30 + 0.5 * dmm;
    if (V >= Vb || (p.arcOn && V >= 2 * Varc)) {
      const I = p.raw ? Math.min(lim, (V - Varc) / Rint) : lim;
      const P = I * Varc;
      const mid: [number, number] = [(t1[0] + t2[0]) / 2, (t1[1] + t2[1]) / 2];
      ignitions.push({ idx: cellIndex(grid, mid[0], mid[1]), T: 5000 });
      addGas(grid, cellIndex(grid, mid[0], mid[1]), 'NO2', 4e-7 * P * dt);
      if (!p.arcOn) event(w, 'arc', mid[0], mid[1], 'Electric arc', `The voltage across ${dmm.toFixed(0)} mm of air was above what air can stand (about ${(Vb / 1000).toFixed(1)} kV), so it broke down into a plasma channel. The arc is thousands of degrees hot, ignites flammable gas and makes nitrogen oxides from the air.`, true);
      p.arcOn = true;
      p.cir = { kind: 'arc', V: Varc, I, limited: true, note: `arc across ${dmm.toFixed(0)} mm: about ${P.toFixed(0)} W`, arc: [t1[0], t1[1], t2[0], t2[1]] };
    } else {
      p.arcOn = false;
      p.cir = { kind: prev?.kind === 'open' ? 'open' : 'air', V, I: 0, limited: false, note: `open: air breaks down above about ${(Vb / 1000).toFixed(1)} kV across ${dmm.toFixed(0)} mm` };
    }
  }
}

/** Current through the dummy's body: tingle, let-go, breathing, fibrillation, burns. Qualitative. */
function shock(w: World, dummy: WObj, I: number, V: number, dt: number) {
  const b = dummy.body;
  if (!b || I <= 0) return;
  dummy.shockT = (dummy.shockT ?? 0) + dt;
  const mA = I * 1000;
  if (mA >= 10) b.cns = Math.max(b.cns, Math.min(1, mA / 200));
  b.burn = Math.min(1, b.burn + (I * V * dt) / 4000);
  if (mA >= 100 && dummy.shockT > 0.3 && !b.arrest) {
    b.arrest = true;
    event(w, 'shock', dummy.x, dummy.y - 300, 'Cardiac arrest from electric shock', `About ${mA.toFixed(0)} mA flowed through the body. Around 100 mA through the chest sends the heart into fibrillation. Cut the power, then start CPR and use the AED.`, true, dummy.id);
  } else if (mA >= 10 && !dummy.shockWarned) {
    dummy.shockWarned = true;
    event(w, 'shock', dummy.x, dummy.y - 300, 'Electric shock', `${mA.toFixed(0)} mA through the body: above about 10 mA muscles clamp and you cannot let go. Switch the supply off.`, true, dummy.id);
  }
}
