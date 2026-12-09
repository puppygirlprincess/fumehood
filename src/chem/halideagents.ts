import { ELEMENT_ALIAS } from './elements';
import { HYDRATE_PAIRS } from './hydrates';
import { OXIDES, OXIDE_ID } from './elementchem';
import { HALIDES } from './halogens';
import type { ClassicSpec } from './classics';
import type { Substance } from './types';

// The whole family of covalent halides (SiCl4, TiCl4, SnCl4, SbCl5, WCl6, AsCl3, thionyl chloride ...) as halogenating
// agents, generated from the substance table: they hand halogen to metals and metal oxides, dehydrate hydrates, and the
// higher halides lose halogen to become the lower ones. Every rule is kept only if its heat of reaction says it goes.

const COVALENT = new Set(['B', 'Si', 'Ge', 'Sn', 'Ti', 'Zr', 'Hf', 'V', 'Nb', 'Ta', 'W', 'Mo', 'Sb', 'Bi', 'As', 'Th', 'U', 'Sc', 'Y', 'Se', 'Te', 'Pb']);
const MK: Record<string, [number, number, string]> = {
  Li: [0.3, 25, '#ff3b3b'], Na: [0.3, 25, '#ffb22e'], K: [0.3, 25, '#c58cff'], Ca: [0.15, 30, '#ff7a3a'], Mg: [0.01, 40, '#fff2c0'],
  Al: [1.5e-3, 55, '#ffe9b0'], Zn: [3e-3, 50, '#bfe3ff'], Fe: [1e-3, 55, '#ffcf8a'], Cu: [3e-4, 55, '#9be3b0'],
};
const X2: Record<string, string> = { Cl: 'g:Cl2', Br: 'org:bromine', I: 's:I2' };
const HXG: Record<string, string> = { Cl: 'hcl', Br: 'hbr', I: 'hi' };
const NUM = (n: number) => (n === 1 ? '' : Number.isInteger(n) ? String(n) : String(+n.toFixed(2)));

