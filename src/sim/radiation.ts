import { SUB } from '../chem/registry';
import { addSolid, heatCapacity, liquidVolumeML, type Contents } from './contents';
import { ATOMS_PER, DECAY, ELEMENT_NUCLIDES, RADIO } from './radioelements';
import { OXIDES, OXIDE_ID } from '../chem/elementchem';
import { event } from './world';
import { EQUIP, MATERIALS, containerDef } from './equipment';
import { toLocal } from './geometry';
import { liquidLevelY, rand, type WObj, type World } from './world';

// Radioactivity. Sealed sources decay exponentially (A = A0 · 2^(−t/T½)) and emit alpha, beta and gamma. A Geiger
// counter sees what reaches its window: the activity, the emission yield, the solid angle (inverse square), the
// path through air and through any shield in the line of sight, and the tube's efficiency for that kind of
// radiation. Potassium compounds in a vessel carry a little natural K-40. Counts are random (Poisson), so a
// weak source clicks irregularly, as in life.
//
// Simplifications: point sources, straight-line paths in the 2D scene, one detector window point, no scatter or
// build-up, K-40 gamma only through the container wall. Dose rate counts gamma rays only.

export interface Emission {
  kind: 'alpha' | 'beta' | 'gamma';
  /** MeV (beta: end-point energy). */
  E: number;
  /** Per decay. */
  y: number;
}

export interface Nuclide {
  id: string;
  name: string;
  /** Half-life, s. */
  half: number;
  emissions: Emission[];
  /** Activity of a fresh source, Bq. */
  act0: number;
  note: string;
  /** Neutrons emitted per decay (neutron sources). */
  neutrons?: number;
}

const YEAR = 365.25 * 86400;

