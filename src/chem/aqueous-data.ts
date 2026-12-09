import type { AcidBaseSystem, AqSpecies, Complex } from './types';
import { IONS } from './elementchem';
import { CLASSIC_SPECIES } from './classics';
import { HX_SPECIES } from './periodic';
import { ORGANIC_SPECIES, ORGANIC_SYSTEMS } from './organic';
import { X_MODULES } from './x_index';

// Standard enthalpies of formation of aqueous species (kJ/mol), from the NBS/NIST thermochemical tables.
// Colours are given as the appearance of a solution at `ref` mol/L over a ~3 cm path.

export const AQ_SPECIES: AqSpecies[] = [
  // Strong cations
  { id: 'Na+', name: 'sodium ion', charge: 1, dHf: -240.12 },
  { id: 'K+', name: 'potassium ion', charge: 1, dHf: -252.38 },
  { id: 'Li+', name: 'lithium ion', charge: 1, dHf: -278.49 },
  { id: 'Ca2+', name: 'calcium ion', charge: 2, dHf: -542.83 },
  { id: 'Mg2+', name: 'magnesium ion', charge: 2, dHf: -466.85 },
  { id: 'Ba2+', name: 'barium ion', charge: 2, dHf: -537.64 },
  { id: 'Rb+', name: 'rubidium ion', charge: 1, dHf: -251.12 },
  { id: 'Cs+', name: 'caesium ion', charge: 1, dHf: -258.28 },
  { id: 'Sr2+', name: 'strontium ion', charge: 2, dHf: -550.9 },
  { id: 'Ra2+', name: 'radium ion', charge: 2, dHf: -527.6 },
  { id: 'Be2+', name: 'beryllium ion', charge: 2, dHf: -382.8 },
  { id: 'Cd2+', name: 'cadmium ion', charge: 2, dHf: -75.9 },
  { id: 'Al3+', name: 'aluminium ion', charge: 3, dHf: -531.0 },
  { id: 'Zn2+', name: 'zinc ion', charge: 2, dHf: -153.89 },
  { id: 'Fe2+', name: 'iron(II) ion', charge: 2, dHf: -89.1, color: { hex: '#cfe9c4', ref: 0.2 } },
  { id: 'Fe3+', name: 'iron(III) ion', charge: 3, dHf: -48.5, color: { hex: '#d9a23a', ref: 0.1 } },
  { id: 'Cu2+', name: 'copper(II) ion', charge: 2, dHf: 64.77, color: { hex: '#7cc3ee', ref: 0.3 } },
  { id: 'Ag+', name: 'silver ion', charge: 1, dHf: 105.58 },
  { id: 'Pb2+', name: 'lead(II) ion', charge: 2, dHf: -1.7 },
  { id: 'Sn2+', name: 'tin(II) ion', charge: 2, dHf: -8.8 },
  { id: 'Ni2+', name: 'nickel(II) ion', charge: 2, dHf: -54.0, color: { hex: '#6fcf86', ref: 0.2 } },
  { id: 'Co2+', name: 'cobalt(II) ion', charge: 2, dHf: -58.2, color: { hex: '#f08aa8', ref: 0.2 } },
  { id: 'Mn2+', name: 'manganese(II) ion', charge: 2, dHf: -220.75, color: { hex: '#f7e1e6', ref: 0.3 } },
  // Strong anions
  { id: 'Cl-', name: 'chloride', charge: -1, dHf: -167.16 },
  { id: 'Br-', name: 'bromide', charge: -1, dHf: -121.55 },
  { id: 'I-', name: 'iodide', charge: -1, dHf: -55.19 },
  { id: 'NO3-', name: 'nitrate', charge: -1, dHf: -205.0 },
  { id: 'MnO4-', name: 'permanganate', charge: -1, dHf: -541.4, color: { hex: '#8e1f9e', ref: 0.0008 } },
  { id: 'S2O3^2-', name: 'thiosulfate', charge: -2, dHf: -652.3 },
  { id: 'S4O6^2-', name: 'tetrathionate', charge: -2, dHf: -1224.2 },
  { id: 'SCN-', name: 'thiocyanate', charge: -1, dHf: 76.44 },
  // Acid–base system forms
  { id: 'H2CO3', name: 'carbonic acid (dissolved CO₂)', charge: 0, dHf: -699.65, system: 'carb', k: 0 },
  { id: 'HCO3-', name: 'hydrogen carbonate', charge: -1, dHf: -691.99, system: 'carb', k: 1 },
  { id: 'CO3^2-', name: 'carbonate', charge: -2, dHf: -677.14, system: 'carb', k: 2 },
  { id: 'CH3COOH', name: 'acetic acid', charge: 0, dHf: -485.76, system: 'acet', k: 0 },
  { id: 'CH3COO-', name: 'acetate', charge: -1, dHf: -486.01, system: 'acet', k: 1 },
  { id: 'NH4+', name: 'ammonium', charge: 1, dHf: -132.51, system: 'amm', k: 0 },
  { id: 'NH3(aq)', name: 'ammonia (dissolved)', charge: 0, dHf: -80.29, system: 'amm', k: 1 },
  { id: 'H3PO4', name: 'phosphoric acid', charge: 0, dHf: -1288.34, system: 'phos', k: 0 },
  { id: 'H2PO4-', name: 'dihydrogen phosphate', charge: -1, dHf: -1296.29, system: 'phos', k: 1 },
  { id: 'HPO4^2-', name: 'hydrogen phosphate', charge: -2, dHf: -1292.14, system: 'phos', k: 2 },
  { id: 'PO4^3-', name: 'phosphate', charge: -3, dHf: -1277.4, system: 'phos', k: 3 },
  { id: 'HSO4-', name: 'hydrogen sulfate', charge: -1, dHf: -887.34, system: 'sulf', k: 0 },
  { id: 'SO4^2-', name: 'sulfate', charge: -2, dHf: -909.27, system: 'sulf', k: 1 },
  { id: 'H2SO3', name: 'sulfurous acid (dissolved SO₂)', charge: 0, dHf: -608.81, system: 'sulfite', k: 0 },
  { id: 'HSO3-', name: 'hydrogen sulfite', charge: -1, dHf: -626.22, system: 'sulfite', k: 1 },
  { id: 'SO3^2-', name: 'sulfite', charge: -2, dHf: -635.5, system: 'sulfite', k: 2 },
  { id: 'H2C2O4', name: 'oxalic acid', charge: 0, dHf: -818.2, system: 'oxal', k: 0 },
  { id: 'HC2O4-', name: 'hydrogen oxalate', charge: -1, dHf: -818.4, system: 'oxal', k: 1 },
  { id: 'C2O4^2-', name: 'oxalate', charge: -2, dHf: -825.1, system: 'oxal', k: 2 },
  { id: 'HOCl', name: 'hypochlorous acid', charge: 0, dHf: -120.9, system: 'hocl', k: 0 },
  { id: 'ClO-', name: 'hypochlorite', charge: -1, dHf: -107.1, system: 'hocl', k: 1 },
  { id: 'HOBr', name: 'hypobromous acid', charge: 0, dHf: -113.0, system: 'hobr', k: 0 },
  { id: 'BrO-', name: 'hypobromite', charge: -1, dHf: -94.1, system: 'hobr', k: 1 },
  { id: 'B(OH)3', name: 'boric acid', charge: 0, dHf: -1072.3, system: 'boric', k: 0 },
  { id: 'H2BO3-', name: 'borate', charge: -1, dHf: -1058.2, system: 'boric', k: 1 },
  { id: 'C6H5COOH', name: 'benzoic acid', charge: 0, dHf: -358.0, system: 'benz', k: 0 },
  { id: 'C6H5COO-', name: 'benzoate', charge: -1, dHf: -358.0, system: 'benz', k: 1 },
  // Pseudoephedrine (tier B: enthalpies estimated; protonation enthalpy taken like an aliphatic amine)
  { id: 'PseH+', name: 'pseudoephedrinium', charge: 1, dHf: -292, system: 'pse', k: 0 },
  { id: 'Pse(aq)', name: 'pseudoephedrine (dissolved)', charge: 0, dHf: -240, system: 'pse', k: 1 },
  // Indicators (trace amounts; enthalpies are placeholders, their heat is negligible)
  { id: 'HIn-php', name: 'phenolphthalein (acid form)', charge: 0, dHf: 0, system: 'php', k: 0 },
  { id: 'In-php', name: 'phenolphthalein (base form)', charge: -1, dHf: 0, system: 'php', k: 1, color: { hex: '#e0389c', ref: 0.00006 } },
  { id: 'HIn-btb', name: 'bromothymol blue (acid form)', charge: 0, dHf: 0, system: 'btb', k: 0, color: { hex: '#f2d530', ref: 0.00012 } },
  { id: 'In-btb', name: 'bromothymol blue (base form)', charge: -1, dHf: 0, system: 'btb', k: 1, color: { hex: '#2b5fd9', ref: 0.00006 } },
  { id: 'HIn-mo', name: 'methyl orange (acid form)', charge: 0, dHf: 0, system: 'mo', k: 0, color: { hex: '#e2342b', ref: 0.00008 } },
  { id: 'In-mo', name: 'methyl orange (base form)', charge: -1, dHf: 0, system: 'mo', k: 1, color: { hex: '#f5b62a', ref: 0.00008 } },
  { id: 'HIn-mr', name: 'methyl red (acid form)', charge: 0, dHf: 0, system: 'mr', k: 0, color: { hex: '#e3284a', ref: 0.00008 } },
  { id: 'In-mr', name: 'methyl red (base form)', charge: -1, dHf: 0, system: 'mr', k: 1, color: { hex: '#f4d23c', ref: 0.00008 } },
  { id: 'H2In-tb', name: 'thymol blue (red form)', charge: 0, dHf: 0, system: 'tb', k: 0, color: { hex: '#d9263a', ref: 0.0001 } },
  { id: 'HIn-tb', name: 'thymol blue (yellow form)', charge: -1, dHf: 0, system: 'tb', k: 1, color: { hex: '#f4dc4a', ref: 0.00015 } },
  { id: 'In-tb', name: 'thymol blue (blue form)', charge: -2, dHf: 0, system: 'tb', k: 2, color: { hex: '#3346c8', ref: 0.00008 } },
  { id: 'HIn-lit', name: 'litmus (red form)', charge: 0, dHf: 0, system: 'lit', k: 0, color: { hex: '#d23a55', ref: 0.0002 } },
  { id: 'In-lit', name: 'litmus (blue form)', charge: -1, dHf: 0, system: 'lit', k: 1, color: { hex: '#4651c9', ref: 0.0002 } },
  // Complexes
  { id: '[Cu(NH3)4]2+', name: 'tetraamminecopper(II)', charge: 2, dHf: 0, color: { hex: '#2a55d6', ref: 0.06 } },
  { id: '[Ag(NH3)2]+', name: 'diamminesilver(I)', charge: 1, dHf: 0 },
  { id: '[FeSCN]2+', name: 'thiocyanatoiron(III)', charge: 2, dHf: 0, color: { hex: '#a90f0f', ref: 0.0006 } },
  { id: '[Al(OH)4]-', name: 'tetrahydroxoaluminate', charge: -1, dHf: 0 },
  { id: '[Zn(OH)4]2-', name: 'tetrahydroxozincate', charge: -2, dHf: 0 },
  { id: '[CoCl4]2-', name: 'tetrachlorocobaltate(II)', charge: -2, dHf: 0, color: { hex: '#1e45d8', ref: 0.04 } },
  { id: 'I3-', name: 'triiodide', charge: -1, dHf: 0, color: { hex: '#9a4a12', ref: 0.0015 } },
];