/** Atom counts of a substance: its atoms table, or else parsed from a simple formula such as SiO₂. */
function atomsOf(q: Substance): Record<string, number> | undefined {
  if (q.atoms) return q.atoms;
  if (/[()·.]/.test(q.formula)) return undefined;
  const out: Record<string, number> = {};
  for (const m of q.formula.matchAll(/([A-Z][a-z]?)([₀-₉]*)/g)) {
    const n = m[2] ? Number([...m[2]].map((c) => '₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).join('')) : 1;
    out[m[1]] = (out[m[1]] ?? 0) + n;
  }
  return Object.keys(out).length ? out : undefined;
}

export function halideAgentRules(subs: Map<string, Substance>): ClassicSpec[] {
  const out: ClassicSpec[] = [];
  const have = new Set<string>();
  const phase = (id: string) => ({ s: 's', l: 'org', g: 'g' }[subs.get(id)!.state]);
  const ref = (id: string) => `${phase(id)}:${id}`;
  const dHf = (id: string) => subs.get(id)!.dHf;
  const f = (id: string) => subs.get(id)!.formula;
  const push = (r: ClassicSpec) => {
    if (have.has(r.id)) return;
    have.add(r.id);
    out.push(r);
  };
  // donors: binary halides of the covalent elements
  type Donor = { id: string; el: string; x: string; n: number };
  const donors: Donor[] = [];
  for (const s of subs.values()) {
    if (!s.atoms) continue;
    const keys = Object.keys(s.atoms);
    if (keys.length !== 2) continue;
    const x = keys.find((k) => k === 'Cl' || k === 'Br' || k === 'I');
    const el = keys.find((k) => k !== x);
    if (!x || !el || !COVALENT.has(el) || s.atoms[el] !== 1) continue;
    donors.push({ id: s.id, el, x, n: s.atoms[x] });
  }
  for (const d of donors) {
    const ds = subs.get(d.id)!;
    const rate = ds.state === 's' ? 0.5 : 1;
    // halogen to metals: EXn + (n/v) M -> E + (n/v) MXv
    const eid = ELEMENT_ALIAS[d.el] ?? d.el;
    if (subs.has(eid) && subs.get(eid)!.state === 's') {
      for (const [m, hx, v, hid] of HALIDES) {
        if (hx !== d.x || !MK[m] || !subs.has(hid)) continue;
        const fr = d.n / v;
        const dH = fr * dHf(hid) - dHf(d.id);
        if (dH > -80) continue;
        const [k0, Ea, flame] = MK[m];
        for (const solid of m === 'Fe' ? ['Fe', 'steel_wool'] : [m]) {
          if (!subs.has(solid)) continue;
          push({
            id: `ha_${d.id}_${solid}`, name: `${subs.get(solid)!.name} and ${ds.name.toLowerCase()}`, equation: `${f(d.id)} + ${NUM(fr)}${m} → ${d.el} + ${NUM(fr)}${f(hid)}`,
            reactants: [{ ref: ref(d.id), nu: 1, order: 1 }, { ref: `s:${solid}`, nu: fr }], products: [{ ref: `s:${eid}`, nu: 1 }, { ref: `s:${hid}`, nu: fr }],
            k: k0 * 0.3 * rate, T: 298.15, Ea: Ea + 15, kmax: 0.4, kind: 'halogenation', hotspot: 0.2, flame,
            explain: 'A reactive metal strips the halogen from a covalent halide, freeing the element: how titanium, silicon and antimony are made industrially.',
          } as ClassicSpec);
        }
      }
    }
    // oxides: MxOy + (2y/n) EXn -> x MXv + E-oxide
    let eo = OXIDE_ID[d.el];
    let eoRow: { nM: number; nO: number } | undefined = OXIDES.find((o) => o.el === d.el);
    if (!eo || !eoRow || !subs.has(eo) || Math.abs((2 * eoRow.nO) / eoRow.nM - d.n) > 1e-9) {
      // oxide not in the generated table (hand-written ones such as SiO2): find it by atoms
      eo = '';
      for (const q of subs.values()) {
        const qa = atomsOf(q);
        if (q.state !== 's' || !qa || Object.keys(qa).length !== 2 || qa[d.el] === undefined || qa.O === undefined) continue;
        if (Math.abs((2 * qa.O) / qa[d.el] - d.n) < 1e-9) {
          eo = q.id;
          eoRow = { nM: qa[d.el], nO: qa.O };
          break;
        }
      }
    }
    if (eo && eoRow && subs.has(eo)) {
      for (const o of OXIDES) {
        const oid = OXIDE_ID[o.el];
        if (!oid || !subs.has(oid) || !MK[o.el] || o.el === d.el) continue;
        const v = (2 * o.nO) / o.nM;
        const row = HALIDES.find((h) => h[0] === o.el && h[1] === d.x && h[2] === v);
        if (!row || !subs.has(row[3])) continue;
        const fr = (2 * o.nO) / d.n; // EXn per oxide formula unit
        const dH = o.nM * dHf(row[3]) + (fr / eoRow.nM) * dHf(eo) - dHf(oid) - fr * dHf(d.id);
        if (dH > -20) continue;
        push({
          id: `ho_${d.id}_${oid}`, name: `${subs.get(oid)!.name} and ${ds.name.toLowerCase()}`,
          equation: `${f(oid)} + ${NUM(fr)}${f(d.id)} → ${NUM(o.nM)}${f(row[3])} + ${f(eo)} (${NUM(fr / eoRow.nM)} ×)`,
          reactants: [{ ref: `s:${oid}`, nu: 1 }, { ref: ref(d.id), nu: fr, order: 1 }], products: [{ ref: `s:${row[3]}`, nu: o.nM }, { ref: `s:${eo}`, nu: fr / eoRow.nM }],
          k: 0.015 * rate, T: 330, Ea: 55, kmax: 0.3, kind: 'redox', hotspot: 0.12,
          explain: `${ds.name} swaps its halogen for the oxide's oxygen: the oxide becomes the halide and the other element ends as its oxide.`,
        } as ClassicSpec);
      }
      // hydrates: the halide takes the water, hydrolysing as it does
      for (const h of HYDRATE_PAIRS) {
        if (!subs.has(h.hydrate) || !subs.has(h.anhydrous) || !subs.has(HXG[d.x])) continue;
        const fr = (2 * h.n) / d.n;
        const dH = (fr / eoRow.nM) * dHf(eo) + 2 * h.n * -92 + dHf(h.anhydrous) - dHf(h.hydrate) - fr * dHf(d.id);
        if (dH > 0) continue;
        push({
          id: `hh_${d.id}_${h.hydrate}`, name: `${subs.get(h.hydrate)!.name} and ${ds.name.toLowerCase()}`,
          equation: `${f(h.hydrate)} + ${NUM(fr)}${f(d.id)} → ${f(h.anhydrous)} + ${f(eo)} (${NUM(fr / eoRow.nM)} ×) + ${NUM(2 * h.n)}H${d.x}`,
          reactants: [{ ref: `s:${h.hydrate}`, nu: 1 }, { ref: ref(d.id), nu: fr, order: 1 }], products: [{ ref: `s:${h.anhydrous}`, nu: 1 }, { ref: `s:${eo}`, nu: fr / eoRow.nM }, { ref: `g:${HXG[d.x]}`, nu: 2 * h.n }],
          k: 0.05 * rate, T: 298.15, Ea: 40, kmax: 1, kind: 'redox', hotspot: 0.1,
          explain: 'The halide takes the water out of the hydrate (hydrolysing as it does), leaving the dry salt and fuming hydrogen halide.',
        } as ClassicSpec);
      }
    }
    // higher halide loses halogen: EXn <-> EX(n-2) + X2
    const lower = donors.find((q) => q.el === d.el && q.x === d.x && q.n === d.n - 2);
    if (lower && d.x !== 'I') {
      const dH = dHf(lower.id) - dHf(d.id);
      const K = Math.min(1e3, Math.max(1e-12, Math.exp(-((dH + (d.x === 'Cl' ? 0 : 30)) * 1000 - 298.15 * 140) / (8.314 * 298.15))));
      push({
        id: `hd_${d.id}`, name: `${ds.name} dissociating`, equation: `${f(d.id)} ⇌ ${f(lower.id)} + ${d.x}₂`,
        reactants: [{ ref: ref(d.id), nu: 1, order: 1 }], products: [{ ref: ref(lower.id), nu: 1 }, { ref: X2[d.x], nu: 1 }], k: 1e-3, T: 298.15, Ea: 60, K, kind: 'redox',
        explain: 'The higher halide gives up halogen to the lower one: the reason it behaves like the free halogen.',
      } as ClassicSpec);
    }
  }
  // thionyl chloride: oxides and hydrates -> chlorides, SO2 and HCl
  if (subs.has('socl2') && subs.has('SO2') && subs.has('hcl')) {
    for (const o of OXIDES) {
      const oid = OXIDE_ID[o.el];
      if (!oid || !subs.has(oid) || !MK[o.el]) continue;
      const v = (2 * o.nO) / o.nM;
      const row = HALIDES.find((h) => h[0] === o.el && h[1] === 'Cl' && h[2] === v);
      if (!row || !subs.has(row[3])) continue;
      push({
        id: `hs_socl2_${oid}`, name: `${subs.get(oid)!.name} and thionyl chloride`, equation: `${f(oid)} + ${o.nO}SOCl₂ → ${NUM(o.nM)}${f(row[3])} + ${o.nO}SO₂`,
        reactants: [{ ref: `s:${oid}`, nu: 1 }, { ref: 'org:socl2', nu: o.nO, order: 1 }], products: [{ ref: `s:${row[3]}`, nu: o.nM }, { ref: 'g:SO2', nu: o.nO }],
        k: 0.02, T: 330, Ea: 55, kmax: 0.3, kind: 'redox', hotspot: 0.1, explain: 'Thionyl chloride turns oxides into chlorides, leaving only gaseous sulfur dioxide.',
      } as ClassicSpec);
    }
    for (const h of HYDRATE_PAIRS) {
      if (!subs.has(h.hydrate) || !subs.has(h.anhydrous)) continue;
      push({
        id: `hs_socl2_${h.hydrate}`, name: `${subs.get(h.hydrate)!.name} and thionyl chloride`, equation: `${f(h.hydrate)} + ${h.n}SOCl₂ → ${f(h.anhydrous)} + ${h.n}SO₂ + ${2 * h.n}HCl`,
        reactants: [{ ref: `s:${h.hydrate}`, nu: 1 }, { ref: 'org:socl2', nu: h.n, order: 1 }], products: [{ ref: `s:${h.anhydrous}`, nu: 1 }, { ref: 'g:SO2', nu: h.n }, { ref: 'g:hcl', nu: 2 * h.n }],
        k: 0.1, T: 298.15, Ea: 35, kmax: 1, kind: 'redox', hotspot: 0.1, explain: 'The standard way to make an anhydrous chloride from its hydrate: every water becomes SO2 and HCl gas.',
      } as ClassicSpec);
    }
  }
  return out;
}