export const NUCLIDES: Record<string, Nuclide> = {
  cs137: {
    id: 'cs137', name: 'Caesium-137 (with Ba-137m)', half: 30.17 * YEAR, act0: 37000, note: 'Beta and a 662 keV gamma line. The classic gamma check source.',
    emissions: [{ kind: 'beta', E: 0.514, y: 0.946 }, { kind: 'gamma', E: 0.662, y: 0.851 }],
  },
  co60: {
    id: 'co60', name: 'Cobalt-60', half: 5.2714 * YEAR, act0: 37000, note: 'Two hard gamma lines (1.17 and 1.33 MeV) and a soft beta. Needs lead.',
    emissions: [{ kind: 'beta', E: 0.318, y: 1 }, { kind: 'gamma', E: 1.173, y: 1 }, { kind: 'gamma', E: 1.332, y: 1 }],
  },
  am241: {
    id: 'am241', name: 'Americium-241', half: 432.6 * YEAR, act0: 37000, note: 'The smoke-detector source: alpha at 5.5 MeV and a weak 60 keV gamma. Paper stops the alpha.',
    emissions: [{ kind: 'alpha', E: 5.486, y: 0.99 }, { kind: 'gamma', E: 0.0595, y: 0.359 }],
  },
  sr90: {
    id: 'sr90', name: 'Strontium-90 (with Y-90)', half: 28.8 * YEAR, act0: 37000, note: 'A pure beta emitter, with very energetic betas from its daughter yttrium-90. Aluminium stops them.',
    emissions: [{ kind: 'beta', E: 0.546, y: 1 }, { kind: 'beta', E: 2.28, y: 1 }],
  },
  ambe: {
    id: 'ambe', name: 'Americium–beryllium (neutron source)', half: 432.6 * YEAR, act0: 3.7e10, neutrons: 6e-5,
    note: 'Alpha particles from Am-241 knock neutrons out of beryllium (about 2 million per second per curie). Neutrons make other materials radioactive: put chemicals near it, away from lead and behind nothing, then count them. Paraffin or water shields neutrons; lead does not.',
    emissions: [{ kind: 'gamma', E: 0.0595, y: 0.36 }],
  },
  na24: { id: 'na24', name: 'Sodium-24', half: 15.0 * 3600, act0: 0, note: 'Induced in sodium by neutrons.', emissions: [{ kind: 'beta', E: 1.39, y: 1 }, { kind: 'gamma', E: 2.754, y: 1 }, { kind: 'gamma', E: 1.369, y: 1 }] },
  cl38: { id: 'cl38', name: 'Chlorine-38', half: 37.2 * 60, act0: 0, note: 'Induced in chlorine by neutrons.', emissions: [{ kind: 'beta', E: 4.9, y: 0.58 }, { kind: 'gamma', E: 2.17, y: 0.42 }, { kind: 'gamma', E: 1.64, y: 0.31 }] },
  ag108: { id: 'ag108', name: 'Silver-108', half: 142, act0: 0, note: 'Induced in silver by neutrons.', emissions: [{ kind: 'beta', E: 1.65, y: 0.97 }] },
  ag110: { id: 'ag110', name: 'Silver-110', half: 24.6, act0: 0, note: 'Induced in silver by neutrons: the classic fast-decaying activation product.', emissions: [{ kind: 'beta', E: 2.88, y: 0.95 }, { kind: 'gamma', E: 0.658, y: 0.04 }] },
  cu64: { id: 'cu64', name: 'Copper-64', half: 12.7 * 3600, act0: 0, note: 'Induced in copper by neutrons.', emissions: [{ kind: 'beta', E: 0.579, y: 0.39 }, { kind: 'gamma', E: 0.511, y: 0.35 }] },
  mn56: { id: 'mn56', name: 'Manganese-56', half: 2.579 * 3600, act0: 0, note: 'Induced in manganese by neutrons.', emissions: [{ kind: 'beta', E: 2.85, y: 1 }, { kind: 'gamma', E: 0.847, y: 0.99 }] },
  al28: { id: 'al28', name: 'Aluminium-28', half: 134.5, act0: 0, note: 'Induced in aluminium by neutrons.', emissions: [{ kind: 'beta', E: 2.86, y: 1 }, { kind: 'gamma', E: 1.779, y: 1 }] },
  i128: { id: 'i128', name: 'Iodine-128', half: 25 * 60, act0: 0, note: 'Induced in iodine by neutrons.', emissions: [{ kind: 'beta', E: 2.12, y: 0.93 }, { kind: 'gamma', E: 0.443, y: 0.17 }] },
  k42: { id: 'k42', name: 'Potassium-42', half: 12.36 * 3600, act0: 0, note: 'Induced in potassium by neutrons.', emissions: [{ kind: 'beta', E: 3.52, y: 0.82 }, { kind: 'gamma', E: 1.525, y: 0.18 }] },
  ba137m: {
    id: 'ba137m', name: 'Barium-137m', half: 153, act0: 4000, note: 'Metastable barium from a Cs-137 generator. Half-life 2.55 minutes: watch it fall.',
    emissions: [{ kind: 'gamma', E: 0.662, y: 0.9 }],
  },
  k40: {
    id: 'k40', name: 'Potassium-40', half: 1.248e9 * YEAR, act0: 0, note: 'Natural: 0.0117 % of all potassium.',
    emissions: [{ kind: 'beta', E: 1.311, y: 0.893 }, { kind: 'gamma', E: 1.461, y: 0.107 }],
  },
};

Object.assign(NUCLIDES, ELEMENT_NUCLIDES);
// the oxides of radioactive elements carry the same nuclides
for (const r of OXIDES) {
  const base = RADIO[r.el];
  const ox = OXIDE_ID[r.el];
  if (!base || !ox || RADIO[ox]) continue;
  RADIO[ox] = base.map((b) => ({ nuc: b.nuc, frac: b.frac * r.nM }));
  ATOMS_PER[ox] = r.nM;
  if (DECAY[r.el]) DECAY[ox] = DECAY[r.el];
}

export const lambdaOf = (n: Nuclide) => Math.LN2 / n.half;
const NA = 6.02214e23;
const K40_ABUNDANCE = 1.17e-4;