/**
 * Hydrolysis of metal ions, M(H₂O)ⁿ⁺ ⇌ M(OH)⁽ⁿ⁻¹⁾⁺ + H⁺, handled inside the pH solve so that iron(III), aluminium and
 * copper solutions are acidic. pKa at 25 °C and ΔH (kJ/mol) of the hydrolysis step.
 */
for (const r of IONS) if (!AQ_SPECIES.some((s) => s.id === r.ion)) AQ_SPECIES.push({ id: r.ion, name: r.name, charge: r.n, dHf: r.dHf });

for (const s of [...CLASSIC_SPECIES, ...HX_SPECIES, ...ORGANIC_SPECIES]) if (!AQ_SPECIES.some((q) => q.id === s.id)) AQ_SPECIES.push(s);

export const HYDROLYSIS: Record<string, { pKa: number; dH: number }> = {
  'Fe3+': { pKa: 2.2, dH: 43 },
  'Al3+': { pKa: 5.0, dH: 49 },
  'Cu2+': { pKa: 7.7, dH: 40 },
  'Pb2+': { pKa: 7.7, dH: 46 },
  'Zn2+': { pKa: 9.0, dH: 56 },
};

export const SYSTEMS: AcidBaseSystem[] = [
  { id: 'carb', name: 'carbonic acid / carbonate', forms: ['H2CO3', 'HCO3-', 'CO3^2-'], pKa: [6.35, 10.33] },
  { id: 'acet', name: 'acetic acid / acetate', forms: ['CH3COOH', 'CH3COO-'], pKa: [4.76] },
  { id: 'amm', name: 'ammonium / ammonia', forms: ['NH4+', 'NH3(aq)'], pKa: [9.25] },
  { id: 'phos', name: 'phosphoric acid / phosphates', forms: ['H3PO4', 'H2PO4-', 'HPO4^2-', 'PO4^3-'], pKa: [2.15, 7.2, 12.35] },
  { id: 'sulf', name: 'hydrogen sulfate / sulfate', forms: ['HSO4-', 'SO4^2-'], pKa: [1.99] },
  { id: 'sulfite', name: 'sulfurous acid / sulfite', forms: ['H2SO3', 'HSO3-', 'SO3^2-'], pKa: [1.86, 7.17] },
  { id: 'oxal', name: 'oxalic acid / oxalate', forms: ['H2C2O4', 'HC2O4-', 'C2O4^2-'], pKa: [1.25, 4.27] },
  { id: 'hocl', name: 'hypochlorous acid / hypochlorite', forms: ['HOCl', 'ClO-'], pKa: [7.53] },
  { id: 'hf', name: 'hydrofluoric acid / fluoride', forms: ['HF(aq)', 'F-'], pKa: [3.17] },
  { id: 'h2s', name: 'hydrogen sulfide / hydrosulfide / sulfide', forms: ['H2S(aq)', 'HS-', 'S2-'], pKa: [7.0, 13.9] },
  { id: 'hobr', name: 'hypobromous acid / hypobromite', forms: ['HOBr', 'BrO-'], pKa: [8.65] },
  { id: 'boric', name: 'boric acid / borate', forms: ['B(OH)3', 'H2BO3-'], pKa: [9.24] },
  { id: 'benz', name: 'benzoic acid / benzoate', forms: ['C6H5COOH', 'C6H5COO-'], pKa: [4.2] },
  { id: 'pse', name: 'pseudoephedrinium / pseudoephedrine', forms: ['PseH+', 'Pse(aq)'], pKa: [9.7] },
  { id: 'php', name: 'phenolphthalein', forms: ['HIn-php', 'In-php'], pKa: [9.4] },
  { id: 'btb', name: 'bromothymol blue', forms: ['HIn-btb', 'In-btb'], pKa: [7.1] },
  { id: 'mo', name: 'methyl orange', forms: ['HIn-mo', 'In-mo'], pKa: [3.47] },
  { id: 'mr', name: 'methyl red', forms: ['HIn-mr', 'In-mr'], pKa: [5.1] },
  { id: 'tb', name: 'thymol blue', forms: ['H2In-tb', 'HIn-tb', 'In-tb'], pKa: [1.65, 8.9] },
  { id: 'lit', name: 'litmus', forms: ['HIn-lit', 'In-lit'], pKa: [6.5] },
];

