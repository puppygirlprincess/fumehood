import { liqProps, psatLiq } from '../chem/liquefaction';
import { dHfGas, dHfMol, dHfOrg, dHfSolid, fusionEnthalpy, psat, psatSolid, psatWater, SUB, VOLATILE_MOL, VOLATILE_ORG } from '../chem/registry';
import { solveAqueous, type AqState } from './aqueous';
import { addSolid, heatCapacity, tidy, type Contents } from './contents';

export const RL = 0.082057; // L·atm/(mol·K)

export interface Volatile {
  id: string;
  ph: 'W' | 'mol' | 'org' | 's';
  P: number; // equilibrium partial pressure, atm
  dHv: number; // kJ/mol
  avail: number; // mol in the condensed phase
}

function vanLaar(A: number, B: number, x1: number, x2: number): [number, number] {
  if (A * B <= 0 || x1 + x2 <= 0) return [1, 1];
  const d = A * x1 + B * x2;
  const g1 = A * Math.pow((B * x2) / d, 2);
  const g2 = B * Math.pow((A * x1) / d, 2);
  return [Math.exp(g1), Math.exp(g2)];
}

/** Equilibrium vapour pressures of everything volatile in the contents at temperature T. */
export function volatiles(c: Contents, T: number, aq: AqState): Volatile[] {
  const out: Volatile[] = [];
  const Wact = Math.max(0, c.W - (aq.hasWater ? aq.oh * aq.V : 0));
  let N = Wact;
  for (const k in c.mol) N += c.mol[k];
  for (const k in c.ions) N += c.ions[k];
  for (const k in c.sys) N += c.sys[k];
  for (const k in c.cx) N += c.cx[k];
  if (N > 1e-12) {
    const xw = Wact / N;
    let lnGw = 0;
    let orgX = 0;
    for (const k in c.mol) if (SUB.get(k)?.vanLaar) orgX += c.mol[k] / N;
    for (const k in c.mol) {
      if (!VOLATILE_MOL.has(k)) continue;
      const s = SUB.get(k)!;
      const xi = c.mol[k] / N;
      let g = 1;
      if (s.vanLaar && xw > 0) {
        const [g1, g2] = vanLaar(s.vanLaar[0], s.vanLaar[1], xi, xw);
        g = g1;
        if (orgX > 0) lnGw += (xi / orgX) * Math.log(g2);
      }
      const P = xi * g * psat(k, T);
      if (P > 1e-9) out.push({ id: k, ph: 'mol', P, dHv: dHfGas(k) - dHfMol(k), avail: c.mol[k] });
    }
    if (Wact > 1e-9) out.push({ id: 'water', ph: 'W', P: xw * Math.exp(lnGw) * psatWater(T), dHv: 44.0, avail: Wact });
  }
  let No = 0;
  for (const k in c.org) No += c.org[k];
  if (No > 1e-12) {
    for (const k in c.org) {
      if (!VOLATILE_ORG.has(k)) continue;
      const P = (c.org[k] / No) * psat(k, T);
      if (P > 1e-9) out.push({ id: k, ph: 'org', P, dHv: dHfGas(k) - dHfOrg(k), avail: c.org[k] });
    }
  }
  for (const k in c.solids) {
    const s = SUB.get(k)!;
    // ice sublimes into water vapour (freeze drying): vapour pressure over ice, 51 kJ/mol
    if (k === 'ice') {
      const e = c.solids[k];
      if (T < 273.15 && e.n > 0) out.push({ id: 'ice', ph: 's', P: psatWater(T), dHv: 51, avail: e.n });
      continue;
    }
    if (s.dHfGas === undefined || !s.bp || s.state === 'l') continue;
    if (s.mp && T >= s.mp) continue;
    const e = c.solids[k];
    if (e.n <= 0) continue;
    const P = psatSolid(k, T);
    if (P > 1e-9) out.push({ id: k, ph: 's', P, dHv: dHfGas(k) - dHfSolid(k), avail: e.n });
  }
  return out;
}

function totalP(c: Contents, T: number, aq: AqState): number {
  let p = 0;
  for (const v of volatiles(c, T, aq)) if (v.ph !== 's') p += v.P;
  return p;
}

