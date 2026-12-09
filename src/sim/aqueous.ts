import { HYDROLYSIS } from '../chem/aqueous-data';
import {
  AQ,
  COMPLEX_DHF,
  DHF_OH,
  DHF_WATER,
  dHfGas,
  dHfMol,
  dHfMolten,
  dHfOrg,
  dHfSolid,
  R,
  SYS,
  T0,
  type PTerm,
} from '../chem/registry';
import { polarVolumeML, type Contents } from './contents';

/** Ion product of water at T (K), Harned & Owen fit. */
export function Kw(T: number): number {
  const t = Math.min(Math.max(T, 273.15), 573);
  const pKw = 4470.99 / t - 6.0875 + 0.01706 * t;
  return Math.pow(10, -pKw);
}

const KA_CACHE = new Map<string, { T: number; Ka: number[] }>();

/** Acid dissociation constants of a system at T, shifted with van 't Hoff using the forms' enthalpies. */
export function systemKa(sysId: string, T: number): number[] {
  const hit = KA_CACHE.get(sysId);
  if (hit && Math.abs(hit.T - T) < 0.05) return hit.Ka;
  const s = SYS.get(sysId)!;
  const Ka = s.pKa.map((pk, j) => {
    const dH = (AQ.get(s.forms[j + 1])!.dHf - AQ.get(s.forms[j])!.dHf) * 1000;
    return Math.pow(10, -pk) * Math.exp((-dH / R) * (1 / T - 1 / T0));
  });
  KA_CACHE.set(sysId, { T, Ka });
  return Ka;
}

export function alphas(Ka: number[], h: number): number[] {
  const m = Ka.length;
  const terms = new Array<number>(m + 1);
  // term_k = Π_{j<k} Ka_j · h^(m−k); scale by h^-m to avoid overflow.
  let prod = 1;
  terms[0] = 1;
  for (let k = 1; k <= m; k++) {
    prod *= Ka[k - 1] / h;
    terms[k] = prod;
  }
  let sum = 0;
  for (const t of terms) sum += t;
  return terms.map((t) => t / sum);
}

/** Solved state of the polar phase. */
export interface AqState {
  V: number; // L
  h: number; // mol/L (NaN: no water)
  oh: number;
  kw: number;
  alpha: Record<string, number[]>;
  /** Free (unhydrolysed) fraction of hydrolysing metal ions. */
  free: Record<string, number>;
  hasWater: boolean;
}

const HYD_IDS = Object.keys(HYDROLYSIS);
function hydKa(id: string, T: number) {
  const h = HYDROLYSIS[id];
  return Math.pow(10, -h.pKa) * Math.exp((-h.dH * 1000) / R * (1 / T - 1 / T0));
}

