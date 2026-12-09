import { AQ, COMPLEX_BY_ID, MM_WATER, sub, SUB } from '../chem/registry';
import { IONS } from '../chem/elementchem';
import { ORGANIC_ION_MASS, ORGANIC_SYS_MASS } from '../chem/organic';

/**
 * Everything inside a vessel, as amounts in mol.
 *
 * The polar (aqueous) phase uses a component bookkeeping:
 *  - W: water units. Actual liquid water = W − n(OH⁻), because each hydroxide is a water that lost a proton.
 *  - TOTH: proton balance relative to reference forms (water, and each acid–base system's fully protonated form).
 *    n(H⁺) − n(OH⁻) − Σ k·n(form k) = TOTH. Adding HCl adds +1, NaOH −1, Na₂CO₃ −2.
 *  - ions: strong ions that never change protonation.
 *  - sys: total amount of each acid–base system, distributed over its forms by the pH solve.
 *  - cx: complex ions.
 *  - mol: neutral molecules in the polar phase, including miscible liquids such as ethanol.
 * Separate phases: org (immiscible liquid layer), solids (crystals, precipitate, metal; nl = molten part), gas (headspace).
 */
export interface SolidEntry {
  n: number;
  /** Molten amount (stays in the same entry). */
  nl: number;
  /** Surface-area factor: powder 5, crystals 2, granules 1, lump 0.35 … */
  area: number;
  /** 0 = settled on the bottom, 1 = fully suspended (cloudy). */
  susp: number;
}

export interface Contents {
  W: number;
  TOTH: number;
  ions: Record<string, number>;
  sys: Record<string, number>;
  cx: Record<string, number>;
  mol: Record<string, number>;
  org: Record<string, number>;
  solids: Record<string, SolidEntry>;
  gas: Record<string, number>;
  /** Cached [H⁺] in mol/L from the last pH solve (NaN when there is no water). */
  h: number;
  /** Gases that bubbled up through the liquid this step (dry ice subliming in water): they dissolve as if at 1 atm. */
  bub?: Record<string, number>;
  /** How intimately the loose solid powders are mixed: 0 = separate layers, 1 = an even mixture. Bookkeeping fields follow. */
  mix?: number;
  mixSp?: number;
  mixAmt?: number;
}

export const AREA: Record<string, number> = {
  powder: 6,
  crystals: 2,
  granules: 1,
  lump: 0.35,
  ribbon: 2.5,
  wire: 1.5,
  pellet: 0.6,
  foam: 4,
  wool: 8,
};

export function emptyContents(): Contents {
  return { W: 0, TOTH: 0, ions: {}, sys: {}, cx: {}, mol: {}, org: {}, solids: {}, gas: {}, h: 1e-7 };
}

export function cloneContents(c: Contents): Contents {
  const solids: Record<string, SolidEntry> = {};
  for (const k in c.solids) solids[k] = { ...c.solids[k] };
  return {
    W: c.W,
    TOTH: c.TOTH,
    ions: { ...c.ions },
    sys: { ...c.sys },
    cx: { ...c.cx },
    mol: { ...c.mol },
    org: { ...c.org },
    solids,
    gas: { ...c.gas },
    h: c.h,
  };
}

function addMap(a: Record<string, number>, b: Record<string, number>, f = 1) {
  for (const k in b) a[k] = (a[k] ?? 0) + b[k] * f;
}

/** Adds b into a (in place). */
export function mergeInto(a: Contents, b: Contents) {
  // note how mixed the powders were before more arrive on top of them
  if (Object.keys(b.solids).length) mixStep(a, 0, 0, liquidVolumeML(a) > 0.3);
  a.W += b.W;
  a.TOTH += b.TOTH;
  addMap(a.ions, b.ions);
  addMap(a.sys, b.sys);
  addMap(a.cx, b.cx);
  addMap(a.mol, b.mol);
  addMap(a.org, b.org);
  addMap(a.gas, b.gas);
  for (const k in b.solids) {
    const s = b.solids[k];
    const t = a.solids[k];
    if (!t) a.solids[k] = { ...s };
    else {
      const tot = t.n + t.nl + s.n + s.nl;
      t.area = tot > 0 ? (t.area * (t.n + t.nl) + s.area * (s.n + s.nl)) / tot : t.area;
      t.susp = tot > 0 ? (t.susp * (t.n + t.nl) + s.susp * (s.n + s.nl)) / tot : t.susp;
      t.n += s.n;
      t.nl += s.nl;
    }
  }
  if (Number.isFinite(b.h) && !Number.isFinite(a.h)) a.h = b.h;
}