function removeCondensed(c: Contents, v: Volatile, n: number) {
  if (v.ph === 'W') c.W -= n;
  else if (v.ph === 'mol') c.mol[v.id] -= n;
  else if (v.ph === 'org') c.org[v.id] -= n;
  else c.solids[v.id].n -= n;
}

/** Puts condensed `id` into the phase it belongs in at temperature T. Returns the molar enthalpy of that phase. */
export function condenseInto(c: Contents, id: string, n: number, T: number): number {
  if (id === 'water') {
    if (T < 273.15) {
      addSolid(c, 'ice', n, 1);
      return dHfSolid('ice');
    }
    c.W += n;
    return -285.83;
  }
  const s = SUB.get(id)!;
  if (s.state === 'g') {
    if (id === 'CO2' && T < 216.6) {
      addSolid(c, 'dry_ice', n, 2);
      return dHfSolid('dry_ice');
    }
    if (liqProps(id, s)) {
      c.org[id] = (c.org[id] ?? 0) + n;
      return dHfOrg(id);
    }
  }
  if (s.mp && T < s.mp) {
    addSolid(c, id, n, 2);
    return dHfSolid(id);
  }
  if (s.miscible) {
    c.mol[id] = (c.mol[id] ?? 0) + n;
    return dHfMol(id);
  }
  c.org[id] = (c.org[id] ?? 0) + n;
  return dHfOrg(id);
}

export interface PhysicsEnv {
  dt: number;
  /** Is the headspace vented (open neck, or a connected condenser)? */
  vented: boolean;
  Pext: number;
  Vhead: number; // L
  stir: number;
  nucleation: boolean; // boiling chips, stirring, solids present …
  superheat: number;
  cpVessel: number;
  /** Most vapour (mol) boiling may produce this step, when the vapour cannot escape freely. */
  maxVapour?: number;
}

export interface PhysicsResult {
  T: number;
  boiling: boolean;
  bump: number; // mol vapour released in a bump (0 if none)
  vapour: number; // mol vapour produced this step
  freezing: boolean;
}

/**
 * Melting/freezing and evaporation/condensation/boiling at the current temperature.
 * Latent heats move T; contents change in place.
 */
