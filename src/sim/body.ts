import { SUB } from '../chem/registry';
import { solveAqueous } from './aqueous';
import { liquidVolumeML, solidVolumeML, totalMassG, type Contents } from './contents';
import { AIR_PER_CELL, cellIndex, oxygenFraction } from './gasgrid';
import { pointInPoly, toLocal, toWorld, type Pt } from './geometry';
import { event, type Particle, type World, type WObj } from './world';

// Exposure dummy: a lab-safety teaching manikin. It breathes the room-air grid at its face, takes splashes on its skin
// and eyes, and feels flames next to it. A small compartment model turns that into vital signs.
//
// This is deliberately COARSE and QUALITATIVE. Exposure is sorted into bands (below the workplace limit, above it,
// above the IDLH level, far above it) and each band drives an injury towards a fixed mild / serious / severe level.
// The numbers are illustrative, run on a compressed time scale, and must not be read as predictions for a real person.
// Nothing here models death or estimates lethal doses.

// ───────── Figure geometry (local mm, origin bottom centre, y down) ─────────

export const HEAD: Pt = [0, -448];
export const HEAD_R = 60;
export const EYES: Pt[] = [[-21, -456], [21, -456]];
export const EYE_R = 10;
/** Breathing zone: just in front of the nose and mouth. */
export const NOSE: Pt = [0, -425];
export const NECK: Pt[] = [[-24, -392], [24, -392], [24, -368], [-24, -368]];
export const TORSO: Pt[] = [[-138, -372], [138, -372], [150, -330], [116, 0], [-116, 0], [-150, -330]];
export const ARM_L: Pt[] = [[-150, -362], [-124, -340], [-150, -118], [-184, -124]];
export const ARM_R: Pt[] = ARM_L.map(([x, y]) => [-x, y] as Pt);
export const HANDS: Pt[] = [[-168, -98], [168, -98]];
export const HAND_R = 22;

export type Region = 'eyes' | 'face' | 'body' | 'hands';

export function regionAt(o: { x: number; y: number; angle: number }, x: number, y: number): Region | null {
  const p = toLocal([x, y], o.x, o.y, o.angle);
  for (const e of EYES) if (Math.hypot(p[0] - e[0], p[1] - e[1]) < EYE_R + 4) return 'eyes';
  if (Math.hypot(p[0] - HEAD[0], p[1] - HEAD[1]) < HEAD_R) return 'face';
  for (const h of HANDS) if (Math.hypot(p[0] - h[0], p[1] - h[1]) < HAND_R) return 'hands';
  if (pointInPoly(p, NECK) || pointInPoly(p, TORSO) || pointInPoly(p, ARM_L) || pointInPoly(p, ARM_R)) return 'body';
  return null;
}

// ───────── Substance profiles for inhalation ─────────

/**
 * upper: water-soluble irritant, stopped in the nose and throat. deep: poorly soluble, reaches the air sacs.
 * both: in between (chlorine). co: binds haemoglobin. co2: drives breathing, acidifies blood. toxic: generic systemic
 * poison. narcotic: solvent vapour (dizziness, drowsiness). inert: harmless itself, only displaces oxygen.
 */
type Route = 'upper' | 'deep' | 'both' | 'co' | 'co2' | 'toxic' | 'narcotic' | 'inert';
interface Profile {
  /** Workplace exposure limit (ppm, rounded OSHA PEL / NIOSH REL; ceiling where one applies). */
  limit: number;
  /** NIOSH IDLH, ppm (rounded): immediately dangerous to life or health. */
  idlh: number;
  route: Route;
}
const pr = (limit: number, idlh: number, route: Route): Profile => ({ limit, idlh, route });

// Rounded published occupational reference points. Particulate smokes are converted roughly from mg/m³.
const PROFILE: Record<string, Profile> = {
  Cl2: pr(1, 10, 'both'),
  hcl: pr(5, 50, 'upper'),
  NH3: pr(50, 300, 'upper'),
  SO2: pr(5, 100, 'upper'),
  NO2: pr(5, 20, 'deep'),
  N2O4: pr(5, 20, 'deep'),
  bromine: pr(0.1, 3, 'both'),
  I2: pr(0.1, 2, 'upper'),
  acetic: pr(10, 50, 'upper'),
  hno3: pr(2, 25, 'upper'),
  h2o2: pr(1, 75, 'upper'),
  CO: pr(50, 1200, 'co'),
  CO2: pr(5000, 40000, 'co2'),
  methanol: pr(200, 6000, 'toxic'),
  acetonitrile: pr(40, 500, 'toxic'),
  chloroform: pr(50, 500, 'toxic'),
  naphthalene: pr(10, 250, 'toxic'),
  dcm: pr(25, 2300, 'narcotic'),
  ethanol: pr(1000, 3300, 'narcotic'),
  acetone: pr(1000, 2500, 'narcotic'),
  isopropanol: pr(400, 2000, 'narcotic'),
  ether: pr(400, 1900, 'narcotic'),
  hexane: pr(500, 1100, 'narcotic'),
  heptane: pr(500, 750, 'narcotic'),
  cyclohexane: pr(300, 1300, 'narcotic'),
  toluene: pr(200, 500, 'narcotic'),
  ethyl_acetate: pr(400, 2000, 'narcotic'),
  N2O: pr(25, 10000, 'narcotic'),
  smoke_nh4cl: pr(5, 50, 'upper'),
  smoke_p4o10: pr(0.3, 3, 'upper'),
  smoke_mgo: pr(10, 400, 'upper'),
  soot: pr(7, 3500, 'upper'),
};
const INERT = new Set(['N2', 'Ar', 'He', 'ln2', 'H2', 'CH4']);

/** Name of a species in the air (boiled-off liquid nitrogen is just nitrogen gas). */
function gasName(id: string): string {
  if (id === 'ln2') return 'Nitrogen (boiled off liquid N₂)';
  if (id === 'N2') return 'Nitrogen';
  return SUB.get(id)?.name ?? id;
}

function profileOf(id: string): Profile | null {
  if (id === 'water') return null;
  const p = PROFILE[id];
  if (p) return p;
  if (INERT.has(id)) return pr(Infinity, Infinity, 'inert');
  const s = SUB.get(id);
  if (!s) return null;
  if (s.hazards.includes('toxic')) return pr(10, 100, 'toxic');
  if (s.hazards.includes('corrosive')) return pr(5, 50, 'upper');
  if (s.hazards.includes('irritant')) return pr(25, 250, 'upper');
  if (s.hazards.some((h) => h === 'flammable' || h === 'health' || h === 'harmful')) return pr(500, 2000, 'narcotic');
  return null;
}

/** 0 below the limit, 1 above it, 2 above IDLH, 3 far above IDLH (5×). */
function bandOf(ppm: number, p: Profile): number {
  return ppm < p.limit ? 0 : ppm < p.idlh ? 1 : ppm < 5 * p.idlh ? 2 : 3;
}
/** Oxygen bands: ≥ 19.5 % normal (the workplace oxygen-deficiency line), 16 %, 10 %. */
function o2Band(x: number): number {
  return x >= 0.195 ? 0 : x >= 0.16 ? 1 : x >= 0.1 ? 2 : 3;
}

// ───────── State ─────────

export interface Contam {
  /** Volume left on the skin or eyes, mL. */
  vol: number;
  /** Corrosiveness band 0..3 from pH and the hazard classes of what is in it. */
  corr: number;
  alkali: boolean;
  irrit: boolean;
  /** Mass fraction of toxic substances, and of organic solvents. */
  toxic: number;
  solvent: number;
  /** Nearly pure water: in a vein it bursts red blood cells. */
  hypotonic: boolean;
  /** Thermal bands (decay as the liquid cools or warms up), 0..3. */
  hot: number;
  cold: number;
  name: string;
}

export interface BodyState {
  hr: number;
  sys: number;
  dia: number;
  rr: number;
  spo2: number;
  temp: number; // °C
  ph: number;
  cohb: number;
  /** Injury / load levels, 0..1. */
  airway: number;
  lungDose: number;
  lungs: number;
  eyes: number;
  skin: number;
  burn: number;
  /** Blast injury from a detonation's pressure wave: ears first, then lungs and internal organs (0..1). */
  blast: number;
  cold: number;
  tox: number;
  cns: number;
  co2: number;
  heat: number;
  /** Smoothed breathing-zone air: O₂ fraction and other gases in ppm. */
  fio2: number;
  inhaled: Record<string, number>;
  contam: { eyes: Contam | null; skin: Contam | null };
  rinse: number;
  /** Injections: injuries at the injection site, from gas bubbles in the blood, and to the blood itself (0..1). */
  site: number;
  embol: number;
  blood: number;
  /** Exposure bands an injection is driving (decaying), and an intramuscular depot still being absorbed. */
  drive: InjBands;
  depot: InjBands;
  imAge: number;
  siteRoute: 'im' | 'iv' | '';
  bloodKind: 'acid' | 'alkali' | 'water' | 'oxidant' | '';
  siteKind: 'acid' | 'alkali' | 'oxidant' | 'metal' | 'solvent' | 'weak' | '';
  /** Delayed effects still on their way: [seconds left, effect, level]. */
  pending: { t: number; key: 'acid' | 'vision' | 'organ'; lvl: number }[];
  /** Systemic acidosis, vision damage and organ damage (0..1). */
  acid: number;
  vision: number;
  organ: number;
  /** Hyperkalaemia: too much potassium in the blood disturbs the heart's electrical conduction (0..1). */
  k: number;
  /** Decompensation: how far an untreated severe whole-body injury has pushed the circulation and breathing (0..1). */
  decomp: number;
  /** Cardiac arrest: criticality building up (0..1), arrested, seconds of CPR given. */
  crit: number;
  arrest: boolean;
  cprT: number;
  /** Where the last injection went, in the figure's local coordinates. */
  mark: Pt | null;
  /** The eyes are being irritated by gas rather than by a splash. */
  eyeGas: boolean;
  /** Lasting damage per injury (does not heal). */
  lasting: Record<string, number>;
  stages: Record<string, number>;
  causes: Record<string, string>;
}

