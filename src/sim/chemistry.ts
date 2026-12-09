import { AQ, COMPLEX_LIST, DISS, parseAqRef, R, SUB, SYS, type DissEq, type PTerm } from '../chem/registry';
import { RULES, type Rule } from '../chem/reactions';
import { applyTerm, chemEnthalpy, solveAqueous, termAvail, termConc, type AqState } from './aqueous';
import { orgVolumeML, tidy, type Contents } from './contents';

export interface ChemContext {
  T: number;
  dt: number;
  /** Headspace volume, L. */
  Vhead: number;
  /** Stirring/agitation factor ≥ 1. */
  stir: number;
  /** Temperature of a flame or burning spot inside the vessel (0 if none). */
  hotspotT: number;
}

export interface ChemResult {
  /** Heat released into the contents, J (negative = absorbed). */
  heat: number;
  /** Heat lost directly as light and hot gas, J. */
  lost: number;
  /** Active kinetic processes this step: rule id → rate (mol/s). */
  rates: Record<string, number>;
  /** Gas formed inside the liquid (mol), shows as bubbles. */
  bubbles: number;
  /** Peak surface power of reactive metals (W), for ignition. */
  hotspot: number;
  /** Flame colours of processes that burn visibly. */
  flames: string[];
  /** Dissolution (+) / precipitation (−) rates by substance, mol/s. */
  diss: Record<string, number>;
  aq: AqState;
}

const PRESENT_EPS = 1e-12;

function termPresent(c: Contents, t: PTerm, aq: AqState): boolean {
  switch (t.kind) {
    case 'H':
    case 'OH':
    case 'W':
      return aq.hasWater;
    case 'ion':
      return (c.ions[t.id] ?? 0) > PRESENT_EPS;
    case 'form':
      return (c.sys[t.sys] ?? 0) > PRESENT_EPS;
    case 'cx':
      return (c.cx[t.id] ?? 0) > PRESENT_EPS;
    case 'mol':
      return (c.mol[t.id] ?? 0) > PRESENT_EPS;
    case 'org':
      return (c.org[t.id] ?? 0) > PRESENT_EPS;
    case 'g':
      return (c.gas[t.id] ?? 0) > PRESENT_EPS;
    case 's': {
      const e = c.solids[t.id];
      return !!e && e.n + e.nl > PRESENT_EPS;
    }
  }
}

function surface(c: Contents, id: string): number {
  const e = c.solids[id];
  if (!e) return 0;
  return Math.pow(e.n + e.nl, 2 / 3) * e.area;
}

function waterPresent(c: Contents, aq: AqState) {
  return aq.hasWater && c.W > 1e-4;
}

/** Runs one chemistry substep on the contents in place. */
// With thousands of rules, only the ones whose key reactant is actually in the vessel are looked at: each rule is filed
// under one reactant it cannot run without, and the vessel's contents pick out the candidates.
const RULE_INDEX = new Map<string, number[]>();
const RULE_ANY: number[] = [];
RULES.forEach((rule, i) => {
  const t = rule.r.find((q) => q.kind === 's' || q.kind === 'g' || q.kind === 'org' || q.kind === 'mol') ?? rule.r.find((q) => q.kind === 'ion' || q.kind === 'cx');
  if (!t || !('id' in t)) {
    RULE_ANY.push(i);
    return;
  }
  const key = `${t.kind}:${t.id}`;
  const l = RULE_INDEX.get(key);
  if (l) l.push(i);
  else RULE_INDEX.set(key, [i]);
});
function candidateRules(c: Contents): Rule[] {
  const idx = new Set<number>(RULE_ANY);
  const add = (key: string) => {
    const l = RULE_INDEX.get(key);
    if (l) for (const i of l) idx.add(i);
  };
  for (const k in c.solids) add('s:' + k);
  for (const k in c.org) add('org:' + k);
  for (const k in c.gas) add('g:' + k);
  for (const k in c.mol) add('mol:' + k);
  for (const k in c.ions) add('ion:' + k);
  for (const k in c.cx) add('cx:' + k);
  return [...idx].sort((a, b) => a - b).map((i) => RULES[i]);
}

