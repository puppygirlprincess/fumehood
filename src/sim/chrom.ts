import { SUB } from '../chem/registry';
import type { Contents } from './contents';

// Column chromatography / silica plug. The silica gel packing holds each dissolved compound back in proportion to how
// polar it is compared with the eluent (the bulk liquid washing through): a compound moves down the column at
// 1 / (1 + k) of the speed of the solvent, where k grows as the compound gets more polar than the eluent. Less polar
// compounds therefore leave first; very polar ones stay on the silica until a more polar eluent is used. Ions and
// the bulk solvents themselves travel with the liquid.

/** Polarity index 0 (alkane) .. 1 (water, carboxylic acids), a stand-in for the eluotropic series. */
const POLARITY: Record<string, number> = {
  pentane: 0, hexane: 0, heptane: 0, octane: 0, cyclohexane: 0.02, toluene: 0.12, benzene: 0.12, xylene: 0.12, naphthalene: 0.1,
  ether: 0.3, chloroform: 0.35, dcm: 0.4, dichloromethane: 0.4, ethyl_acetate: 0.45, acetone: 0.6, acetonitrile: 0.65,
  isopropanol: 0.75, ethanol: 0.82, methanol: 0.9, acetic: 0.95, dmso: 0.85, dmf: 0.8, glycerol: 0.95, water: 1,
};

export function polarityOf(id: string): number {
  if (id in POLARITY) return POLARITY[id];
  const s = SUB.get(id);
  if (!s) return 0.5;
  if (s.classes.includes('acid')) return 0.95;
  if (s.classes.includes('base')) return 0.7;
  const a = s.atoms;
  if (!a) return 0.5;
  const het = (a.O ?? 0) + (a.N ?? 0) + (a.S ?? 0);
  const heavy = (a.C ?? 0) + het + (a.Cl ?? 0) + (a.Br ?? 0) + (a.F ?? 0) + (a.I ?? 0);
  return Math.min(0.9, Math.max(0.02, 0.04 + 1.5 * (het / Math.max(1, heavy))));
}

export interface ChromState {
  /** Fractional distance travelled down the column, per compound. */
  z: Record<string, number>;
}

/** Strongest solvent bound: how many column volumes a compound needs to elute. */
export function retention(pCompound: number, pEluent: number): number {
  return 0.1 + 12 * Math.max(0, pCompound - pEluent);
}

type Phase = 'mol' | 'org';

/** The dissolved/immiscible molecules in the column, with their liquid volumes (mL). */
function liquidParts(c: Contents): { id: string; ph: Phase; n: number; vol: number }[] {
  const out: { id: string; ph: Phase; n: number; vol: number }[] = [];
  for (const ph of ['mol', 'org'] as const) {
    for (const k in c[ph]) {
      const n = c[ph][k];
      const s = SUB.get(k);
      if (!s || n <= 1e-12) continue;
      out.push({ id: k, ph, n, vol: (n * s.mm) / (s.density ?? 1) });
    }
  }
  return out;
}

const MAJOR = 0.15;

/** Polarity of the bulk liquid washing the column: volume-weighted over its major components (water counts as 1). */
function bulkPolarity(parts: { id: string; vol: number }[], water: number): number {
  const total = parts.reduce((a, p) => a + p.vol, 0) + water;
  if (total <= 1e-9) return 0;
  let num = water;
  let den = water;
  for (const p of parts) if (p.vol / total >= MAJOR) { num += p.vol * polarityOf(p.id); den += p.vol; }
  if (den > 0) return num / den;
  let allNum = water;
  for (const p of parts) allNum += p.vol * polarityOf(p.id);
  return allNum / total;
}

export function eluentPolarity(c: Contents): number {
  return bulkPolarity(liquidParts(c), Math.max(0, c.W) * 18.015 / 0.997);
}

/**
 * Called as a portion of `take` mL leaves the column. Compounds that have not yet travelled the whole column are put
 * back on the silica; the rest leave with the eluent. `c` is the column contents after the portion was removed.
 */
export function chromSort(st: ChromState, c: Contents, portion: Contents, take: number, silicaG: number) {
  if (silicaG < 0.3) return;
  const parts = liquidParts(c);
  // add back what was just taken so the composition is that of the liquid in the column
  for (const ph of ['mol', 'org'] as const) {
    for (const k in portion[ph]) {
      const s = SUB.get(k);
      if (!s) continue;
      const ex = parts.find((p) => p.id === k && p.ph === ph);
      const vol = (portion[ph][k] * s.mm) / (s.density ?? 1);
      if (ex) { ex.n += portion[ph][k]; ex.vol += vol; } else parts.push({ id: k, ph, n: portion[ph][k], vol });
    }
  }
  const water = ((Math.max(0, c.W) + Math.max(0, portion.W)) * 18.015) / 0.997;
  const total = parts.reduce((a, p) => a + p.vol, 0) + water + 1e-9;
  const eluentP = bulkPolarity(parts, water);
  const Vm = Math.max(1, 0.9 * silicaG);
  for (const p of parts) {
    if (p.vol / total >= MAJOR) continue; // a major component is the eluent itself: it always runs
    const z = (st.z[p.id] ?? 0) + take / Vm / (1 + retention(polarityOf(p.id), eluentP));
    st.z[p.id] = z;
    if (z >= 1) continue;
    const back = portion[p.ph][p.id] ?? 0;
    if (back > 0) {
      delete portion[p.ph][p.id];
      c[p.ph][p.id] = (c[p.ph][p.id] ?? 0) + back;
    }
  }
}