export interface InjBands {
  tox: number;
  cns: number;
  site: number;
  blood: number;
  embol: number;
  acid: number;
  vision: number;
  organ: number;
  k: number;
}
const noBands = (): InjBands => ({ tox: 0, cns: 0, site: 0, blood: 0, embol: 0, acid: 0, vision: 0, organ: 0, k: 0 });

export function newBody(): BodyState {
  return {
    hr: 72, sys: 120, dia: 80, rr: 14, spo2: 98, temp: 37, ph: 7.4, cohb: 0.01,
    airway: 0, lungDose: 0, lungs: 0, eyes: 0, skin: 0, burn: 0, blast: 0, cold: 0, tox: 0, cns: 0, co2: 0, heat: 0,
    fio2: 0.21, inhaled: {}, contam: { eyes: null, skin: null }, rinse: 0, eyeGas: false, lasting: {},
    site: 0, embol: 0, blood: 0, drive: noBands(), depot: noBands(), imAge: 0, siteRoute: '', bloodKind: '', siteKind: '', pending: [], acid: 0, vision: 0, organ: 0, k: 0, decomp: 0, crit: 0, arrest: false, cprT: 0, mark: null, stages: {}, causes: {},
  };
}

export function isDummy(o: WObj): boolean {
  return o.type === 'dummy';
}

// ───────── Contact: drops and grains landing on the figure ─────────

/** Characterises what a drop would do on skin or in an eye. */
export function characterise(c: Contents, T: number): Contam {
  const vol = liquidVolumeML(c) + solidVolumeML(c);
  const total = Math.max(1e-9, totalMassG(c));
  // solve afresh: a portion just taken out of a vessel does not carry an up-to-date pH
  const aq = c.W > 1e-4 ? solveAqueous(c, Math.max(273, Math.min(373, T))) : null;
  const p = aq && aq.h > 0 ? -Math.log10(aq.h) : NaN;
  let corr = 0;
  let alkali = false;
  if (Number.isFinite(p)) {
    corr = p < 1 || p > 13 ? 3 : p < 2 || p > 12 ? 2 : p < 3.5 || p > 11 ? 1 : 0;
    alkali = p > 11;
  }
  let corrM = 0;
  let irrM = 0;
  let toxM = 0;
  let solvM = 0;
  let best = '';
  let bestM = 0;
  const scan = (id: string, n: number) => {
    const s = SUB.get(id);
    if (!s || n <= 0) return;
    const m = n * s.mm;
    if (s.hazards.includes('corrosive')) {
      corrM += m;
      if (s.classes.includes('base') || s.classes.includes('hydroxide')) alkali = true;
    }
    if (s.hazards.includes('irritant') || (s.classes.includes('solvent') && id !== 'water')) irrM += m;
    if (s.hazards.includes('toxic')) toxM += m;
    if (s.classes.includes('solvent') && id !== 'water') solvM += m;
    const weight = m * (s.hazards.length ? 3 : 1);
    if (weight > bestM) {
      bestM = weight;
      best = s.name.toLowerCase();
    }
  };
  for (const k in c.mol) scan(k, c.mol[k]);
  for (const k in c.org) scan(k, c.org[k]);
  for (const k in c.solids) scan(k, c.solids[k].n + c.solids[k].nl);
  const fc = corrM / total;
  corr = Math.max(corr, fc > 0.5 ? 3 : fc > 0.15 ? 2 : fc > 0.02 ? 1 : 0);
  if (!best) best = corr > 0 ? (alkali ? 'alkaline solution' : 'acidic solution') : c.W > 0 ? 'water' : 'liquid';
  else if (c.W > 1e-3 && fc < 0.5) best = `${best} solution`;
  const hot = T > 353 ? 3 : T > 333 ? 2 : T > 318 ? 1 : 0;
  const cold = T < 250 ? Math.min(3, 1 + (vol > 2 ? 1 : 0) + (vol > 10 ? 1 : 0)) : 0;
  let solutes = 0;
  for (const m of [c.ions, c.mol, c.sys]) for (const k in m) solutes += m[k];
  const hypotonic = corr === 0 && (c.W * 18.015) / total > 0.97 && solutes / Math.max(1e-6, vol / 1000) < 0.12;
  return { vol, corr, alkali, irrit: irrM / total > 0.05, toxic: toxM / total, solvent: solvM / total, hypotonic, hot, cold, name: best };
}

function mergeContam(a: Contam | null, b: Contam): Contam {
  if (!a) return { ...b };
  return {
    vol: a.vol + b.vol,
    corr: Math.max(a.corr, b.corr),
    alkali: a.alkali || b.alkali,
    irrit: a.irrit || b.irrit,
    toxic: (a.toxic * a.vol + b.toxic * b.vol) / Math.max(1e-9, a.vol + b.vol),
    solvent: (a.solvent * a.vol + b.solvent * b.vol) / Math.max(1e-9, a.vol + b.vol),
    hypotonic: a.hypotonic && b.hypotonic,
    hot: Math.max(a.hot, b.hot),
    cold: Math.max(a.cold, b.cold),
    name: b.corr >= a.corr && b.vol > 0.02 ? b.name : a.name,
  };
}

/**
 * Called for every drop or grain in flight. A splash (spatter, bumping, a burst vessel) hits the figure wherever it is;
 * a falling stream only when it lands on the figure from outside, so pouring between vessels held in front of the
 * dummy still works. Returns true if the particle was absorbed.
 */
export function dummyHit(w: World, dummies: WObj[], p: Particle, x0: number, y0: number): boolean {
  for (const o of dummies) {
    const r = regionAt(o, p.x, p.y);
    if (!r) continue;
    if (p.splash ? p.age < 0.02 : regionAt(o, x0, y0) !== null) continue;
    contact(w, o, r, p.contents!, p.T);
    return true;
  }
  return false;
}

export function contact(w: World, o: WObj, r: Region, c: Contents, T: number) {
  const b = (o.body ??= newBody());
  const ch = characterise(c, T);
  const [hx, hy] = toWorld([HEAD], o.x, o.y, o.angle)[0];
  if (r === 'eyes' && o.goggles) {
    if (ch.corr > 0 || ch.hot > 0 || ch.irrit) event(w, 'body-goggles', hx, hy, 'Goggles stopped a splash', `A splash of ${ch.name} hit the safety goggles instead of the eyes. Splash goggles (not just glasses) are worn whenever liquids can spray.`, false, o.id);
    return;
  }
  if ((r === 'body' || r === 'hands') && o.coat) {
    // a lab coat and gloves keep most of it off the skin
    ch.vol *= 0.1;
    if (ch.hot) ch.hot = Math.max(0, ch.hot - 1);
    if (ch.cold) ch.cold = Math.max(0, ch.cold - 1);
  }
  if (r === 'eyes') b.contam.eyes = mergeContam(b.contam.eyes, ch);
  else b.contam.skin = mergeContam(b.contam.skin, ch);
}

// ───────── Injection (stands for a needlestick or accidental injection) ─────────

// Which family a dissolved or liquid substance belongs to. Each family acts through its own mechanism.
type Agent = 'methanol' | 'ethanol' | 'alcohol' | 'solvent' | 'halo' | 'peroxide' | 'oxidant' | 'metal' | 'oxalate';
const AGENT_OF_MOL: Record<string, Agent> = {
  methanol: 'methanol', ethanol: 'ethanol', isopropanol: 'alcohol', acetone: 'solvent', ether: 'solvent', hexane: 'solvent',
  heptane: 'solvent', cyclohexane: 'solvent', toluene: 'solvent', ethyl_acetate: 'solvent', dcm: 'halo', chloroform: 'halo',
  h2o2: 'peroxide',
};
const METAL_IONS = new Set(['Pb2+', 'Ag+', 'Cu2+', 'Co2+', 'Ni2+', 'Ba2+', 'Zn2+', '[Cu(NH3)4]2+', '[Ag(NH3)2]+', '[CoCl4]2-', 'Sn2+']);

function agentsOf(c: Contents): Set<Agent> {
  const out = new Set<Agent>();
  for (const m of [c.mol, c.org]) for (const k in m) if (m[k] > 1e-7 && AGENT_OF_MOL[k]) out.add(AGENT_OF_MOL[k]);
  for (const k in c.solids) if ((c.solids[k].n + c.solids[k].nl) > 1e-7 && AGENT_OF_MOL[k]) out.add(AGENT_OF_MOL[k]);
  for (const k in c.ions) if (c.ions[k] > 1e-7) {
    if (METAL_IONS.has(k)) out.add('metal');
    if (k === 'MnO4-') out.add('oxidant');
  }
  for (const k in c.cx) if (c.cx[k] > 1e-7 && METAL_IONS.has(k)) out.add('metal');
  if ((c.sys.hocl ?? 0) > 1e-7) out.add('oxidant');
  if ((c.sys.oxal ?? 0) > 1e-7) out.add('oxalate');
  return out;
}

const AGENT_NAME: Record<Agent, string> = {
  methanol: 'methanol', ethanol: 'alcohol', alcohol: 'isopropanol', solvent: 'solvent', halo: 'chlorinated solvent',
  peroxide: 'hydrogen peroxide', oxidant: 'oxidising agent', metal: 'dissolved metal salt', oxalate: 'oxalic acid',
};