export function addSolid(c: Contents, id: string, n: number, area?: number, susp = 0) {
  if (n <= 0) return;
  const s = SUB.get(id);
  const ar = area ?? AREA[s?.form ?? 'powder'] ?? 1;
  const e = c.solids[id];
  if (!e) c.solids[id] = { n, nl: 0, area: ar, susp };
  else {
    const tot = e.n + e.nl + n;
    e.area = (e.area * (e.n + e.nl) + ar * n) / tot;
    e.susp = (e.susp * (e.n + e.nl) + susp * n) / tot;
    e.n += n;
  }
}

/**
 * Powder mixing. Powders poured in one after another sit in layers and only react where the layers touch; shaking, stirring or
 * grinding mixes them. A slurry in liquid, or a single solid, counts as fully mixed. `agit` is the mixing effort (1/s).
 */
export function mixStep(c: Contents, dt: number, agit: number, wet: boolean) {
  let sp = 0;
  let amt = 0;
  for (const k in c.solids) {
    const e = c.solids[k];
    const t = e.n + e.nl;
    if (t > 1e-9) {
      sp++;
      amt += t * (SUB.get(k)?.mm ?? 50);
    }
  }
  const prevSp = c.mixSp ?? 0;
  const prevAmt = c.mixAmt ?? 0;
  if (sp < 2 || wet) c.mix = 1;
  else {
    let mix = c.mix ?? 1;
    if (prevSp === 0) mix = 1; // arrived already mixed (a premixed preset)
    else if (prevSp === 1) mix = 0; // a second powder poured on top of the first
    else if (amt > prevAmt * 1.02) mix *= prevAmt / amt; // more powder on top of a mixture dilutes it
    mix += (1 - mix) * (1 - Math.exp(-dt * agit));
    c.mix = Math.min(1, mix);
  }
  c.mixSp = sp;
  c.mixAmt = amt;
}

/** Removes tiny or negative entries left by numerical noise. */
export function tidy(c: Contents) {
  const clean = (m: Record<string, number>) => {
    for (const k in m) if (!(m[k] > 1e-13)) delete m[k];
  };
  clean(c.ions);
  clean(c.sys);
  clean(c.cx);
  clean(c.mol);
  clean(c.org);
  clean(c.gas);
  for (const k in c.solids) {
    const s = c.solids[k];
    if (s.n < 0) s.n = 0;
    if (s.nl < 0) s.nl = 0;
    if (s.n + s.nl < 1e-12) delete c.solids[k];
  }
  if (c.W < 1e-12) c.W = 0;
}

// ───────── Volumes and masses ─────────

/** Mass of dissolved solutes in the polar phase (g), excluding water and miscible liquids. */
export function soluteMass(c: Contents): number {
  let m = 0;
  for (const k in c.ions) m += c.ions[k] * ionMass(k);
  for (const k in c.sys) m += c.sys[k] * sysMass(k);
  for (const k in c.cx) m += c.cx[k] * ionMass(k);
  return m;
}

