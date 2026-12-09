import { AQ, COMPLEX_BY_ID, DISS, SUB, SYS } from '../chem/registry';
import { RULE_BY_ID } from '../chem/reactions';
import { pH as phOf, solveAqueous } from './aqueous';
import { gasTint, glow, orgColor, parcelColor, polarColor, solidColor, type RGBA } from './colors';
import {
  gasMoles,
  liquidVolumeML,
  orgMassG,
  orgVolumeML,
  polarMassG,
  polarVolumeML,
  solidVolumeML,
  totalMassG,
} from './contents';
import { chamberBox, chamberVolumeL, containerDef, containerWidth, EQUIP, MATERIALS, type DeviceDef } from './equipment';
import { chamberPressure } from './chamber';
import { gridImage } from './gasgrid';
import { headPressure } from './physics';
import { bodyDetail, bodyView, type BodyView } from './body';
import { describeLoad, gasML, INJ_CAP, loadOf, tipTarget } from './injector';
import { describeGas, isWaterLine, linkAt, PERI_MAX_ML_S, portsOf, resolveEnds, storeMoles, storeVolume, TAP_MAX } from './tubing';
import { gradeOf } from './filter';
import { massSpec, nmr, sampleOf } from './analytics';
import { polarityOf, eluentPolarity } from './chrom';
import { nameContents } from './naming';
import { clipTargets, electrodeMassChange, electrodesOf, matOf, nearestSupply } from './electrochem';
import { leadTip } from './circuit';
import { pointInPoly } from './geometry';
import { NUCLIDES, sourceActivity, lambdaOf, contentParts } from './radiation';
import { blockName, blockStats, filmML } from './blocks';
import { headspaceL, objName, T_AMB, vesselPoly, type SimEvent, type World } from './world';

export interface Layer {
  vol: number;
  rgba: RGBA;
  kind: 'polar' | 'org' | 'molten';
  density: number;
}
export interface SolidView {
  id: string;
  vol: number;
  color: string;
  susp: number;
  floats: boolean;
  molten: boolean;
  fine: boolean;
}
export interface ObjView {
  id: number;
  type: string;
  name: string;
  x: number;
  y: number;
  angle: number;
  T: number;
  seal?: string;
  cracked?: boolean;
  chips?: boolean;
  on?: boolean;
  level?: number;
  setpoint?: number;
  stir?: boolean;
  plateT?: number;
  gasSub?: string;
  attach?: number;
  held?: boolean;
  /** Environmental chamber: outer size (mm), target pressure (atm), fill gas, current pressure (atm), composition [formula, fraction]. */
  cw?: number;
  ch?: number;
  setP?: number;
  fillGas?: string;
  sealed?: boolean;
  chP?: number;
  atm?: [string, number][];
  P?: number;
  pH?: number;
  volume?: number;
  layers?: Layer[];
  solids?: SolidView[];
  gasTint?: RGBA | null;
  bubbles?: number;
  boiling?: boolean;
  vapour?: number;
  flames?: string[];
  glow?: RGBA | null;
  fireAtRim?: number;
  vaporT?: number;
  reading?: string;
  stirring?: boolean;
  foam?: number;
  ports?: { name: string; x: number; y: number; ix?: number; iy?: number; used: boolean }[];
  /** Tubing: end positions [ax, ay, bx, by], which ends are connected, gas flow end 0 → 1 (mol/s). */
  ends?: [number, number, number, number];
  linked?: [boolean, boolean];
  flow?: number;
  /** Syringe / balloon gas volume, mL. */
  gasVol?: number;
  color?: string;
  expel?: boolean;
  reg?: number;
  bypass?: boolean;
  /** How well the loose powders are mixed (only when two or more are present, dry). */
  mix?: number;
  sparge?: { x: number; y: number; rate: number };
  /** Tubing: pinch clamp shut; full of liquid; liquid flow end 0 → 1 (mL/s); carries water. */
  pinched?: boolean;
  primed?: boolean;
  liq?: number;
  water?: boolean;
  /** Condenser: jacket water flow (mL/s), temperature (K), fill (0..1), hoses attached. */
  coolFlow?: number;
  jacketT?: number;
  jacketFill?: number;
  plumbed?: boolean;
  /** Condenser: tubing on the outlet (drawn as a vacuum adapter). */
  adapter?: boolean;
  /** Exposure dummy: vitals, organ status, protective equipment. */
  body?: BodyView;
  /** Liquid syringe: liquid and gas held (mL), liquid colour, where the needle tip is. */
  injector?: { liq: number; gas: number; color: string; tip: string; canIV: boolean; onDummy: boolean };
  /** Filter funnel: paper grade, whether the paper is destroyed, suction, flow (mL/s), total filtered (mL), residue (mL). */
  /** What the vessel holds, named the way a chemist would label it. */
  contains?: string;
  /** Power supply: set volts and current limit, measured output, electrodes it feeds. Electrode: material, terminal, wired, current through it, mass change (g). */
  volts?: number;
  ilim?: number;
  outV?: number;
  outA?: number;
  cc?: boolean;
  wires?: { x: number; y: number; pole: string }[];
  hv?: boolean;
  raw?: boolean;
  pw?: number;
  arcing?: boolean;
  /** Lead: solids in the vessel its tip is in that it can clip to, the choice, and what it ended up on. */
  clipOptions?: { sub: string; name: string }[];
  clip?: string;
  clipped?: string;
  arc?: [number, number, number, number];
  cirNote?: string;
  /** Solid: temperature (K) and whether it has failed. */
  solidT?: number;
  /** Block of solid: size, mass (g), liquid fraction, decay heat (W), activity (Bq), burning, colour, formula. */
  bw?: number;
  bh?: number;
  grams?: number;
  liqFrac?: number;
  decayW?: number;
  activity?: number;
  burning?: boolean;
  blockColor?: string;
  blockFormula?: string;
  wet?: number;
  fizz?: number;
  blown?: boolean;
  charred?: boolean;
  mat?: string;
  matColor?: string;
  pole?: string;
  wired?: boolean;
  amps?: number;
  dm?: number;
  /** Geiger counter: smoothed counts/s, total, counts since the last snapshot, dose rate µSv/h. Source: nuclide, activity Bq. */
  cps?: number;
  counts?: number;
  newCounts?: number;
  usv?: number;
  /** Analytical instrument: what it is reading, and the top lines of its spectrum. */
  an?: { sample: string; lines: string[] };
  /** Rotary evaporator: grams in the receiving flask. */
  recvG?: number;
  nuclide?: string;
  act?: number;
  /** Radiation overlay metadata: total activity (Bq), emission kinds, and representative energies (MeV). */
  rad?: { act: number; alpha?: number; beta?: number; gamma?: number; neutron?: number };
  filter?: { paper: boolean; grade: string; torn: boolean; suction: boolean; canSuction: boolean; rate: number; passed: number; cake: number; note: string };
}

