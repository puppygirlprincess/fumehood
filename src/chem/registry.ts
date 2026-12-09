import { liqProps, psatLiq } from './liquefaction';
import { AQ_SPECIES, COMPLEXES, SYSTEMS } from './aqueous-data';
import { SUBSTANCES } from './substances';
import type { AcidBaseSystem, AqSpecies, Complex, Substance } from './types';

export const R = 8.314462618; // J/(mol·K)
export const T0 = 298.15;
export const DHF_WATER = -285.83;
export const DHF_OH = -229.99;
export const MM_WATER = 18.015;

export const SUB = new Map<string, Substance>(SUBSTANCES.map((s) => [s.id, s]));
export const AQ = new Map<string, AqSpecies>(AQ_SPECIES.map((s) => [s.id, s]));
export const SYS = new Map<string, AcidBaseSystem>(SYSTEMS.map((s) => [s.id, s]));
export const SYS_LIST = SYSTEMS;

export function sub(id: string): Substance {
  const s = SUB.get(id);
  if (!s) throw new Error(`Unknown substance ${id}`);
  return s;
}

/** Product / reference terms parsed into a component description. */
export type PTerm =
  | { kind: 'ion'; id: string; nu: number }
  | { kind: 'H'; nu: number }
  | { kind: 'OH'; nu: number }
  | { kind: 'W'; nu: number }
  | { kind: 'form'; id: string; sys: string; k: number; nu: number }
  | { kind: 'cx'; id: string; nu: number }
  | { kind: 'mol'; id: string; nu: number }
  | { kind: 'org'; id: string; nu: number }
  | { kind: 's'; id: string; nu: number }
  | { kind: 'g'; id: string; nu: number };

export function parseAqRef(ref: string, nu: number): PTerm {
  if (ref === 'H+') return { kind: 'H', nu };
  if (ref === 'OH-') return { kind: 'OH', nu };
  if (ref === 'H2O') return { kind: 'W', nu };
  if (ref.startsWith('mol:')) return { kind: 'mol', id: ref.slice(4), nu };
  if (ref.startsWith('org:')) return { kind: 'org', id: ref.slice(4), nu };
  const a = AQ.get(ref);
  if (!a) throw new Error(`Unknown aqueous species ${ref}`);
  if (a.system) return { kind: 'form', id: a.id, sys: a.system, k: a.k ?? 0, nu };
  if (COMPLEX_BY_ID.has(a.id)) return { kind: 'cx', id: a.id, nu };
  return { kind: 'ion', id: a.id, nu };
}

/** Parse a phase-qualified term such as "s:Zn", "aq:H+", "g:O2", "mol:H2O2", "org:hexane", "cx:I3-". */
export function parseTerm(ref: string, nu: number): PTerm {
  const i = ref.indexOf(':');
  const ph = ref.slice(0, i);
  const id = ref.slice(i + 1);
  switch (ph) {
    case 's':
      return { kind: 's', id, nu };
    case 'g':
      return { kind: 'g', id, nu };
    case 'mol':
      return { kind: 'mol', id, nu };
    case 'org':
      return { kind: 'org', id, nu };
    case 'cx':
      return { kind: 'cx', id, nu };
    case 'aq':
      return parseAqRef(id, nu);
    default:
      throw new Error(`Bad term ${ref}`);
  }
}

// ---- Enthalpies of species in each phase ----