export function phaseStep(c: Contents, T: number, wasBoiling: boolean, env: PhysicsEnv): PhysicsResult {
  const { dt } = env;
  let Cp = heatCapacity(c) + env.cpVessel;
  let aq = solveAqueous(c, T);
  let freezing = false;

  // ── Melting and freezing ──
  const kMelt = 25; // W/K per unit surface
  for (const id in c.solids) {
    const e = c.solids[id];
    const s = SUB.get(id)!;
    if (id === 'ice') {
      // Freezing point lowered by dissolved particles (≈ 1.86 K·kg/mol).
      const Tm = 273.15 - freezingDepression(c, aq);
      if (T > Tm && e.n > 0) {
        const S = Math.pow(e.n, 2 / 3) * e.area;
        const dn = Math.min(e.n, (Cp * (T - Tm)) / 6010, (kMelt * S * (T - Tm) * dt) / 6010);
        e.n -= dn;
        c.W += dn;
        T -= (dn * 6010) / Cp;
      }
      continue;
    }
    if (!s.mp || s.id === 'dry_ice') continue;
    const L = fusionEnthalpy(s) * 1000;
    if (L <= 0) continue;
    if (T > s.mp && e.n > 0) {
      const S = Math.pow(e.n + e.nl, 2 / 3) * e.area;
      const dn = Math.min(e.n, (Cp * (T - s.mp)) / L, (kMelt * S * (T - s.mp) * dt) / L);
      if (dn > 0) {
        e.n -= dn;
        if (s.state === 'l') {
          if (s.miscible) c.mol[id] = (c.mol[id] ?? 0) + dn;
          else c.org[id] = (c.org[id] ?? 0) + dn;
        } else if (s.miscible === false) c.org[id] = (c.org[id] ?? 0) + dn;
        else e.nl += dn;
        T -= (dn * L) / Cp;
      }
    } else if (T < s.mp && e.nl > 0) {
      const dn = Math.min(e.nl, (Cp * (s.mp - T)) / L);
      e.nl -= dn;
      e.n += dn;
      T += (dn * L) / Cp;
    }
  }
  // Liquids freezing (water to ice; pure-ish organic liquids and molten solids in the organic layer).
  const Wact = Math.max(0, c.W - (aq.hasWater ? aq.oh * aq.V : 0));
  const Tf = 273.15 - freezingDepression(c, aq);
  if (Wact > 1e-9 && T < Tf) {
    const dn = Math.min(Wact * 0.98, ((Cp * (Tf - T)) / 6010) * Math.min(1, dt / 0.5));
    if (dn > 0) {
      c.W -= dn;
      addSolid(c, 'ice', dn, 1);
      T += (dn * 6010) / Cp;
      freezing = true;
    }
  }
  for (const map of [c.org, c.mol]) {
    let tot = 0;
    for (const k in map) tot += map[k];
    for (const k in map) {
      const s = SUB.get(k)!;
      if (!s.mp || T >= s.mp || map[k] < 0.7 * tot) continue;
      if (map === c.mol && aq.hasWater) continue;
      const L = fusionEnthalpy(s) * 1000;
      if (L <= 0) continue;
      const dn = Math.min(map[k], ((Cp * (s.mp - T)) / L) * Math.min(1, dt / 0.8));
      map[k] -= dn;
      addSolid(c, k, dn, 2);
      T += (dn * L) / Cp;
      freezing = true;
    }
  }
  tidy(c);
  Cp = heatCapacity(c) + env.cpVessel;
  aq = solveAqueous(c, T);

  // ── Vapour–liquid equilibrium ──
  let boiling = false;
  let bump = 0;
  let vapour = 0;
  const vols = volatiles(c, T, aq);
  const Pliq = vols.reduce((a, v) => a + (v.ph === 's' ? 0 : v.P), 0);
  if (env.vented && Pliq >= env.Pext) {
    // Find the boiling point at this composition.
    let lo = Math.max(40, T - 250);
    let hi = T;
    for (let i = 0; i < 40; i++) {
      const mid = 0.5 * (lo + hi);
      if (totalP(c, mid, aq) > env.Pext) hi = mid;
      else lo = mid;
    }
    const Tb = 0.5 * (lo + hi);
    const allow = wasBoiling || env.nucleation ? 0 : env.superheat;
    if (T > Tb + allow) {
      const E = Cp * (T - Tb);
      const atTb = volatiles(c, Tb, aq).filter((v) => v.ph !== 's');
      const Ptot = atTb.reduce((a, v) => a + v.P, 0);
      let denom = 0;
      for (const v of atTb) denom += (v.P / Ptot) * v.dHv * 1000;
      let nTot = denom > 0 ? E / denom : 0;
      if (env.maxVapour !== undefined) nTot = Math.min(nTot, Math.max(0, env.maxVapour));
      let used = 0;
      for (const v of atTb) {
        const n = Math.min((v.P / Ptot) * nTot, v.avail * 0.6);
        if (n <= 0) continue;
        removeCondensed(c, v, n);
        c.gas[v.id] = (c.gas[v.id] ?? 0) + n;
        used += n * v.dHv * 1000;
        vapour += n;
      }
      T = Tb + (E - used) / Cp;
      boiling = true;
      if (!wasBoiling && allow > 0) bump = vapour;
    }
  }
  if (!boiling) {
    const tau = 1.2 / Math.max(1, env.stir);
    const Vh = Math.max(env.Vhead, 1e-5);
    for (const v of vols) {
      // ice sublimes into ordinary water vapour
      const gk = v.id === 'ice' ? 'water' : v.id;
      const pHead = ((c.gas[gk] ?? 0) * RL * T) / Vh;
      let dn = ((v.P - pHead) * Vh) / (RL * T) * Math.min(1, dt / tau);
      if (v.ph === 's' && v.id !== 'ice' && v.P > env.Pext) {
        // Solids that sublime above their sublimation point (dry ice): limited by heat flow into them.
        const e = c.solids[v.id];
        const S = Math.pow(e.n, 2 / 3) * e.area;
        const sp = SUB.get(v.id)!.bp!;
        dn = Math.min(dn, (kMelt * S * Math.max(0, T - sp) * dt) / (v.dHv * 1000) + 1e-6);
        vapour += Math.max(0, dn);
        if (dn > 0 && c.W > 1e-3) (c.bub ??= {})[v.id] = 1;
      }
      if (v.id === 'ice' && dn < 0) continue; // vapour settling back onto ice is handled with the other loose vapours below
      if (dn > 0) dn = Math.min(dn, v.avail * 0.3);
      else dn = Math.max(dn, -(c.gas[v.id] ?? 0));
      if (dn === 0) continue;
      if (dn > 0) {
        removeCondensed(c, v, dn);
        c.gas[gk] = (c.gas[gk] ?? 0) + dn;
        T -= (dn * v.dHv * 1000) / Cp;
      } else {
        const n = -dn;
        c.gas[v.id] -= n;
        const hPhase = condenseInto(c, v.id, n, T);
        T += (n * (dHfGas(v.id) - hPhase) * 1000) / Cp;
      }
    }
    // Vapours with no liquid of their own to sit in: condense if above the pure vapour pressure.
    for (const id in c.gas) {
      if (vols.some((v) => v.id === id)) continue;
      const s = SUB.get(id);
      const lp = s && s.state === 'g' ? liqProps(id, s) : undefined;
      if (!s || (s.state === 'g' && !lp) || (!lp && (s.dHfGas === undefined || !s.bp))) continue;
      if (lp && T >= lp.Tc) continue;
      const pHead = (c.gas[id] * RL * T) / Vh;
      const pEq = lp ? (id === 'CO2' && T < 216.6 ? psatSolid('dry_ice', T) : psatLiq(lp, T)) : s.mp && T < s.mp ? psatSolid(id, T) : id === 'water' ? psatWater(T) : psat(id, T);
      if (pHead <= pEq) continue;
      const n = Math.min(c.gas[id], (((pHead - pEq) * Vh) / (RL * T)) * Math.min(1, dt / tau));
      c.gas[id] -= n;
      const hPhase = condenseInto(c, id, n, T);
      T += (n * (dHfGas(id) - hPhase) * 1000) / Cp;
    }
  }
  // Subliming dry ice is carbon dioxide gas (and, in water, it bubbles through the liquid first).
  if ((c.gas.dry_ice ?? 0) > 0) {
    c.gas.CO2 = (c.gas.CO2 ?? 0) + c.gas.dry_ice;
    delete c.gas.dry_ice;
    if (c.W > 1e-3) (c.bub ??= {}).CO2 = 1;
  }
  tidy(c);
  return { T, boiling, bump, vapour, freezing };
}