export interface CompRow {
  name: string;
  formula: string;
  amount: string;
  conc?: string;
}
export interface Detail {
  id: number;
  title: string;
  description: string;
  readouts: [string, string][];
  phases: { title: string; rows: CompRow[] }[];
  headspace: { name: string; pct: number; p: number }[];
  processes: { name: string; equation: string; rate: string; note?: string; heat?: string }[];
  material?: string;
  notes: string[];
  /** Container: what it holds, named from its contents. */
  contains?: string;
  /** Exposure dummy: what it is breathing, by exposure band. */
  exposure?: { name: string; value: string; band: string }[];
}

export interface Snapshot {
  time: number;
  objects: ObjView[];
  particles: { kind: string; x: number; y: number; vx: number; vy: number; size: number; rot: number; color: string; life: number }[];
  grid: { nx: number; ny: number; x0: number; y0: number; cell: number; img: Uint8ClampedArray; fire: Uint8Array };
  events: SimEvent[];
  detail: Detail | null;
  speed: number;
  paused: boolean;
  history: { count: number; index: number | null };
}

const fmtMass = (g: number) => (g >= 1 ? `${g.toFixed(g >= 100 ? 0 : 2)} g` : g >= 0.001 ? `${(g * 1000).toFixed(1)} mg` : `${(g * 1e6).toFixed(1)} µg`);
const fmtMol = (n: number) => (n >= 0.1 ? `${n.toFixed(2)} mol` : n >= 1e-4 ? `${(n * 1000).toFixed(2)} mmol` : `${(n * 1e6).toFixed(2)} µmol`);
const fmtConc = (m: number) => (m >= 0.1 ? `${m.toFixed(2)} M` : m >= 1e-4 ? `${(m * 1000).toFixed(2)} mM` : m >= 1e-9 ? `${(m * 1e6).toFixed(2)} µM` : '<1 nM');
const fmtRate = (r: number) => (r >= 1e-3 ? `${(r * 1000).toFixed(1)} mmol/s` : r >= 1e-6 ? `${(r * 1e6).toFixed(1)} µmol/s` : `${(r * 1e9).toFixed(1)} nmol/s`);

let imgBuf: Uint8ClampedArray | null = null;

function summarizeRad(
  parts: { A: number; em: { kind: string; E: number; y: number }[]; nuc?: { neutrons?: number } }[],
): ObjView['rad'] | undefined {
  let act = 0;
  let alpha = 0;
  let beta = 0;
  let gamma = 0;
  let neutron = 0;
  for (const p of parts) {
    if (p.A <= 0) continue;
    act += p.A;
    for (const e of p.em) {
      if (e.y <= 0) continue;
      if (e.kind === 'alpha') alpha = Math.max(alpha, e.E);
      else if (e.kind === 'beta') beta = Math.max(beta, e.E);
      else if (e.kind === 'gamma') gamma = Math.max(gamma, e.E);
    }
    if (p.nuc?.neutrons) neutron += p.A * p.nuc.neutrons;
  }
  if (act <= 1e-3) return undefined;
  const out: NonNullable<ObjView['rad']> = { act };
  if (alpha > 0) out.alpha = alpha;
  if (beta > 0) out.beta = beta;
  if (gamma > 0) out.gamma = gamma;
  if (neutron > 0) out.neutron = neutron;
  return out;
}