export function solveAqueous(c: Contents, T: number): AqState {
  const V = Math.max(polarVolumeML(c) / 1000, 1e-9);
  const kw = Kw(T);
  const alpha: Record<string, number[]> = {};
  const hasWater = c.W > 1e-7 && (c.W * 18.015) / 1000 > V * 0.05;
  const free: Record<string, number> = {};
  if (!hasWater) {
    c.h = NaN;
    for (const s in c.sys) alpha[s] = alphas(systemKa(s, T), 1e-7);
    return { V, h: NaN, oh: NaN, kw, alpha, free, hasWater };
  }
  const sysIds = Object.keys(c.sys);
  const kas = sysIds.map((s) => systemKa(s, T));
  const conc = sysIds.map((s) => c.sys[s] / V);
  const metals = HYD_IDS.filter((m) => (c.ions[m] ?? 0) > 0);
  const mKa = metals.map((m) => hydKa(m, T));
  const mConc = metals.map((m) => c.ions[m] / V);
  const target = c.TOTH / V;
  // f(h) = h − Kw/h − Σ C·Σk·α_k − TOTH/V, increasing in h. Bisect on log10 h.
  const f = (lh: number) => {
    const h = Math.pow(10, lh);
    let bound = 0;
    for (let i = 0; i < sysIds.length; i++) {
      const a = alphas(kas[i], h);
      let mean = 0;
      for (let k = 1; k < a.length; k++) mean += k * a[k];
      bound += conc[i] * mean;
    }
    for (let i = 0; i < metals.length; i++) bound += (mConc[i] * mKa[i]) / (mKa[i] + h);
    return h - kw / h - bound - target;
  };
  let lo = -16;
  let hi = 1.6;
  // Warm start around the last solution.
  if (Number.isFinite(c.h) && c.h > 0) {
    const l = Math.log10(c.h);
    const a = Math.max(lo, l - 0.6);
    const b = Math.min(hi, l + 0.6);
    if (f(a) < 0 && f(b) > 0) {
      lo = a;
      hi = b;
    }
  }
  for (let i = 0; i < 48; i++) {
    const mid = 0.5 * (lo + hi);
    if (f(mid) > 0) hi = mid;
    else lo = mid;
    if (hi - lo < 1e-6) break;
  }
  const h = Math.pow(10, 0.5 * (lo + hi));
  c.h = h;
  sysIds.forEach((s, i) => (alpha[s] = alphas(kas[i], h)));
  metals.forEach((m, i) => (free[m] = h / (h + mKa[i])));
  return { V, h, oh: kw / h, kw, alpha, free, hasWater };
}

/** Concentration (mol/L in its phase) of a term, given a solved state. */
export function termConc(c: Contents, aq: AqState, t: PTerm, Vorg: number, Vhead: number, T: number): number {
  switch (t.kind) {
    case 'H':
      return aq.hasWater ? aq.h : 0;
    case 'OH':
      return aq.hasWater ? aq.oh : 0;
    case 'W':
      return aq.hasWater ? 55.3 : 0;
    case 'ion':
      return ((c.ions[t.id] ?? 0) * (aq.free[t.id] ?? 1)) / aq.V;
    case 'form': {
      const n = c.sys[t.sys] ?? 0;
      if (!n) return 0;
      return (n * (aq.alpha[t.sys]?.[t.k] ?? 0)) / aq.V;
    }
    case 'cx':
      return (c.cx[t.id] ?? 0) / aq.V;
    case 'mol':
      return (c.mol[t.id] ?? 0) / aq.V;
    case 'org':
      return Vorg > 0 ? (c.org[t.id] ?? 0) / Vorg : 0;
    case 'g':
      return ((c.gas[t.id] ?? 0) * 0.082057 * T) / Math.max(Vhead, 1e-6); // partial pressure, atm
    case 's':
      return 1;
  }
}

/** Amount (mol) of a term that can be consumed right now. */
export function termAvail(c: Contents, aq: AqState, t: PTerm): number {
  switch (t.kind) {
    case 'H': {
      if (!aq.hasWater) return 0;
      let bound = 0;
      for (const s in c.sys) {
        const a = aq.alpha[s];
        if (!a) continue;
        const pk = SYS.get(s)!.pKa;
        for (let k = 0; k < a.length - 1; k++) if (pk[k] < 9) bound += c.sys[s] * a[k] * (a.length - 1 - k);
      }
      return aq.h * aq.V + bound;
    }
    case 'OH': {
      if (!aq.hasWater) return 0;
      let base = 0;
      for (const s in c.sys) {
        const a = aq.alpha[s];
        if (!a) continue;
        const pk = SYS.get(s)!.pKa;
        for (let k = 1; k < a.length; k++) if (pk[k - 1] > 6) base += c.sys[s] * a[k] * k;
      }
      return aq.oh * aq.V + base;
    }
    case 'W':
      return Math.max(0, c.W - (aq.hasWater ? aq.oh * aq.V : 0));
    case 'ion':
      return c.ions[t.id] ?? 0;
    case 'form':
      return (c.sys[t.sys] ?? 0) * Math.max(aq.alpha[t.sys]?.[t.k] ?? 0, 0.05);
    case 'cx':
      return c.cx[t.id] ?? 0;
    case 'mol':
      return c.mol[t.id] ?? 0;
    case 'org':
      return c.org[t.id] ?? 0;
    case 'g':
      return c.gas[t.id] ?? 0;
    case 's': {
      const e = c.solids[t.id];
      return e ? e.n + e.nl : 0;
    }
  }
}