/** Natural activity of the potassium in a vessel, Bq. */
export function k40Activity(c: WObj['contents']): number {
  if (!c) return 0;
  let mol = c.ions['K+'] ?? 0;
  for (const k in c.solids) {
    const s = SUB.get(k);
    const e = c.solids[k];
    if (s?.atoms?.K) mol += (e.n + e.nl) * s.atoms.K;
  }
  return mol * NA * K40_ABUNDANCE * lambdaOf(NUCLIDES.k40);
}

// ── Shielding ──────────────────────────────────────────────────────────────

interface ShieldMat {
  name: string;
  rho: number;
  /** Fixed thickness, mm, for thin sheets drawn larger than they are; otherwise the chord through the shape. */
  thick?: number;
  /** Mass attenuation coefficient table for photons: [MeV, cm²/g]. */
  mu: [number, number][];
  /** Removal coefficient for fast neutrons, 1/cm. */
  sigmaN: number;
}
const LIGHT: [number, number][] = [[0.06, 0.206], [0.1, 0.171], [0.15, 0.1505], [0.3, 0.119], [0.5, 0.0969], [0.662, 0.0862], [1, 0.0707], [1.25, 0.0632], [1.5, 0.0575], [2, 0.0493]];
const AL: [number, number][] = [[0.06, 0.28], [0.1, 0.17], [0.15, 0.138], [0.3, 0.1], [0.5, 0.084], [0.662, 0.0747], [1, 0.0614], [1.25, 0.0551], [1.5, 0.05], [2, 0.0432]];
const PB: [number, number][] = [[0.06, 5.02], [0.1, 5.55], [0.15, 2.01], [0.3, 0.4], [0.5, 0.161], [0.662, 0.11], [1, 0.071], [1.25, 0.058], [1.5, 0.052], [2, 0.046]];
export const SHIELD_MATS: Record<string, ShieldMat> = {
  paper: { name: 'paper', rho: 0.8, thick: 0.1, mu: LIGHT, sigmaN: 0.001 },
  alplate: { name: 'aluminium', rho: 2.7, thick: 3, mu: AL, sigmaN: 0.04 },
  leadbrick: { name: 'lead', rho: 11.34, mu: PB, sigmaN: 0.02 },
  waxblock: { name: 'paraffin wax', rho: 0.9, mu: LIGHT, sigmaN: 0.13 },
};

function muMass(table: [number, number][], E: number): number {
  if (E <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (E <= table[i][0]) {
      const [e0, m0] = table[i - 1];
      const [e1, m1] = table[i];
      const t = Math.log(E / e0) / Math.log(e1 / e0);
      return Math.exp(Math.log(m0) + t * (Math.log(m1) - Math.log(m0)));
    }
  }
  return table[table.length - 1][1];
}

/** Length of the segment a→b that lies inside a device's rectangle, in mm. */
function chord(o: WObj, w: number, h: number, a: [number, number], b: [number, number]): number {
  const p = toLocal(a, o.x, o.y, o.angle);
  const q = toLocal(b, o.x, o.y, o.angle);
  let t0 = 0;
  let t1 = 1;
  const box: [number, number, number, number] = [-w / 2, w / 2, -h, 0];
  for (let i = 0; i < 2; i++) {
    const d = q[i] - p[i];
    const lo = box[i * 2];
    const hi = box[i * 2 + 1];
    if (Math.abs(d) < 1e-9) {
      if (p[i] < lo || p[i] > hi) return 0;
      continue;
    }
    let ta = (lo - p[i]) / d;
    let tb = (hi - p[i]) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 >= t1) return 0;
  }
  return (t1 - t0) * Math.hypot(q[0] - p[0], q[1] - p[1]);
}

interface Path {
  /** Distance, cm. */
  r: number;
  /** Shield layers crossed: material and thickness in cm. */
  layers: { mat: ShieldMat; cm: number }[];
}

function pathBetween(w: World, a: [number, number], b: [number, number]): Path {
  const layers: Path['layers'] = [];
  for (const o of w.objects) {
    const d = EQUIP.get(o.type);
    if (!d || d.kind !== 'shield') continue;
    const mat = SHIELD_MATS[o.type];
    if (!mat) continue;
    const ch = chord(o, d.w, d.h, a, b);
    if (ch <= 0) continue;
    layers.push({ mat, cm: (mat.thick ?? ch) / 10 });
  }
  return { r: Math.hypot(a[0] - b[0], a[1] - b[1]) / 10, layers };
}