const ION_MASS: Record<string, number> = {
  'Na+': 22.99, 'K+': 39.1, 'Li+': 6.94, 'Ca2+': 40.08, 'Mg2+': 24.3, 'Ba2+': 137.33, 'ClO3-': 83.45, 'F-': 19.0, 'AuCl4-': 339.8, 'Rb+': 85.47, 'Cs+': 132.91, 'Sr2+': 87.62, 'Ra2+': 226.03, 'Be2+': 9.01, 'Cd2+': 112.41, 'Al3+': 26.98, 'Zn2+': 65.38,
  'Fe2+': 55.85, 'Fe3+': 55.85, 'Cu2+': 63.55, 'Ag+': 107.87, 'Pb2+': 207.2, 'Sn2+': 118.71, 'Ni2+': 58.69,
  'Co2+': 58.93, 'Mn2+': 54.94, 'Cl-': 35.45, 'Br-': 79.9, 'I-': 126.9, 'NO3-': 62.0, 'MnO4-': 118.94,
  'S2O3^2-': 112.13, 'S4O6^2-': 224.26, 'SCN-': 58.08, '[Cu(NH3)4]2+': 131.67, '[Ag(NH3)2]+': 141.93,
  '[FeSCN]2+': 113.93, '[Al(OH)4]-': 95.01, '[Zn(OH)4]2-': 133.41, '[CoCl4]2-': 200.73, 'I3-': 380.7,
  'CuOH+': 80.55, 'FeOH2+': 72.85, 'AlOH2+': 43.99, 'PbOH+': 224.2, 'ZnOH+': 82.39,
  // x_* species and complexes
  'Cr3+': 52.0, 'HCrO4-': 117.0, 'CrO4^2-': 115.99, 'Cr2O7^2-': 215.99, 'HNO2': 47.01, 'NO2-': 46.01, '[Cr(OH)4]-': 120.02,
  'Fe(CN)6^4-': 211.95, 'Fe(CN)6^3-': 211.95, 'Sn4+': 118.71, 'FeS2O3+': 167.98, 'MnO4^2-': 118.94, 'NH2Cl(aq)': 51.48,
  'C17H35COO-': 283.47, '[Cu(Gly)2]': 211.67,
  '[Zn(NH3)4]2+': 133.5, '[Ni(NH3)6]2+': 160.87, '[Co(NH3)6]2+': 161.11, '[Cd(NH3)4]2+': 180.53,
  '[Ag(S2O3)2]3-': 332.13, '[Pb(OH)3]-': 258.22, '[Sn(OH)3]-': 169.73, '[PbCl3]-': 313.55,
  '[HgCl4]2-': 342.39, '[HgI4]2-': 708.19, '[Fe(C2O4)3]3-': 319.91, '[Cu(C2O4)2]2-': 239.59,
  '[FeF6]3-': 169.84, '[AlF6]3-': 140.97, '[Fe(SCN)2]+': 172.01, '[Fe(OC6H5)]2+': 148.95,
  '[Fe(Sal)]2+': 192.95, '[CuCl4]2-': 205.35,
};
for (const r of IONS) ION_MASS[r.ion] ??= r.mass;
Object.assign(ION_MASS, ORGANIC_ION_MASS);
const SYS_MASS: Record<string, number> = {
  carb: 62.03, acet: 60.05, amm: 18.04, phos: 98.0, sulf: 97.07, sulfite: 82.08, oxal: 90.03, hocl: 52.46, hobr: 96.9, h2s: 34.08, hf: 20.0,
  boric: 61.83, benz: 122.12, php: 318.3, btb: 624.4, mo: 327.3, mr: 269.3, tb: 466.6, lit: 300,
  chrom: 117.0, hno2: 47.01,
};
Object.assign(SYS_MASS, ORGANIC_SYS_MASS);
function ionMass(id: string) {
  return ION_MASS[id] ?? 50;
}
function sysMass(id: string) {
  return SYS_MASS[id] ?? 80;
}

/** Volume of the polar liquid phase in mL. */
export function polarVolumeML(c: Contents): number {
  let v = (c.W * MM_WATER) / 0.997;
  for (const k in c.mol) {
    const s = sub(k);
    v += (c.mol[k] * s.mm) / (s.density ?? 1);
  }
  v += soluteMass(c) / 2.2;
  return v;
}
export function polarMassG(c: Contents): number {
  let m = c.W * MM_WATER + soluteMass(c);
  for (const k in c.mol) m += c.mol[k] * sub(k).mm;
  return m;
}
export function orgVolumeML(c: Contents): number {
  let v = 0;
  for (const k in c.org) {
    const s = sub(k);
    v += (c.org[k] * s.mm) / (s.density ?? 0.8);
  }
  return v;
}
export function orgMassG(c: Contents): number {
  let m = 0;
  for (const k in c.org) m += c.org[k] * sub(k).mm;
  return m;
}
/** Volume taken by solids (mL), precipitates loosely packed. */
export function solidVolumeML(c: Contents): number {
  let v = 0;
  for (const k in c.solids) {
    const s = sub(k);
    const e = c.solids[k];
    const packing = e.area >= 5 ? 2.2 : 1.4;
    v += ((e.n + e.nl) * s.mm) / (s.density ?? 2) * packing;
  }
  return v;
}
export function liquidVolumeML(c: Contents): number {
  let molten = 0;
  for (const k in c.solids) {
    const e = c.solids[k];
    if (e.nl > 0) molten += (e.nl * sub(k).mm) / (sub(k).density ?? 2);
  }
  return polarVolumeML(c) + orgVolumeML(c) + molten;
}
export function totalMassG(c: Contents): number {
  let m = polarMassG(c) + orgMassG(c);
  for (const k in c.solids) m += (c.solids[k].n + c.solids[k].nl) * sub(k).mm;
  return m;
}
export function gasMoles(c: Contents): number {
  let n = 0;
  for (const k in c.gas) n += c.gas[k];
  return n;
}

/** Heat capacity of the contents in J/K. */
export function heatCapacity(c: Contents): number {
  let cp = 75.3 * c.W;
  let solutes = 0;
  for (const k in c.ions) solutes += c.ions[k];
  for (const k in c.sys) solutes += c.sys[k];
  for (const k in c.cx) solutes += c.cx[k];
  cp += 30 * solutes;
  for (const k in c.mol) cp += c.mol[k] * sub(k).cp;
  for (const k in c.org) cp += c.org[k] * sub(k).cp;
  for (const k in c.solids) cp += (c.solids[k].n + c.solids[k].nl) * sub(k).cp;
  for (const k in c.gas) cp += c.gas[k] * 29;
  return cp;
}