export function freezingDepression(c: Contents, aq: AqState): number {
  const Wact = Math.max(0, c.W - (aq.hasWater ? aq.oh * aq.V : 0));
  if (Wact <= 1e-9) return 0;
  let n = 0;
  for (const k in c.ions) n += c.ions[k];
  for (const k in c.sys) n += c.sys[k];
  for (const k in c.cx) n += c.cx[k];
  for (const k in c.mol) n += c.mol[k];
  const molal = n / (Wact * 0.018015);
  return Math.min(60, 1.86 * molal);
}

/** Headspace pressure (atm). */
export function headPressure(c: Contents, T: number, Vhead: number): number {
  let n = 0;
  for (const k in c.gas) n += c.gas[k];
  return (n * RL * T) / Math.max(Vhead, 1e-5);
}

/** 2NO₂ ⇌ N₂O₄ in the headspace (Kp = 6.7 atm⁻¹ at 25 °C, ΔH = −57.2 kJ/mol). Returns heat released (J). */
export function no2Equilibrium(c: Contents, T: number, Vhead: number, dt: number): number {
  const a = c.gas.NO2 ?? 0;
  const b = c.gas.N2O4 ?? 0;
  if (a + b < 1e-12) return 0;
  const Kp = 6.7 * Math.exp((57200 / 8.314) * (1 / T - 1 / 298.15));
  const f = (RL * T) / Vhead;
  // total N as NO2 units: a + 2b = N. Solve Kp = (b f)/(a f)^2 for a.
  const N = a + 2 * b;
  const kk = Kp * f; // b = kk a²
  const aEq = (-1 + Math.sqrt(1 + 8 * kk * N)) / (4 * kk);
  const aNew = a + (aEq - a) * Math.min(1, dt / 0.3);
  const dimer = (a - aNew) / 2;
  c.gas.NO2 = aNew;
  c.gas.N2O4 = b + dimer;
  return dimer * 57200;
}