/** Fraction of an emission that survives the air and shields on its way. */
export function transmission(e: Emission, p: Path, extraMass = 0): number {
  const air = 1.2e-3 * p.r;
  if (e.kind === 'gamma') {
    let t = Math.exp(-muMass(LIGHT, e.E) * air);
    for (const l of p.layers) t *= Math.exp(-muMass(l.mat.mu, e.E) * l.mat.rho * l.cm);
    return t;
  }
  let mass = air + extraMass;
  for (const l of p.layers) mass += l.mat.rho * l.cm;
  if (e.kind === 'beta') {
    const range = e.E > 0.8 ? 0.542 * e.E - 0.133 : 0.407 * Math.pow(e.E, 1.38);
    if (mass >= range) return 0;
    return Math.exp(-(17 * Math.pow(e.E, -1.14)) * mass);
  }
  const rangeCm = 0.318 * Math.pow(e.E, 1.5);
  const rangeMass = 1.2e-3 * rangeCm;
  return Math.min(1, Math.max(0, (rangeMass - mass) / (rangeMass * 0.15)));
}

// ── Detectors ──────────────────────────────────────────────────────────────

const WINDOW_CM2 = 15;
const EFFICIENCY = { alpha: 0.6, beta: 0.75, gamma: 0.008 };
export const BACKGROUND_CPS = 0.3;
export const BACKGROUND_USV = 0.1;
/** µSv·m²/(MBq·h·MeV) for photons in the 0.06–2 MeV range. */
const GAMMA_K = 0.14;

interface Emitter {
  x: number;
  y: number;
  act: number;
  em: Emission[];
  /** Extra stopping between the material and the outside, g/cm² (container wall), and whether the detector sees it. */
  wall?: number;
  /** Beta/alpha self-absorption inside a liquid. */
  self?: number;
  open?: boolean;
  /** Emitter is the bulk of a solid: only a thin skin of its alpha and beta particles escapes. */
  surf?: boolean;
}

/** Fraction of an emission that leaves the surface of a bulk solid. */
const skinEscape = (kind: Emission['kind']) => (kind === 'alpha' ? 0.003 : kind === 'beta' ? 0.12 : 1);

interface Part {
  A: number;
  em: Emission[];
  nuc?: Nuclide;
  surf?: boolean;
}

/** Radioactive parts of a vessel's or block's contents: natural K-40, induced activity and the radioactive elements. */
export function contentParts(c: Contents | undefined, ind?: Record<string, number>): Part[] {
  const parts: Part[] = [];
  if (!c) return parts;
  const A40 = k40Activity(c);
  if (A40 > 0) parts.push({ A: A40, em: NUCLIDES.k40.emissions, nuc: NUCLIDES.k40 });
  for (const id in ind ?? {}) {
    const nuc = NUCLIDES[id];
    const Ai = nuc ? lambdaOf(nuc) * (ind![id] ?? 0) * NA : 0;
    if (nuc && Ai > 1e-3) parts.push({ A: Ai, em: nuc.emissions, nuc });
  }
  const add = (sub: string, mol: number, surf: boolean) => {
    const r = RADIO[sub];
    if (!r || mol <= 0) return;
    for (const { nuc: id, frac } of r) {
      const nuc = NUCLIDES[id];
      if (nuc) parts.push({ A: mol * frac * NA * lambdaOf(nuc), em: nuc.emissions, nuc, surf });
    }
  };
  for (const k in c.solids) add(k, c.solids[k].n + c.solids[k].nl, true);
  for (const k in c.gas) add(k, c.gas[k], false);
  return parts;
}

export function sourceActivity(o: WObj): number {
  if (o.act !== undefined) return Math.max(0, o.act);
  const nu = o.type === 'bagen' ? NUCLIDES.cs137 : o.nuclide ? NUCLIDES[o.nuclide] : undefined;
  return nu ? nu.act0 : 0;
}