export function buildSnapshot(w: World, selected: number | null, speed: number, paused: boolean, history: { count: number; index: number | null }): Snapshot {
  const objects: ObjView[] = [];
  resolveEnds(w);
  for (const o of w.objects) {
    const def = EQUIP.get(o.type)!;
    const v: ObjView = {
      id: o.id, type: o.type, name: objName(o), x: o.x, y: o.y, angle: o.angle, T: o.T, seal: o.seal, cracked: o.cracked, chips: o.chips,
      on: o.on, level: o.level, setpoint: o.setpoint, stir: o.stir, plateT: o.plateT, gasSub: o.gasSub, attach: o.attach, held: o.held,
      vaporT: o.vaporT, color: o.color, expel: o.expel, reg: o.reg, bypass: o.bypass,
    };
    if (def.kind === 'chamber') {
      const cd = def as DeviceDef;
      const b = chamberBox(o, cd);
      const V = chamberVolumeL(o, cd);
      v.cw = b.w;
      v.ch = b.h;
      v.setP = o.setP;
      v.fillGas = o.fillGas;
      v.sealed = o.sealed ?? true;
      v.pw = o.pw;
      v.chP = chamberPressure(o, cd);
      v.gasTint = gasTint(o.store ?? {}, o.plateT ?? T_AMB, V);
      const n = Object.values(o.store ?? {}).reduce((a, x) => a + x, 0);
      v.atm = n > 0 ? Object.entries(o.store!).filter(([, m]) => m / n > 0.0005).sort((p, q) => q[1] - p[1]).slice(0, 6).map(([k, m]) => [SUB.get(k)?.formula ?? k, m / n] as [string, number]) : [];
    }
    const ports = portsOf(o);
    if (ports.length) {
      v.ports = ports.map((p) => ({ name: p.name, x: p.pos[0], y: p.pos[1], ix: p.inner?.[0], iy: p.inner?.[1], used: !!linkAt(w, o.id, p.name) }));
    }
    if (o.tube) {
      v.ends = [o.tube[0].x, o.tube[0].y, o.tube[1].x, o.tube[1].y];
      v.linked = [!!o.tube[0].link, !!o.tube[1].link];
      v.flow = o.flow ?? 0;
      v.pinched = o.pinched;
      v.water = isWaterLine(w, o);
      v.liq = o.liq ?? 0;
      v.primed = !!o.primed || Math.abs(v.liq) > 0.01;
    }
    if (def.kind === 'condenser') {
      v.coolFlow = o.coolFlow;
      v.jacketT = o.jacketT;
      v.jacketFill = o.jacketFill;
      v.plumbed = o.plumbed;
      v.adapter = !!linkAt(w, o.id, 'out');
    }
    if (def.kind === 'dummy') v.body = bodyView(o);
    if (def.kind === 'injector') {
      const c = loadOf(o);
      const t = tipTarget(w, o);
      v.injector = {
        liq: liquidVolumeML(c) + solidVolumeML(c), gas: gasML(o), color: liquidVolumeML(c) > 0.001 ? parcelColor(c, solveAqueous(c, o.T)) : '#cfe7f5',
        tip: tipText(t), canIV: t.kind === 'dummy' && t.vein, onDummy: t.kind === 'dummy',
      };
    }
    if (def.kind === 'syringe' || def.kind === 'balloon') v.gasVol = storeVolume(o) * 1000;
    if (w.sparge?.[o.id]) v.sparge = w.sparge[o.id];
    if (o.wire) {
      v.ends = [o.wire[0].x, o.wire[0].y, o.wire[1].x, o.wire[1].y];
      v.linked = [!!o.conn?.[0], !!o.conn?.[1]];
      v.pole = o.src?.pole;
      v.clip = o.clipSolid;
      const tip = leadTip(o);
      if (tip) {
        const vs = w.objects.find((q) => { const vd = containerDef(q.type); return vd && q.contents && pointInPoly(tip, vesselPoly(q, vd)); });
        if (vs?.contents) {
          const opts = clipTargets(vs.contents);
          v.clipOptions = opts.map((t) => ({ sub: t.sub, name: SUB.get(t.sub)?.name ?? t.sub }));
          const eff = electrodesOf(w, vs).find((e) => e.id === o.id);
          v.clipped = eff?.solidSub ? SUB.get(eff.solidSub)?.name ?? eff.solidSub : 'bare copper tip';
        }
      }
    }
    if (def.kind === 'furnace' || def.kind === 'induction' || def.kind === 'arcmelter' || (def.kind === 'container' && def.heater)) {
      v.pw = o.pw;
      v.arcing = o.arcing;
      v.ilim = o.ilim;
    }
    if (def.kind === 'block') {
      const st = blockStats(o);
      v.name = blockName(o);
      v.bw = o.bw;
      v.bh = o.bh;
      v.grams = st.mass;
      v.liqFrac = st.liq;
      v.decayW = o.decayW;
      v.burning = o.burning;
      v.wet = o.contents ? filmML(o.contents) : 0;
      v.fizz = o.fizz;
      const parts = contentParts(o.contents, o.ind);
      v.activity = parts.reduce((a, p) => a + p.A, 0);
      v.rad = summarizeRad(parts);
      const s = st.dom ? SUB.get(st.dom) : undefined;
      v.blockColor = s?.color;
      v.blockFormula = s?.formula;
    }
    if (def.kind === 'solid') {
      v.solidT = o.T;
      v.blown = o.blown;
      v.charred = o.charred;
    }
    if (def.kind === 'psu') {
      v.hv = o.hv;
      if (o.cir && o.cir.kind !== 'cell') {
        v.cirNote = o.cir.note;
        v.arc = o.cir.arc;
      }
      v.volts = o.volts;
      v.ilim = o.ilim;
      v.wires = [];
      v.outV = 0;
      v.raw = o.raw;
      v.outA = 0;
      if (o.cir && o.cir.kind !== 'cell') {
        v.outV = o.cir.V;
        v.outA = o.cir.I;
        v.cc = o.cir.limited;
      }
      for (const q of w.objects) {
        if (!q.ec || q.ec.mode !== 'supply' || nearestSupply(w, q) !== o) continue;
        v.outV = Math.max(v.outV, q.ec.Vt);
        v.outA += q.ec.I;
        v.cc = v.cc || q.ec.limited;
        for (const id of [q.ec.anodeId, q.ec.cathodeId]) {
          const e = w.objects.find((z) => z.id === id);
          if (e) v.wires.push({ x: e.x, y: e.y - 170, pole: e.pole ?? '+' });
        }
      }
    }
    if (def.kind === 'electrode') {
      v.mat = o.mat;
      v.matColor = matOf(o).color;
      v.pole = o.pole;
      v.wired = o.wired;
      const par = o.attach !== undefined ? w.objects.find((q) => q.id === o.attach) : undefined;
      if (par?.ec && (par.ec.anodeId === o.id || par.ec.cathodeId === o.id)) v.amps = par.ec.I;
      v.dm = electrodeMassChange(o);
    }
    if (def.kind === 'geiger') {
      v.cps = o.cps;
      v.counts = o.counts;
      v.newCounts = o.newCounts;
      v.usv = o.usv;
      o.newCounts = 0;
    }
    if (def.kind === 'analyzer') {
      const sm = sampleOf(w, o);
      if (sm?.contents) {
        const lines = def.analyzer === 'nmr'
          ? nmr(sm.contents).slice(0, 4).map((r) => `${r.shift.split(' ')[0]} ppm  ${(r.share * 100).toFixed(0)}%`)
          : massSpec(sm.contents).slice(0, 4).map((r) => `m/z ${r.mz}  ${(r.rel * 100).toFixed(0)}%`);
        v.an = { sample: objName(sm), lines };
      } else v.an = { sample: '', lines: [] };
    }
    if (def.kind === 'container' && def.rota) {
      v.recvG = Object.entries(o.recv ?? {}).reduce((a, [k, n]) => a + n * (SUB.get(k)?.mm ?? 18.015), 0);
    }
    if (def.kind === 'source') {
      v.nuclide = o.type === 'bagen' ? 'cs137' : o.nuclide;
      v.act = sourceActivity(o);
      if (v.act > 1e-3) {
        if (o.type === 'bagen') v.rad = { act: v.act, gamma: 0.662 };
        else if (o.nuclide && NUCLIDES[o.nuclide]) v.rad = summarizeRad([{ A: v.act, em: NUCLIDES[o.nuclide].emissions, nuc: NUCLIDES[o.nuclide] }]);
      }
    }
    if (def.kind === 'container' && o.contents) {
      const c = o.contents;
      if (o.ind || Object.keys(c.solids).length || Object.keys(c.gas).length || (c.ions['K+'] ?? 0) > 0) {
        v.rad = summarizeRad(contentParts(c, o.ind));
      }
      const aq = solveAqueous(c, o.T);
      const width = containerWidth(def);
      const Vh = headspaceL(o, def);
      v.P = headPressure(c, o.T, Vh);
      v.pH = phOf(c);
      v.volume = liquidVolumeML(c);
      const layers: Layer[] = [];
      const vp = polarVolumeML(c);
      if (vp > 0.005) layers.push({ vol: vp, rgba: polarColor(c, aq, width), kind: 'polar', density: polarMassG(c) / vp });
      const vo = orgVolumeML(c);
      if (vo > 0.005) layers.push({ vol: vo, rgba: orgColor(c, width), kind: 'org', density: orgMassG(c) / vo });
      const solids: SolidView[] = [];
      const liquidDensity = layers.length ? layers[0].density : 1;
      for (const k in c.solids) {
        const e = c.solids[k];
        const s = SUB.get(k)!;
        if (e.nl > 1e-9) {
          const vol = (e.nl * s.mm) / (s.density ?? 2);
          const g = glow(o.T);
          const col = s.color ?? '#cccccc';
          const [r, gg, b] = [parseInt(col.slice(1, 3), 16), parseInt(col.slice(3, 5), 16), parseInt(col.slice(5, 7), 16)];
          layers.push({ vol, rgba: g ? [g[0], g[1], g[2], 0.95] : [r, gg, b, 0.95], kind: 'molten', density: s.density ?? 2 });
        }
        if (e.n > 1e-9) {
          const vol = ((e.n * s.mm) / (s.density ?? 2)) * (e.area >= 5 ? 2.2 : 1.4);
          solids.push({ id: k, vol, color: solidColor(k, o.T), susp: e.susp, floats: (s.density ?? 2) < liquidDensity && v.volume! > 0.5, molten: false, fine: e.area >= 5 });
        }
      }
      layers.sort((a, b) => b.density - a.density);
      v.layers = layers;
      v.solids = solids;
      v.mix = solids.length >= 2 && c.mix !== undefined && c.mix < 0.999 ? c.mix : undefined;
      v.gasTint = gasTint(c.gas, o.T, Vh);
      const act = w.activity[o.id];
      if (act) {
        v.bubbles = act.bubbles;
        v.boiling = act.boiling;
        v.vapour = act.vapour;
        v.flames = act.flames;
        v.fireAtRim = act.fireAtRim;
        v.stirring = act.stir >= 3.5 && !act.boiling && !def.absorber;
      }
      v.glow = glow(o.T);
      v.foam = o.foam;
      v.contains = nameContents(c, aq);
      if (def.filter) {
        v.filter = {
          paper: def.filter.paper, grade: gradeOf(o), torn: !!o.torn, suction: !!o.suction, canSuction: !!def.filter.suction,
          rate: o.fil?.rate ?? 0, passed: o.fil?.passed ?? 0, cake: o.fil?.cake ?? 0, note: o.fil?.note ?? '',
        };
      }
    }
    if (def.kind === 'probe') {
      const parent = o.attach !== undefined ? w.objects.find((q) => q.id === o.attach) : undefined;
      const pk = parent ? EQUIP.get(parent.type)!.kind : '';
      if (def.probe === 'thermometer') {
        // at the still head it reads the vapour, not the glass
        const T = pk === 'condenser' || pk === 'column' ? parent!.vaporT ?? 295.15 : parent?.T ?? 295.15;
        v.reading = `${(T - 273.15).toFixed(1)} °C`;
      }
      else if (def.probe === 'ph') {
        const p = parent?.contents ? phOf(parent.contents) : NaN;
        v.reading = Number.isFinite(p) && parent && liquidVolumeML(parent.contents!) > 0.3 ? `pH ${p.toFixed(2)}` : 'pH —';
      } else if (def.probe === 'pressure') {
        const pd = parent ? containerDef(parent.type) : null;
        v.reading = parent?.contents && pd ? `${headPressure(parent.contents, parent.T, headspaceL(parent, pd)).toFixed(2)} atm` : '1.00 atm';
      }
    }
    objects.push(v);
  }
  const particles = w.particles.map((p) => ({
    kind: p.kind,
    x: p.x,
    y: p.y,
    vx: p.vx,
    vy: p.vy,
    size: p.size,
    rot: p.rot,
    life: p.life,
    color: p.color ?? (p.contents ? (p.color = parcelColor(p.contents, solveAqueous(p.contents, p.T))) : '#ccc'),
  }));
  const g = w.grid;
  const N = g.nx * g.ny;
  if (!imgBuf || imgBuf.length !== N * 4) imgBuf = new Uint8ClampedArray(N * 4);
  gridImage(g, imgBuf);
  const fire = new Uint8Array(N);
  for (let k = 0; k < N; k++) fire[k] = Math.min(255, g.fire[k] * 255);
  return {
    time: w.time,
    objects,
    particles,
    grid: { nx: g.nx, ny: g.ny, x0: g.x0, y0: g.y0, cell: g.cell, img: imgBuf.slice(), fire },
    events: w.events.slice(-20),
    detail: selected !== null ? buildDetail(w, selected) : null,
    speed,
    paused,
    history,
  };
}

