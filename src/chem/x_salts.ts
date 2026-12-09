import type { ClassicSpec } from './classics';
import type { AqSpecies, Dissolution, Substance } from './types';
import type { ChemModule } from './x_types';

// Common salts and bases missing from the stock list, the ammonium carbonates (which fall apart when warm), and the
// ferro/ferricyanide pigments. The cyanide never leaves the complex ion: there is no free cyanide or HCN anywhere here.

const S = (o: Partial<Substance> & Pick<Substance, 'id' | 'name' | 'formula' | 'mm' | 'cp' | 'dHf' | 'classes'>): Substance => ({
  state: 's', hazards: [], tier: 'B', color: '#ffffff', form: 'powder', ...o,
});
const diss = (products: [string, number][], opts: Partial<Dissolution> = {}): Dissolution => ({ from: 's', products, ...opts });

const SUBS: Substance[] = [
  S({
    id: 'baoh2_8h2o', name: 'Barium hydroxide octahydrate', formula: 'Ba(OH)₂·8H₂O', mm: 315.46, density: 2.18, cp: 500, dHf: -3284.2,
    dissolve: diss([['Ba2+', 1], ['OH-', 2]], { water: 8, solTable: [[0, 1.7], [20, 5.6], [40, 11], [80, 101]], rate: 1.2 }),
    form: 'crystals', classes: ['base', 'hydroxide'], hazards: ['corrosive', 'toxic'],
    notes: 'A strong base. Its solution is caustic and precipitates barium sulfate with any sulfate.',
  }),
  S({
    id: 'nahso4', name: 'Sodium hydrogen sulfate', formula: 'NaHSO₄', mm: 120.06, density: 2.44, cp: 100, dHf: -1126,
    dissolve: diss([['Na+', 1], ['HSO4-', 1]], { solTable: [[0, 28.6], [20, 50], [100, 100]] }),
    classes: ['acid', 'salt', 'sulfate'], hazards: ['corrosive'],
    notes: 'Dissolves to a strongly acidic solution (the bisulfate ion has pKa about 2). Used as a dry acid, for example to fizz with bicarbonate.',
  }),
  S({
    id: 'alum', name: 'Potassium aluminium sulfate (alum)', formula: 'KAl(SO₄)₂·12H₂O', mm: 474.39, density: 1.76, cp: 710, dHf: -6030,
    dissolve: diss([['K+', 1], ['Al3+', 1], ['SO4^2-', 2]], { water: 12, solTable: [[0, 2.8], [20, 7.6], [60, 30], [100, 55]], rate: 0.8 }),
    form: 'crystals', classes: ['salt', 'sulfate'], hazards: ['irritant'],
    notes: 'Its aluminium ion hydrolyses, so the solution is acidic. Alum makes the gelatinous aluminium hydroxide floc that clears muddy water.',
  }),
  S({
    id: 'borax', name: 'Borax (sodium tetraborate decahydrate)', formula: 'Na₂B₄O₇·10H₂O', mm: 381.37, density: 1.73, cp: 570, dHf: -6170,
    dissolve: diss([['Na+', 2], ['B(OH)3', 2], ['H2BO3-', 2]], { water: 5, molal: 0.13, rate: 0.7 }),
    form: 'crystals', classes: ['salt', 'base'], hazards: ['harmful', 'irritant'],
    notes: 'Dissolves to a boric acid and borate buffer, so the solution sits near pH 9.2 (the pKa of boric acid).',
  }),
  S({
    id: 'naac', name: 'Sodium acetate (anhydrous)', formula: 'CH₃COONa', mm: 82.03, density: 1.53, cp: 123, dHf: -708.6, mp: 600,
    dissolve: diss([['Na+', 1], ['CH3COO-', 1]], { solTable: [[0, 36.2], [20, 46.4], [60, 139.5], [100, 170]], supersat: 3.0 }),
    classes: ['salt'], hazards: [],
    notes: 'The anhydrous form of sodium acetate, used for soda-lime decarboxylation.',
  }),
  S({
    id: 'k2co3', name: 'Potassium carbonate', formula: 'K₂CO₃', mm: 138.21, density: 2.43, cp: 111, dHf: -1151,
    dissolve: diss([['K+', 2], ['CO3^2-', 1]], { solTable: [[0, 89.2], [20, 112], [100, 156]] }),
    classes: ['base', 'salt', 'carbonate'], hazards: ['irritant'],
    notes: 'Potash. Strongly alkaline in solution and very hygroscopic.',
  }),
  S({
    id: 'khco3', name: 'Potassium bicarbonate', formula: 'KHCO₃', mm: 100.12, density: 2.17, cp: 88, dHf: -963.2,
    dissolve: diss([['K+', 1], ['HCO3-', 1]], { solTable: [[0, 22.4], [20, 33.7], [60, 60]] }),
    classes: ['base', 'salt', 'carbonate'], hazards: [],
    notes: 'Fizzes with acids. Decomposes on heating to potassium carbonate, water and CO₂, like baking soda.',
  }),
  S({
    id: 'nah2po4', name: 'Sodium dihydrogen phosphate', formula: 'NaH₂PO₄', mm: 119.98, density: 2.04, cp: 115, dHf: -1537,
    dissolve: diss([['Na+', 1], ['H2PO4-', 1]], { solTable: [[0, 59], [20, 85], [60, 120]] }),
    classes: ['salt', 'phosphate'], hazards: ['irritant'],
    notes: 'A mildly acidic phosphate salt, the basis of many buffers (with disodium hydrogen phosphate).',
  }),
  S({
    id: 'nh4_2co3', name: 'Ammonium carbonate', formula: '(NH₄)₂CO₃', mm: 96.09, density: 1.5, cp: 180, dHf: -942.7,
    dissolve: diss([['NH4+', 2], ['CO3^2-', 1]], { solTable: [[0, 17], [20, 100], [60, 220]] }),
    classes: ['salt', 'carbonate'], hazards: ['irritant'],
    notes: 'Smelling salts. It is unstable: it gives off ammonia, carbon dioxide and water as it warms, so an old bottle smells strongly of ammonia.',
  }),
  S({
    id: 'nh4hco3', name: 'Ammonium hydrogen carbonate', formula: 'NH₄HCO₃', mm: 79.06, density: 1.58, cp: 113, dHf: -824.5,
    dissolve: diss([['NH4+', 1], ['HCO3-', 1]], { solTable: [[0, 11.9], [20, 21.6], [60, 40]] }),
    classes: ['salt', 'carbonate'], hazards: ['irritant'],
    notes: 'Decomposes on mild warming to ammonia, carbon dioxide and water.',
  }),
  S({
    id: 'nh4ac', name: 'Ammonium acetate', formula: 'CH₃COONH₄', mm: 77.08, density: 1.07, cp: 120, dHf: -618.5,
    dissolve: diss([['NH4+', 1], ['CH3COO-', 1]], { solTable: [[0, 115], [20, 149], [60, 230]] }),
    form: 'crystals', classes: ['salt'], hazards: [],
    notes: 'Very soluble. A buffer of ammonium and acetate, near neutral.',
  }),
  S({
    id: 'mgcl2_6h2o', name: 'Magnesium chloride hexahydrate', formula: 'MgCl₂·6H₂O', mm: 203.3, density: 1.57, cp: 300, dHf: -2499.0,
    dissolve: diss([['Mg2+', 1], ['Cl-', 2]], { water: 6, solTable: [[0, 52.9], [20, 54.6], [100, 72.8]] }),
    form: 'crystals', classes: ['salt', 'halide'], hazards: ['irritant'],
    notes: 'Bittern. Deliquescent: it draws water from the air.',
  }),
  S({
    id: 'znso4_7h2o', name: 'Zinc sulfate heptahydrate', formula: 'ZnSO₄·7H₂O', mm: 287.54, density: 1.96, cp: 400, dHf: -3064.9,
    dissolve: diss([['Zn2+', 1], ['SO4^2-', 1]], { water: 7, solTable: [[0, 41.6], [20, 54.4], [100, 60.5]] }),
    form: 'crystals', classes: ['salt', 'sulfate'], hazards: ['harmful'],
    notes: 'White vitriol. Its zinc ion gives a white precipitate with ferrocyanide and with alkali.',
  }),
  S({
    id: 'mnso4_h2o', name: 'Manganese(II) sulfate monohydrate', formula: 'MnSO₄·H₂O', mm: 169.02, density: 3.25, cp: 150, dHf: -1415.9,
    dissolve: diss([['Mn2+', 1], ['SO4^2-', 1]], { water: 1, solTable: [[0, 52.9], [20, 62.9], [100, 70]] }),
    color: '#f7e8ec', classes: ['salt', 'sulfate'], hazards: ['harmful'],
    notes: 'A pale pink manganese salt. Its solution is very faintly pink.',
  }),
  S({
    id: 'nicl2_6h2o', name: 'Nickel(II) chloride hexahydrate', formula: 'NiCl₂·6H₂O', mm: 237.69, density: 1.92, cp: 340, dHf: -2103.3,
    dissolve: diss([['Ni2+', 1], ['Cl-', 2]], { water: 6, solTable: [[0, 54.2], [20, 64.2], [100, 87.6]] }),
    color: '#2fa662', form: 'crystals', classes: ['salt', 'halide'], hazards: ['toxic', 'health'],
    notes: 'Green. Nickel salts are sensitisers and suspected carcinogens: handle with gloves.',
  }),
  S({
    id: 'sncl2_2h2o', name: 'Tin(II) chloride dihydrate', formula: 'SnCl₂·2H₂O', mm: 225.63, density: 2.71, cp: 200, dHf: -914.8,
    dissolve: diss([['Sn2+', 1], ['Cl-', 2]], { water: 2, solTable: [[0, 84], [20, 105], [60, 190]] }),
    form: 'crystals', classes: ['salt', 'halide', 'reducer'], hazards: ['corrosive'],
    notes: 'A reducing agent: it reduces iron(III), mercury(II) and gold salts. Diluted solutions turn cloudy as basic salts form.',
  }),
  // Ferro- and ferricyanides: the cyanide stays inside the complex ion.
  S({
    id: 'k4fecn6', name: 'Potassium ferrocyanide', formula: 'K₄[Fe(CN)₆]·3H₂O', mm: 422.39, density: 1.85, cp: 380, dHf: -1412,
    dissolve: diss([['K+', 4], ['Fe(CN)6^4-', 1]], { water: 3, solTable: [[0, 14.2], [20, 28.5], [60, 50]] }),
    color: '#f2eec8', form: 'crystals', classes: ['salt', 'reducer'], hazards: ['harmful'],
    notes: 'Yellow prussiate of potash. The cyanide is held tightly inside the complex ion and does not come off in ordinary use. Makes Prussian blue with iron(III).',
  }),
  S({
    id: 'k3fecn6', name: 'Potassium ferricyanide', formula: 'K₃[Fe(CN)₆]', mm: 329.24, density: 1.89, cp: 300, dHf: -195.1,
    dissolve: diss([['K+', 3], ['Fe(CN)6^3-', 1]], { solTable: [[0, 30], [20, 46], [60, 70]] }),
    color: '#b8321f', form: 'crystals', classes: ['salt', 'oxidizer'], hazards: ['harmful'],
    notes: "Red prussiate of potash: dark red crystals. Makes Turnbull's blue with iron(II). Its solution is yellow-red.",
  }),
  // Insoluble pigments (hidden: they appear as precipitates).
  S({
    id: 'prussian_blue', name: 'Prussian blue', formula: 'Fe₄[Fe(CN)₆]₃', mm: 859.2, density: 1.8, cp: 600, dHf: 1160,
    dissolve: diss([['Fe3+', 4], ['Fe(CN)6^4-', 3]], { K: 3e-41 }),
    color: '#1a3a7a', classes: ['product', 'salt'], hazards: [], hidden: true,
    notes: 'The first synthetic pigment (1704). Forms when iron(III) meets ferrocyanide.',
  }),
  S({
    id: 'turnbull_blue', name: "Turnbull's blue", formula: 'Fe₃[Fe(CN)₆]₂', mm: 591.4, density: 2.0, cp: 500, dHf: 840,
    dissolve: diss([['Fe2+', 3], ['Fe(CN)6^3-', 2]], { K: 1e-40 }),
    color: '#2a4fb0', classes: ['product', 'salt'], hazards: [], hidden: true,
    notes: 'The blue precipitate from iron(II) and ferricyanide. Chemically it is the same pigment as Prussian blue.',
  }),
  S({
    id: 'cu2fecn6', name: 'Copper(II) ferrocyanide', formula: 'Cu₂[Fe(CN)₆]', mm: 339.05, density: 2.1, cp: 260, dHf: 575,
    dissolve: diss([['Cu2+', 2], ['Fe(CN)6^4-', 1]], { K: 1e-16 }),
    color: '#6b3a1e', classes: ['product', 'salt'], hazards: [], hidden: true,
    notes: 'Chocolate-brown precipitate: a classic test for copper(II).',
  }),
  S({
    id: 'zn2fecn6', name: 'Zinc ferrocyanide', formula: 'Zn₂[Fe(CN)₆]', mm: 342.7, density: 2.3, cp: 260, dHf: 140,
    dissolve: diss([['Zn2+', 2], ['Fe(CN)6^4-', 1]], { K: 1e-16 }),
    color: '#fbfbf7', classes: ['product', 'salt'], hazards: [], hidden: true,
    notes: 'White precipitate of zinc ferrocyanide.',
  }),
  S({
    id: 'ag4fecn6', name: 'Silver ferrocyanide', formula: 'Ag₄[Fe(CN)₆]', mm: 643.4, density: 4.5, cp: 280, dHf: 870,
    dissolve: diss([['Ag+', 4], ['Fe(CN)6^4-', 1]], { K: 1.5e-41 }),
    color: '#f7f7f0', classes: ['product', 'salt'], hazards: [], hidden: true,
    notes: 'White precipitate of silver ferrocyanide, very insoluble.',
  }),
];

