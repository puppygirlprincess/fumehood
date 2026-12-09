import { SUB } from '../chem/registry';
import { isEmpty, liquidVolumeML, mergeInto, takeLiquid, takeSolids, tidy, totalMassG, type Contents } from './contents';
import type { ContainerDef } from './equipment';
import { toWorld } from './geometry';
import { chromSort, type ChromState } from './chrom';
import { addDrop, event, objName, type WObj, type World } from './world';

// Filtration. A filter funnel is an ordinary container (pour into it, heat it, react in it) whose stem lets the liquid
// through while the solids stay on the paper. Dissolved matter goes with the filtrate; the residue stays behind, which
// is why washing it with fresh solvent carries the soluble impurities out.

export type Grade = 'coarse' | 'medium' | 'fine';
export const GRADES: Record<Grade, { name: string; rate: number; pass: number }> = {
  coarse: { name: 'coarse (fast)', rate: 2, pass: 0.35 },
  medium: { name: 'medium', rate: 1, pass: 0.08 },
  fine: { name: 'fine (slow)', rate: 0.4, pass: 0.01 },
};

/** Share of suspended solids that gets through a plate: fine powders slip through, granules and lumps never do. */
function fineFactor(area: number): number {
  return area >= 5 ? 1 : area >= 2 ? 0.2 : 0;
}

export interface FilterState {
  /** Smoothed flow, mL/s. */
  rate: number;
  /** Filtrate waiting to fall as the next drop, mL. */
  acc: number;
  /** Total passed through, mL. */
  passed: number;
  /** Residue volume on the filter, mL. */
  cake: number;
  /** Why the flow is what it is. */
  note: string;
  /** Chromatography column: progress of each compound down the packing. */
  chr?: ChromState;
}

export function gradeOf(v: WObj): Grade {
  return v.grade ?? 'medium';
}

/** Volume of residue and how much it resists flow. */
function residue(v: WObj): { vol: number; res: number } {
  let vol = 0;
  let res = 0;
  for (const k in v.contents!.solids) {
    const e = v.contents!.solids[k];
    const s = SUB.get(k);
    if (!s || e.n <= 0) continue;
    const x = (e.n * s.mm) / (s.density ?? 2);
    vol += x;
    res += x * e.area;
  }
  return { vol, res };
}

/** Concentrated strong acid or oxidiser dissolves and holes cellulose. */
function attacksPaper(c: Contents): boolean {
  if (Number.isFinite(c.h) && c.h > 0 && c.W > 0 && -Math.log10(c.h) < -1) return true;
  let m = 0;
  for (const set of [c.mol, c.org]) {
    for (const k in set) {
      const s = SUB.get(k);
      if (s && s.classes.includes('acid') && (s.hazards.includes('corrosive') || s.hazards.includes('oxidizer'))) m += set[k] * s.mm;
    }
  }
  return m > 0.4 * Math.max(1e-9, totalMassG(c));
}

export function stepFilter(w: World, v: WObj, def: ContainerDef, dt: number) {
  const f = def.filter!;
  const c = v.contents!;
  const st = (v.fil ??= { rate: 0, acc: 0, passed: 0, cake: 0, note: '' });
  const cake = residue(v);
  st.cake = cake.vol;
  const vol = liquidVolumeML(c);
  const tip = toWorld([[0, 1]], v.x, v.y, v.angle)[0];

  // concentrated acid or oxidiser eats the cellulose
  if (f.paper && !v.torn && vol > 0.2 && attacksPaper(c)) {
    v.torn = true;
    event(w, 'filter-torn', tip[0], tip[1] - 30, 'Filter paper destroyed',
      `The concentrated acid in the ${objName(v)} attacked the cellulose of the paper and holed it: the liquid now runs straight through carrying the solid with it. Strong acids and oxidisers need a sintered-glass funnel, which cannot tear.`, true, v.id);
  }

  if (Math.abs(Math.sin(v.angle)) > 0.5 || vol < 0.02) {
    st.rate *= Math.exp(-dt * 4);
    st.note = vol < 0.02 ? 'empty' : 'tipped';
    return;
  }

  const g = f.paper ? GRADES[gradeOf(v)] : { name: 'sintered glass', rate: 1, pass: 0.01 };
  const torn = !!v.torn;
  const head = 0.35 + 0.65 * Math.min(1, vol / def.capacity);
  // liquids run faster when warm, slower when cold or syrupy
  const visc = Math.min(4, Math.max(0.3, Math.exp(1900 * (1 / 293.15 - 1 / v.T))));
  const clog = f.chrom ? 1 : 1 + 0.25 * cake.res;
  const suction = v.suction && f.suction ? f.suction : 1;
  const target = torn ? f.rate * 6 : (f.rate * g.rate * head * visc * suction) / clog;
  st.rate += (target - st.rate) * Math.min(1, dt * 3);
  st.note = torn ? 'paper destroyed' : clog > 3 ? 'clogged by residue' : visc < 0.8 ? 'cold liquid, slow' : visc > 1.5 ? 'warm liquid, fast' : 'steady';

  // the wet residue and the paper hold some liquid back
  const hold = torn ? 0.05 : 0.15 + 0.4 * cake.vol;
  const avail = vol - hold;
  if (avail <= 0.01) {
    st.acc = 0;
    return;
  }
  st.acc = Math.min(avail, st.acc + st.rate * dt);
  if (st.acc < Math.min(0.2, avail)) return;
  const take = st.acc;
  st.acc = 0;
  const susp0: Record<string, number> = {};
  for (const k in c.solids) susp0[k] = c.solids[k].n * c.solids[k].susp;
  const portion = takeLiquid(c, take, false);
  // solids that got swept along meet the plate once: it keeps most of them, and what is kept settles on it
  for (const k in portion.solids) {
    const e = portion.solids[k];
    const swept = e.n;
    const pass = torn ? 1 : g.pass * fineFactor(e.area);
    const back = e.n * (1 - pass);
    if (back > 0) {
      e.n -= back;
      const t = (c.solids[k] ??= { n: 0, nl: 0, area: e.area, susp: 0 });
      t.n += back;
    }
    const t = c.solids[k];
    if (t) t.susp = t.n > 0 ? Math.min(1, Math.max(0, ((susp0[k] ?? 0) - swept) / t.n)) : 0;
  }
  // through a holed paper even the settled solid is carried along
  if (torn) mergeInto(portion, takeSolids(c, Math.min(1, (take / Math.max(vol, 0.1)) * 1.5)));
  tidy(portion);
  tidy(c);
  if (f.chrom) {
    const silica = (c.solids.silica_gel?.n ?? 0) * (SUB.get('silica_gel')?.mm ?? 60.08);
    chromSort((st.chr ??= { z: {} } as ChromState), c, portion, take, silica);
    for (const k in st.chr.z) if (!(c.mol[k] > 1e-12 || c.org[k] > 1e-12)) delete st.chr.z[k];
  }
  tidy(portion);
  tidy(c);
  if (isEmpty(portion)) return;
  st.passed += liquidVolumeML(portion);
  addDrop(w, portion, v.T, tip[0], tip[1], 0, 60, v.id);
}