export function dHfMol(id: string): number {
  const s = sub(id);
  if (s.dHfAq !== undefined) return s.dHfAq;
  if (s.state === 's') return s.dHf + fusionEnthalpy(s);
  return s.dHf;
}
export function dHfOrg(id: string): number {
  const s = sub(id);
  if (s.state === 'g') {
    const lp = liqProps(id, s);
    if (lp) return (s.dHfGas ?? s.dHf) - lp.hvap;
  }
  if (s.state === 'l') return s.dHf;
  if (s.dHfAq !== undefined && s.state === 's' && !s.mp) return s.dHfAq;
  return s.dHf + fusionEnthalpy(s);
}
export function dHfSolid(id: string): number {
  const s = sub(id);
  if (s.state === 's') return s.dHf;
  return s.dHf - fusionEnthalpy(s);
}
export function dHfMolten(id: string): number {
  const s = sub(id);
  return s.state === 's' ? s.dHf + fusionEnthalpy(s) : s.dHf;
}
export function dHfGas(id: string): number {
  const s = sub(id);
  return s.dHfGas ?? s.dHf;
}
export function fusionEnthalpy(s: Substance): number {
  if (s.dHfus !== undefined) return s.dHfus;
  if (!s.mp) return 0;
  // Richards' rule for metals, a rougher entropy estimate for molecular solids.
  return s.classes.includes('metal') ? 0.0095 * s.mp : 0.04 * s.mp;
}

export function dHfAqTerm(t: PTerm): number {
  switch (t.kind) {
    case 'H':
      return 0;
    case 'OH':
      return DHF_OH;
    case 'W':
      return DHF_WATER;
    case 'ion':
    case 'form':
      return AQ.get(t.id)!.dHf;
    case 'cx':
      return COMPLEX_DHF.get(t.id)!;
    case 'mol':
      return dHfMol(t.id);
    case 'org':
      return dHfOrg(t.id);
    case 's':
      return dHfSolid(t.id);
    case 'g':
      return dHfGas(t.id);
  }
}

// ---- Complexes ----

export const COMPLEX_BY_ID = new Map<string, Complex>(COMPLEXES.map((c) => [c.id, c]));
export const COMPLEX_LIST = COMPLEXES;
export const COMPLEX_DHF = new Map<string, number>();
for (const c of COMPLEXES) {
  const metal = c.metal.startsWith('mol:') ? dHfMol(c.metal.slice(4)) : AQ.get(c.metal)!.dHf;
  const lig = c.ligand === 'OH-' ? DHF_OH : AQ.get(c.ligand)!.dHf;
  COMPLEX_DHF.set(c.id, metal + c.n * lig + c.dH);
}

// ---- Dissolution equilibria ----

export interface DissEq {
  sub: string;
  from: 's' | 'mol' | 'g';
  products: PTerm[];
  water: number;
  nuTotal: number;
  dH: number; // kJ/mol dissolved
  supersat: number;
  rate: number;
  /** Equilibrium constant at temperature T (K). */
  K: (T: number) => number;
}

function interp(table: [number, number][], tc: number): number {
  if (tc <= table[0][0]) {
    if (table.length === 1) return table[0][1];
    const [a, b] = [table[0], table[1]];
    const slope = (b[1] - a[1]) / (b[0] - a[0]);
    return Math.max(table[0][1] * 0.2, a[1] + slope * (tc - a[0]));
  }
  for (let i = 1; i < table.length; i++) {
    if (tc <= table[i][0]) {
      const [a, b] = [table[i - 1], table[i]];
      return a[1] + ((b[1] - a[1]) * (tc - a[0])) / (b[0] - a[0]);
    }
  }
  const last = table[table.length - 1];
  if (table.length === 1) return last[1];
  const prev = table[table.length - 2];
  const slope = (last[1] - prev[1]) / (last[0] - prev[0]);
  return Math.max(last[1] * 0.5, last[1] + slope * Math.min(tc - last[0], 60));
}

function kFromMolal(m: number, products: PTerm[]): number {
  let K = 1;
  for (const p of products) K *= Math.pow(p.nu * m, p.nu);
  return K;
}