const SPECIES: AqSpecies[] = [
  { id: 'Fe(CN)6^4-', name: 'hexacyanoferrate(II) (ferrocyanide)', charge: -4, dHf: 455, color: { hex: '#f3e6a1', ref: 0.2 } },
  { id: 'Fe(CN)6^3-', name: 'hexacyanoferrate(III) (ferricyanide)', charge: -3, dHf: 561, color: { hex: '#d8702c', ref: 0.02 } },
];

export const X_SALTS: ChemModule = {
  substances: SUBS,
  species: SPECIES,
  systems: [],
  complexes: [],
  rules: (subs) => {
    const out: ClassicSpec[] = [];
    const has = (...ids: string[]) => ids.every((i) => subs.has(i));
    const R = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, T: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
      out.push({ id, name, equation: eq, reactants: r.map(([ref, nu, order]) => ({ ref, nu, order })), products: p.map(([ref, nu]) => ({ ref, nu })), k, T, Ea, kind: 'decomposition', ...extra } as ClassicSpec);

    // Thermal decompositions of the potassium bicarbonate and the ammonium carbonates.
    if (has('khco3', 'k2co3', 'CO2', 'water')) R('xs_dec_khco3', 'Potassium bicarbonate decomposing', '2KHCO₃ → K₂CO₃ + H₂O + CO₂', [['s:khco3', 2]], [['s:k2co3', 1], ['g:water', 1], ['g:CO2', 1]], 0.01, 433, 100, { dry: true, explain: 'Like baking soda, potassium bicarbonate loses carbon dioxide and water on heating and leaves potassium carbonate behind.' });
    if (has('nh4_2co3', 'NH3', 'CO2', 'water')) R('xs_dec_nh4_2co3', 'Ammonium carbonate decomposing', '(NH₄)₂CO₃ → 2NH₃ + CO₂ + H₂O', [['s:nh4_2co3', 1]], [['g:NH3', 2], ['g:CO2', 1], ['g:water', 1]], 0.05, 330, 60, { dry: true, kmax: 0.3, explain: 'Warm ammonium carbonate breaks into ammonia, carbon dioxide and water, which is why an old bottle smells of ammonia.' });
    if (has('nh4hco3', 'NH3', 'CO2', 'water')) R('xs_dec_nh4hco3', 'Ammonium hydrogen carbonate decomposing', 'NH₄HCO₃ → NH₃ + CO₂ + H₂O', [['s:nh4hco3', 1]], [['g:NH3', 1], ['g:CO2', 1], ['g:water', 1]], 0.02, 320, 60, { dry: true, kmax: 0.2, explain: 'The bicarbonate of ammonia gives off its gases even on gentle warming.' });
    return out;
  },
};