/**
 * Injects a syringe's content. Effects stay qualitative: the volume is sorted into three bands (a trace, a little, a
 * lot), and what happens depends on what the liquid IS: each family above acts through its own mechanism (necrosis,
 * delayed acidosis, vision loss, gas bubbles, haemolysis, organ damage, narcosis). Nothing here is a dose table.
 */
export function injectInto(w: World, o: WObj, route: 'im' | 'iv', c: Contents, gas: Record<string, number>, T: number, at: Pt) {
  const b = (o.body ??= newBody());
  const ch = characterise(c, T);
  b.mark = toLocal(at, o.x, o.y, o.angle);
  let gasN = 0;
  let toxGas = 0;
  for (const k in gas) {
    gasN += gas[k];
    if (SUB.get(k)?.hazards.includes('toxic') || SUB.get(k)?.hazards.includes('corrosive')) toxGas += gas[k];
  }
  const gasMl = gasN * 0.082057 * 295.15 * 1000;
  const liquid = ch.vol > 0.005;
  const vb = !liquid ? 0 : ch.vol < 0.6 ? 1 : ch.vol < 3 ? 2 : 3;
  // local damage follows how corrosive the liquid is (volume only nudges it); systemic effects follow volume
  const loc = ch.corr ? clamp(ch.corr + (ch.vol < 0.3 ? -1 : ch.vol >= 5 ? 1 : 0), 1, 3) : 0;
  const ag = agentsOf(c);
  const iv = route === 'iv';
  const d = b.drive;
  const lag = (key: 'acid' | 'vision' | 'organ', lvl: number, secs: number, name: string) => {
    if (lvl <= 0) return;
    b.pending.push({ t: secs + (iv ? 0 : 100), key, lvl: Math.min(3, iv ? lvl : Math.max(1, lvl - 1)) });
    b.causes[key === 'acid' ? 'acidosis' : key] = name;
  };
  // ── local damage at the injection site, by family ──
  let site = Math.max(loc, ch.irrit && liquid ? 1 : 0, Math.min(ch.hot, vb), ch.cold ? Math.min(2, vb) : 0);
  b.siteKind = ch.corr >= 2 ? (ch.alkali ? 'alkali' : 'acid') : ag.has('oxidant') ? 'oxidant' : ag.has('metal') ? 'metal' : ag.size ? 'solvent' : ch.corr ? 'weak' : '';
  if (ag.has('oxidant')) site = Math.max(site, Math.min(2, vb));
  if (ag.has('metal') || ag.has('peroxide')) site = Math.max(site, 1);
  if (ag.has('solvent') || ag.has('alcohol') || ag.has('halo')) site = Math.max(site, vb >= 2 ? 1 : 0);
  if (route === 'im' && gasMl > 1) site = Math.max(site, 1); // air under the skin
  d.site = Math.max(d.site, site);
  // ── systemic effects ──
  let tox = Math.max(ch.toxic > 0.05 ? vb : 0, toxGas / Math.max(1e-12, gasN) > 0.1 && gasMl > 0.5 ? 1 : 0);
  let cns = ch.solvent > 0.3 ? vb : 0;
  if (ag.has('ethanol') || ag.has('alcohol')) cns = Math.max(cns, vb);
  if (ag.has('solvent') || ag.has('halo')) cns = Math.max(cns, Math.min(3, vb));
  if (ag.has('methanol')) cns = Math.max(cns, 1);
  if (ag.has('methanol')) {
    lag('acid', vb, 90, 'The breakdown products of methanol');
    lag('vision', vb >= 2 ? 2 : 1, 130, 'The breakdown products of methanol');
  }
  if (ag.has('halo')) lag('organ', Math.max(1, vb - 1), 120, 'The chlorinated solvent');
  if (ag.has('metal')) lag('organ', Math.max(1, vb - 1), 110, 'The dissolved metal salt');
  if (ag.has('oxalate')) lag('organ', vb, 80, 'Oxalic acid');
  if (iv) {
    d.tox = Math.max(d.tox, tox);
    d.cns = Math.max(d.cns, cns);
    // the blood itself: corrosive liquids, oxidants (haemolysis), plain water; volume makes every one worse
    let blood = ch.corr ? loc : ch.hypotonic && ch.vol > 5 ? (ch.vol >= 8 ? 2 : 1) : 0;
    let kind: BodyState['bloodKind'] = ch.corr ? (ch.alkali ? 'alkali' : 'acid') : blood ? 'water' : '';
    if (ag.has('oxidant')) {
      blood = Math.max(blood, Math.min(3, vb + (ch.vol >= 3 ? 1 : 0)));
      kind = 'oxidant';
    }
    if (blood) {
      d.blood = Math.max(d.blood, blood);
      b.bloodKind = kind;
    }
    // a strong acid also loads the whole body with acid when a lot goes in
    if (kind === 'acid' && ch.corr >= 2) lag('acid', ch.vol >= 8 ? 3 : ch.vol >= 3 ? 2 : ch.vol >= 0.5 ? 1 : 0, 5, 'The injected strong acid');
    // concentrated potassium salts: the heart's conduction fails (hyperkalaemia). Dilute ones do nothing.
    const kconc = ((c.ions['K+'] ?? 0) / Math.max(1e-9, ch.vol)) * 1000;
    if (kconc >= 0.3 && liquid) {
      const kl = Math.min(3, (kconc >= 1 ? 2 : 1) + (ch.vol >= 3 ? 1 : 0) + (ch.vol >= 8 ? 1 : 0));
      d.k = Math.min(3, d.k + kl);
      b.causes.hyperk = 'The injected potassium salt';
    }
    // bubbles add up: each syringe of gas makes it worse; hydrogen peroxide releases oxygen gas in the blood
    let embol = gasMl < 1 ? 0 : gasMl < 5 ? 1 : 2;
    if (ag.has('peroxide')) embol = Math.max(embol, ch.vol >= 3 ? 2 : 1);
    d.embol = Math.min(3, d.embol + embol);
  } else {
    b.depot.tox = Math.max(b.depot.tox, tox);
    b.depot.cns = Math.max(b.depot.cns, cns);
    b.imAge = 0;
  }
  const family = ag.size ? AGENT_NAME[[...ag][0]] : ch.name;
  const what = liquid && gasMl > 0.05 ? `${family} and ${gasMl.toFixed(1)} mL of gas` : liquid ? family : 'gas';
  const label = `injected ${liquid ? (ag.size ? family : ch.name) : 'gas'}`;
  if (site) b.causes.site = `The ${label}`;
  if (tox) b.causes.toxic = label;
  if (cns) b.causes.narcotic = label;
  if (iv) b.causes.blood = `The ${label}`;
  b.siteRoute = route;
  const [hx, hy] = toWorld([HEAD], o.x, o.y, o.angle)[0];
  const harmless = !site && !tox && !cns && !b.pending.length && !(iv && (gasMl >= 1 || ch.corr || ag.size || (ch.hypotonic && ch.vol > 5)));
  const routeText = iv
    ? 'Into a vein, it reaches the heart within seconds and the whole body within about a minute.'
    : 'From a muscle it is absorbed over several minutes, so effects come on more slowly and last longer.';
  event(w, 'body-inject', hx, hy, iv ? 'Injected into a vein' : 'Injected into a muscle',
    `${(ch.vol + gasMl).toFixed(2)} mL of ${what} went ${iv ? 'intravenously' : 'intramuscularly'}. ${routeText}${b.pending.length ? ' Some effects of this substance only appear after a delay: the person can look well at first.' : ''} ${harmless ? 'Nothing in it is harmful in this model.' : ''} In a lab, an injection happens by accident (a needlestick): never recap needles, and put them straight into a sharps bin. First aid: let the wound bleed, wash with soap and running water, report it and get a medical assessment.`,
    true, o.id);
}

// ───────── Stepping ─────────

const LEVEL = [0, 0.3, 0.65, 1];
const TAU_UP = [1, 25, 15, 8];

/** Moves an injury towards the level its exposure band drives, or heals it (slowly, and hardly at all when severe). */
function approach(cur: number, band: number, dt: number, speed = 1, lasting = 0): number {
  const target = Math.max(LEVEL[Math.max(0, Math.min(3, band))], lasting);
  if (target > cur) return cur + (target - cur) * Math.min(1, (dt * speed) / TAU_UP[Math.max(1, Math.min(3, band))]);
  const heal = cur < 0.4 ? 0.012 : cur < 0.7 ? 0.005 : 0.0015;
  return Math.max(target, cur - heal * dt);
}

/**
 * Lasting damage left by an injury at its worst: a mild injury heals completely, a serious one leaves a lasting
 * residue, a severe one does not heal at all in this model (tissue destroyed, eye lost, lungs scarred).
 */
