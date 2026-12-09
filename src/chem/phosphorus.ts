import type { ClassicSpec } from './classics';
import { HALIDES } from './halogens';
import { OXIDES, OXIDE_ID } from './elementchem';
import type { Substance } from './types';

// Phosphorus(V) halides as halogenating agents. PCl₅ and PBr₅ hand a halogen to almost anything that holds oxygen or is
// a metal: they dissociate into PX₃ and X₂ (so they behave like the free halogen), turn metals into halides, swap an
// oxide's oxygen for halogen (making phosphoryl halide), take the water out of hydrates and sulfates, and hydrolyse in
// water at once. Generated for every metal halide the sandbox has.

export const PHOSPHORUS_SUBSTANCES: Substance[] = [
  { id: 'pocl3', name: 'Phosphoryl chloride', formula: 'POCl₃', state: 'l', mm: 153.33, density: 1.645, cp: 138, dHf: -597.1, dHfGas: -558.5, mp: 274.7, bp: 378.5, miscible: false, color: '#f4f4e8', classes: ['solvent', 'halide'], hazards: ['toxic', 'corrosive', 'water-reactive'], tier: 'B', notes: 'Fuming liquid; reacts violently with water, giving phosphoric acid and hydrogen chloride.' },
  { id: 'pobr3', name: 'Phosphoryl bromide', formula: 'POBr₃', state: 's', mm: 286.69, density: 2.82, cp: 110, dHf: -458.6, mp: 329, bp: 464, color: '#f3ead0', form: 'crystals', classes: ['halide'], hazards: ['toxic', 'corrosive', 'water-reactive'], tier: 'B', notes: 'Colourless crystals that fume in moist air. Heat of formation estimated.' },
];

/** Measured heats of formation (kJ/mol) to replace the estimates the periodic generator gave the phosphorus halides. */
export const PHOSPHORUS_FIXES: Record<string, { dHf: number; dHfGas: number }> = {
  pcl3: { dHf: -319.7, dHfGas: -287.0 }, pcl5: { dHf: -443.5, dHfGas: -374.9 }, pbr3: { dHf: -184.5, dHfGas: -139.5 }, pbr5: { dHf: -270, dHfGas: -240 },
};

const T = (ref: string, nu: number, order?: number): { ref: string; nu: number; order?: number } => ({ ref, nu, order });
// k at room temperature, Ea (kJ/mol), flame colour, for metals taking a halogen from PX₅ (about half as fast as the free halogen)
const MK: Record<string, [number, number, string]> = {
  Li: [0.3, 25, '#ff3b3b'], Na: [0.3, 25, '#ffb22e'], K: [0.3, 25, '#c58cff'], Ca: [0.15, 30, '#ff7a3a'], Mg: [0.01, 40, '#fff2c0'],
  Al: [1.5e-3, 55, '#ffe9b0'], Zn: [3e-3, 50, '#bfe3ff'], Fe: [1e-3, 55, '#ffcf8a'], Cu: [3e-4, 55, '#9be3b0'],
};
// sulfates: id, metal, metal atoms per formula, sulfate groups, waters of crystallisation
const SULFATES: [string, string, number, number, number][] = [
  ['al2so43', 'Al', 2, 3, 18], ['mgso4', 'Mg', 1, 1, 0], ['caso4', 'Ca', 1, 1, 0], ['na2so4', 'Na', 2, 1, 0], ['cuso4', 'Cu', 1, 1, 0],
  ['mgso4_7h2o', 'Mg', 1, 1, 7], ['na2so4_10h2o', 'Na', 2, 1, 10], ['caso4_2h2o', 'Ca', 1, 1, 2],
];