const DISS_BY_KEY = new Map<string, number[]>();
const DISS_ALWAYS: number[] = [];
{
  const addIdx = (key: string, i: number) => {
    const l = DISS_BY_KEY.get(key);
    if (l) l.push(i);
    else DISS_BY_KEY.set(key, [i]);
  };
  DISS.forEach((eq, i) => {
    addIdx(`${eq.from}:${eq.sub}`, i);
    const req = eq.products.find((p) => p.kind === 'ion' || p.kind === 'cx' || p.kind === 'form' || p.kind === 'mol' || p.kind === 'org');
    if (!req) DISS_ALWAYS.push(i);
    else addIdx(req.kind === 'form' ? 'sys:' + req.sys : `${req.kind}:${req.id}`, i);
  });
}
function candidateDiss(c: Contents): DissEq[] {
  const idx = new Set<number>(DISS_ALWAYS);
  const add = (key: string) => {
    const l = DISS_BY_KEY.get(key);
    if (l) for (const i of l) idx.add(i);
  };
  for (const k in c.solids) add('s:' + k);
  for (const k in c.mol) add('mol:' + k);
  for (const k in c.gas) add('g:' + k);
  for (const k in c.ions) add('ion:' + k);
  for (const k in c.cx) add('cx:' + k);
  for (const k in c.sys) add('sys:' + k);
  for (const k in c.org) add('org:' + k);
  return [...idx].sort((a, b) => a - b).map((i) => DISS[i]);
}

const CX_BY_KEY = new Map<string, number[]>();
{
  const addIdx = (key: string, i: number) => {
    const l = CX_BY_KEY.get(key);
    if (l) l.push(i);
    else CX_BY_KEY.set(key, [i]);
  };
  COMPLEX_LIST.forEach((cx, i) => {
    addIdx('cx:' + cx.id, i);
    addIdx(cx.metal.startsWith('mol:') ? cx.metal : 'ion:' + cx.metal, i);
  });
}
function candidateComplexes(c: Contents) {
  const idx = new Set<number>();
  const add = (key: string) => {
    const l = CX_BY_KEY.get(key);
    if (l) for (const i of l) idx.add(i);
  };
  for (const k in c.cx) if ((c.cx[k] ?? 0) > 0) add('cx:' + k);
  for (const k in c.ions) if ((c.ions[k] ?? 0) > 0) add('ion:' + k);
  for (const k in c.mol) if ((c.mol[k] ?? 0) > 0) add('mol:' + k);
  return [...idx].sort((a, b) => a - b).map((i) => COMPLEX_LIST[i]);
}

/**
 * Gases dissolving in non-aqueous solvents (Henry's law): solubility in mol per mL of solvent per atm at 25 °C, and the heat of
 * solution in kJ/mol (negative: gas dissolves with heat release and is less soluble when hot). Acetylene is very soluble in
 * dimethylformamide and acetone, which is how it is stored safely in cylinders. Values are literature-order estimates.
 */
const SOLVENT_GAS: Record<string, Record<string, [number, number]>> = {
  dmf: { C2H2: [1.2e-3, -20], CO2: [2.2e-4, -15] },
  acetone: { C2H2: [1.0e-3, -20], CO2: [2.5e-4, -14] },
  dmso: { C2H2: [7e-4, -20], CO2: [1.5e-4, -14] },
  methanol: { C2H2: [3e-4, -18], CO2: [2.3e-4, -14] },
  ethanol: { C2H2: [2.5e-4, -18], CO2: [2.0e-4, -14] },
};
const SOLVENT_GASES = new Set(Object.values(SOLVENT_GAS).flatMap((m) => Object.keys(m)));

/** Returns the heat released (J). */
function solventGasStep(c: Contents, ctx: ChemContext): number {
  let heat = 0;
  const T = ctx.T;
  const solvents = Object.keys(SOLVENT_GAS).filter((s) => (c.mol[s] ?? 0) > 1e-9);
  for (const g of SOLVENT_GASES) {
    const dissolved = c.mol[g] ?? 0;
    const gas = c.gas[g] ?? 0;
    if (dissolved <= 0 && gas <= 0) continue;
    let target = 0;
    let dH = -18;
    const p = (gas * 0.082057 * T) / Math.max(ctx.Vhead, 1e-6);
    for (const s of solvents) {
      const row = SOLVENT_GAS[s][g];
      if (!row) continue;
      const sub = SUB.get(s)!;
      const vol = ((c.mol[s] ?? 0) * sub.mm) / (sub.density ?? 1);
      const S = row[0] * Math.exp((-row[1] * 1000 / 8.314) * (1 / T - 1 / 298.15));
      target += S * vol * p;
      dH = row[1];
    }
    if (target <= 0 && dissolved <= 0) continue;
    let dn = (target - dissolved) * Math.min(1, (ctx.dt * ctx.stir) / 15);
    dn = dn > 0 ? Math.min(dn, gas * 0.95) : Math.max(dn, -dissolved);
    if (!Number.isFinite(dn) || dn === 0) continue;
    c.gas[g] = gas - dn;
    c.mol[g] = dissolved + dn;
    heat += -dn * dH * 1000;
  }
  return heat;
}

