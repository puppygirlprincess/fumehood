import type { Hazard, Substance } from './types';

// Metal halides: what a metal becomes when it burns in chlorine, bromine or iodine. Self-contained data (no registry
// import) so substances.ts can pull it in; the reaction rules that use it are built in reactions.ts.

export type Halogen = 'Cl' | 'Br' | 'I';
export const HALOGEN_SUB: Record<Halogen, string> = { Cl: 'Cl2', Br: 'bromine', I: 'I2' };
const AM: Record<string, number> = { Li: 6.94, Na: 22.99, K: 39.1, Mg: 24.305, Ca: 40.08, Al: 26.98, Zn: 65.38, Fe: 55.845, Cu: 63.55, Cl: 35.45, Br: 79.904, I: 126.904 };
const ION: Record<string, string> = { Li: 'Li+', Na: 'Na+', K: 'K+', Mg: 'Mg2+', Ca: 'Ca2+', Al: 'Al3+', Zn: 'Zn2+', Fe: 'Fe', Cu: 'Cu2+' };
const SUBNAME: Record<string, string> = { Li: 'Lithium', Na: 'Sodium', K: 'Potassium', Mg: 'Magnesium', Ca: 'Calcium', Al: 'Aluminium', Zn: 'Zinc', Fe: 'Iron', Cu: 'Copper' };
const HNAME: Record<Halogen, string> = { Cl: 'chloride', Br: 'bromide', I: 'iodide' };

// metal, halogen, formula count of halogen, id, dHf kJ/mol, mp K, density g/mL, solubility g/100 g water at 20 °C (0 = insoluble)
type Row = [string, Halogen, number, string, number, number, number, number];
export const HALIDES: Row[] = [
  ['Li', 'Cl', 1, 'licl', -408.6, 887, 2.07, 83], ['Li', 'Br', 1, 'libr', -351.2, 825, 3.46, 166], ['Li', 'I', 1, 'lii', -270.4, 742, 3.49, 165],
  ['Na', 'Cl', 1, 'nacl', -411.2, 1074, 2.165, 36], ['Na', 'Br', 1, 'nabr', -361.1, 1020, 3.21, 91], ['Na', 'I', 1, 'nai', -287.8, 934, 3.67, 179],
  ['K', 'Cl', 1, 'kcl', -436.5, 1043, 1.98, 34], ['K', 'Br', 1, 'kbr', -393.8, 1007, 2.74, 65], ['K', 'I', 1, 'ki', -327.9, 954, 3.12, 144],
  ['Mg', 'Cl', 2, 'mgcl2', -641.3, 987, 2.32, 55], ['Mg', 'Br', 2, 'mgbr2', -524.3, 984, 3.72, 102], ['Mg', 'I', 2, 'mgi2', -364.0, 907, 4.43, 148],
  ['Ca', 'Cl', 2, 'cacl2', -795.4, 1045, 2.15, 74], ['Ca', 'Br', 2, 'cabr2', -682.8, 1007, 3.35, 143], ['Ca', 'I', 2, 'cai2', -533.5, 1056, 3.96, 200],
  ['Al', 'Cl', 3, 'alcl3', -704.2, 466, 2.48, 46], ['Al', 'Br', 3, 'albr3', -527.2, 370, 3.2, 200], ['Al', 'I', 3, 'ali3', -313.8, 464, 3.98, 300],
  ['Zn', 'Cl', 2, 'zncl2', -415.1, 563, 2.91, 395], ['Zn', 'Br', 2, 'znbr2', -328.7, 667, 4.22, 447], ['Zn', 'I', 2, 'zni2', -208.0, 719, 4.74, 432],
  ['Fe', 'Cl', 3, 'fecl3', -399.5, 577, 2.9, 92], ['Fe', 'Br', 3, 'febr3', -268.2, 650, 4.5, 100], ['Fe', 'I', 2, 'fei2', -113.0, 860, 5.3, 170],
  ['Cu', 'Cl', 2, 'cucl2', -220.1, 771, 3.39, 73], ['Cu', 'Br', 2, 'cubr2', -141.8, 771, 4.71, 126],
];

/** Substance id of the halide a metal forms with a halogen. */
export function halideId(metal: string, x: Halogen): string | undefined {
  return HALIDES.find((r) => r[0] === metal && r[1] === x)?.[3];
}

export function halideSubstances(existing: Set<string>): Substance[] {
  const out: Substance[] = [];
  for (const [m, x, n, id, dHf, mp, density, sol] of HALIDES) {
    if (existing.has(id)) continue;
    const mm = AM[m] + n * AM[x];
    const charge = m === 'Fe' ? (n === 3 ? 3 : 2) : m === 'Cu' ? n : ION[m] ? Number(ION[m].match(/\d/)?.[0] ?? 1) : 1;
    const ion = m === 'Fe' ? `Fe${charge}+` : ion2(m);
    const hazards: Hazard[] = id === 'albr3' || id === 'alcl3' || id === 'ali3' ? ['corrosive', 'water-reactive'] : id.startsWith('cu') ? ['harmful'] : [];
    out.push({
      id, name: `${SUBNAME[m]}${m === 'Fe' || m === 'Cu' ? `(${roman(charge)})` : ''} ${HNAME[x]}`, formula: `${m}${x}${n > 1 ? sub(n) : ''}`,
      state: 's', mm, density, cp: 25 * (1 + n), dHf, mp,
      dissolve: sol > 0 ? { from: 's', products: [[ion, 1], [`${x}-`, n]], solTable: [[0, sol * 0.9], [20, sol], [100, sol * 1.6]] } : { from: 's', products: [[ion, 1], [`${x}-`, n]], K: 1.3e-12 },
      color: m === 'Cu' ? (x === 'Cl' ? '#8a6a2a' : x === 'Br' ? '#3b2a1c' : '#d8d0c0') : m === 'Fe' ? '#6b3a2a' : '#ffffff',
      form: 'crystals', classes: ['salt', 'halide'], hazards, tier: 'B', hidden: true, atoms: { [m]: 1, [x]: n },
    });
  }
  return out;
}

const ion2 = (m: string) => ION[m];
const roman = (n: number) => ['', 'I', 'II', 'III'][n];
const sub = (n: number) => '₀₁₂₃₄'[n];