export const DISS: DissEq[] = [];
for (const s of SUBSTANCES) {
  const d = s.dissolve;
  if (!d) continue;
  const products = d.products.map(([ref, nu]) => parseAqRef(ref, nu));
  const water = d.water ?? 0;
  const srcH = d.from === 's' ? dHfSolid(s.id) : d.from === 'mol' ? dHfMol(s.id) : dHfGas(s.id);
  const dH = products.reduce((a, p) => a + p.nu * dHfAqTerm(p), 0) + water * DHF_WATER - srcH;
  const nuTotal = products.reduce((a, p) => a + p.nu, 0);
  const vantHoff = (K25: number) => (T: number) => K25 * Math.exp((-dH * 1000) / R * (1 / T - 1 / T0));
  let K: (T: number) => number;
  if (d.solTable) {
    const mmAnh = s.mm - Math.max(0, water) * MM_WATER;
    const table = d.solTable;
    K = (T: number) => {
      const g = Math.max(1e-6, interp(table, T - 273.15));
      return kFromMolal((g * 10) / mmAnh, products);
    };
  } else if (d.molal !== undefined) {
    K = vantHoff(kFromMolal(d.molal, products));
  } else {
    K = vantHoff(d.K ?? 1);
  }
  DISS.push({
    sub: s.id,
    from: d.from,
    products,
    water,
    nuTotal,
    dH,
    supersat: d.supersat ?? 1.02,
    rate: d.rate ?? 1,
    K,
  });
}
export const DISS_BY_SUB = new Map(DISS.map((d) => [d.sub, d]));

// ---- Vapour pressure ----

/** Saturation vapour pressure (atm) of a pure condensed substance at T (K). Returns 0 for non-volatile substances. */
export function psat(id: string, T: number): number {
  if (id === 'water') return psatWater(T);
  const s = sub(id);
  if (s.state === 'g') {
    const lp = liqProps(id, s);
    return lp ? psatLiq(lp, T) : 0;
  }
  if (s.antoine && T > 120) {
    const tc = T - 273.15;
    const denom = s.antoine.C + tc;
    if (denom > 1) {
      const p = Math.pow(10, s.antoine.A - s.antoine.B / denom) / 760;
      if (s.bp && T < s.bp + 150) return p;
    }
  }
  if (s.dHfGas === undefined || !s.bp) return 0;
  const dHv = s.dHfGas - (s.state === 's' ? s.dHf + fusionEnthalpy(s) : s.dHf);
  if (dHv <= 0) return 0;
  return Math.exp((-dHv * 1000) / R * (1 / T - 1 / s.bp));
}

/** Vapour pressure over the solid (sublimation), atm. */
export function psatSolid(id: string, T: number): number {
  const s = sub(id);
  if (s.dHfGas === undefined || !s.bp) return 0;
  const dHs = s.dHfGas - dHfSolid(id);
  if (!s.mp || s.mp >= s.bp) {
    // Sublimes at 1 atm (dry ice): bp is the sublimation point.
    return Math.exp((-dHs * 1000) / R * (1 / T - 1 / s.bp));
  }
  const pAtMp = psat(id, s.mp);
  return pAtMp * Math.exp((-dHs * 1000) / R * (1 / T - 1 / s.mp));
}

export function psatWater(T: number): number {
  const tc = T - 273.15;
  if (tc < 0) {
    // Over ice (Buck-type approximation through the triple point).
    return (6.1115 * Math.exp(((23.036 - tc / 333.7) * tc) / (279.82 + tc))) / 1013.25;
  }
  const [A, B, C] = tc <= 100 ? [8.07131, 1730.63, 233.426] : [8.14019, 1810.94, 244.485];
  return Math.pow(10, A - B / (C + Math.min(tc, 370))) / 760;
}

export const VOLATILE_MOL = new Set<string>();
export const VOLATILE_ORG = new Set<string>();
for (const s of SUBSTANCES) {
  if (s.state === 'g') {
    // gases that liquefy under pressure or cold: the liquid is an organic-layer phase
    const lp = liqProps(s.id, s);
    if (lp && !s.miscible) {
      VOLATILE_ORG.add(s.id);
      s.density ??= lp.rho;
    }
    continue;
  }
  if (s.dHfGas === undefined || !s.bp) continue;
  if (s.miscible) VOLATILE_MOL.add(s.id);
  else VOLATILE_ORG.add(s.id);
}