export function chemStep(c: Contents, ctx: ChemContext): ChemResult {
  const { T, dt } = ctx;
  let aq = solveAqueous(c, T);
  const H0 = chemEnthalpy(c, aq);
  const Vorg = orgVolumeML(c) / 1000;
  const rates: Record<string, number> = {};
  let lost = 0;
  let bubbles = 0;
  let hotspot = 0;
  const flames: string[] = [];
  const diss: Record<string, number> = {};
  const liquidPresent = aq.hasWater || Vorg > 1e-6;
  const pH = aq.hasWater ? -Math.log10(aq.h) : NaN;

  // ── Kinetic rules ──
  for (const rule of candidateRules(c)) {
    if (!rulePossible(c, rule, aq)) continue;
    if (rule.dry && waterPresent(c, aq)) continue;
    if (rule.maxPH !== undefined && !(pH <= rule.maxPH)) continue;
    if (rule.minPH !== undefined && !(pH >= rule.minPH)) continue;
    const Teff = rule.ignitable && ctx.hotspotT > T ? ctx.hotspotT : T;
    let k = rule.A * Math.exp((-rule.Ea * 1000) / (R * Teff));
    if (rule.kmax !== undefined) k = Math.min(k, rule.kmax);
    let rate = k;
    for (let i = 0; i < rule.r.length; i++) {
      const o = rule.rOrders[i];
      if (o) rate *= Math.pow(Math.max(termConc(c, aq, rule.r[i], Vorg, ctx.Vhead, T), 0), o);
    }
    for (let i = 0; i < rule.c.length; i++) {
      const t = rule.c[i];
      if (t.kind === 's') rate *= surface(c, t.id);
      else rate *= Math.pow(Math.max(termConc(c, aq, t, Vorg, ctx.Vhead, T), 0), rule.cOrders[i]);
    }
    if (rule.solidTerm >= 0) {
      rate *= surface(c, (rule.r[rule.solidTerm] as { id: string }).id);
      if (rule.kind !== 'combustion' && rule.kind !== 'decomposition' && rule.kind !== 'thermite') rate *= Math.sqrt(ctx.stir);
    } else if (rule.solidCat < 0) {
      // Homogeneous: concentration rate × volume of the phase it runs in.
      const inGas = rule.r.every((t) => t.kind === 'g');
      rate *= inGas ? ctx.Vhead : Math.max(aq.V, Vorg);
    }
    if (rule.K !== undefined) {
      // Reversible: slow down near equilibrium (mole-number quotient).
      let Q = 1;
      for (const t of rule.p) Q *= Math.max(termAvail(c, aq, t), 1e-12) ** t.nu;
      for (const t of rule.r) Q /= Math.max(termAvail(c, aq, t), 1e-12) ** t.nu;
      rate *= 1 - Q / rule.K;
    }
    // powders in separate layers only react where the layers touch, until they are mixed (molten metal wets everything)
    if (c.mix !== undefined && c.mix < 1) {
      let ns = 0;
      let molten = false;
      for (const t of rule.r) {
        if (t.kind !== 's') continue;
        ns++;
        const e = c.solids[t.id];
        if (e && e.nl > 0.05 * (e.n + e.nl)) molten = true;
      }
      if (ns >= 2 && !molten) rate *= 0.02 + 0.98 * c.mix;
    }
    if (!(rate > 0)) continue;
    let xi = rate * dt;
    for (const t of rule.r) xi = Math.min(xi, (0.5 * termAvail(c, aq, t)) / t.nu);
    if (!(xi > 0)) continue;
    for (const t of rule.r) applyTerm(c, t, -t.nu * xi);
    for (const t of rule.p) applyTerm(c, t, t.nu * xi);
    rates[rule.id] = xi / dt;
    const power = (-rule.dH * 1000 * xi) / dt;
    if (rule.heatFraction !== undefined && rule.heatFraction < 1 && power > 0) lost += power * dt * (1 - rule.heatFraction);
    if (liquidPresent) for (const t of rule.p) if (t.kind === 'g' && rule.kind !== 'combustion') bubbles += t.nu * xi;
    if (rule.hotspot && power > 0) hotspot = Math.max(hotspot, power * rule.hotspot);
    if (rule.flame && (rule.kind === 'combustion' || rule.kind === 'thermite' || rule.kind === 'halogenation') && xi / dt > 2e-6) flames.push(rule.flame);
  }

  // ── Dissolution, precipitation and crystallisation ──
  aq = solveAqueous(c, T);
  if (aq.hasWater) {
    const kgW = Math.max((c.W - aq.oh * aq.V) * 0.018015, 1e-7);
    const toMolal = aq.V / kgW;
    for (const eq of candidateDiss(c)) {
      const r = dissolutionStep(c, aq, eq, ctx, toMolal, kgW, Vorg);
      if (r.d !== 0) diss[eq.sub] = r.d / dt;
      bubbles += r.bubbles;
    }
    // Complex formation is fast compared with everything else: let it settle.
    for (let i = 0; i < 3; i++) {
      if (!candidateComplexes(c).length) break;
      complexStep(c, aq, ctx);
      aq = solveAqueous(c, T);
    }
  }
  const solvHeat = solventGasStep(c, ctx);
  tidy(c);
  aq = solveAqueous(c, T);
  const H1 = chemEnthalpy(c, aq);
  const heat = (H0 - H1) * 1000 - lost + solvHeat;
  c.bub = undefined;
  return { heat, lost, rates, bubbles, hotspot, flames, diss, aq };
}