function emitters(w: World, from: [number, number]): Emitter[] {
  const out: Emitter[] = [];
  for (const o of w.objects) {
    const d = EQUIP.get(o.type);
    if (!d) continue;
    if (d.kind === 'source') {
      if (o.type === 'bagen') {
        out.push({ x: o.x, y: o.y - d.h / 2, act: sourceActivity(o), em: NUCLIDES.cs137.emissions.filter((e) => e.kind === 'gamma'), wall: 0.3 });
      } else if (o.nuclide && NUCLIDES[o.nuclide]) {
        out.push({ x: o.x, y: o.y - d.h / 2, act: sourceActivity(o), em: NUCLIDES[o.nuclide].emissions });
      }
    } else if (d.kind === 'block' && o.contents) {
      for (const p of contentParts(o.contents, o.ind)) out.push({ x: o.x, y: o.y - (o.bh ?? 20) / 2, act: p.A, em: p.em, open: true, surf: p.surf });
    } else if (d.kind === 'container' && o.contents) {
      const parts = contentParts(o.contents, o.ind);
      if (!parts.length) continue;
      const def = containerDef(o.type)!;
      // an open-topped vessel lets the radiation out through the surface when the detector is above it
      const level = liquidLevelY(o, def);
      const open = from[1] < level - 5 && Math.abs(from[0] - o.x) < 60;
      for (const p of parts) {
        out.push({ x: o.x, y: Math.max(level + 10, o.y - 15), act: p.A, em: p.em, wall: (def.wall / 10) * 2.3, self: 0.15, open, surf: p.surf });
      }
    }
  }
  return out;
}

/** Expected counts per second at a counter's window, and the gamma dose rate there (µSv/h). */
export function detectorExpect(w: World, from: [number, number], efficient = true): { cps: number; usv: number } {
  let cps = 0;
  let usv = 0;
  for (const s of emitters(w, from)) {
    if (s.act <= 0) continue;
    const path = pathBetween(w, [s.x, s.y], from);
    const rcm = Math.max(0.5, path.r);
    const omega = Math.min(0.5, WINDOW_CM2 / (4 * Math.PI * rcm * rcm));
    const rm = Math.max(0.05, path.r / 100);
    for (const e of s.em) {
      const extra = s.open ? (s.self ?? 0) : (s.wall ?? 0) + (s.self ?? 0);
      const t = transmission(e, path, extra) * (s.surf ? skinEscape(e.kind) : 1);
      if (efficient) cps += s.act * e.y * omega * t * EFFICIENCY[e.kind];
      if (e.kind === 'gamma') usv += ((s.act / 1e6) * e.y * e.E * GAMMA_K * t) / (rm * rm);
    }
  }
  // a real tube chokes on very high rates (dead time)
  cps = Math.min(cps, 4e4);
  return { cps: cps + (efficient ? BACKGROUND_CPS : 0), usv: usv + BACKGROUND_USV };
}

function poisson(w: World, lambda: number): number {
  if (lambda <= 0) return 0;
  if (lambda < 25) {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= rand(w);
    } while (p > L && k < 200);
    return k - 1;
  }
  const u1 = Math.max(1e-12, rand(w));
  const u2 = rand(w);
  return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)));
}

/** Fast-neutron flux (n/cm²/s) at a point from every neutron source, through any shields. */
export function neutronFlux(w: World, at: [number, number], skip?: WObj): number {
  let phi = 0;
  for (const o of w.objects) {
    if (o === skip) continue;
    const kind = EQUIP.get(o.type)?.kind;
    if ((kind === 'container' || kind === 'block') && o.contents) {
      // californium and other spontaneous-fission sources inside a block or vessel
      for (const p of contentParts(o.contents)) {
        if (!p.nuc?.neutrons) continue;
        const path = pathBetween(w, [o.x, o.y - (o.bh ?? 30) / 2], at);
        let t = 1;
        for (const l of path.layers) t *= Math.exp(-l.mat.sigmaN * l.cm);
        const r = Math.max(1, path.r);
        phi += (p.A * p.nuc.neutrons * t) / (4 * Math.PI * r * r);
      }
      continue;
    }
    if (kind !== 'source' || !o.nuclide) continue;
    const nu = NUCLIDES[o.nuclide];
    if (!nu?.neutrons) continue;
    const path = pathBetween(w, [o.x, o.y - 7], at);
    const r = Math.max(1, path.r);
    let t = 1;
    for (const l of path.layers) t *= Math.exp(-l.mat.sigmaN * l.cm);
    phi += (sourceActivity(o) * nu.neutrons * t) / (4 * Math.PI * r * r);
  }
  return phi;
}