export function phosphorusRules(subs: Map<string, Substance>): ClassicSpec[] {
  const out: ClassicSpec[] = [];
  const ph = (id: string) => ({ s: 's', l: 'org', g: 'g' }[subs.get(id)!.state]);
  const ref = (id: string) => `${ph(id)}:${id}`;
  const f = (id: string) => subs.get(id)!.formula;
  const nm = (id: string) => subs.get(id)!.name;
  const X2: Record<string, string> = { Cl: 'g:Cl2', Br: 'org:bromine' };
  for (const x of ['Cl', 'Br'] as const) {
    const p5 = `p${x.toLowerCase()}5`;
    const p3 = `p${x.toLowerCase()}3`;
    const po = `po${x.toLowerCase()}3`;
    const hx = x === 'Cl' ? 'hcl' : 'hbr';
    if (![p5, p3, po, hx].every((i) => subs.has(i))) continue;
    const dissociation = x === 'Cl' ? 0.01 : 0.2;
    out.push({
      id: `px_diss_${x}`, name: `${nm(p5)} dissociating`, equation: `${f(p5)} ⇌ ${f(p3)} + ${x}₂`,
      reactants: [T(ref(p5), 1, 1)], products: [T(ref(p3), 1), T(X2[x], 1)], k: 2e-3, T: 298.15, Ea: 55, K: dissociation, kind: 'redox',
      explain: `${f(p5)} is partly split into ${f(p3)} and free ${x === 'Cl' ? 'chlorine' : 'bromine'}, which is what makes it such a fierce halogenating agent.`,
    } as ClassicSpec);
    // hydrolysis
    out.push({
      id: `px_water_${x}`, name: `${nm(p5)} and water`, equation: `${f(p5)} + H₂O → ${f(po)} + 2H${x}`,
      reactants: [T(ref(p5), 1, 1), T('aq:H2O', 1)], products: [T(ref(po), 1), T(`g:${hx}`, 2)], k: 0.4, T: 298.15, Ea: 30, kmax: 3, hotspot: 0.2, kind: 'redox',
      explain: 'Reacts violently with water, fuming hydrogen halide.',
    } as ClassicSpec);
    out.push({
      id: `px_po_water_${x}`, name: `${nm(po)} and water`, equation: `${f(po)} + 3H₂O → H₃PO₄ + 3H${x}`,
      reactants: [T(ref(po), 1, 1), T('aq:H2O', 3)], products: [T('aq:H3PO4', 1), T(`g:${hx}`, 3)], k: 0.15, T: 298.15, Ea: 35, kmax: 2, hotspot: 0.1, kind: 'redox',
    } as ClassicSpec);
    // metals
    const metals = new Set<string>();
    for (const [m, hxn, n, hid] of HALIDES) {
      if (hxn !== x || !MK[m]) continue;
      const [k0, Ea, flame] = MK[m];
      for (const solid of m === 'Fe' ? ['Fe', 'steel_wool'] : [m]) {
        if (!subs.has(solid) || !subs.has(hid)) continue;
        metals.add(m);
        out.push({
          id: `px_${p5}_${solid}`, name: `${nm(solid)} and ${nm(p5).toLowerCase()}`, equation: `2${m} + ${n}${f(p5)} → 2${f(hid)} + ${n}${f(p3)}`,
          reactants: [T(`s:${solid}`, 2), T(ref(p5), n, 1)], products: [T(`s:${hid}`, 2), T(ref(p3), n)], k: k0, T: 298.15, Ea, kmax: 0.5, kind: 'halogenation',
          hotspot: ['Li', 'Na', 'K', 'Ca'].includes(m) ? 0.5 : 0.25, flame,
          explain: `The metal strips halogen from ${f(p5)}, leaving ${f(p3)} and the metal ${x === 'Cl' ? 'chloride' : 'bromide'}. Very exothermic.`,
        } as ClassicSpec);
      }
    }
    // oxides: MxOy + y PX₅ → x MXv + y POX₃
    for (const o of OXIDES) {
      const oid = OXIDE_ID[o.el];
      if (!oid || !subs.has(oid) || !MK[o.el]) continue;
      const v = (2 * o.nO) / o.nM;
      const row = HALIDES.find((h) => h[0] === o.el && h[1] === x && h[2] === v);
      if (!row || !subs.has(row[3])) continue;
      out.push({
        id: `px_${p5}_${oid}`, name: `${nm(oid)} and ${nm(p5).toLowerCase()}`, equation: `${f(oid)} + ${o.nO}${f(p5)} → ${o.nM}${f(row[3])} + ${o.nO}${f(po)}`,
        reactants: [T(`s:${oid}`, 1), T(ref(p5), o.nO, 1)], products: [T(`s:${row[3]}`, o.nM), T(ref(po), o.nO)], k: 0.02, T: 330, Ea: 55, kmax: 0.3, kind: 'redox', hotspot: 0.15,
        explain: `${f(p5)} swaps oxygen for ${x === 'Cl' ? 'chlorine' : 'bromine'}: the oxide becomes the halide and ${f(po)} is released.`,
      } as ClassicSpec);
    }
    // sulfates: M(SO₄) + 2 PX₅ → MX + 2 POX₃ + SO₂ + X₂, hydrates also give up their water
    for (const [sid, m, nm_, ny, w] of SULFATES) {
      const v = (2 * ny) / nm_;
      const row = HALIDES.find((h) => h[0] === m && h[1] === x && h[2] === v);
      if (!subs.has(sid) || !row || !subs.has(row[3]) || !subs.has('SO2')) continue;
      const reactants = [T(`s:${sid}`, 1), T(ref(p5), 2 * ny + w, 1)];
      const products = [T(`s:${row[3]}`, nm_), T(ref(po), 2 * ny + w), T('g:SO2', ny), T(X2[x], ny)];
      if (w > 0) products.push(T(`g:${hx}`, 2 * w));
      out.push({
        id: `px_${p5}_${sid}`, name: `${nm(sid)} and ${nm(p5).toLowerCase()}`,
        equation: `${f(sid)} + ${2 * ny + w}${f(p5)} → ${nm_ > 1 ? nm_ : ''}${f(row[3])} + ${2 * ny + w}${f(po)} + ${ny > 1 ? ny : ''}SO₂ + ${ny > 1 ? ny : ''}${x}₂${w ? ` + ${2 * w}H${x}` : ''}`,
        reactants, products, k: 0.01, T: 340, Ea: 55, kmax: 0.3, kind: 'redox', hotspot: 0.15,
        explain: `${f(p5)} removes oxygen (and any water) from the sulfate, converting the metal to its halide and giving off sulfur dioxide.`,
      } as ClassicSpec);
    }
  }
  return out;
}