function rulePossible(c: Contents, rule: Rule, aq: AqState) {
  for (const t of rule.r) if (!termPresent(c, t, aq)) return false;
  for (const t of rule.c) if (!termPresent(c, t, aq)) return false;
  return true;
}

function sourceAmount(c: Contents, eq: DissEq): number {
  if (eq.from === 's') {
    const e = c.solids[eq.sub];
    return e ? e.n : 0;
  }
  if (eq.from === 'mol') return c.mol[eq.sub] ?? 0;
  return c.gas[eq.sub] ?? 0;
}

/** Returns the amount dissolved (negative: precipitated) and gas released as bubbles (mol). */
function dissolutionStep(
  c: Contents,
  aq: AqState,
  eq: DissEq,
  ctx: ChemContext,
  toMolal: number,
  kgW: number,
  Vorg: number,
): { d: number; bubbles: number } {
  const none = { d: 0, bubbles: 0 };
  const src = sourceAmount(c, eq);
  // Q from current molalities; skip if no source and some product absent.
  let Q = 1;
  let limit = Infinity;
  for (const p of eq.products) {
    let m: number;
    if (p.kind === 'org') m = Vorg > 0 ? (c.org[p.id] ?? 0) / Vorg : 0;
    else m = termConc(c, aq, p, Vorg, ctx.Vhead, ctx.T) * toMolal;
    if (m <= 0) {
      Q = 0;
      limit = 0;
      break;
    }
    Q *= Math.pow(m, p.nu);
    limit = Math.min(limit, termAvail(c, aq, p) / p.nu);
  }
  if (src <= 0 && Q === 0) return none;
  if (eq.from === 'g' && Q > 0) {
    // Gases that dissolve as ions (HCl) need activity coefficients: concentrated acid fumes, dilute does not.
    const I = ionicStrength(c, aq) * toMolal;
    const sq = Math.sqrt(I);
    const logG = -0.51 * (sq / (1 + sq)) + 0.13 * I;
    for (const p of eq.products) {
      if (p.kind === 'H' || p.kind === 'OH' || p.kind === 'ion') Q *= Math.pow(10, logG * p.nu);
    }
  }
  let K = eq.K(ctx.T);
  if (eq.from === 'g') {
    const p = ((c.gas[eq.sub] ?? 0) * 0.082057 * ctx.T) / Math.max(ctx.Vhead, 1e-6);
    K *= Math.max(p, c.bub?.[eq.sub] ? 1 : 0, 1e-12);
  }
  const r = Q / K;
  const nu = eq.nuTotal;
  const speed = eq.rate * ctx.stir * Math.exp(-2500 / ctx.T + 2500 / 298);
  let d = 0;
  if (r < 1 && src > 0) {
    const scale = Math.pow(K, 1 / nu) * kgW;
    let tau = 2.5;
    if (eq.from === 's') {
      const e = c.solids[eq.sub]!;
      tau = 4 / Math.max(0.2, e.area);
    } else if (eq.from === 'g') tau = 1.5;
    else tau = 0.4;
    d = (1 - Math.pow(r, 1 / nu)) * Math.max(scale, 1e-9) * Math.min(0.3, (ctx.dt * speed) / tau);
    d = Math.min(d, src);
    if (eq.from === 's') {
      // Surface-limited dissolution. Sparingly soluble solids can still dissolve fast when the ions are consumed
      // (acid attacking a carbonate, ammonia complexing copper): try the surface rate, then back off any overshoot.
      const e = c.solids[eq.sub]!;
      const S = Math.pow(e.n, 2 / 3) * e.area;
      const dSurf = Math.min(src, (1 - Math.pow(r, 1 / nu)) * 0.004 * S * speed * ctx.dt);
      if (dSurf > d * 1.5) {
        applyDiss(c, eq, dSurf);
        let aq2 = solveAqueous(c, ctx.T);
        for (let i = 0; i < 4; i++) {
          complexStep(c, aq2, ctx);
          aq2 = solveAqueous(c, ctx.T);
        }
        const kg2 = Math.max((c.W - aq2.oh * aq2.V) * 0.018015, 1e-7);
        const r2 = quotient(c, aq2, eq, ctx, aq2.V / kg2, Vorg) / K;
        let net = dSurf;
        if (r2 > 1) {
          let back = dSurf * (1 - Math.pow(r2, -1 / nu));
          for (const p of eq.products) back = Math.min(back, (0.98 * termAvail(c, aq2, p)) / p.nu);
          back = Math.max(0, back);
          applyDiss(c, eq, -back);
          net -= back;
        }
        return { d: net, bubbles: 0 };
      }
    }
  } else if (r > 1) {
    if (eq.supersat >= 1e9) return none; // forms only by other routes (e.g. CuO from heating Cu(OH)₂)
    const nucleate = eq.from !== 's' || r > eq.supersat || (c.solids[eq.sub]?.n ?? 0) > 1e-9 || hasSeed(c, eq);
    if (!nucleate) return none;
    // A gas that is only mildly supersaturated leaves an open vessel slowly (soda stays fizzy for hours); heat and stirring speed it up.
    // (Above one atmosphere of equilibrium pressure it froths out at once.)
    const gasTau = Q / eq.K(ctx.T) > 1 ? 0.6 : 0.6 + (150 * Math.max(0, 370 - ctx.T)) / 72 / (0.3 + ctx.stir);
    const tau = eq.from === 's' ? (K < 1e-3 ? 0.25 : 2.5) : eq.from === 'g' && eq.products.every((p) => p.kind !== 'ion' && p.kind !== 'H' && p.kind !== 'OH') ? gasTau : 0.6;
    d = -(1 - Math.pow(r, -1 / nu)) * limit * Math.min(0.35, ctx.dt / tau);
    if (eq.from === 'g') {
      // Only as much gas leaves as the headspace needs to reach its equilibrium partial pressure.
      const RT = 0.082057 * ctx.T;
      const pNow = ((c.gas[eq.sub] ?? 0) * RT) / Math.max(ctx.Vhead, 1e-6);
      const pEq = (Q / eq.K(ctx.T)) * (pNow > 0 ? 1 : 1);
      const need = Math.max(0, ((pEq - pNow) * ctx.Vhead) / RT);
      d = Math.max(d, -need * Math.min(1, ctx.dt / 0.5) - (pEq > 1.02 ? limit * 0.05 : 0));
    }
  }
  if (d === 0 || !Number.isFinite(d)) return none;
  applyDiss(c, eq, d, K);
  return { d, bubbles: eq.from === 'g' && d < 0 ? -d : 0 };
}