/** Thermal-capture targets: element in the chemicals, product nuclide, abundance, cross-section (barn), ions that carry it. */
const TARGETS: { el: string; nuc: string; abund: number; sigma: number; ions: string[] }[] = [
  { el: 'Na', nuc: 'na24', abund: 1, sigma: 0.53, ions: ['Na+'] },
  { el: 'Cl', nuc: 'cl38', abund: 0.2423, sigma: 0.43, ions: ['Cl-'] },
  { el: 'Ag', nuc: 'ag108', abund: 0.5184, sigma: 37.6, ions: ['Ag+'] },
  { el: 'Ag', nuc: 'ag110', abund: 0.4816, sigma: 91, ions: ['Ag+'] },
  { el: 'Cu', nuc: 'cu64', abund: 0.692, sigma: 4.5, ions: ['Cu2+'] },
  { el: 'Mn', nuc: 'mn56', abund: 1, sigma: 13.3, ions: ['Mn2+', 'MnO4-'] },
  { el: 'Al', nuc: 'al28', abund: 1, sigma: 0.23, ions: ['Al3+'] },
  { el: 'I', nuc: 'i128', abund: 1, sigma: 6.2, ions: ['I-'] },
  { el: 'K', nuc: 'k42', abund: 0.0673, sigma: 1.46, ions: ['K+'] },
  { el: 'Co', nuc: 'co60', abund: 1, sigma: 37.2, ions: ['Co2+'] },
  { el: 'Au', nuc: 'au198', abund: 1, sigma: 98.7, ions: [] },
  { el: 'In', nuc: 'in116', abund: 0.9571, sigma: 162, ions: [] },
  { el: 'V', nuc: 'v52', abund: 0.9975, sigma: 4.9, ions: [] },
  { el: 'Sc', nuc: 'sc46', abund: 1, sigma: 27.2, ions: [] },
  { el: 'Dy', nuc: 'dy165', abund: 0.282, sigma: 1650, ions: [] },
  { el: 'W', nuc: 'w187', abund: 0.2864, sigma: 37.9, ions: [] },
  { el: 'La', nuc: 'la140', abund: 0.9991, sigma: 8.9, ions: [] },
  { el: 'Ir', nuc: 'ir192', abund: 0.373, sigma: 954, ions: [] },
];

function elementMoles(c: NonNullable<WObj['contents']>, el: string, ions: string[]): number {
  let n = 0;
  for (const i of ions) n += c.ions[i] ?? 0;
  for (const k in c.solids) {
    const a = SUB.get(k)?.atoms?.[el];
    if (a) n += a * (c.solids[k].n + c.solids[k].nl);
  }
  return n;
}

/** Neutrons make the nuclei of a vessel's contents radioactive; the induced activity then decays on its own. */
function activate(w: World, v: WObj, dt: number, at: [number, number] = [v.x, v.y - 30]) {
  const c = v.contents!;
  for (const id in v.ind ?? {}) {
    const nu = NUCLIDES[id];
    v.ind![id] *= Math.exp(-lambdaOf(nu) * dt);
    if (v.ind![id] < 1e-30) delete v.ind![id];
  }
  const fast = neutronFlux(w, at, v);
  v.phi = fast;
  if (fast <= 0) return;
  // water slows neutrons down to the thermal energies where capture is likely
  const thermal = fast * (liquidVolumeML(c) > 1 ? 0.3 : 0.03);
  for (const t of TARGETS) {
    const mol = elementMoles(c, t.el, t.ions);
    if (mol <= 0) continue;
    const d = mol * t.abund * t.sigma * 1e-24 * thermal * dt;
    (v.ind ??= {})[t.nuc] = (v.ind[t.nuc] ?? 0) + d;
  }
}