/** Fraction of the polar phase taken from a portion `vol` mL, for pouring. Also takes suspended solids. */
export function takeLiquid(c: Contents, volML: number, fromTopFirst = true): Contents {
  const out = emptyContents();
  const vp = polarVolumeML(c);
  const vo = orgVolumeML(c);
  let molten = 0;
  for (const k in c.solids) if (c.solids[k].nl > 0) molten += (c.solids[k].nl * sub(k).mm) / (sub(k).density ?? 2);
  const total = vp + vo + molten;
  if (total <= 1e-9 || volML <= 0) return out;
  // Decide which layer is on top: lower density floats.
  const dp = vp > 0 ? polarMassG(c) / vp : 1;
  const dor = vo > 0 ? orgMassG(c) / vo : 0.8;
  let takeO = 0;
  let takeP = 0;
  let want = Math.min(volML, total);
  const orgOnTop = dor < dp;
  if (fromTopFirst && vo > 0 && vp > 0) {
    if (orgOnTop) {
      takeO = Math.min(vo, want);
      takeP = Math.min(vp, want - takeO);
    } else {
      takeP = Math.min(vp, want);
      takeO = Math.min(vo, want - takeP);
    }
  } else {
    takeP = (want * vp) / total;
    takeO = (want * vo) / total;
  }
  want -= takeP + takeO;
  const fp = vp > 0 ? takeP / vp : 0;
  const fo = vo > 0 ? takeO / vo : 0;
  const fm = molten > 0 ? Math.min(1, Math.max(0, want) / molten) : 0;
  if (fp > 0) {
    out.W = c.W * fp;
    out.TOTH = c.TOTH * fp;
    c.W -= out.W;
    c.TOTH -= out.TOTH;
    for (const m of ['ions', 'sys', 'cx', 'mol'] as const) {
      for (const k in c[m]) {
        const a = c[m][k] * fp;
        out[m][k] = a;
        c[m][k] -= a;
      }
    }
    out.h = c.h;
  }
  if (fo > 0) {
    for (const k in c.org) {
      const a = c.org[k] * fo;
      out.org[k] = a;
      c.org[k] -= a;
    }
  }
  // Suspended solids travel with the liquid; molten material pours as liquid.
  const fl = total > 0 ? (takeP + takeO) / Math.max(vp + vo, 1e-9) : 0;
  for (const k in c.solids) {
    const e = c.solids[k];
    const fs = Math.min(1, e.susp * fl);
    const n = e.n * fs;
    const nl = e.nl * fm;
    if (n + nl > 0) {
      out.solids[k] = { n, nl, area: e.area, susp: e.susp };
      e.n -= n;
      e.nl -= nl;
    }
  }
  tidy(c);
  tidy(out);
  return out;
}

/** Takes a fraction of the loose solids (for tipping out powders). */
export function takeSolids(c: Contents, frac: number): Contents {
  const out = emptyContents();
  for (const k in c.solids) {
    const e = c.solids[k];
    const n = e.n * frac;
    if (n > 0) {
      out.solids[k] = { n, nl: 0, area: e.area, susp: 0 };
      e.n -= n;
    }
  }
  tidy(c);
  return out;
}

/** Splits off a fraction of everything except the headspace (for explosions and spatter). */
export function takeFraction(c: Contents, f: number): Contents {
  const out = emptyContents();
  out.W = c.W * f;
  out.TOTH = c.TOTH * f;
  c.W -= out.W;
  c.TOTH -= out.TOTH;
  for (const m of ['ions', 'sys', 'cx', 'mol', 'org'] as const) {
    for (const k in c[m]) {
      const a = c[m][k] * f;
      out[m][k] = a;
      c[m][k] -= a;
    }
  }
  for (const k in c.solids) {
    const e = c.solids[k];
    out.solids[k] = { n: e.n * f, nl: e.nl * f, area: e.area, susp: e.susp };
    e.n -= e.n * f;
    e.nl -= e.nl * f;
  }
  out.h = c.h;
  tidy(c);
  tidy(out);
  return out;
}

export function isEmpty(c: Contents): boolean {
  if (c.W > 1e-9) return false;
  for (const m of [c.ions, c.sys, c.cx, c.mol, c.org]) for (const k in m) if (m[k] > 1e-12) return false;
  for (const k in c.solids) if (c.solids[k].n + c.solids[k].nl > 1e-12) return false;
  return true;
}

export function aqName(id: string): string {
  return AQ.get(id)?.name ?? COMPLEX_BY_ID.get(id)?.id ?? id;
}