function quotient(c: Contents, aq: AqState, eq: DissEq, ctx: ChemContext, toMolal: number, Vorg: number): number {
  let Q = 1;
  for (const p of eq.products) {
    const m = p.kind === 'org' ? (Vorg > 0 ? (c.org[p.id] ?? 0) / Vorg : 0) : termConc(c, aq, p, Vorg, ctx.Vhead, ctx.T) * toMolal;
    if (m <= 0) return 0;
    Q *= Math.pow(m, p.nu);
  }
  return Q;
}

/** Dissolves d mol (negative: precipitates). */
function applyDiss(c: Contents, eq: DissEq, d: number, K?: number) {
  if (eq.from === 's') {
    applyTerm(c, { kind: 's', id: eq.sub, nu: 1 }, -d, eq.supersat > 1e6 ? 0 : 0.85);
    if (d < 0 && K !== undefined) {
      // Freshly formed precipitate is a fine suspended powder; slow crystallisation gives crystals.
      const e = c.solids[eq.sub]!;
      if (K < 1e-3) e.area = Math.max(e.area, 6);
      else e.area = Math.min(e.area, 2.5);
    }
  } else if (eq.from === 'mol') c.mol[eq.sub] = (c.mol[eq.sub] ?? 0) - d;
  else c.gas[eq.sub] = (c.gas[eq.sub] ?? 0) - d;
  for (const p of eq.products) applyTerm(c, p, p.nu * d);
  c.W += eq.water * d;
}