const MEV_J = 1.602e-13;
/** Radiolysis yields: mol per J absorbed (G = 0.45 H₂ and 0.7 H₂O₂ per 100 eV). */
const G_H2 = 4.7e-8;
const G_H2O2 = 7.3e-8;

/** Power absorbed by the liquid in a vessel from the sealed sources around it, W. */
export function vesselPower(w: World, v: WObj, wallMass: number): number {
  const target: [number, number] = [v.x, v.y - 30];
  let P = 0;
  for (const s of emitters(w, target)) {
    if (s.self !== undefined || s.act <= 0) continue;
    const path = pathBetween(w, [s.x, s.y], target);
    const rcm = Math.max(1, path.r);
    const omega = Math.min(0.5, 30 / (4 * Math.PI * rcm * rcm));
    for (const e of s.em) {
      const t = transmission(e, path, wallMass) * (s.surf ? skinEscape(e.kind) : 1);
      const fabs = e.kind === 'gamma' ? 0.12 : 1;
      P += s.act * e.y * e.E * MEV_J * omega * t * fabs;
    }
  }
  return P;
}

/**
 * Radioactive decay of the elements in a vessel or block: each decayed atom becomes its daughter (lead, bismuth …) and
 * the alpha particles become helium. Returns the energy that stays in the material, J (alpha and beta fully, 10 % of the
 * gamma rays).
 */
export function decayOf(c: Contents, dt: number): number {
  let J = 0;
  const step = (sub: string, n: number): number => {
    const r = RADIO[sub];
    if (!r || n <= 0) return 0;
    let tot = 0;
    for (const { nuc, frac } of r) {
      const nu = NUCLIDES[nuc];
      if (!nu) continue;
      const dn = n * frac * (1 - Math.exp(-lambdaOf(nu) * dt));
      if (dn < n * 1e-12) continue;
      tot += dn;
      let per = 0;
      for (const e of nu.emissions) per += e.y * e.E * (e.kind === 'gamma' ? 0.1 : 1);
      J += dn * NA * per * MEV_J;
    }
    return tot;
  };
  const daughter = (sub: string, dn: number) => {
    const d = DECAY[sub];
    if (!d || dn <= 0) return;
    addSolid(c, d.to, dn, 1);
    if (d.he) c.gas.He = (c.gas.He ?? 0) + dn * d.he;
  };
  for (const k of Object.keys(c.solids)) {
    const e = c.solids[k];
    const tot = e.n + e.nl;
    const dn = step(k, tot);
    if (dn <= 0) continue;
    const units = dn / (ATOMS_PER[k] ?? 1);
    e.n -= units * (e.n / tot);
    e.nl -= units * (e.nl / tot);
    daughter(k, dn);
  }
  for (const k of Object.keys(c.gas)) {
    const dn = step(k, c.gas[k]);
    if (dn <= 0) continue;
    c.gas[k] -= dn;
    daughter(k, dn);
  }
  return J;
}

/** What absorbed radiation does inside a vessel: dose, heat, radiolysis of water, darkening of silver halides. */
function irradiate(w: World, v: WObj, dt: number) {
  const def = containerDef(v.type);
  const c = v.contents;
  if (!def || !c) return;
  const g = liquidVolumeML(c);
  activate(w, v, dt);
  const J = decayOf(c, dt);
  if (J > 0) v.T += J / (heatCapacity(c) + def.mass * MATERIALS[def.material].cp);
  if (g < 0.2) {
    v.radRate = 0;
    return;
  }
  const P = vesselPower(w, v, def.wall / 10 * 2.3);
  const kg = g / 1000;
  v.radRate = P / kg;
  if (P <= 0) return;
  const E = P * dt;
  v.rad = (v.rad ?? 0) + E / kg;
  v.T += E / (g * 4.18);
  if (c.W > 1e-6) {
    c.gas.H2 = (c.gas.H2 ?? 0) + G_H2 * E;
    c.mol.h2o2 = (c.mol.h2o2 ?? 0) + G_H2O2 * E;
  }
  const dGy = E / kg;
  for (const id of ['agcl', 'agbr', 'agi']) {
    const e = c.solids[id];
    if (!e || e.n <= 0) continue;
    const d = Math.min(e.n, e.n * Math.min(0.5, dGy * 1e-4));
    e.n -= d;
    addSolid(c, 'Ag', d, 6, 0.3);
    if (id === 'agcl') c.gas.Cl2 = (c.gas.Cl2 ?? 0) + d / 2;
    else if (id === 'agi') addSolid(c, 'I2', d / 2, 6, 0.3);
    else c.ions['Br-'] = (c.ions['Br-'] ?? 0) + d;
  }
}