function lastingOf(cur: number): number {
  return cur < 0.4 ? 0 : cur < 0.7 ? 0.3 : cur * 0.92;
}
function injure(b: BodyState, key: string, cur: number, band: number, dt: number, speed = 1): number {
  const next = approach(cur, band, dt, speed, b.lasting[key] ?? 0);
  const l = lastingOf(next);
  if (l > (b.lasting[key] ?? 0)) b.lasting[key] = l;
  return next;
}
const relax = (x: number, target: number, dt: number, tau: number) => x + (target - x) * Math.min(1, dt / tau);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** SpO₂ reached with a given inspired O₂ fraction and healthy lungs (coarse). */
function spo2For(fio2: number): number {
  const pts: [number, number][] = [[0, 45], [0.06, 52], [0.08, 65], [0.1, 74], [0.12, 82], [0.16, 92], [0.195, 97], [0.21, 98], [0.4, 99.5], [1, 100]];
  for (let i = 1; i < pts.length; i++) {
    if (fio2 <= pts[i][0]) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      return y0 + ((fio2 - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return 100;
}

export interface Burner {
  x: number;
  top: number;
  L: number;
}

/** True SpO₂ (what the blood really carries, before the oximeter's CO blind spot). */
function spo2True(b: BodyState): number {
  return clamp(spo2For(b.fio2) - b.lungs * 28 - Math.max(0, b.airway - 0.7) * 20 - b.embol * 25 - (b.bloodKind === 'oxidant' ? b.blood * 12 : 0) - b.decomp * 20, 40, 100);
}

export function consciousness(b: BodyState): number {
  if (b.arrest) return 0;
  const s = spo2True(b);
  return clamp(1 - Math.max((86 - s) / 26, (b.cohb - 0.25) / 0.3, (b.cns - 0.45) / 0.5, (b.tox - 0.5) / 0.45, (b.co2 - 0.55) / 0.4, (b.embol - 0.5) / 0.4, (b.blood - 0.55) / 0.4, (b.acid - 0.7) / 0.3, 0), 0, 1);
}

export function stepBodies(w: World, dt: number, burners: Burner[]) {
  for (const o of w.objects) {
    if (!isDummy(o)) continue;
    if (o.resetBody) {
      o.body = newBody();
      o.resetBody = false;
    }
    const b = (o.body ??= newBody());
    if (o.rinse) {
      b.rinse = 15;
      o.rinse = false;
    }
    b.rinse = Math.max(0, b.rinse - dt);
    stepBody(w, o, b, dt, burners);
    if (o.aed) {
      o.aed = false;
      const [hx, hy] = toWorld([HEAD], o.x, o.y, o.angle)[0];
      if (b.arrest) {
        const reversible = spo2True(b) >= 65 && b.blood < 0.8 && b.acid < 0.8 && b.embol < 0.8 && b.tox < 0.8 && b.organ < 0.9;
        if (o.cpr && b.cprT >= 15 && reversible) {
          b.arrest = false;
          b.crit = 0.4;
          b.stages.arrest = 0;
          event(w, 'body-rosc', hx, hy, 'Heartbeat restored', 'CPR kept some oxygen reaching the brain, the cause was dealt with, and the shock let the heart restart. The dummy is critical and needs hospital care: the heart can stop again.', true, o.id);
        } else {
          event(w, 'body-aed', hx, hy, 'Shock did not restart the heart', o.cpr ? (reversible ? 'Keep doing CPR for a while first, then shock again.' : 'The heart will not restart while the cause remains: the blood is still short of oxygen or dangerously acid. Remove the cause (fresh air, oxygen) and keep up CPR.') : 'Start CPR first: without chest compressions the brain gets no oxygen and the heart will not restart.', false, o.id);
        }
      } else event(w, 'body-aed', hx, hy, 'No shock advised', 'The heart is beating: an AED only shocks a heart that has stopped quivering or beating. Never defibrillate a working heart.', false, o.id);
    }
    o.T = b.temp + 273.15;
  }
}

function stepBody(w: World, o: WObj, b: BodyState, dt: number, burners: Burner[]) {
  const g = w.grid;
  // ── Breathing zone: mean over a 3 × 3 block of cells in front of the face ──
  const [nx, ny] = toWorld([NOSE], o.x, o.y, o.angle)[0];
  const amb: Record<string, number> = {};
  let o2 = 0;
  let cells = 0;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    const k = cellIndex(g, nx + dx * g.cell, ny + dy * g.cell);
    if (k < 0) continue;
    cells++;
    o2 += oxygenFraction(g, k);
    for (const id in g.sp) {
      const v = g.sp[id][k];
      if (v > 0) amb[id] = (amb[id] ?? 0) + v;
    }
  }
  const n = Math.max(1, cells);
  o2 = cells ? o2 / n : 0.21;
  // An oxygen mask supplies mostly clean oxygen, but entrains some room air.
  const mask = !!o.oxygen;
  const fio2 = mask ? 0.3 * o2 + 0.7 : o2;
  const breath = Math.min(1, dt / 2);
  b.fio2 += (fio2 - b.fio2) * breath;
  for (const id in amb) amb[id] = ((amb[id] / n) / AIR_PER_CELL) * 1e6 * (mask ? 0.3 : 1);
  for (const id of new Set([...Object.keys(amb), ...Object.keys(b.inhaled)])) {
    const v = (b.inhaled[id] ?? 0) + ((amb[id] ?? 0) - (b.inhaled[id] ?? 0)) * breath;
    if (v < 0.01 && !(amb[id] > 0)) delete b.inhaled[id];
    else b.inhaled[id] = v;
  }
  // ── Sort the inhaled gases into bands by route ──
  const band: Record<Route, number> = { upper: 0, deep: 0, both: 0, co: 0, co2: 0, toxic: 0, narcotic: 0, inert: 0 };
  const cause: Partial<Record<Route, [string, number]>> = {};
  for (const id in b.inhaled) {
    const p = profileOf(id);
    if (!p || p.route === 'inert') continue;
    const bd = bandOf(b.inhaled[id], p);
    if (bd > band[p.route] || (bd > 0 && bd === band[p.route] && b.inhaled[id] / p.idlh > (cause[p.route]?.[1] ?? 0))) {
      band[p.route] = Math.max(bd, band[p.route]);
      cause[p.route] = [id, b.inhaled[id] / p.idlh];
    }
  }
  // ── Injections: a vein delivers at once; a muscle releases its depot over a minute or so ──
  const dr = b.drive;
  b.imAge += dt;
  const ramp = Math.min(1, b.imAge / 25);
  for (const k of ['tox', 'cns'] as const) {
    b.depot[k] *= Math.exp(-dt / 90);
    dr[k] = Math.max(dr[k] * Math.exp(-dt / 40), b.depot[k] * ramp);
  }
  for (const k of ['site', 'blood', 'embol'] as const) dr[k] *= Math.exp(-dt / 60);
  for (const k of ['acid', 'vision', 'organ'] as const) dr[k] *= Math.exp(-dt / 600);
  dr.k *= Math.exp(-dt / 150);
  for (const q of b.pending) q.t -= dt;
  for (const q of b.pending) if (q.t <= 0) dr[q.key] = Math.max(dr[q.key], q.lvl);
  b.pending = b.pending.filter((q) => q.t > 0);
  const injTox = Math.round(dr.tox);
  const injCns = Math.round(dr.cns);
  if (injTox > band.toxic) {
    band.toxic = injTox;
    cause.toxic = undefined;
  }
  if (injCns > band.narcotic) {
    band.narcotic = injCns;
    cause.narcotic = undefined;
  }
  const name = (r: Route) => (cause[r] ? gasName(cause[r]![0]) : '');
  const upper = Math.max(band.upper, band.both);
  const deep = Math.max(band.deep, band.both);
  if (upper) b.causes.airway = name(band.both >= band.upper ? 'both' : 'upper');
  if (deep) b.causes.lungs = name(band.both >= band.deep ? 'both' : 'deep');
  if (band.co) b.causes.co = name('co');
  if (band.toxic && cause.toxic) b.causes.toxic = name('toxic');
  if (band.narcotic && cause.narcotic) b.causes.narcotic = name('narcotic');
  const ob = o2Band(b.fio2);
  if (ob) {
    // whatever is displacing the air most
    let top = '';
    let topV = 0;
    for (const id in b.inhaled) if (b.inhaled[id] > topV) {
      topV = b.inhaled[id];
      top = id;
    }
    b.causes.oxygen = gasName(top);
  }

  // ── Heat from fire cells and burner flames touching the figure ──
  let fire = 0;
  let fireCells = 0;
  for (let ly = -500; ly <= 0; ly += g.cell) for (let lx = -180; lx <= 180; lx += g.cell) {
    const [x, y] = toWorld([[lx, ly]], o.x, o.y, o.angle)[0];
    if (!regionAt(o, x, y)) continue;
    fireCells++;
    const k = cellIndex(g, x, y);
    if (k >= 0 && g.fire[k] > 0.25) fire++;
  }
  let flame = false;
  for (const bn of burners) for (let s = 0; s <= bn.L; s += 10) if (regionAt(o, bn.x, bn.top - s)) flame = true;
  const fireFrac = fireCells ? fire / fireCells : 0;
  const fireBand = fireFrac > 0.15 ? 3 : fire > 0 || flame ? 2 : 0;
  if (fireBand) b.causes.burn = fire > 0 ? 'fire' : 'a burner flame';
  b.heat = relax(b.heat, fireFrac > 0 ? Math.min(1, 0.4 + fireFrac * 3) : 0, dt, fireFrac > 0 ? 12 : 40);

  // ── Contamination on skin and eyes ──
  const rinsing = b.rinse > 0;
  let skinBand = 0;
  let eyeBand = 0;
  let hotBand = fireBand;
  let coldBand = 0;
  let skinTox = 0;
  for (const r of ['skin', 'eyes'] as const) {
    const c = b.contam[r];
    if (!c) continue;
    const eye = r === 'eyes';
    // how much is there matters only coarsely: tiny droplets do no more than mild harm
    const amount = eye ? (c.vol < 0.01 ? 1 : c.vol < 0.1 ? 2 : 3) : c.vol < 0.05 ? 1 : c.vol < 0.5 ? 2 : 3;
    let chem = Math.min(c.corr, amount);
    if (eye && c.alkali && chem > 0) chem = Math.min(3, chem + 1);
    if (c.irrit) chem = Math.max(chem, 1);
    if (eye) eyeBand = Math.max(eyeBand, chem);
    else {
      skinBand = Math.max(skinBand, chem);
      if (c.toxic > 0.05 && c.vol > 0.05) skinTox = Math.max(skinTox, c.vol > 0.5 ? 2 : 1);
    }
    if (chem) b.causes[eye ? 'eyes' : 'skin'] = c.name;
    if (c.hot >= 1) {
      hotBand = Math.max(hotBand, Math.floor(c.hot));
      b.causes.burn = `hot ${c.name}`;
    }
    if (c.cold >= 1) {
      coldBand = Math.max(coldBand, Math.floor(c.cold));
      b.causes.cold = c.name;
    }
    // it evaporates, soaks in or drips off slowly; rinsing removes it in seconds
    c.vol *= Math.exp(-dt / (rinsing ? 0.8 : 120));
    c.hot *= Math.exp(-dt / (rinsing ? 0.5 : 6));
    c.cold *= Math.exp(-dt / (rinsing ? 1 : 10));
    if (c.vol < 0.003 && c.hot < 0.5 && c.cold < 0.5) b.contam[r] = null;
  }
  if (rinsing) hotBand = fireBand; // cool running water stops a scald from deepening
  // Irritant gas stings the eyes as well (goggles do not seal against gas).
  // Indirect-vent splash goggles cut it down but do not seal.
  const gasEye = upper ? Math.min(o.goggles ? 1 : 2, upper) : 0;
  b.eyeGas = gasEye > eyeBand;
  if (b.eyeGas) {
    eyeBand = gasEye;
    b.causes.eyes = b.causes.airway;
  }

  // ── Injuries and loads ──
  b.airway = injure(b, 'airway', b.airway, upper, dt);
  b.lungDose = injure(b, 'lungs', b.lungDose, deep, dt);
  // lung injury lags behind the dose: damage to the air sacs shows up later
  b.lungs = relax(b.lungs, b.lungDose, dt, 30);
  b.eyes = injure(b, 'eyes', b.eyes, eyeBand, dt, 1.6);
  b.skin = injure(b, 'skin', b.skin, skinBand, dt);
  b.burn = injure(b, 'burn', b.burn, hotBand, dt, 3);
  // blast injury does not come from an ongoing exposure: it only heals (slowly, leaving lasting damage when serious)
  b.blast = injure(b, 'blast', b.blast ?? 0, 0, dt, 1);
  // blast lung: the pressure wave tears the air sacs, which then fill with blood and fluid
  if (b.blast > 0.3) b.lungDose = Math.max(b.lungDose, Math.min(1, (b.blast - 0.3) * 1.4));
  b.cold = injure(b, 'cold', b.cold, coldBand, dt, 2);
  b.tox = approach(b.tox, Math.max(band.toxic, skinTox), dt, 0.6);
  b.cns = approach(b.cns, band.narcotic, dt);
  b.co2 = relax(b.co2, band.co2 / 3, dt, 10);
  b.site = injure(b, 'site', b.site, Math.round(dr.site), dt, 2);
  b.embol = approach(b.embol, Math.round(dr.embol), dt, 3); // bubbles are absorbed: no lasting damage
  b.blood = injure(b, 'blood', b.blood, Math.round(dr.blood), dt, 2);
  b.acid = injure(b, 'acid', b.acid, Math.round(dr.acid), dt, 1.5);
  b.vision = injure(b, 'vision', b.vision, Math.round(dr.vision), dt, 1.5);
  b.organ = injure(b, 'organ', b.organ, Math.round(dr.organ), dt, 1.2);
  b.k = approach(b.k, Math.round(dr.k), dt, 4);
  // severe hyperkalaemia stops the heart outright: conduction fails
  if (b.k >= 0.95 && !b.arrest) b.arrest = true;
  const coTarget = [0.01, 0.12, 0.3, 0.55][band.co];
  b.cohb = relax(b.cohb, coTarget, dt, coTarget > b.cohb ? 25 : mask ? 12 : 50);

  // ── Decompensation: a severe whole-body injury that is not resolved keeps getting worse ──
  const sev = Math.max(b.acid, b.organ, b.tox, b.embol, b.lungs, b.blast ?? 0);
  if (sev >= 0.85) b.decomp = Math.min(1, b.decomp + dt / (o.oxygen ? 240 : 120));
  else if (sev >= 0.55) b.decomp = Math.min(0.6, b.decomp + dt / 400);
  else if (sev < 0.3) b.decomp = Math.max(0, b.decomp - dt / 200);
  // ── Vital signs: targets from the state, approached gradually ──
  const sT = spo2True(b);
  const hyp = clamp((95 - sT) / 40, 0, 1);
  const coEff = clamp((b.cohb - 0.05) / 0.5, 0, 1);
  const pain = Math.max(b.skin, b.burn, b.cold * 0.7, b.eyes * 0.8, b.airway * 0.5, b.site * 0.8, (b.blast ?? 0) * 0.9);
  const burnSys = Math.max(0, Math.max(b.skin, b.burn) - 0.45) * 1.8;
  const hrT = 72 + 35 * pain + 60 * hyp + 55 * coEff + 25 * b.co2 + 40 * b.tox + 30 * b.heat + 40 * burnSys - 12 * b.cns + 45 * b.embol + 30 * b.blood + 25 * b.acid + 12 * b.organ - 70 * b.k + 25 * b.decomp;
  const sysT = 120 + 20 * pain + 15 * b.co2 + 10 * b.heat - 45 * burnSys - 45 * b.tox - 50 * Math.max(0, coEff - 0.5) - 60 * Math.max(0, hyp - 0.6) - 15 * Math.max(0, b.cns - 0.5) - 45 * b.embol - 30 * b.blood - 30 * b.acid - 20 * b.organ - 45 * b.k - 50 * b.decomp;
  const rrT = 14 + 8 * b.airway + 14 * b.lungs + 4 * hyp + 16 * b.co2 + 6 * b.tox + 4 * pain + 3 * b.heat - 8 * Math.max(0, b.cns - 0.3) + 10 * b.embol + 16 * b.acid;
  const tempT = 37 + 2.5 * b.heat - 1.2 * Math.max(0, b.cold - 0.6);
  const phT = 7.4 - 0.12 * b.co2 - 0.25 * Math.max(0, coEff - 0.15) - 0.28 * b.tox - 0.15 * hyp * hyp - 0.05 * burnSys + (b.bloodKind === 'alkali' ? 0.2 : b.bloodKind === 'acid' ? -0.15 : -0.1) * b.blood - 0.45 * b.acid - 0.1 * b.organ - 0.12 * b.decomp;
  // Cardiac arrest: any sustained critical state (profound hypoxia, collapsing blood pressure, severe acidosis)
  // ends in it. Nothing here depends on which substance caused the state.
  const critical = b.spo2 < 52 || b.ph < 7.05 || b.sys < 68;
  if (!b.arrest) {
    b.crit = clamp(b.crit + (critical ? dt / 25 : -dt / 40), 0, 1.2);
    if (b.crit >= 1) b.arrest = true;
  }
  const cpr = !!o.cpr && b.arrest;
  b.cprT = cpr ? b.cprT + dt : 0;
  if (b.arrest) {
    b.hr = clamp(relax(b.hr, 0, dt, 3), 0, 175);
    b.sys = clamp(relax(b.sys, cpr ? 55 : 0, dt, 3), 0, 200);
    b.dia = b.sys * 0.55;
    b.rr = clamp(relax(b.rr, 0, dt, 4), 0, 40);
    b.spo2 = clamp(relax(b.spo2, cpr ? Math.max(40, sT * 0.7) : 20, dt, 8), 20, 100);
    b.ph = clamp(b.ph - (cpr ? 0.0005 : 0.004) * dt, 6.8, 7.55);
  } else {
    b.hr = clamp(relax(b.hr, hrT, dt, 8), 40, 175);
    b.sys = clamp(relax(b.sys, sysT, dt, 12), 60, 200);
    b.dia = clamp(80 + 0.55 * (b.sys - 120), 35, 120);
    b.rr = clamp(relax(b.rr, rrT, dt, 6), 6, 40);
    b.spo2 = relax(b.spo2, sT, dt, 8);
  }
  b.temp = relax(b.temp, tempT, dt, 60);
  if (!b.arrest) b.ph = clamp(relax(b.ph, phT, dt, 20), 6.95, 7.55);

  // ── Explanations when an effect gets worse, and when it has cleared ──
  const [hx, hy] = toWorld([HEAD], o.x, o.y, o.angle)[0];
  const levels: Record<EffectKey, number> = {
    airway: stageOf(b.airway),
    lungs: stageOf(Math.max(b.lungs, b.lungDose)),
    eyes: stageOf(b.eyes),
    skin: stageOf(b.skin),
    burn: stageOf(b.burn),
    blast: stageOf(b.blast ?? 0),
    cold: stageOf(b.cold),
    co: b.cohb < 0.1 ? 0 : b.cohb < 0.2 ? 1 : b.cohb < 0.4 ? 2 : 3,
    oxygen: o2Band(b.fio2),
    co2: b.co2 < 0.2 ? 0 : b.co2 < 0.5 ? 1 : b.co2 < 0.8 ? 2 : 3,
    toxic: stageOf(b.tox),
    narcotic: stageOf(b.cns),
    site: stageOf(b.site),
    embolism: stageOf(b.embol),
    blood: stageOf(b.blood),
    hyperk: stageOf(b.k),
    decomp: stageOf(b.decomp),
    acidosis: stageOf(b.acid),
    vision: stageOf(b.vision),
    organ: stageOf(b.organ),
    arrest: b.arrest ? 3 : 0,
  };
  for (const k of Object.keys(levels) as EffectKey[]) {
    const s = levels[k];
    const was = b.stages[k] ?? 0;
    if (s > was) {
      b.stages[k] = s;
      const m = message(k, s, b);
      event(w, `body-${k}`, hx, hy, m.title, `${m.text} First aid: ${m.aid}`, s >= 2, o.id);
    } else if (s === 0 && was > 0) {
      b.stages[k] = 0;
      if (was >= 2 && k !== 'arrest') event(w, `body-${k}-ok`, hx, hy, `Recovering: ${EFFECT_NAME[k].toLowerCase()}`, RECOVER, false, o.id);
    }
  }
}

const RECOVER = 'The exposure has ended and the dummy is recovering. In this model time runs much faster than in a real body: real injuries of this kind take hours to weeks to heal, and lung injuries can get worse hours after the exposure, so anyone exposed like this should be seen by a doctor.';

function stageOf(x: number): number {
  return x < 0.12 ? 0 : x < 0.4 ? 1 : x < 0.7 ? 2 : 3;
}

type EffectKey = 'airway' | 'lungs' | 'eyes' | 'skin' | 'burn' | 'blast' | 'cold' | 'co' | 'oxygen' | 'co2' | 'toxic' | 'narcotic' | 'site' | 'embolism' | 'blood' | 'hyperk' | 'decomp' | 'acidosis' | 'vision' | 'organ' | 'arrest';
export const EFFECT_NAME: Record<EffectKey, string> = {
  airway: 'Airway irritation', lungs: 'Lung injury', eyes: 'Eye injury', skin: 'Chemical skin injury', burn: 'Burn',
  cold: 'Cold burn', co: 'Carbon monoxide', oxygen: 'Low oxygen', co2: 'Carbon dioxide', toxic: 'Poisoning (generic)',
  narcotic: 'Solvent vapour',
  site: 'Injection site',
  embolism: 'Air embolism',
  blood: 'Blood injury',
  hyperk: 'Hyperkalaemia',
  decomp: 'Circulatory decline',
  acidosis: 'Metabolic acidosis',
  vision: 'Vision damage',
  organ: 'Organ damage',
  arrest: 'Cardiac arrest',
  blast: 'Blast injury',
};
export const STAGE_NAME = ['none', 'mild', 'serious', 'severe'];

const EMERGENCY = 'In a real person this is a medical emergency: call emergency services.';

function message(k: EffectKey, s: number, b: BodyState): { title: string; text: string; aid: string } {
  const c = b.causes[k] ?? 'it';
  const pct = (x: number) => `${(x * 100).toFixed(0)} %`;
  switch (k) {
    case 'airway':
      return [
        { title: 'Irritated airways', text: `${c} is stinging the nose, throat and eyes: coughing, watering eyes, faster breathing. Gases that dissolve easily in water (hydrogen chloride, ammonia, sulfur dioxide) attack the moist lining first, so they give an early warning.`, aid: 'leave the area into fresh air and rest. Work with such gases in the fume hood.' },
        { title: 'Airway injury', text: `${c} in the breathing zone is above the level rated immediately dangerous (IDLH). The lining of the throat and windpipe is being burned and is swelling.`, aid: 'get to fresh air at once (a rescuer must not walk into the cloud without breathing apparatus), keep the person sitting up, call emergency services.' },
        { title: 'Severe airway injury', text: `${c} far above the IDLH level: the airway is badly burned and can swell shut. ${EMERGENCY}`, aid: 'fresh air, emergency services, oxygen if trained, be ready to start CPR.' },
      ][s - 1];
    case 'lungs':
      return [
        { title: 'Gas reaching the lungs', text: `${c} does not dissolve easily, so the nose and throat do not stop it: it reaches the air sacs deep in the lungs. It may hardly hurt now, but the damage can show up hours later as breathlessness from fluid on the lungs.`, aid: 'fresh air, rest, and medical observation even if the person feels fine.' },
        { title: 'Lung injury developing', text: `${c} is damaging the air sacs. They start to leak fluid, so oxygen passes into the blood less well and SpO₂ falls, often some time after the exposure.`, aid: 'rest sitting up, oxygen if trained, call emergency services.' },
        { title: 'Severe lung injury', text: `The lungs are filling with fluid and the blood is short of oxygen. ${EMERGENCY}`, aid: 'oxygen if trained, keep the person still and sitting up, emergency services.' },
      ][s - 1];
    case 'eyes': {
      if (b.eyeGas) {
        return [
          { title: 'Stinging eyes', text: `${c} in the air dissolves in the moisture of the eyes: stinging, watering, redness.`, aid: 'fresh air; rinse the eyes with water if they keep stinging. Splash goggles do not seal against gas: handle it in the fume hood.' },
          { title: 'Eye irritation from gas', text: `${c} in the air is irritating the eyes strongly and can damage their surface.`, aid: 'fresh air, then rinse the eyes at an eyewash and get medical help. Splash goggles do not seal against gas.' },
          { title: 'Eye injury from gas', text: `${c} in the air is damaging the eyes. ${EMERGENCY}`, aid: 'fresh air, rinse at an eyewash, emergency services.' },
        ][s - 1];
      }
      const alk = b.contam.eyes?.alkali ? ' Alkalis are worse than acids in the eye: they keep soaking deeper into the tissue.' : '';
      return [
        { title: 'Eye irritation', text: `${c} is in or near the eyes: stinging, watering, redness.`, aid: 'rinse the eyes with clean water at an eyewash (Rinse button). Splash goggles prevent this.' },
        { title: 'Chemical eye injury', text: `${c} is damaging the surface of the eye.${alk}`, aid: 'rinse at an eyewash for at least 15 minutes, holding the eyelids open, remove contact lenses, then get medical help. Splash goggles prevent this.' },
        { title: 'Severe eye injury', text: `${c} is causing a deep chemical burn of the eye that can cost the sight.${alk} ${EMERGENCY}`, aid: 'keep rinsing for at least 15 minutes and on the way to hospital.' },
      ][s - 1];
    }
    case 'skin':
      return [
        { title: 'Skin irritation', text: `${c} on the skin: redness and itching. Solvents also strip the skin's natural oils.`, aid: 'wash it off with plenty of water.' },
        { title: 'Chemical burn', text: `${c} is burning the skin. Corrosives keep working for as long as they stay on.`, aid: 'take off contaminated clothing and rinse with lots of running water for at least 15 minutes (safety shower for large areas). Do not try to neutralise an acid with an alkali or the reverse: the reaction releases more heat.' },
        { title: 'Severe chemical burn', text: `${c} has caused a deep burn over a large area. ${EMERGENCY}`, aid: 'keep rinsing under the safety shower until help arrives.' },
      ][s - 1];
    case 'burn': {
      const fire = (b.causes.burn ?? '').includes('fire') || (b.causes.burn ?? '').includes('flame');
      const clothes = fire ? ' If clothing catches fire: stop, drop and roll, or use a fire blanket or the safety shower.' : '';
      return [
        { title: 'Minor burn', text: `Contact with ${b.causes.burn ?? 'heat'}: a red, painful first-degree burn.`, aid: `cool under cool running water for 20 minutes.${clothes}` },
        { title: 'Burn', text: `${b.causes.burn ?? 'Heat'} has caused a blistering burn.`, aid: `cool with cool (not ice-cold) running water for 20 minutes, take off rings and watches, cover loosely with cling film. No ice, no creams.${clothes}` },
        { title: 'Severe burn', text: `A deep burn from ${b.causes.burn ?? 'heat'}. Large burns let fluid leak out of the blood: blood pressure falls and the heart races. ${EMERGENCY}`, aid: `cool with running water, cover loosely, keep the person warm otherwise.${clothes}` },
      ][s - 1];
    }
    case 'blast': {
      const c2 = b.causes.blast ?? 'A blast wave';
      return [
        { title: 'Ears hit by the blast', text: `${c2}. The sudden jump in air pressure hit the ears first: ringing, muffled hearing, possibly a torn eardrum. Air-filled organs are the most vulnerable to a pressure wave.`, aid: 'move away from the scene, do not put anything in the ears, get the hearing checked.' },
        { title: 'Blast lung', text: `${c2}. The pressure wave tore the delicate air sacs of the lungs, which start filling with blood and fluid: breathing gets harder and the oxygen level drops, sometimes hours later. ${EMERGENCY}`, aid: 'keep the person still and sitting up if breathing is hard, give oxygen, watch the breathing closely.' },
        { title: 'Severe blast injury', text: `${c2}. Lungs, gut and other air-containing organs are badly damaged, and fragments of the vessel act like shrapnel. ${EMERGENCY}`, aid: 'call emergency services, give oxygen, stop any bleeding, be ready for CPR.' },
      ][s - 1];
    }
    case 'cold':
      return [
        { title: 'Cold contact', text: `${c} touched the skin. Small drops of liquid nitrogen skitter off on a cushion of their own vapour (the Leidenfrost effect), but anything that stays in contact freezes the skin.`, aid: 'move away from the cold source; warm the area gently.' },
        { title: 'Cold burn (frostbite)', text: `${c} has frozen the skin.`, aid: 'warm gently in lukewarm (not hot) water, do not rub, get medical help. Liquid nitrogen trapped inside gloves or shoes is especially dangerous: use loose cryogenic gloves.' },
        { title: 'Severe cold burn', text: `${c} has frozen a large area deeply. ${EMERGENCY}`, aid: 'warm gently, do not rub, keep the rest of the body warm.' },
      ][s - 1];
    case 'co':
      return [
        { title: 'Carbon monoxide uptake', text: `${c} binds to haemoglobin about 200 times more strongly than oxygen, forming carboxyhaemoglobin (COHb ${pct(b.cohb)}): headache, nausea. A pulse oximeter still reads normal, because it cannot tell COHb from blood carrying oxygen.`, aid: 'fresh air. CO has no smell: rely on a CO alarm.' },
        { title: 'Carbon monoxide poisoning', text: `COHb ${pct(b.cohb)}: confusion and a racing heart. The blood carries far less oxygen even though SpO₂ looks fine.`, aid: 'fresh air, call emergency services, high-flow oxygen if trained (it clears CO several times faster).' },
        { title: 'Severe CO poisoning', text: `COHb ${pct(b.cohb)}: the brain and heart are short of oxygen, consciousness fades and acid builds up in the blood. ${EMERGENCY}`, aid: 'fresh air, oxygen, emergency services, be ready to start CPR.' },
      ][s - 1];
    case 'oxygen':
      return [
        { title: 'Oxygen-deficient air', text: `The air at the face holds only ${(b.fio2 * 100).toFixed(1)} % oxygen (normal 20.9 %; below 19.5 % counts as oxygen-deficient). ${b.causes.oxygen ?? 'Another gas'} has pushed the air aside. There is no warning: low oxygen does not make you feel short of breath, because breathing is driven by carbon dioxide, not by a lack of oxygen.`, aid: 'ventilate and move to fresh air. Use an oxygen alarm where gases or liquid nitrogen are stored.' },
        { title: 'Asphyxiation', text: `${(b.fio2 * 100).toFixed(1)} % oxygen: judgement and coordination fail before the person notices anything, and SpO₂ is falling. Would-be rescuers have died following a collapsed colleague into a nitrogen-filled room.`, aid: 'do not go in without breathing apparatus; ventilate; call emergency services.' },
        { title: 'Severe asphyxiation', text: `${(b.fio2 * 100).toFixed(1)} % oxygen: collapse within moments. ${EMERGENCY}`, aid: 'rescue only with breathing apparatus, then oxygen and CPR if needed.' },
      ][s - 1];
    case 'co2':
      return [
        { title: 'Carbon dioxide build-up', text: 'Breathing faster and deeper, headache: unlike nitrogen, CO₂ itself drives breathing. Dry ice or a CO₂ cylinder in a closed room does this.', aid: 'fresh air.' },
        { title: 'Carbon dioxide poisoning', text: 'CO₂ is above the immediately dangerous level: the blood turns acidic (respiratory acidosis), confusion and a racing heart follow.', aid: 'fresh air, call emergency services.' },
        { title: 'Severe CO₂ poisoning', text: `CO₂ far above the dangerous level: consciousness fades. ${EMERGENCY}`, aid: 'rescue only with breathing apparatus, oxygen, CPR if needed.' },
      ][s - 1];
    case 'toxic':
      return [
        { title: 'Toxic exposure', text: `${c} is being absorbed. In this model all toxic substances act through one generic "systemic poison" path; real effects depend on the substance, so read its safety data sheet (SDS).`, aid: 'fresh air or wash it off, and tell a doctor or poison centre the name of the substance.' },
        { title: 'Poisoning', text: `${c}: the body's cells are struggling. Acid builds up in the blood and blood pressure falls.`, aid: 'call emergency services and have the SDS ready. Do not make the person vomit.' },
        { title: 'Severe poisoning', text: `${c}: consciousness and circulation are failing. ${EMERGENCY}`, aid: 'emergency services, recovery position if unconscious and breathing, CPR if not.' },
      ][s - 1];
    case 'narcotic': {
      const vap = c.includes('injected') ? '' : ' vapour';
      return [
        { title: 'Solvent intoxication (mild)', text: `${c}${vap}: dizziness and headache, a bit like being drunk.${vap ? ' Solvent vapour is also a fire hazard.' : ''}`, aid: 'fresh air; handle volatile solvents in the fume hood.' },
        { title: 'Solvent intoxication', text: `${c}${vap}: drowsiness, poor coordination, slowed reactions.`, aid: 'fresh air, keep away from flames, get medical help.' },
        { title: 'Severe solvent intoxication', text: `${c}${vap}: breathing slows and consciousness fades. ${EMERGENCY}`, aid: 'fresh air, recovery position, emergency services.' },
      ][s - 1];
    }
    case 'site': {
      const vein = b.siteRoute === 'iv';
      const where = vein ? 'the vein and the tissue around it' : 'the muscle around the needle track';
      const how = { acid: 'Strong acids denature protein and form a hard crust (coagulative necrosis) that limits how deep they go.', alkali: 'Strong alkalis dissolve fat and protein (liquefactive necrosis) and keep burrowing deeper: usually worse than an acid of the same strength.', oxidant: 'Oxidising agents burn tissue and destroy the small vessels that feed it.', metal: 'Dissolved metal salts precipitate proteins and stain or poison the tissue they reach.', solvent: 'Solvents dissolve cell membranes and the fat in the tissue.', weak: 'A weak acid is buffered by the tissue and does far less harm than a strong one, but it is still not meant to be in a vein or muscle.', '': '' }[b.siteKind];
      const aid = 'treat it as a needlestick injury: let the wound bleed freely, wash it with soap and running water (do not scrub or suck it), report it, and get a medical assessment with the name of the substance.';
      return [
        { title: vein ? 'Irritated vein' : 'Sore injection site', text: `${c} irritates ${where}: pain, redness and swelling${vein ? ' along the vein (phlebitis)' : ''}. ${how}`, aid },
        { title: vein ? 'Vein damage' : 'Tissue damage at the injection site', text: `${c} is destroying ${where} (chemical necrosis). ${how}`, aid },
        { title: 'Severe tissue destruction', text: `${c} has caused deep tissue destruction where it was injected. ${how} ${EMERGENCY}`, aid },
      ][s - 1];
    }
    case 'embolism':
      return [
        { title: 'Air in the vein', text: 'Gas injected into a vein travels as bubbles to the right side of the heart and on into the lungs, which filter them out; small bubbles are absorbed. Brief breathlessness or chest discomfort.', aid: 'keep the person lying down and watch them; get medical advice.' },
        { title: 'Air embolism', text: 'Bubbles are blocking blood flow through the lungs: SpO\u2082 falls, the heart races and blood pressure drops.', aid: 'lay the person on their left side, give high-flow oxygen if trained (it helps the bubbles shrink), call emergency services.' },
        { title: 'Severe air embolism', text: `So much gas has entered the circulation that it is blocking the heart\u2019s outflow. ${EMERGENCY}`, aid: 'left side, oxygen, emergency services, CPR if needed.' },
      ][s - 1];
    case 'decomp':
      return [
        { title: 'Condition worsening', text: 'A severe whole-body injury is not resolving, and the body is running out of reserves: breathing is tiring, the pulse is climbing and blood pressure is starting to slip.', aid: 'this is the moment to act: emergency services, oxygen, remove the cause. Hospital treatment is what turns this around.' },
        { title: 'Shock', text: 'The circulation is failing: low blood pressure, a racing weak pulse, falling oxygen and increasingly acid blood. Without treatment this ends in cardiac arrest.', aid: 'emergency services, oxygen, lie the person down, get ready for CPR and an AED.' },
        { title: 'Collapse', text: `The circulation and breathing are collapsing. ${EMERGENCY}`, aid: 'CPR and an AED as soon as the heart stops; emergency services.' },
      ][s - 1];
    case 'hyperk':
      return [
        { title: 'Raised blood potassium', text: `${c}: potassium normally sits inside the cells, and the heart's electrical rhythm depends on a narrow range outside them. Muscle weakness, a slowing pulse and tall peaked T-waves on the ECG.`, aid: 'call emergency services at once and tell them it was a potassium salt: calcium, insulin with glucose and dialysis are given in hospital.' },
        { title: 'Dangerous hyperkalaemia', text: `${c}: the ECG widens, the pulse becomes very slow and irregular and blood pressure falls as the heart's conduction fails.`, aid: 'emergency services; be ready for CPR and an AED.' },
        { title: 'Severe hyperkalaemia', text: `${c}: the heart's electrical system fails. ${EMERGENCY}`, aid: 'CPR, AED, emergency services.' },
      ][s - 1];
    case 'acidosis':
      return [
        { title: 'Acid\u2013base disturbance', text: `${c} is turned by the liver into acidic by-products (this takes a while, so the person looks well at first). The blood turns acidic and breathing gets deep and fast to blow the acid off as CO\u2082.`, aid: 'call emergency services at once even if the person feels fine, and tell them exactly what it was: specific treatments exist but only a hospital can give them.' },
        { title: 'Metabolic acidosis', text: `${c}: the blood pH is falling, breathing is deep and fast, the heart races and blood pressure drops.`, aid: 'emergency services; hospital treatment (antidotes, dialysis) is needed.' },
        { title: 'Severe metabolic acidosis', text: `${c}: the blood is dangerously acidic, circulation is failing. ${EMERGENCY}`, aid: 'emergency services; CPR if the heart stops.' },
      ][s - 1];
    case 'vision':
      return [
        { title: 'Blurred vision', text: `${c} are poisoning the optic nerve and the retina: blurred vision, "snowfield" spots. Eyes damaged this way heal poorly.`, aid: 'urgent hospital treatment, even if the person feels fine otherwise.' },
        { title: 'Vision loss', text: `${c} have damaged the optic nerve: much of the sight is lost and may not return.`, aid: 'emergency services, hospital treatment at once.' },
        { title: 'Blindness', text: `${c} have destroyed the optic nerves. ${EMERGENCY}`, aid: 'emergency services.' },
      ][s - 1];
    case 'organ':
      return [
        { title: 'Organ strain', text: `${c} is collecting in the kidneys and liver, which filter the blood. Effects appear after a delay and tend to build up silently.`, aid: 'medical assessment and blood tests, tell the doctor what it was.' },
        { title: 'Kidney and liver damage', text: `${c} is damaging the kidneys and liver: waste builds up in the blood, blood pressure and heart rate drift.`, aid: 'emergency services; hospital care (fluids, dialysis, specific treatment).' },
        { title: 'Organ failure', text: `${c} has caused kidney and liver failure. ${EMERGENCY}`, aid: 'emergency services; intensive care.' },
      ][s - 1];
    case 'arrest':
      return [
        { title: '', text: '', aid: '' },
        { title: '', text: '', aid: '' },
        { title: 'Cardiac arrest', text: 'The heart has stopped pumping: no pulse, no blood pressure, no breathing, the dummy is unresponsive and the brain begins to die within minutes. It ended a long chain of failing vital signs here (too little oxygen, very acid blood or collapsing circulation), which were not corrected in time. Oxygen supply and circulation to the brain are what matter now.', aid: 'call emergency services, start CPR immediately (hard, fast chest compressions, 100\u2013120 a minute, with rescue breaths if trained), use an AED as soon as one arrives, and remove or treat the cause. CPR alone rarely restarts the heart: it buys time.' },
      ][s - 1];
    case 'blood': {
      const what = b.bloodKind === 'water'
        ? 'Plain water in a vein makes red blood cells swell and burst (haemolysis): there are no salts to balance it.'
        : b.bloodKind === 'oxidant'
          ? `${c} oxidises haemoglobin into a form that cannot carry oxygen (methaemoglobin) and bursts red blood cells (haemolysis): SpO\u2082 falls although the lungs are fine.`
        : `${c} in the bloodstream ${b.bloodKind === 'alkali' ? 'makes the blood alkaline' : 'acidifies the blood'} and damages red blood cells and the lining of the vessels.`;
      const aid = 'call emergency services and tell them exactly what was injected and how much.';
      return [
        { title: 'Blood disturbed', text: what, aid },
        { title: 'Blood injury', text: `${what} The acid\u2013base balance and the circulation are suffering.`, aid },
        { title: 'Severe blood injury', text: `${what} ${EMERGENCY}`, aid },
      ][s - 1];
    }
  }
}

// ───────── Views for the renderer and the inspector ─────────

export interface BodyView {
  hr: number;
  sys: number;
  dia: number;
  rr: number;
  spo2: number;
  temp: number;
  ph: number;
  cohb: number;
  consc: number;
  organs: { airway: number; lungs: number; heart: number; blood: number; skin: number; eyes: number };
  wetSkin: boolean;
  wetEyes: boolean;
  /** Last injection point (local mm) and how damaged it is. */
  mark: Pt | null;
  site: number;
  embol: number;
  /** Damage to the skin surface (chemical, heat, cold), drawn over the exposed skin. */
  surface: number;
  burn: number;
  cold: number;
  /** Worst stage over all effects (0..3). */
  worst: number;
  goggles: boolean;
  coat: boolean;
  xray: boolean;
  oxygen: boolean;
  rinsing: boolean;
  arrest: boolean;
  cpr: boolean;
}

export function bodyView(o: WObj): BodyView {
  const b = o.body ?? newBody();
  const sT = spo2True(b);
  const hyp = clamp((95 - sT) / 40, 0, 1);
  return {
    hr: b.hr, sys: b.sys, dia: b.dia, rr: b.rr, spo2: b.spo2, temp: b.temp, ph: b.ph, cohb: b.cohb, consc: consciousness(b),
    organs: {
      airway: b.airway,
      lungs: Math.max(b.lungs, b.co2 * 0.5),
      heart: clamp(Math.max((b.hr - 95) / 70, (105 - b.sys) / 50, hyp, b.embol), 0, 1),
      blood: clamp(Math.max((b.cohb - 0.05) * 1.8, b.tox, (7.38 - b.ph) / 0.3, (b.ph - 7.44) / 0.15, hyp, b.blood, b.embol, b.acid, b.organ * 0.8), 0, 1),
      skin: Math.max(b.skin, b.burn, b.cold, b.site * 0.8),
      eyes: Math.max(b.eyes, b.vision),
    },
    wetSkin: !!b.contam.skin && b.contam.skin.vol > 0.01,
    wetEyes: !!b.contam.eyes && b.contam.eyes.vol > 0.003,
    mark: b.mark,
    site: b.site,
    surface: Math.max(b.skin, b.burn, b.cold),
    embol: b.embol,
    burn: b.burn,
    cold: b.cold,
    worst: Math.max(0, ...Object.values(b.stages)),
    goggles: !!o.goggles, coat: !!o.coat, xray: !!o.xray, oxygen: !!o.oxygen, rinsing: b.rinse > 0, arrest: b.arrest, cpr: !!o.cpr,
  };
}

export interface BodyDetail {
  readouts: [string, string][];
  effects: { name: string; equation: string; rate: string; note?: string }[];
  exposure: { name: string; value: string; band: string }[];
  notes: string[];
}

const BAND_LABEL = ['below the workplace limit', 'above the workplace limit', 'above IDLH (immediately dangerous)', 'far above IDLH'];

export function bodyDetail(o: WObj): BodyDetail {
  const b = o.body ?? newBody();
  const v = bodyView(o);
  const fmtPpm = (x: number) => (x >= 10000 ? `${(x / 10000).toFixed(1)} %` : x >= 10 ? `${x.toFixed(0)} ppm` : `${x.toFixed(1)} ppm`);
  const consc = v.consc > 0.75 ? 'alert' : v.consc > 0.4 ? 'confused' : 'unresponsive';
  const readouts: [string, string][] = [
    ['Heart rate', `${b.hr.toFixed(0)} /min`],
    ['Blood pressure', `${b.sys.toFixed(0)}/${b.dia.toFixed(0)}`],
    ['Breathing', `${b.rr.toFixed(0)} /min`],
    ['SpO₂ (oximeter)', `${b.spo2.toFixed(0)} %`],
    ['Core temp', `${b.temp.toFixed(1)} °C`],
    ['Blood pH', b.ph.toFixed(2)],
    ['COHb', `${(b.cohb * 100).toFixed(0)} %`],
    ['Responsive', consc],
    ['O₂ inhaled', `${(b.fio2 * 100).toFixed(1)} %`],
  ];
  const effects: BodyDetail['effects'] = [];
  for (const k of Object.keys(EFFECT_NAME) as EffectKey[]) {
    const s = b.stages[k] ?? 0;
    if (!s) continue;
    const m = message(k, s, b);
    effects.push({ name: `${EFFECT_NAME[k]} · ${STAGE_NAME[s]}`, equation: b.causes[k] ?? '', rate: m.title, note: `${m.text} First aid: ${m.aid}` });
  }
  const exposure: BodyDetail['exposure'] = [];
  for (const id in b.inhaled) {
    const p = profileOf(id);
    const x = b.inhaled[id];
    if (x < 0.05 || id === 'water') continue;
    const label = !p ? 'no exposure limit in the model' : p.route === 'inert' ? 'displaces oxygen' : BAND_LABEL[bandOf(x, p)];
    exposure.push({ name: gasName(id), value: fmtPpm(x), band: label });
  }
  exposure.sort((a, c) => (a.band === c.band ? 0 : BAND_LABEL.indexOf(c.band) - BAND_LABEL.indexOf(a.band)));
  const notes: string[] = [];
  if (b.contam.eyes) notes.push(`Eyes contaminated with ${b.contam.eyes.name}: use Rinse (eyewash).`);
  if (b.contam.skin && b.contam.skin.vol > 0.01) notes.push(`Skin contaminated with ${b.contam.skin.name}: use Rinse (safety shower).`);
  if (b.rinse > 0) notes.push('Rinsing under running water.');
  const lasting = Object.entries(b.lasting).filter(([, v]) => v > 0.2).map(([k]) => ({ lungs: 'lungs', airway: 'airway', eyes: 'eyes', skin: 'skin', burn: 'burn', cold: 'cold burn', site: 'injection site', blood: 'blood and vessels', embol: 'circulation', acid: 'acid\u2013base balance', vision: 'vision', organ: 'kidneys and liver', k: 'heart rhythm', decomp: 'circulation' }[k] ?? k));
  if (lasting.length) notes.push(`Lasting damage (does not heal in this model; Reset starts again): ${lasting.join(', ')}. Mild injuries heal fully, serious ones leave a residue, severe ones do not heal, and a badly injured circulation keeps getting worse until help arrives.`);
  if (b.cohb > 0.1) notes.push('With carbon monoxide the oximeter reads falsely normal: it counts carboxyhaemoglobin as oxygenated blood.');
  notes.push('A teaching model: effects are sorted into coarse exposure bands (workplace limit, IDLH) and stages (mild, serious, severe), and the body runs on a compressed time scale. It cannot predict what a real exposure would do to a real person.');
  return { readouts, effects, exposure, notes };
}

/**
 * A detonation's blast wave reaching the dummy. Peak overpressure in kPa sets the injury: about 35 kPa damages
 * eardrums, about 100 kPa starts lung injury, a few hundred kPa is severe. (Real thresholds also depend on how long
 * the pulse lasts; small charges give very short pulses, which this coarse model ignores.)
 */
export function blastHit(o: WObj, kPa: number, cause: string) {
  const b = (o.body ??= newBody());
  const lvl = kPa < 20 ? 0 : kPa < 35 ? (0.12 * (kPa - 20)) / 15 : kPa < 100 ? 0.12 + (0.28 * (kPa - 35)) / 65 : kPa < 300 ? 0.4 + (0.3 * (kPa - 100)) / 200 : Math.min(1, 0.7 + (0.3 * (kPa - 300)) / 400);
  if (lvl <= (b.blast ?? 0)) return;
  b.blast = lvl;
  b.causes.blast = cause;
  const l = lastingOf(lvl);
  if (l > (b.lasting.blast ?? 0)) b.lasting.blast = l;
}
