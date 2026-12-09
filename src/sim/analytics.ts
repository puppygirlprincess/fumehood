import { AQ, SUB } from '../chem/registry';
import { SUBSTANCES } from '../chem/substances';
import type { Contents } from './contents';
import { containerDef, EQUIP, type DeviceDef } from './equipment';
import type { WObj, World } from './world';

const SYS_TO_SUB = new Map<string, string>();
for (const s of SUBSTANCES) {
  const p = s.dissolve?.products;
  if (!p || p.length !== 1) continue;
  const sys = AQ.get(p[0][0])?.system;
  if (sys && !SYS_TO_SUB.has(sys)) SYS_TO_SUB.set(sys, s.id);
}

// Analytical instruments: read-only. They look at the nearest vessel standing beside them (within REACH mm) and report
// what is in it: NMR gives each hydrogen-containing species with a rough ¹H shift and its share of the integrated
// signal (moles × hydrogens), the mass spectrometer gives the molecular-ion m/z of each volatile or dissolved molecule
// with its relative abundance (mole fraction of the sample).

const REACH = 260;

export interface Comp {
  id: string;
  name: string;
  formula: string;
  mol: number;
  /** Where it is: dissolved/liquid, solid or gas. */
  where: 'liquid' | 'solid' | 'gas';
}

export function sampleOf(w: World, o: WObj): WObj | undefined {
  let best: WObj | undefined;
  let bd = REACH;
  for (const q of w.objects) {
    if (q === o || !q.contents || !containerDef(q.type)) continue;
    const d = Math.hypot(q.x - o.x, (q.y - o.y) * 0.5);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

/** Every distinct molecular species in a vessel, in mol. */
export function composition(c: Contents): Comp[] {
  const out: Comp[] = [];
  const push = (id: string, mol: number, where: Comp['where']) => {
    if (mol <= 1e-10) return;
    const s = SUB.get(id);
    out.push({ id, name: s?.name ?? id, formula: s?.formula ?? id, mol, where });
  };
  const water = c.W - 0; // water units (hydroxide is a water that lost a proton: close enough for a survey)
  push('water', water, 'liquid');
  for (const k in c.mol) push(k, c.mol[k], 'liquid');
  for (const k in c.org) push(k, c.org[k], 'liquid');
  for (const k in c.sys) {
    const sid = SYS_TO_SUB.get(k);
    if (sid) push(sid, c.sys[k], 'liquid');
  }
  for (const k in c.solids) push(k, c.solids[k].n + c.solids[k].nl, 'solid');
  for (const k in c.gas) push(k, c.gas[k], 'gas');
  return out;
}

/** Rough ¹H shift (ppm) of the main signal, from functional-group class and formula. */
function shiftOf(id: string): string {
  const s = SUB.get(id);
  if (!s) return '—';
  if (id === 'water') return '4.8 (HOD/H₂O)';
  if (s.classes.includes('acid') && s.atoms?.C) return '10–12 (COOH), 2–3';
  const a = s.atoms;
  if (!a || !a.C) return a?.H ? '0–5' : '—';
  const het = (a.O ?? 0) + (a.N ?? 0);
  const arom = a.C >= 6 && (a.H ?? 0) <= a.C + 1 && (a.H ?? 0) > 0 && (a.H ?? 0) < 2 * a.C - 2;
  if (arom) return '6.5–8.0 (ArH)';
  if (het === 0) return (a.Cl ?? 0) + (a.Br ?? 0) + (a.I ?? 0) > 0 ? '3–4.5 (CH–X)' : '0.8–2.0 (CH)';
  return '3.3–4.2 (CH–O/N), 1–2.5';
}

export interface NmrLine { name: string; formula: string; shift: string; hydrogens: number; share: number }
export interface MsLine { name: string; formula: string; mz: number; rel: number }

/** ¹H NMR: species in solution or liquid (solids and gases are not in the tube). */
export function nmr(c: Contents): NmrLine[] {
  const rows = composition(c)
    .filter((p) => p.where === 'liquid')
    .map((p) => {
      const H = SUB.get(p.id)?.atoms?.H ?? (p.id === 'water' ? 2 : 0);
      return { p, H, sig: p.mol * H };
    })
    .filter((r) => r.H > 0);
  const tot = rows.reduce((a, r) => a + r.sig, 0);
  if (tot <= 0) return [];
  return rows
    .map((r) => ({ name: r.p.name, formula: r.p.formula, shift: shiftOf(r.p.id), hydrogens: r.H, share: r.sig / tot }))
    .filter((r) => r.share >= 0.005)
    .sort((a, b) => b.share - a.share);
}

/** Mass spectrum: molecular ions of everything that is a molecule in the liquid or gas phase. */
export function massSpec(c: Contents): MsLine[] {
  const byId = new Map<string, Comp>();
  for (const p of composition(c)) {
    if (p.where === 'solid') continue;
    const prev = byId.get(p.id);
    if (prev) prev.mol += p.mol;
    else byId.set(p.id, { ...p });
  }
  const rows = [...byId.values()];
  const tot = rows.reduce((a, r) => a + r.mol, 0);
  if (tot <= 0) return [];
  return rows
    .map((r) => ({ name: r.name, formula: r.formula, mz: Math.round(SUB.get(r.id)?.mm ?? 0), rel: r.mol / tot }))
    .filter((r) => r.rel >= 0.005 && r.mz > 0)
    .sort((a, b) => b.rel - a.rel);
}

export function analyzerDef(o: WObj): DeviceDef | undefined {
  const d = EQUIP.get(o.type);
  return d && d.kind === 'analyzer' ? d : undefined;
}