/** Complex formation equilibria. `metal` may be an aqueous species id or "mol:<id>" for a dissolved molecule. */
SYSTEMS.push(...ORGANIC_SYSTEMS);

export const COMPLEXES: Complex[] = [
  { id: '[Cu(NH3)4]2+', metal: 'Cu2+', ligand: 'NH3(aq)', n: 4, logBeta: 13.0, dH: -92 },
  { id: '[Ag(NH3)2]+', metal: 'Ag+', ligand: 'NH3(aq)', n: 2, logBeta: 7.23, dH: -56.3 },
  { id: '[FeSCN]2+', metal: 'Fe3+', ligand: 'SCN-', n: 1, logBeta: 2.3, dH: -6 },
  { id: '[Al(OH)4]-', metal: 'Al3+', ligand: 'OH-', n: 4, logBeta: 33.0, dH: -51.5 },
  { id: '[Zn(OH)4]2-', metal: 'Zn2+', ligand: 'OH-', n: 4, logBeta: 15.5, dH: -40 },
  { id: '[CoCl4]2-', metal: 'Co2+', ligand: 'Cl-', n: 4, logBeta: -3.0, dH: 50 },
  { id: 'I3-', metal: 'mol:I2', ligand: 'I-', n: 1, logBeta: 2.85, dH: -17 },
];

// Extra chemistry modules (x_*.ts): their species, acid–base systems and complexes join the tables above.
for (const m of X_MODULES) {
  for (const s of m.species) if (!AQ_SPECIES.some((q) => q.id === s.id)) AQ_SPECIES.push(s);
  for (const s of m.systems) if (!SYSTEMS.some((q) => q.id === s.id)) SYSTEMS.push(s);
  for (const c of m.complexes) if (!COMPLEXES.some((q) => q.id === c.id)) COMPLEXES.push(c);
}