export function isFlammable(id: string): boolean {
  return !!SUB.get(id)?.flammable && SUB.get(id)!.flammable!.lfl > 0;
}

/** Combustion products for a fuel with C/H/O/N/S atoms (per mol fuel). Returns null if not a simple fuel. */
export function combustion(id: string): { o2: number; products: [string, number][] } | null {
  const a = SUB.get(id)?.atoms;
  if (!a) return null;
  const C = a.C ?? 0;
  const H = a.H ?? 0;
  const O = a.O ?? 0;
  const N = a.N ?? 0;
  const Sx = a.S ?? 0;
  const Cl = a.Cl ?? 0;
  if (Object.keys(a).some((k) => !['C', 'H', 'O', 'N', 'S', 'Cl'].includes(k))) return null;
  const o2 = C + (H - Cl) / 4 + Sx - O / 2;
  if (o2 <= 0) return null;
  const products: [string, number][] = [];
  if (C) products.push(['CO2', C]);
  if (H - Cl > 0) products.push(['water', (H - Cl) / 2]);
  if (Cl) products.push(['hcl', Cl]);
  if (N) products.push(['N2', N / 2]);
  if (Sx) products.push(['SO2', Sx]);
  return { o2, products };
}

/** Self-check of the data set: every reference resolves and every substance has sane numbers. */
export function validateData(): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const s of SUBSTANCES) {
    if (ids.has(s.id)) errors.push(`duplicate substance id ${s.id}`);
    ids.add(s.id);
    if (!(s.mm > 0)) errors.push(`${s.id}: molar mass`);
    if (!(s.cp > 0)) errors.push(`${s.id}: heat capacity`);
    if (s.state !== 'g' && !(s.density && s.density > 0) && !s.id.startsWith('smoke') && s.id !== 'soot')
      errors.push(`${s.id}: density`);
    if (s.mp && s.bp && s.mp > s.bp && s.id !== 'dry_ice') errors.push(`${s.id}: mp above bp`);
  }
  for (const a of AQ_SPECIES) {
    if (a.system && !SYS.has(a.system)) errors.push(`${a.id}: unknown system ${a.system}`);
  }
  for (const sy of SYSTEMS) {
    if (sy.forms.length !== sy.pKa.length + 1) errors.push(`${sy.id}: forms/pKa mismatch`);
    sy.forms.forEach((f, k) => {
      const a = AQ.get(f);
      if (!a) errors.push(`${sy.id}: missing form ${f}`);
      else if (a.system !== sy.id || a.k !== k) errors.push(`${sy.id}: form ${f} has wrong system/k`);
    });
  }
  for (const d of DISS) {
    // charge balance of dissolution products
    let z = 0;
    for (const p of d.products) {
      if (p.kind === 'H') z += p.nu;
      else if (p.kind === 'OH') z -= p.nu;
      else if (p.kind === 'ion' || p.kind === 'form' || p.kind === 'cx') z += p.nu * AQ.get(p.id)!.charge;
    }
    if (Math.abs(z) > 1e-9) errors.push(`${d.sub}: dissolution products not neutral (${z})`);
    for (const T of [273.15, 298.15, 373.15]) {
      const K = d.K(T);
      if (!(K > 0) || !Number.isFinite(K)) errors.push(`${d.sub}: bad K at ${T}`);
    }
  }
  for (const c of COMPLEXES) {
    if (!c.metal.startsWith('mol:') && !AQ.get(c.metal)) errors.push(`${c.id}: metal ${c.metal}`);
    if (c.ligand !== 'OH-' && !AQ.get(c.ligand)) errors.push(`${c.id}: ligand ${c.ligand}`);
    if (!AQ.get(c.id)) errors.push(`${c.id}: missing aqueous entry`);
  }
  return errors;
}