/** Adds `a` mol of a term (negative removes). */
export function applyTerm(c: Contents, t: PTerm, a: number, susp = 0.6) {
  switch (t.kind) {
    case 'H':
      c.TOTH += a;
      return;
    case 'OH':
      c.W += a;
      c.TOTH -= a;
      return;
    case 'W':
      c.W += a;
      return;
    case 'ion':
      c.ions[t.id] = (c.ions[t.id] ?? 0) + a;
      return;
    case 'form':
      c.sys[t.sys] = (c.sys[t.sys] ?? 0) + a;
      c.TOTH -= t.k * a;
      return;
    case 'cx':
      c.cx[t.id] = (c.cx[t.id] ?? 0) + a;
      return;
    case 'mol':
      c.mol[t.id] = (c.mol[t.id] ?? 0) + a;
      return;
    case 'org':
      c.org[t.id] = (c.org[t.id] ?? 0) + a;
      return;
    case 'g':
      c.gas[t.id] = (c.gas[t.id] ?? 0) + a;
      return;
    case 's': {
      const e = c.solids[t.id];
      if (a >= 0) {
        if (e) {
          const tot = e.n + e.nl + a;
          e.susp = (e.susp * (e.n + e.nl) + susp * a) / tot;
          e.area = (e.area * (e.n + e.nl) + 6 * a) / tot;
          e.n += a;
        } else c.solids[t.id] = { n: a, nl: 0, area: 6, susp };
      } else if (e) {
        // remove from solid first, then molten
        let r = -a;
        const fromS = Math.min(e.n, r);
        e.n -= fromS;
        r -= fromS;
        e.nl = Math.max(0, e.nl - r);
      }
      return;
    }
  }
}

/**
 * Chemical enthalpy of the contents (kJ), Σ n·ΔHf over every species in its phase.
 * Changes in this quantity between two states are the heat absorbed (positive) by chemistry and phase changes.
 */
export function chemEnthalpy(c: Contents, aq: AqState): number {
  let H = 0;
  if (aq.hasWater) {
    const nOH = aq.oh * aq.V;
    H += (c.W - nOH) * DHF_WATER + nOH * DHF_OH;
  } else {
    H += c.W * DHF_WATER;
  }
  for (const k in c.ions) {
    H += c.ions[k] * AQ.get(k)!.dHf;
    const f = aq.free?.[k];
    if (f !== undefined) H += c.ions[k] * (1 - f) * HYDROLYSIS[k].dH;
  }
  for (const s in c.sys) {
    const sy = SYS.get(s)!;
    const a = aq.alpha[s] ?? alphas(systemKa(s, 298.15), Number.isFinite(aq.h) ? aq.h : 1e-7);
    for (let k = 0; k < sy.forms.length; k++) H += c.sys[s] * a[k] * AQ.get(sy.forms[k])!.dHf;
  }
  for (const k in c.cx) H += c.cx[k] * (COMPLEX_DHF.get(k) ?? 0);
  for (const k in c.mol) H += c.mol[k] * dHfMol(k);
  for (const k in c.org) H += c.org[k] * dHfOrg(k);
  for (const k in c.solids) {
    const e = c.solids[k];
    H += e.n * dHfSolid(k) + e.nl * dHfMolten(k);
  }
  for (const k in c.gas) H += c.gas[k] * dHfGas(k);
  return H;
}

export function pH(c: Contents): number {
  return Number.isFinite(c.h) && c.h > 0 ? -Math.log10(c.h) : NaN;
}