/** Decay, elution, counting and dose for one step. */
export function stepRadiation(w: World, dt: number) {
  const eluted: WObj[] = [];
  for (const o of w.objects) {
    const d = EQUIP.get(o.type);
    if (!d) continue;
    if (d.kind === 'source') {
      const nu = o.type === 'bagen' ? NUCLIDES.cs137 : o.nuclide ? NUCLIDES[o.nuclide] : undefined;
      if (!nu) continue;
      if (o.act === undefined) o.act = nu.act0;
      o.act *= Math.exp(-lambdaOf(nu) * dt);
      if (o.type === 'bagen' && o.elute) {
        o.elute = false;
        eluted.push(o);
      }
    }
  }
  for (const g of eluted) {
    // Ba-137m grows back into the generator after each elution; a quarter of what has grown in washes out
    const since = g.lastElute === undefined ? Infinity : w.time - g.lastElute;
    const grown = 0.944 * sourceActivity(g) * (1 - Math.exp(-lambdaOf(NUCLIDES.ba137m) * since));
    g.lastElute = w.time;
    const dish = { id: w.nextId++, type: 'source', x: g.x + 90, y: g.y, angle: 0, T: g.T, nuclide: 'ba137m', act: grown * 0.25 } as WObj;
    w.objects.push(dish);
  }
  for (const o of w.objects) {
    const d = EQUIP.get(o.type);
    if (!d) continue;
    if (d.kind === 'geiger') {
      const win: [number, number] = [o.x, o.y];
      const ex = detectorExpect(w, win);
      const k = poisson(w, ex.cps * dt);
      o.counts = (o.counts ?? 0) + k;
      o.newCounts = (o.newCounts ?? 0) + k;
      const a = 1 - Math.exp(-dt / 4);
      o.cps = (o.cps ?? ex.cps) + (ex.cps - (o.cps ?? ex.cps)) * a;
      o.usv = ex.usv;
    } else if (d.kind === 'container' && o.contents) {
      irradiate(w, o, dt);
    } else if (d.kind === 'block' && o.contents) {
      activate(w, o, dt, [o.x, o.y - (o.bh ?? 20) / 2]);
      o.decayW = decayOf(o.contents, dt) / dt;
    } else if (d.kind === 'dummy') {
      const ex = detectorExpect(w, [o.x, o.y - d.h * 0.55], false);
      const usv = ex.usv + neutronFlux(w, [o.x, o.y - d.h * 0.55]) * 1.44;
      o.dose = (o.dose ?? 0) + (usv * dt) / 3600;
      o.usv = usv;
      // acute radiation effects, qualitative: nothing below ~0.5 Sv, then rising organ and systemic harm
      const sv = (o.dose ?? 0) / 1e6;
      const lvl = Math.min(1, Math.max(0, (sv - 0.5) / 6));
      if (o.body && lvl > 0) {
        o.body.tox = Math.max(o.body.tox, lvl * 0.7);
        o.body.organ = Math.max(o.body.organ, lvl * 0.85);
        if (!o.radWarned) {
          o.radWarned = true;
          event(w, 'radiation', o.x, o.y - d.h * 0.6, 'Radiation sickness', 'The dummy has absorbed about half a sievert or more. Nausea, falling blood counts and organ damage follow, worse with dose. Real acute radiation syndrome needs hospital care.', true, o.id);
        }
      }
    }
  }
}