function ionicStrength(c: Contents, aq: AqState): number {
  let I = (aq.h + aq.oh) / 2;
  for (const k in c.ions) {
    const z = AQ.get(k)?.charge ?? 1;
    I += (0.5 * z * z * c.ions[k]) / aq.V;
  }
  for (const s in c.sys) {
    const sy = SYS.get(s)!;
    const al = aq.alpha[s];
    if (!al) continue;
    for (let k = 0; k < al.length; k++) {
      const z = AQ.get(sy.forms[k])!.charge;
      if (z) I += (0.5 * z * z * c.sys[s] * al[k]) / aq.V;
    }
  }
  return Math.min(I, 30);
}

/** Any solid crystals of a salt sharing the same products act as seeds (e.g. anhydrous vs hydrate). */
function hasSeed(c: Contents, eq: DissEq): boolean {
  for (const k in c.solids) {
    if (k === eq.sub) continue;
    const s = SUB.get(k);
    // Sand, boiling chips and other insoluble grit help nucleation too.
    if (s && (k === 'sio2' || k === 'graphite')) return true;
  }
  return false;
}

const LIG_CACHE = new Map<string, PTerm>();
function ligandTerm(id: string): PTerm {
  let t = LIG_CACHE.get(id);
  if (!t) {
    t = parseAqRef(id, 1);
    LIG_CACHE.set(id, t);
  }
  return t;
}

function complexStep(c: Contents, aq: AqState, ctx: ChemContext) {
  for (const cx of candidateComplexes(c)) {
    const metal = ligandTerm(cx.metal);
    const lig = ligandTerm(cx.ligand);
    const nCx = c.cx[cx.id] ?? 0;
    const mc = termConc(c, aq, metal, 0, ctx.Vhead, ctx.T);
    const lc = termConc(c, aq, lig, 0, ctx.Vhead, ctx.T);
    if (nCx <= 0 && (mc <= 0 || lc <= 0)) continue;
    const beta = Math.pow(10, cx.logBeta) * Math.exp(((-cx.dH * 1000) / R) * (1 / ctx.T - 1 / 298.15));
    const cc = nCx / aq.V;
    const lhs = Math.log10(Math.max(beta * mc * Math.pow(lc, cx.n), 1e-300));
    const rhs = Math.log10(Math.max(cc, 1e-300));
    const drive = lhs - rhs; // > 0: more complex should form
    if (Math.abs(drive) < 0.01) continue;
    const step = Math.max(-0.8, Math.min(0.8, drive / (cx.n + 1)));
    let d: number;
    if (step > 0) {
      const avail = Math.min(termAvail(c, aq, metal), termAvail(c, aq, lig) / cx.n);
      d = step * avail;
    } else {
      d = step * nCx;
    }
    if (!Number.isFinite(d) || d === 0) continue;
    applyTerm(c, metal, -d);
    applyTerm(c, lig, -cx.n * d);
    c.cx[cx.id] = nCx + d;
  }
  // Iodine partition between water and an organic layer (K_D ≈ 40 for hexane).
  const I2w = c.mol.I2 ?? 0;
  const I2o = c.org.I2 ?? 0;
  if (I2w + I2o > 0) {
    let orgVol = 0;
    for (const k in c.org) if (k !== 'I2') orgVol += c.org[k];
    if (orgVol > 1e-6) {
      const Vo = orgVolumeML(c) / 1000;
      const total = I2w + I2o;
      const eqOrg = (total * 40 * Vo) / (40 * Vo + aq.V);
      const d = (eqOrg - I2o) * Math.min(0.3, (ctx.dt * ctx.stir) / 6);
      c.org.I2 = I2o + d;
      c.mol.I2 = I2w - d;
    }
  }
}