function tipText(t: ReturnType<typeof tipTarget>): string {
  if (t.kind === 'liquid') return `in the liquid (${objName(t.v)})`;
  if (t.kind === 'headspace') return `in the gas above (${objName(t.v)})`;
  if (t.kind === 'dummy') return `on the dummy (${t.vein ? (t.region === 'hands' ? 'hand' : 'arm') : t.region})`;
  return 'in the room air';
}

function buildDetail(w: World, id: number): Detail | null {
  const o = w.objects.find((q) => q.id === id);
  if (!o) return null;
  const def = EQUIP.get(o.type)!;
  const d: Detail = { id, title: objName(o), description: def.description, readouts: [], phases: [], headspace: [], processes: [], notes: [] };
  if (def.kind !== 'container' || !o.contents) {
    if (def.kind === 'chamber') {
      const cd = def as DeviceDef;
      const P = chamberPressure(o, cd);
      const n = Object.values(o.store ?? {}).reduce((a, x) => a + x, 0);
      d.readouts.push(
        ['Temperature', `${((o.plateT ?? T_AMB) - 273.15).toFixed(0)} °C (set ${((o.setpoint ?? T_AMB) - 273.15).toFixed(0)} °C)`],
        ['Pressure', P < 0.1 ? `${(P * 1013.25).toFixed(P < 0.01 ? 2 : 1)} mbar (set ${((o.setP ?? 1) * 1013.25).toFixed(0)})` : `${P.toFixed(2)} atm (set ${(o.setP ?? 1).toFixed(2)})`],
        ['Volume', `${chamberVolumeL(o, cd).toFixed(0)} L`],
        ['Controller', o.on ? `on, ${((o.pw ?? 0) / 1000).toFixed(2)} kW ${(o.pw ?? 0) < 0 ? 'cooling' : 'heating'}` : 'off'],
        ['Door seal', (o.sealed ?? true) ? 'sealed tight (holds gas and pressure)' : 'open: leaking to room air'],
      );
      if (n > 0) for (const [k, m] of Object.entries(o.store ?? {}).sort((a, b) => b[1] - a[1])) if (m / n >= 0.0005) d.headspace.push({ name: SUB.get(k)?.name ?? k, pct: (100 * m) / n, p: (m / n) * P });
    }
    if (def.kind === 'furnace') d.readouts.push(['Chamber', `${((o.plateT ?? 295) - 273.15).toFixed(0)} °C (set ${((o.setpoint ?? 0) - 273.15).toFixed(0)} °C)`], ['Element power', `${((o.pw ?? 0) / 1000).toFixed(2)} kW`]);
    if (def.kind === 'induction') d.readouts.push(['Power into the load', `${((o.pw ?? 0) / 1000).toFixed(2)} kW`]);
    if (def.kind === 'arcmelter') d.readouts.push(['Arc', o.note ?? (o.on ? 'idle' : 'off')], ['Power', `${((o.pw ?? 0) / 1000).toFixed(2)} kW`]);
    if (def.kind === 'hotplate' || def.kind === 'mantle') d.readouts.push(['Plate', `${((o.plateT ?? 295) - 273.15).toFixed(0)} °C`]);
    if (def.kind === 'condenser' || def.kind === 'column') d.readouts.push(['Vapour', `${((o.vaporT ?? 295) - 273.15).toFixed(1)} °C`]);
    if (def.kind === 'condenser') {
      const q = o.coolFlow ?? 0;
      d.readouts.push(['Cooling', !o.plumbed ? (o.on ? 'built-in supply' : 'off (air only)') : o.coolBlocked ? 'outlet clamped' : q > 0 ? `${(q * 60 / 1000).toFixed(2)} L/min` : (o.jacketFill ?? 0) > 0.2 ? 'standing water' : 'jacket empty']);
      if (o.plumbed) d.readouts.push(['Water out', `${((o.jacketT ?? 288) - 273.15).toFixed(1)} °C`]);
      d.readouts.push(['Condensing', `${((o.condEff ?? 1) * 100).toFixed(0)} %`]);
      d.readouts.push(['Distillate', `${(o.distilled ?? 0).toFixed(1)} mL`]);
      d.readouts.push(['Rate', `${((o.distRate ?? 0) * 60).toFixed(1)} mL/min`]);
      if (o.plumbed && o.coolRev) d.notes.push('Water is entering at the upper nipple: the jacket only half fills. Feed it at the lower one, out at the top.');
      if (!o.plumbed) d.notes.push('No hoses: uses a built-in water supply. Hose the lower jacket nipple to a tap (and the upper one to a sink) for real cooling water.');
      const head = w.objects.some((p) => p.attach === o.id && EQUIP.get(p.type)?.kind === 'probe');
      if (!head) d.notes.push('Drop a thermometer at the inlet (the still head) to read the vapour temperature as the fractions change.');
    }
    if (def.kind === 'tap') d.readouts.push(['Flow', (o.level ?? 0) > 0 ? `${(((o.level ?? 0) * TAP_MAX * 60) / 1000).toFixed(2)} L/min` : 'off']);
    if (def.kind === 'cylinder' && o.gasSub) {
      d.readouts.push(['Gas', SUB.get(o.gasSub)!.name]);
      d.readouts.push(['Outlet', linkAt(w, o.id, 'out') ? 'tubing' : 'open nozzle']);
      d.readouts.push(['Pressure', o.bypass ? 'full cylinder, 150 atm (regulator bypassed)' : `${(o.reg ?? 2).toFixed(2)} atm (regulated)`]);
      if (o.bypass) d.notes.push('Regulator bypassed: the outlet is at full cylinder pressure. Glassware, tubing and anything rated below that can burst; throttle with the valve.');
    }
    if (def.kind === 'tubing' && o.tube) {
      const f = Math.abs(o.flow ?? 0) * 24465;
      const lq = Math.abs(o.liq ?? 0);
      const water = isWaterLine(w, o);
      d.readouts.push(['Carries', o.pinched ? 'nothing (clamped)' : water ? 'water' : (o.primed || lq > 0.01) ? 'liquid' : 'gas']);
      d.readouts.push(['Flow', o.pinched ? 'none' : lq > 0.01 ? `${lq.toFixed(lq < 10 ? 1 : 0)} mL/s liquid` : f < 0.05 ? 'none' : `${f.toFixed(f < 10 ? 1 : 0)} mL/s gas`]);
      if (o.primed && !water) d.notes.push('The tube is full of liquid: it siphons from the higher liquid surface to wherever its other end is lower, until air gets into the submerged end.');
      const nm = (e: 0 | 1) => {
        const l = o.tube![e].link;
        const q = l && w.objects.find((x) => x.id === l.id);
        return q ? `${objName(q)} (${l!.port})` : 'loose';
      };
      d.readouts.push(['End A', nm(0)]);
      d.readouts.push(['End B', nm(1)]);
    }
    if (def.kind === 'pump') d.readouts.push(['Motor', o.on ? 'running' : 'off']);
    if (def.kind === 'peristaltic') d.readouts.push(['Flow', o.on && (o.level ?? 0) > 0 ? `${((o.level ?? 0) * PERI_MAX_ML_S * 60).toFixed(0)} mL/min` : 'stopped']);
    if (def.kind === 'injector') {
      const t = tipTarget(w, o);
      d.readouts.push(['Holds', describeLoad(o)]);
      d.readouts.push(['Needle tip', tipText(t)]);
      d.notes.push(`Capacity ${INJ_CAP} mL. Draw takes liquid when the tip is under a liquid surface, otherwise gas from the headspace or the room.`);
      if (t.kind === 'dummy') d.notes.push(t.vein ? 'The tip is on an arm or hand: it can go into a muscle or a vein.' : 'The tip is on the body: it can go into a muscle. For a vein, move it to an arm or the back of a hand.');
    }
    if (def.kind === 'psu') {
      d.readouts.push(['Set', `${(o.volts ?? 0) >= 1000 ? ((o.volts ?? 0) / 1000).toFixed(2) + ' kV' : (o.volts ?? 0).toFixed(2) + ' V'}, limit ${(o.ilim ?? 0).toFixed(2)} A`], ['Output', o.on ? 'on' : 'off']);
      if (o.cir) d.readouts.push(['Load', o.cir.note]);
      if (o.raw) d.notes.push('Raw source: no current regulation, only a 2 Ω internal resistance and a 5 kA breaker. Anything with a low resistance will take enormous power.');
      else {
        let lim: { Vt: number; I: number } | null = null;
        if (o.cir?.limited && o.cir.kind !== 'cell') lim = { Vt: o.cir.V, I: o.cir.I };
        for (const q of w.objects) if (q.ec?.mode === 'supply' && q.ec.limited && nearestSupply(w, q) === o) lim = { Vt: q.ec.Vt, I: q.ec.I };
        if (lim) d.notes.push(`Current-limited: the supply is holding ${lim.I.toFixed(2)} A, so only ${lim.Vt < 1000 ? lim.Vt.toFixed(1) + ' V' : (lim.Vt / 1000).toFixed(2) + ' kV'} appears across the load although ${o.volts} V is set. Heat is current times voltage across the load: raise the current limit to deliver more power.`);
      }
      if ((o.volts ?? 0) > 50) d.notes.push('Above about 50 V a supply is dangerous to touch; at kilovolts air itself breaks down.');
    }
    if (def.kind === 'block') {
      const st = blockStats(o);
      const s = st.dom ? SUB.get(st.dom) : undefined;
      d.title = blockName(o);
      const fmtG = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : g >= 1 ? `${g.toFixed(2)} g` : `${(g * 1000).toFixed(1)} mg`);
      d.readouts.push(['Mass', fmtG(st.mass)], ['Temperature', `${(o.T - 273.15).toFixed(0)} °C`], ['Liquid', `${(st.liq * 100).toFixed(0)} %`]);
      if (s) {
        d.readouts.push(['Melts at', s.mp ? `${(s.mp - 273.15).toFixed(0)} °C` : 'does not melt'], ['Boils at', s.bp ? `${(s.bp - 273.15).toFixed(0)} °C` : 'n/a'], ['Density', `${(s.density ?? 0).toFixed(2)} g/mL`]);
        if (s.notes) d.notes.push(s.notes);
      }
      const parts = contentParts(o.contents, o.ind);
      const A = parts.reduce((a, p) => a + p.A, 0);
      if (A > 0) {
        d.readouts.push(['Activity', A >= 1e9 ? `${(A / 1e9).toFixed(2)} GBq` : A >= 1e6 ? `${(A / 1e6).toFixed(2)} MBq` : A >= 1e3 ? `${(A / 1e3).toFixed(2)} kBq` : `${A.toFixed(1)} Bq`]);
        const seen = new Set<string>();
        for (const p of parts) if (p.nuc && !seen.has(p.nuc.id) && p.A > A * 0.01) {
          seen.add(p.nuc.id);
          d.notes.push(`${p.nuc.name}: ${p.nuc.note}`);
        }
      }
      if ((o.decayW ?? 0) > 1e-4) d.readouts.push(['Decay heat', `${(o.decayW ?? 0) >= 1 ? (o.decayW ?? 0).toFixed(1) + ' W' : ((o.decayW ?? 0) * 1000).toFixed(2) + ' mW'}`]);
      if (o.contents && filmML(o.contents) > 0.02) {
        d.readouts.push(['Liquid on it', `${filmML(o.contents).toFixed(2)} mL`]);
        if (Number.isFinite(o.contents.h) && o.contents.h > 0) d.readouts.push(['pH of the film', (-Math.log10(o.contents.h)).toFixed(1)]);
        d.notes.push('A liquid poured on a block keeps only a film; the rest runs off. The film reacts with the solid, and gases escape into the air.');
      }
      if (o.burning) d.notes.push('Burning in air: the heat of oxidation keeps it going.');
    }
    if (def.kind === 'solid') {
      d.readouts.push(['Temperature', `${(o.T - 273.15).toFixed(0)} °C`], ['State', o.blown ? 'failed' : o.charred ? 'burnt through (conducts)' : 'intact']);
    }
    if (def.kind === 'lead') {
      if (o.wire && o.src) {
        const tp = leadTip(o);
        const vs = tp ? w.objects.find((q) => { const vd = containerDef(q.type); return vd && q.contents && pointInPoly(tp, vesselPoly(q, vd)); }) : undefined;
        const eff = vs ? electrodesOf(w, vs).find((e) => e.id === o.id) : undefined;
        if (eff) d.readouts.push(['Tip is', eff.solidSub ? `clipped to the ${SUB.get(eff.solidSub)?.name ?? eff.solidSub} in ${objName(vs!)}` : `a bare copper tip in ${objName(vs!)}`]);
      }
      d.readouts.push(['Clipped to', o.src ? `supply terminal ${o.src.pole === '+' ? '+' : '−'}` : 'nothing yet'], ['Free end', o.conn && o.src && o.conn[o.src.free] ? 'touching something' : 'in the air']);
    }
    if (def.kind === 'electrode') {
      const dm = electrodeMassChange(o);
      d.readouts.push(['Material', matOf(o).name], ['Terminal', o.pole === '-' ? '− cathode' : o.pole === '+' ? '+ anode' : 'not in a vessel'], ['Mass change', `${dm >= 0 ? '+' : ''}${(dm * 1000).toFixed(1)} mg`]);
      const dp = Object.keys(o.dep ?? {}).filter((k) => (o.dep![k] ?? 0) > 1e-9);
      if (dp.length) d.readouts.push(['Plated', dp.join(', ')]);
    }
    if (def.kind === 'analyzer') {
      const sm = sampleOf(w, o);
      if (!sm?.contents) d.readouts.push(['Sample', 'none: stand a vessel next to the instrument']);
      else {
        d.readouts.push(['Sample', objName(sm)]);
        if (def.analyzer === 'nmr') {
          const rows = nmr(sm.contents);
          if (!rows.length) d.readouts.push(['¹H NMR', 'no hydrogen-containing species in solution']);
          for (const r of rows) d.readouts.push([`${r.name} (${r.formula})`, `δ ${r.shift}; ${r.hydrogens} H; ${(r.share * 100).toFixed(1)}% of signal`]);
          d.notes.push('Integrals are proportional to moles times hydrogens: a mole fraction is the share divided by the hydrogen count. Solids and gases are not in the tube.');
        } else {
          const rows = massSpec(sm.contents);
          if (!rows.length) d.readouts.push(['Mass spectrum', 'no molecules in the gas or liquid phase']);
          for (const r of rows) d.readouts.push([`m/z ${r.mz}`, `${r.name} (${r.formula}) M⁺, ${(r.rel * 100).toFixed(1)}% of the molecules`]);
          d.notes.push('Molecular ion only; fragments are not modelled. Salts and bulk solids do not ionise.');
        }
      }
    }
    if (def.kind === 'geiger') {
      d.readouts.push(['Rate', `${((o.cps ?? 0) * 60).toFixed(0)} counts/min`], ['Total', `${o.counts ?? 0} counts`], ['Dose rate (γ)', `${(o.usv ?? 0).toFixed(2)} µSv/h`]);
      d.notes.push('Natural background is about 0.1 µSv/h and 10–30 counts/min.');
    }
    if (def.kind === 'source') {
      const nu = o.type === 'bagen' ? NUCLIDES.cs137 : o.nuclide ? NUCLIDES[o.nuclide] : undefined;
      if (nu) {
        const A = sourceActivity(o);
        d.readouts.push(['Nuclide', nu.name], ['Activity', A >= 1e6 ? `${(A / 1e6).toFixed(2)} MBq` : A >= 1e3 ? `${(A / 1e3).toFixed(2)} kBq` : `${A.toFixed(0)} Bq`], ['Half-life', nu.half > 3.15e7 ? `${(nu.half / 3.15576e7).toFixed(1)} years` : nu.half > 3600 ? `${(nu.half / 3600).toFixed(1)} h` : `${nu.half.toFixed(0)} s`]);
        d.notes.push(nu.note);
        void lambdaOf;
      }
    }
    if (def.kind === 'dummy') {
      d.readouts.push(['Radiation dose', `${(o.dose ?? 0).toFixed(2)} µSv (now ${(o.usv ?? 0).toFixed(2)} µSv/h)`]);
      const bd = bodyDetail(o);
      d.readouts.push(...bd.readouts);
      d.processes.push(...bd.effects);
      d.exposure = bd.exposure;
      d.notes.push(...bd.notes);
    }
    if (def.kind === 'syringe' || def.kind === 'balloon') {
      const n = storeMoles(o);
      d.readouts.push(['Gas', `${(storeVolume(o) * 1000).toFixed(1)} mL`]);
      if (n > 0) for (const k in o.store) {
        const frac = o.store![k] / n;
        if (frac >= 0.002) d.headspace.push({ name: SUB.get(k)?.name ?? k, pct: frac * 100, p: frac });
      }
      d.headspace.sort((a, b) => b.pct - a.pct);
      if (n > 0) d.notes.push(`Contains ${describeGas(o.store!)}.`);
    }
    return d;
  }
  const c = o.contents;
  const aq = solveAqueous(c, o.T);
  const Vh = headspaceL(o, def);
  const P = headPressure(c, o.T, Vh);
  const p = phOf(c);
  d.material = MATERIALS[def.material].name;
  d.contains = nameContents(c, aq);
  const ind = Object.keys(o.ind ?? {}).map((k) => ({ k, A: lambdaOf(NUCLIDES[k]) * (o.ind![k] ?? 0) * 6.022e23 })).filter((x) => x.A > 0.01);
  if ((o.phi ?? 0) > 0) d.readouts.push(['Neutron flux', `${(o.phi ?? 0).toFixed(1)} n/cm²/s (fast)`]);
  if (ind.length) {
    d.readouts.push(['Induced activity', ind.map((x) => `${NUCLIDES[x.k].name} ${x.A >= 1e3 ? (x.A / 1e3).toFixed(2) + ' kBq' : x.A.toFixed(1) + ' Bq'}`).join(', ')]);
    d.notes.push('Neutrons turned some atoms of the contents radioactive. They decay by their own half-lives; Empty clears them.');
  }
  if ((o.rad ?? 0) > 0 || (o.radRate ?? 0) > 0) {
    d.readouts.push(['Absorbed dose', `${(o.rad ?? 0) >= 1 ? (o.rad ?? 0).toFixed(2) : ((o.rad ?? 0) * 1000).toFixed(2) + ' m'}${(o.rad ?? 0) >= 1 ? ' Gy' : 'Gy'} (${((o.radRate ?? 0) * 1000).toFixed(3)} mGy/s)`]);
    d.notes.push('Radiation splits water into hydrogen and hydrogen peroxide, warms the liquid and darkens silver halides. Weak check sources do almost nothing: raise a source\'s activity in its inspector to see it.');
  }
  d.readouts.push(['Temperature', `${(o.T - 273.15).toFixed(1)} °C`]);
  if (def.heater) {
    const cooling = (o.pw ?? 0) < -1;
    d.readouts.push([def.heater.minT ? 'Shelf' : def.rota ? 'Water bath' : 'Oven heater', o.on ? `on, set ${((o.setpoint ?? 323.15) - 273.15).toFixed(0)} °C, ${cooling ? 'chilling' : 'heating'} ${Math.abs(o.pw ?? 0).toFixed(0)} W` : 'off']);
    if (def.heater.trap) {
      const ice = (c.solids.ice?.n ?? 0) * 18.015;
      d.readouts.push(['Chamber pressure', `${P.toFixed(3)} atm`]);
      d.readouts.push(['Ice in sample', `${ice.toFixed(2)} g${ice > 0.05 && P > 0.2 ? ' (pump it down: warming above 0 °C now would just melt it)' : ice > 0.05 ? ' (subliming: keep the shelf below 0 °C until it reaches 0)' : ''}`]);
    }
    if (def.rota) {
      const rc = Object.entries(o.recv ?? {}).filter(([, n]) => n > 1e-9).sort((a, b) => b[1] * (SUB.get(b[0])?.mm ?? 18) - a[1] * (SUB.get(a[0])?.mm ?? 18));
      d.readouts.push(['Chamber pressure', `${P.toFixed(3)} atm${P > 0.5 ? ' (connect a vacuum pump to the port)' : ''}`]);
      const g = rc.reduce((a, [k, n]) => a + n * (SUB.get(k)?.mm ?? 18.015), 0);
      d.readouts.push(['Receiver', rc.length ? `${g.toFixed(2)} g: ${rc.slice(0, 3).map(([k, n]) => `${SUB.get(k)?.name ?? k} ${(n * (SUB.get(k)?.mm ?? 18.015)).toFixed(2)} g`).join(', ')}` : 'empty']);
      d.notes.push('The flask turns while the bath warms it: no bumping. Evaporated solvent condenses into the receiver; the product stays behind.');
    }
    if (def.heater.trap) d.readouts.push(['Cold trap', `${((o.trap ?? 0) * 18.015).toFixed(2)} g of ice collected`]);
  }
  if (o.ec) {
    const e = o.ec;
    d.readouts.push(['Electrodes', e.mode === 'supply' ? `supply: ${e.Vt.toFixed(2)} V, ${e.I.toFixed(3)} A` : e.mode === 'cell' ? `cell: ${e.Emin.toFixed(2)} V open, ${(e.I * 1000).toFixed(1)} mA` : e.note]);
    if (e.mode !== 'idle') {
      d.readouts.push(['Cell resistance', `${e.R.toFixed(1)} Ω (solution ${(e.kappa * 1000).toFixed(1)} mS/cm)`], ['Needs at least', `${e.Emin.toFixed(2)} V`], ['Charge passed', `${e.Q.toFixed(1)} C`]);
      d.processes.push({ name: 'Anode (oxidation)', equation: e.anode, rate: `${(e.I / 96485 * 1000).toFixed(4)} mmol e⁻/s`, note: e.limited ? 'supply in current limit' : undefined });
      d.processes.push({ name: 'Cathode (reduction)', equation: e.cathode, rate: '' });
    }
  }
  d.readouts.push(['Pressure', `${P.toFixed(3)} atm`]);
  d.readouts.push(['pH', Number.isFinite(p) && liquidVolumeML(c) > 0.05 ? p.toFixed(2) : '—']);
  d.readouts.push(['Liquid', `${liquidVolumeML(c).toFixed(1)} mL`]);
  d.readouts.push(['Mass', fmtMass(totalMassG(c))]);
  if (def.filter) {
    d.readouts.push(['Filtering', (o.fil?.rate ?? 0) > 0.02 ? `${(o.fil!.rate).toFixed(2)} mL/s` : 'not dripping']);
    d.readouts.push(['Filtered', `${(o.fil?.passed ?? 0).toFixed(1)} mL`]);
    d.readouts.push(['Residue', `${(o.fil?.cake ?? 0).toFixed(2)} mL`]);
    if (def.filter.chrom) {
      const sg = (c.solids.silica_gel?.n ?? 0) * (SUB.get('silica_gel')?.mm ?? 60.08);
      d.readouts.push(['Silica gel', `${sg.toFixed(1)} g`], ['Eluent polarity', eluentPolarity(c).toFixed(2)]);
      for (const [k, z] of Object.entries(o.fil?.chr?.z ?? {})) d.readouts.push([`Band: ${SUB.get(k)?.name ?? k}`, `${z >= 1 ? 'eluting' : `${(z * 100).toFixed(0)}% down`} (polarity ${polarityOf(k).toFixed(2)})`]);
      if (sg < 0.3) d.notes.push('No silica gel in the column: it only filters. Add silica gel first.');
    }
    if (def.filter.paper) d.readouts.push(['Paper', o.torn ? 'destroyed' : `${gradeOf(o)}`]);
    if (o.fil?.note) d.notes.push(`Flow: ${o.fil.note}.`);
  } else d.readouts.push(['Seal', o.seal === 'open' ? (o.cracked ? 'open (cracked)' : 'open') : o.seal ?? 'open']);
  // Polar phase
  const rows: CompRow[] = [];
  const V = aq.V;
  const Wact = Math.max(0, c.W - (aq.hasWater ? aq.oh * aq.V : 0));
  if (Wact > 1e-7) rows.push({ name: 'Water', formula: 'H₂O', amount: `${((Wact * 18.015) / 0.997).toFixed(2)} mL` });
  for (const k in c.mol) {
    const s = SUB.get(k)!;
    rows.push({ name: s.name, formula: s.formula, amount: fmtMass(c.mol[k] * s.mm), conc: aq.hasWater ? fmtConc(c.mol[k] / V) : undefined });
  }
  if (aq.hasWater) {
    if (aq.h > 1e-5) rows.push({ name: 'hydrogen ion', formula: 'H⁺', amount: fmtMol(aq.h * V), conc: fmtConc(aq.h) });
    if (aq.oh > 1e-5) rows.push({ name: 'hydroxide', formula: 'OH⁻', amount: fmtMol(aq.oh * V), conc: fmtConc(aq.oh) });
    for (const k in c.ions) rows.push({ name: AQ.get(k)?.name ?? k, formula: k, amount: fmtMol(c.ions[k]), conc: fmtConc(c.ions[k] / V) });
    for (const s in c.sys) {
      const sy = SYS.get(s)!;
      const al = aq.alpha[s];
      if (!al) continue;
      sy.forms.forEach((f, k) => {
        const n = c.sys[s] * al[k];
        if (n / c.sys[s] < 0.02 && n / V < 1e-4) return;
        rows.push({ name: AQ.get(f)!.name, formula: f, amount: fmtMol(n), conc: fmtConc(n / V) });
      });
    }
    for (const k in c.cx) rows.push({ name: AQ.get(k)?.name ?? COMPLEX_BY_ID.get(k)?.id ?? k, formula: k, amount: fmtMol(c.cx[k]), conc: fmtConc(c.cx[k] / V) });
  }
  if (rows.length) d.phases.push({ title: `Solution · ${polarVolumeML(c).toFixed(1)} mL`, rows });
  const orgRows: CompRow[] = [];
  for (const k in c.org) {
    const s = SUB.get(k)!;
    orgRows.push({ name: s.name, formula: s.formula, amount: fmtMass(c.org[k] * s.mm) });
  }
  if (orgRows.length) d.phases.push({ title: `Organic layer · ${orgVolumeML(c).toFixed(1)} mL`, rows: orgRows });
  const solRows: CompRow[] = [];
  for (const k in c.solids) {
    const e = c.solids[k];
    const s = SUB.get(k)!;
    if ((e.n + e.nl) * s.mm < 1e-6) continue;
    solRows.push({ name: s.name + (e.nl > e.n ? ' (molten)' : e.nl > 0.01 * (e.n + e.nl) ? ` (partly molten, ${Math.round((100 * e.nl) / (e.n + e.nl))} %)` : ''), formula: s.formula, amount: fmtMass((e.n + e.nl) * s.mm) });
  }
  if (solRows.length) d.phases.push({ title: `Solids · ${solidVolumeML(c).toFixed(1)} mL`, rows: solRows });
  if (solRows.length >= 2 && c.mix !== undefined && liquidVolumeML(c) < 0.3) {
    d.readouts.push(['Powder mixing', `${Math.round(c.mix * 100)} %`]);
    if (c.mix < 0.5) d.notes.push('The powders lie in separate layers and only react where the layers touch. Shake the vessel, press Mix powders, or add a liquid to mix them. Molten metal wets everything it touches.');
  }
  const gtot = gasMoles(c);
  for (const k in c.gas) {
    const frac = c.gas[k] / gtot;
    if (frac < 0.002) continue;
    d.headspace.push({ name: SUB.get(k)?.name ?? k, pct: frac * 100, p: frac * P });
  }
  d.headspace.sort((a, b) => b.pct - a.pct);
  const act = w.activity[o.id];
  if (act) {
    for (const [rid, rate] of Object.entries(act.rates)) {
      const r = RULE_BY_ID.get(rid);
      if (!r || rate < 1e-9) continue;
      d.processes.push({
        name: r.name, equation: r.equation, rate: fmtRate(rate), note: r.explain,
        heat: `ΔH ${r.dH > 0 ? '+' : ''}${r.dH.toFixed(0)} kJ/mol`,
      });
    }
    if (act.boiling) d.processes.push({ name: 'Boiling', equation: 'liquid → vapour', rate: fmtRate(act.vapour) });
    else if (act.vapour > 1e-7) d.processes.push({ name: 'Evaporating', equation: 'liquid → vapour', rate: fmtRate(act.vapour) });
    if (act.bubbles > 1e-6 && !act.boiling) d.processes.push({ name: 'Gas bubbling out', equation: 'dissolved gas → bubbles', rate: fmtRate(act.bubbles) });
  }
  if (act) {
    for (const [sid, rate] of Object.entries(act.diss)) {
      const s = SUB.get(sid);
      const eq = DISS.find((e) => e.sub === sid);
      if (!s || !eq || Math.abs(rate) < 1e-8) continue;
      const verb =
        eq.from === 'g'
          ? rate > 0 ? 'Dissolving' : 'Coming out of solution'
          : eq.from === 'mol' ? (rate > 0 ? 'Ionising' : 'Re-forming') : rate > 0 ? 'Dissolving' : eq.K(o.T) < 1e-3 ? 'Precipitating' : 'Crystallising';
      d.processes.push({ name: `${verb}: ${s.name}`, equation: `${s.formula} ⇌ ions/solute`, rate: fmtRate(Math.abs(rate)), heat: `ΔH ${eq.dH > 0 ? '+' : ''}${eq.dH.toFixed(1)} kJ/mol` });
    }
  }
  const tiers = new Set<string>();
  for (const k of [...Object.keys(c.mol), ...Object.keys(c.org), ...Object.keys(c.solids)]) if (SUB.get(k)?.tier === 'B') tiers.add(SUB.get(k)!.name);
  if (tiers.size) d.notes.push(`Approximate data (tier B): ${[...tiers].slice(0, 4).join(', ')}${tiers.size > 4 ? '…' : ''}.`);
  return d;
}
