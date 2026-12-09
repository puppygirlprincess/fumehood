import type { RuleSpec } from './reactions';
import type { AqSpecies, Substance } from './types';

// A large batch of textbook reactions that were missing: metals with sulfur, the sulfides and hydrogen sulfide,
// hydrides, carbides and nitrides with water, peroxides, oxidising acids, halogen displacement and disproportionation,
// the oxide reductions and thermites, and the unstable and pyrophoric classics (white phosphorus, ozone, chlorate,
// ammonium dichromate). Each rule lists its reactants and products with a rate constant k at a reference temperature.

export type ClassicSpec = Omit<RuleSpec, 'A' | 'Ea'> & { k: number; T: number; Ea: number };

const gas = (id: string, name: string, formula: string, mm: number, cp: number, dHf: number, atoms: Record<string, number>, hazards: Substance['hazards'], extra: Partial<Substance> = {}): Substance => ({
  id, name, formula, state: 'g', mm, cp, dHf, dHfGas: dHf, atoms, classes: ['gas'], hazards, tier: 'B', ...extra,
});
const solid = (id: string, name: string, formula: string, mm: number, density: number, cp: number, dHf: number, color: string, classes: Substance['classes'], hazards: Substance['hazards'], extra: Partial<Substance> = {}): Substance => ({
  id, name, formula, state: 's', mm, density, cp, dHf, color, form: 'powder', classes, hazards, tier: 'B', ...extra,
});
const ksp = (products: [string, number][], K: number) => ({ from: 's' as const, products, K });

export const CLASSIC_SUBSTANCES: Substance[] = [
  gas('H2S', 'Hydrogen sulfide', 'H₂S', 34.08, 34.2, -20.6, { H: 2, S: 1 }, ['toxic', 'flammable'], {
    flammable: { lfl: 0.04, ufl: 0.44, ait: 533 }, dissolve: { from: 'g', products: [['H2S(aq)', 1]], K: 0.1 },
    notes: 'Smells of rotten eggs, flammable, and as toxic as cyanide: at high concentrations it dulls the sense of smell.',
  }),
  gas('C2H2', 'Acetylene', 'C₂H₂', 26.04, 44.0, 227.4, { C: 2, H: 2 }, ['flammable'], {
    flammable: { lfl: 0.025, ufl: 0.81, ait: 578 }, notes: 'Burns with a very hot, sooty flame. Made from calcium carbide and water.',
  }),
  gas('NO', 'Nitric oxide', 'NO', 30.01, 29.9, 90.3, { N: 1, O: 1 }, ['toxic'], { notes: 'Colourless, turns to brown NO₂ on contact with air.' }),
  gas('O3', 'Ozone', 'O₃', 48.0, 39.2, 142.7, { O: 3 }, ['toxic', 'oxidizer'], { notes: 'Unstable: falls apart into oxygen, quickly if warm or in contact with metals.' }),
  solid('cac2', 'Calcium carbide', 'CaC₂', 64.1, 2.22, 62.7, -59.8, '#6b6a66', ['salt', 'reducer'], ['water-reactive', 'flammable'], { form: 'lump', notes: 'Reacts with water to make acetylene.' }),
  solid('cah2', 'Calcium hydride', 'CaH₂', 42.09, 1.9, 41.0, -181.5, '#b8b8b4', ['reducer'], ['water-reactive', 'flammable'], { notes: 'Reacts with water to give hydrogen.' }),
  solid('nah', 'Sodium hydride', 'NaH', 24.0, 1.4, 36.4, -56.3, '#9a9a96', ['reducer'], ['water-reactive', 'flammable', 'corrosive']),
  solid('lialh4', 'Lithium aluminium hydride', 'LiAlH₄', 37.95, 0.92, 83.0, -116.3, '#c8c8c4', ['reducer'], ['water-reactive', 'flammable', 'corrosive'], { notes: 'Reacts violently with water.' }),
  solid('na2o2', 'Sodium peroxide', 'Na₂O₂', 77.98, 2.8, 89.2, -510.9, '#f0e6a8', ['oxidizer', 'oxide'], ['oxidizer', 'corrosive', 'water-reactive'], { mp: 933 }),
  solid('kclo3', 'Potassium chlorate', 'KClO₃', 122.55, 2.32, 100.3, -397.7, '#ffffff', ['oxidizer', 'salt'], ['oxidizer', 'harmful'], {
    mp: 629, form: 'crystals', dissolve: { from: 's', products: [['K+', 1], ['ClO3-', 1]], solTable: [[0, 3.3], [20, 7.3], [60, 24], [100, 56]] },
    notes: 'A strong oxidiser: gives up its oxygen on heating, much faster with manganese dioxide.',
  }),
  solid('nh42cr2o7', 'Ammonium dichromate', '(NH₄)₂Cr₂O₇', 252.06, 2.15, 250, -1807, '#e8641a', ['oxidizer', 'salt'], ['toxic', 'oxidizer', 'health'], {
    form: 'crystals', notes: 'Once lit it burns on by itself into a heap of green chromium(III) oxide, nitrogen and steam (the "volcano"). Carcinogenic.',
  }),
  solid('mg3n2', 'Magnesium nitride', 'Mg₃N₂', 100.95, 2.71, 93.7, -461.1, '#d8d4a8', ['salt'], ['water-reactive']),
  solid('li3n', 'Lithium nitride', 'Li₃N', 34.83, 1.27, 59.0, -164.6, '#7a3a3a', ['salt'], ['water-reactive', 'corrosive']),
  solid('P_white', 'White phosphorus', 'P₄', 123.9, 1.82, 95.4, 0, '#f4f0c0', ['nonmetal'], ['flammable', 'toxic', 'water-reactive'], {
    mp: 317, form: 'lump', atoms: { P: 4 }, flammable: { lfl: 0, ufl: 1, ait: 303 },
    notes: 'Catches fire in air on its own near body temperature, so it is kept under water. Extremely toxic.',
  }),
  solid('fes', 'Iron(II) sulfide', 'FeS', 87.91, 4.84, 50.5, -100.0, '#3a3530', ['salt'], [], { dissolve: ksp([['Fe2+', 1], ['S2-', 1]], 6e-19), notes: 'With acid it gives off hydrogen sulfide.' }),
  solid('zns', 'Zinc sulfide', 'ZnS', 97.47, 4.09, 46.0, -206.0, '#f0f0e8', ['salt'], [], { dissolve: ksp([['Zn2+', 1], ['S2-', 1]], 2e-25) }),
  solid('cus', 'Copper(II) sulfide', 'CuS', 95.6, 4.76, 47.0, -53.1, '#1a1f26', ['salt'], [], { dissolve: ksp([['Cu2+', 1], ['S2-', 1]], 6e-36) }),
  solid('cu2s', 'Copper(I) sulfide', 'Cu₂S', 159.16, 5.6, 76.3, -79.5, '#2a2a30', ['salt'], []),
  solid('pbs', 'Lead(II) sulfide', 'PbS', 239.27, 7.6, 49.5, -100.4, '#3c3f45', ['salt'], ['toxic'], { dissolve: ksp([['Pb2+', 1], ['S2-', 1]], 3e-28) }),
  solid('ag2s', 'Silver sulfide', 'Ag₂S', 247.8, 7.23, 76.5, -32.6, '#202228', ['salt'], [], { dissolve: ksp([['Ag+', 2], ['S2-', 1]], 6e-51), notes: 'The black tarnish on silver.' }),
  solid('hgo', 'Mercury(II) oxide', 'HgO', 216.59, 11.14, 44.1, -90.8, '#d9261c', ['oxide'], ['toxic'], { notes: 'Red powder made by heating mercury in air. Priestley and Lavoisier got oxygen from it by heating it harder. Very toxic.' }),
  solid('cds', 'Cadmium sulfide', 'CdS', 144.48, 4.82, 54.0, -161.9, '#f2c200', ['salt'], ['toxic'], { dissolve: ksp([['Cd2+', 1], ['S2-', 1]], 8e-27) }),
  solid('mgs', 'Magnesium sulfide', 'MgS', 56.37, 2.84, 45.6, -346.0, '#c8b8a0', ['salt'], ['water-reactive']),
  solid('al2s3', 'Aluminium sulfide', 'Al₂S₃', 150.16, 2.02, 105.0, -724.0, '#c8b878', ['salt'], ['water-reactive'], { notes: 'Water breaks it down at once, giving off hydrogen sulfide.' }),
  solid('na2s', 'Sodium sulfide', 'Na₂S', 78.04, 1.86, 83.7, -364.8, '#e8e0d0', ['salt'], ['corrosive'], {
    dissolve: { from: 's', products: [['Na+', 2], ['S2-', 1]], solTable: [[0, 12], [20, 19], [100, 57]] },
  }),
  solid('cui', 'Copper(I) iodide', 'CuI', 190.45, 5.63, 54.1, -67.8, '#d8d0c0', ['salt', 'halide'], [], { hidden: true }),
  // lithium in liquid ammonia, and what it turns into
  {
    id: 'li_nh3', name: 'Lithium–ammonia solution', formula: 'Li(NH₃)₄', state: 'l', mm: 75.06, density: 0.48, cp: 348, dHf: -317, mp: 89, bp: 2000, miscible: false,
    color: '#1c2fa8', classes: ['solvent', 'reducer'], hazards: ['water-reactive', 'flammable', 'corrosive'], tier: 'B', hidden: true,
    notes: 'Lithium dissolved in liquid ammonia, counted per lithium atom. The metal gives up its outer electron, which floats free in a cage of ammonia molecules: those solvated electrons make the solution deep blue (bronze and metallic when concentrated), conduct electricity, and make it one of the strongest reducing agents there is. It is also the lightest liquid known. Heat of formation estimated.',
  },
  solid('linh2', 'Lithium amide', 'LiNH₂', 22.96, 1.18, 49, -179.5, '#f0f0ea', ['base', 'salt'], ['water-reactive', 'corrosive'], { mp: 648, hidden: true, notes: 'What a lithium–ammonia solution slowly turns into, giving off hydrogen. Water breaks it down to lithium hydroxide and ammonia.' }),
  solid('ni3', 'Nitrogen triiodide–ammonia', 'NI₃·NH₃', 411.75, 3.5, 150, 100, '#1a1412', ['product'], ['explosive', 'toxic'], {
    hidden: true, notes: 'The black solid that iodine gives with concentrated ammonia. Safe while wet; once dry it is a contact explosive that goes off at the lightest touch with a sharp crack and a cloud of violet iodine vapour. The nitrogen–iodine bonds are strained and weak (the iodine atoms are too big to fit round one nitrogen), so it falls apart into nitrogen and iodine almost for nothing. Heat of formation estimated.',
  }),
  { id: 'socl2', name: 'Thionyl chloride', formula: 'SOCl₂', state: 'l', mm: 118.97, density: 1.638, cp: 121, dHf: -245.6, dHfGas: -212.5, mp: 222, bp: 348.8, miscible: false, color: '#f0e8b0', classes: ['solvent'], hazards: ['toxic', 'corrosive', 'water-reactive'], tier: 'B', notes: 'Reacts violently with water, giving off SO₂ and HCl.' },
];

export const CLASSIC_SPECIES: AqSpecies[] = [
  { id: 'H2S(aq)', name: 'hydrogen sulfide (dissolved)', charge: 0, dHf: -39.7, system: 'h2s', k: 0 },
  { id: 'HS-', name: 'hydrosulfide', charge: -1, dHf: -17.6, system: 'h2s', k: 1 },
  { id: 'S2-', name: 'sulfide', charge: -2, dHf: 33.1, system: 'h2s', k: 2 },
  { id: 'ClO3-', name: 'chlorate', charge: -1, dHf: -104.0 },
  { id: 'AuCl4-', name: 'tetrachloroaurate', charge: -1, dHf: -322.2, color: { hex: '#e8c040', ref: 0.02 } },
  { id: 'Hg2+', name: 'mercury(II) ion', charge: 2, dHf: 171.1 },
  { id: 'UO2 2+', name: 'uranyl ion', charge: 2, dHf: -1019.6, color: { hex: '#d6e04a', ref: 0.05 } },
  { id: 'IO3-', name: 'iodate', charge: -1, dHf: -221.3 },
  { id: 'Be(OH)4 2-', name: 'tetrahydroxoberyllate', charge: -2, dHf: -1290 },
  { id: 'Bi3+', name: 'bismuth ion', charge: 3, dHf: 82.8 },
  { id: 'PtCl6 2-', name: 'hexachloroplatinate', charge: -2, dHf: -668, color: { hex: '#e8a030', ref: 0.02 } },
  { id: 'PdCl4 2-', name: 'tetrachloropalladate', charge: -2, dHf: -498, color: { hex: '#a8541c', ref: 0.02 } },
];

// reactants and products as [ref, stoichiometry, order?]
type T = [string, number, number?];
const R = (id: string, name: string, eq: string, r: T[], p: T[], k: number, Tref: number, Ea: number, extra: Partial<ClassicSpec> = {}): ClassicSpec => ({
  id, name, equation: eq, reactants: r.map(([ref, nu, order]) => ({ ref, nu, order })), products: p.map(([ref, nu]) => ({ ref, nu })), k, T: Tref, Ea, kind: 'redox', ...extra,
});
const HOT = { ignitable: true, heatFraction: 0.5 };

export const CLASSIC_RULES: ClassicSpec[] = [
  // ── metals with sulfur ──
  R('s_fe', 'Iron and sulfur', 'Fe + S → FeS', [['s:Fe', 1], ['s:S', 1]], [['s:fes', 1]], 0.05, 700, 100, { kmax: 0.3, kind: 'combustion', flame: '#ff7a2a', ...HOT, dry: true }),
  R('s_zn', 'Zinc and sulfur', 'Zn + S → ZnS', [['s:Zn', 1], ['s:S', 1]], [['s:zns', 1]], 0.05, 600, 90, { kmax: 0.6, kind: 'combustion', flame: '#fffbe0', ...HOT, dry: true }),
  R('s_cu', 'Copper and sulfur', '2Cu + S → Cu₂S', [['s:Cu', 2], ['s:S', 1]], [['s:cu2s', 1]], 0.05, 700, 100, { kmax: 0.2, kind: 'combustion', flame: '#9be3b0', ...HOT, dry: true }),
  R('s_mg', 'Magnesium and sulfur', 'Mg + S → MgS', [['s:Mg', 1], ['s:S', 1]], [['s:mgs', 1]], 0.05, 550, 80, { kmax: 0.8, kind: 'combustion', flame: '#ffffff', ...HOT, dry: true }),
  R('s_al', 'Aluminium and sulfur', '2Al + 3S → Al₂S₃', [['s:Al', 2], ['s:S', 3]], [['s:al2s3', 1]], 0.05, 800, 100, { kmax: 0.4, kind: 'combustion', flame: '#ffe9b0', ...HOT, dry: true }),
  R('s_pb', 'Lead and sulfur', 'Pb + S → PbS', [['s:Pb', 1], ['s:S', 1]], [['s:pbs', 1]], 0.05, 600, 90, { kmax: 0.2, kind: 'combustion', flame: '#9bb8ff', ...HOT, dry: true }),
  R('al2s3_water', 'Aluminium sulfide hydrolysing', 'Al₂S₃ + 6H₂O → 2Al(OH)₃ + 3H₂S', [['s:al2s3', 1], ['aq:H2O', 6]], [['s:aloh3', 2], ['g:H2S', 3]], 0.05, 298.15, 40, { kmax: 1 }),
  R('mgs_water', 'Magnesium sulfide hydrolysing', 'MgS + 2H₂O → Mg(OH)₂ + H₂S', [['s:mgs', 1], ['aq:H2O', 2]], [['s:mgoh2', 1], ['g:H2S', 1]], 0.02, 298.15, 40, { kmax: 0.5 }),
  R('claus', 'Hydrogen sulfide and sulfur dioxide (Claus)', '2H₂S + SO₂ → 3S + 2H₂O', [['g:H2S', 2, 1], ['g:SO2', 1, 1]], [['s:S', 3], ['g:water', 2]], 0.05, 500, 60),
  // ── hydrides, carbides, nitrides and peroxides with water ──
  R('cac2_water', 'Calcium carbide and water', 'CaC₂ + 2H₂O → Ca²⁺ + 2OH⁻ + C₂H₂', [['s:cac2', 1], ['aq:H2O', 2]], [['aq:Ca2+', 1], ['aq:OH-', 2], ['g:C2H2', 1]], 0.1, 298.15, 30, { kmax: 1, kind: 'water-metal', explain: 'The carbide ion takes protons from water and leaves as acetylene, which is flammable.' }),
  R('cah2_water', 'Calcium hydride and water', 'CaH₂ + 2H₂O → Ca²⁺ + 2OH⁻ + 2H₂', [['s:cah2', 1], ['aq:H2O', 2]], [['aq:Ca2+', 1], ['aq:OH-', 2], ['g:H2', 2]], 0.05, 298.15, 30, { kmax: 0.6, kind: 'water-metal', hotspot: 0.1 }),
  R('nah_water', 'Sodium hydride and water', 'NaH + H₂O → Na⁺ + OH⁻ + H₂', [['s:nah', 1], ['aq:H2O', 1]], [['aq:Na+', 1], ['aq:OH-', 1], ['g:H2', 1]], 0.2, 298.15, 25, { kmax: 2, kind: 'water-metal', hotspot: 0.5, flame: '#ffb22e' }),
  R('lialh4_water', 'Lithium aluminium hydride and water', 'LiAlH₄ + 4H₂O → Li⁺ + [Al(OH)₄]⁻ + 4H₂', [['s:lialh4', 1], ['aq:H2O', 4]], [['aq:Li+', 1], ['aq:[Al(OH)4]-', 1], ['g:H2', 4]], 0.5, 298.15, 25, { kmax: 3, kind: 'water-metal', hotspot: 0.6, flame: '#ff6a5a', explain: 'A violent reaction: the hydride gives up four hydrogens at once and the heat can ignite them.' }),
  R('na2o2_water', 'Sodium peroxide and water', 'Na₂O₂ + 2H₂O → 2Na⁺ + 2OH⁻ + H₂O₂', [['s:na2o2', 1], ['aq:H2O', 2]], [['aq:Na+', 2], ['aq:OH-', 2], ['mol:h2o2', 1]], 0.1, 298.15, 25, { kmax: 1 }),
  R('mg3n2_water', 'Magnesium nitride and water', 'Mg₃N₂ + 6H₂O → 3Mg²⁺ + 6OH⁻ + 2NH₃', [['s:mg3n2', 1], ['aq:H2O', 6]], [['aq:Mg2+', 3], ['aq:OH-', 6], ['aq:NH3(aq)', 2]], 0.02, 298.15, 40, { kmax: 0.5 }),
  R('li3n_water', 'Lithium nitride and water', 'Li₃N + 3H₂O → 3Li⁺ + 3OH⁻ + NH₃', [['s:li3n', 1], ['aq:H2O', 3]], [['aq:Li+', 3], ['aq:OH-', 3], ['aq:NH3(aq)', 1]], 0.05, 298.15, 30, { kmax: 1 }),
  R('mg_n2', 'Magnesium burning in nitrogen', '3Mg + N₂ → Mg₃N₂', [['s:Mg', 3], ['g:N2', 1, 1]], [['s:mg3n2', 1]], 0.05, 1000, 150, { kmax: 0.05, kind: 'combustion', flame: '#fff2c0', ...HOT }),
  R('li_n2', 'Lithium and nitrogen', '6Li + N₂ → 2Li₃N', [['s:Li', 6], ['g:N2', 1, 1]], [['s:li3n', 2]], 1e-4, 298.15, 50, { kmax: 0.01 }),
  R('mg_co2', 'Magnesium burning in carbon dioxide', '2Mg + CO₂ → 2MgO + C', [['s:Mg', 2], ['g:CO2', 1, 1]], [['s:mgo', 2], ['s:C', 1]], 0.05, 900, 120, { kmax: 0.1, kind: 'thermite', flame: '#fff2c0', ...HOT, explain: 'Burning magnesium takes the oxygen from carbon dioxide, so a CO₂ extinguisher will not put it out.' }),
  R('mg_sio2', 'Magnesium reducing silica', '2Mg + SiO₂ → 2MgO + Si', [['s:Mg', 2], ['s:sio2', 1]], [['s:mgo', 2], ['s:Si', 1]], 0.05, 900, 120, { kmax: 0.3, kind: 'thermite', flame: '#fff2c0', ...HOT, dry: true }),
  // ── oxide reductions and thermites ──
  R('thermite_cuo', 'Copper thermite', '2Al + 3CuO → Al₂O₃ + 3Cu', [['s:Al', 2], ['s:cuo', 3]], [['s:al2o3', 1], ['s:Cu', 3]], 0.05, 1300, 220, { kmax: 0.5, heatFraction: 0.55, kind: 'thermite', ignitable: true, flame: '#9be3b0', dry: true }),
  R('mg_cuo', 'Magnesium reducing copper oxide', 'Mg + CuO → MgO + Cu', [['s:Mg', 1], ['s:cuo', 1]], [['s:mgo', 1], ['s:Cu', 1]], 0.05, 900, 120, { kmax: 0.4, kind: 'thermite', ...HOT, flame: '#9be3b0', dry: true }),
  R('cuo_h2', 'Hydrogen reducing copper oxide', 'CuO + H₂ → Cu + H₂O', [['s:cuo', 1], ['g:H2', 1, 1]], [['s:Cu', 1], ['g:water', 1]], 0.02, 500, 80, { kmax: 0.2, dry: true }),
  R('fe2o3_h2', 'Hydrogen reducing iron oxide', 'Fe₂O₃ + 3H₂ → 2Fe + 3H₂O', [['s:fe2o3', 1], ['g:H2', 3, 1]], [['s:Fe', 2], ['g:water', 3]], 0.01, 800, 100, { kmax: 0.1, dry: true }),
  R('fe2o3_co', 'Carbon monoxide reducing iron oxide', 'Fe₂O₃ + 3CO → 2Fe + 3CO₂', [['s:fe2o3', 1], ['g:CO', 3, 1]], [['s:Fe', 2], ['g:CO2', 3]], 0.01, 900, 110, { kmax: 0.1, dry: true, explain: 'The blast furnace reaction.' }),
  R('cuo_c', 'Carbon reducing copper oxide', '2CuO + C → 2Cu + CO₂', [['s:cuo', 2], ['s:C', 1]], [['s:Cu', 2], ['g:CO2', 1]], 0.01, 1000, 150, { kmax: 0.05, dry: true }),
  R('c_steam', 'Water gas', 'C + H₂O → CO + H₂', [['s:C', 1], ['g:water', 1, 1]], [['g:CO', 1], ['g:H2', 1]], 0.01, 1200, 150, { kmax: 0.05, dry: true }),
  R('c_co2', 'Carbon and carbon dioxide (Boudouard)', 'C + CO₂ → 2CO', [['s:C', 1], ['g:CO2', 1, 1]], [['g:CO', 2]], 0.01, 1200, 150, { kmax: 0.05, dry: true }),
  // ── gas phase ──
  R('h2_cl2', 'Hydrogen and chlorine', 'H₂ + Cl₂ → 2HCl', [['g:H2', 1, 1], ['g:Cl2', 1, 1]], [['g:hcl', 2]], 0.05, 600, 100, { kmax: 5, kind: 'combustion', flame: '#d8f0ff', ...HOT, explain: 'Stable in the dark but explosive in sunlight or with a spark: a chain reaction of chlorine and hydrogen atoms.' }),
  R('no_o2', 'Nitric oxide and oxygen', '2NO + O₂ → 2NO₂', [['g:NO', 2, 2], ['g:O2', 1, 1]], [['g:NO2', 2]], 500, 298.15, -30, { kmax: 50, explain: 'Unusually, this gets slower as it gets hotter, and NO2 falls apart again above about 400 K.' }),
  R('nh3_o2_pt', 'Ammonia oxidation over platinum (Ostwald)', '4NH₃ + 5O₂ → 4NO + 6H₂O (Pt)', [['g:NH3', 4, 1], ['g:O2', 5, 1]], [['g:NO', 4], ['g:water', 6]], 200, 1100, 40, { catalysts: [{ ref: 's:Pt', nu: 0 }], kmax: 2000, kind: 'catalytic', heatFraction: 0.6, explain: 'Ammonia and air over a red-hot platinum gauze give nitric oxide: the first step of the Ostwald process for nitric acid.' }),
  R('nh3_o2_rh', 'Ammonia oxidation over rhodium (Ostwald)', '4NH₃ + 5O₂ → 4NO + 6H₂O (Rh)', [['g:NH3', 4, 1], ['g:O2', 5, 1]], [['g:NO', 4], ['g:water', 6]], 200, 1100, 40, { catalysts: [{ ref: 's:Rh', nu: 0 }], kmax: 2000, kind: 'catalytic', heatFraction: 0.6, explain: 'Rhodium (alloyed with platinum in industry) catalyses the same ammonia oxidation.' }),
  R('nh3_o2_n2', 'Ammonia burning to nitrogen', '4NH₃ + 3O₂ → 2N₂ + 6H₂O', [['g:NH3', 4, 1], ['g:O2', 3, 1]], [['g:N2', 2], ['g:water', 6]], 0.02, 1100, 150, { kmax: 2, kind: 'combustion', heatFraction: 0.6, explain: 'Without a catalyst, or with too long a contact time, ammonia burns to harmless nitrogen instead of nitric oxide.' }),
  R('no2_water', 'Nitrogen dioxide absorbed in water', '3NO₂ + H₂O → 2H⁺ + 2NO₃⁻ + NO', [['g:NO2', 3, 1], ['aq:H2O', 1]], [['aq:H+', 2], ['aq:NO3-', 2], ['g:NO', 1]], 5, 298.15, 20, { kmax: 20, kind: 'redox', explain: 'Nitrogen dioxide disproportionates in water to nitric acid and nitric oxide: the absorption tower of the Ostwald process (the NO is reoxidised and absorbed again).' }),
  R('o3_decomp','Ozone decomposing', '2O₃ → 3O₂', [['g:O3', 2, 1]], [['g:O2', 3]], 1e-3, 298.15, 70, { kmax: 5, kind: 'decomposition' }),
  R('nh3_cl2', 'Ammonia and chlorine', '8NH₃ + 3Cl₂ → N₂ + 6NH₄Cl', [['g:NH3', 8, 1], ['g:Cl2', 3, 1]], [['g:N2', 1], ['s:nh4cl', 6]], 5, 298.15, 20, { kmax: 5, hotspot: 0.3, explain: 'Ammonia burns in chlorine with a pale flame, leaving white clouds of ammonium chloride. (With chlorine in excess the dangerous nitrogen trichloride forms: not modelled.)' }),
  R('socl2_water', 'Thionyl chloride and water', 'SOCl₂ + H₂O → SO₂ + 2HCl', [['org:socl2', 1, 1], ['aq:H2O', 1]], [['g:SO2', 1], ['g:hcl', 2]], 0.5, 298.15, 30, { kmax: 3 }),
  // ── solutions ──
  R('cl2_oh', 'Chlorine in alkali (bleach)', 'Cl₂ + 2OH⁻ → Cl⁻ + ClO⁻ + H₂O', [['g:Cl2', 1, 1], ['aq:OH-', 2, 1]], [['aq:Cl-', 1], ['aq:ClO-', 1], ['aq:H2O', 1]], 10, 298.15, 20, { kmax: 20, explain: 'This is how bleach is made: chlorine disproportionates in sodium hydroxide.' }),
  R('br2_oh', 'Bromine in alkali', 'Br₂ + 2OH⁻ → Br⁻ + BrO⁻ + H₂O', [['org:bromine', 1, 1], ['aq:OH-', 2, 1]], [['aq:Br-', 1], ['aq:BrO-', 1], ['aq:H2O', 1]], 1, 298.15, 20, { kmax: 10 }),
  R('cl2_br', 'Chlorine displacing bromide', 'Cl₂ + 2Br⁻ → 2Cl⁻ + Br₂', [['g:Cl2', 1, 1], ['aq:Br-', 2, 1]], [['aq:Cl-', 2], ['org:bromine', 1]], 20, 298.15, 20, { kmax: 50, explain: 'A more reactive halogen displaces a less reactive one from its salt.' }),
  R('cl2_i', 'Chlorine displacing iodide', 'Cl₂ + 2I⁻ → 2Cl⁻ + I₂', [['g:Cl2', 1, 1], ['aq:I-', 2, 1]], [['aq:Cl-', 2], ['mol:I2', 1]], 50, 298.15, 20, { kmax: 100 }),
  R('br2_i', 'Bromine displacing iodide', 'Br₂ + 2I⁻ → 2Br⁻ + I₂', [['org:bromine', 1, 1], ['aq:I-', 2, 1]], [['aq:Br-', 2], ['mol:I2', 1]], 20, 298.15, 20, { kmax: 50 }),
  R('cu_i', 'Copper(II) and iodide', '2Cu²⁺ + 4I⁻ → 2CuI + I₂', [['aq:Cu2+', 2, 1], ['aq:I-', 4, 2]], [['s:cui', 2], ['mol:I2', 1]], 1, 298.15, 30, { kmax: 10, explain: 'Iodide reduces copper(II) to copper(I) iodide, a white solid hidden by the brown iodine.' }),
  R('nacl_h2so4', 'Salt and concentrated sulfuric acid', 'NaCl + H₂SO₄ → Na⁺ + HSO₄⁻ + HCl', [['s:nacl', 1], ['mol:h2so4', 1, 1]], [['aq:Na+', 1], ['aq:HSO4-', 1], ['g:hcl', 1]], 0.01, 298.15, 40, { kmax: 0.1, explain: 'A less volatile acid drives out a more volatile one: hydrogen chloride gas fumes out.' }),
  R('ag_hno3_conc', 'Silver in concentrated nitric acid', 'Ag + 2H⁺ + NO₃⁻ → Ag⁺ + NO₂ + H₂O', [['s:Ag', 1], ['aq:H+', 2, 1], ['aq:NO3-', 1, 1]], [['aq:Ag+', 1], ['g:NO2', 1], ['aq:H2O', 1]], 1e-3, 298.15, 50, { maxPH: 0.5 }),
  R('ag_hno3_dil', 'Silver in dilute nitric acid', '3Ag + 4H⁺ + NO₃⁻ → 3Ag⁺ + NO + 2H₂O', [['s:Ag', 3], ['aq:H+', 4, 1], ['aq:NO3-', 1, 1]], [['aq:Ag+', 3], ['g:NO', 1], ['aq:H2O', 2]], 1e-4, 298.15, 55, { minPH: 0.5, maxPH: 4 }),
  R('pb_hno3', 'Lead in nitric acid', 'Pb + 4H⁺ + 2NO₃⁻ → Pb²⁺ + 2NO₂ + 2H₂O', [['s:Pb', 1], ['aq:H+', 4, 1], ['aq:NO3-', 2, 1]], [['aq:Pb2+', 1], ['g:NO2', 2], ['aq:H2O', 2]], 1e-3, 298.15, 50, { maxPH: 0.5 }),
  R('cu_h2so4', 'Copper in hot concentrated sulfuric acid', 'Cu + 2H₂SO₄ → Cu²⁺ + SO₄²⁻ + SO₂ + 2H₂O', [['s:Cu', 1], ['mol:h2so4', 2, 1]], [['aq:Cu2+', 1], ['aq:SO4^2-', 1], ['g:SO2', 1], ['aq:H2O', 2]], 1e-4, 400, 80),
  R('au_aquaregia', 'Gold in aqua regia', 'Au + NO₃⁻ + 4H⁺ + 4Cl⁻ → [AuCl₄]⁻ + NO + 2H₂O', [['s:Au', 1], ['aq:NO3-', 1, 1], ['aq:H+', 4, 1], ['aq:Cl-', 4, 2]], [['aq:AuCl4-', 1], ['g:NO', 1], ['aq:H2O', 2]], 1e-5, 298.15, 60, { maxPH: 0.5, explain: 'Nitric acid oxidises the gold and the chloride ions tie up the gold ions: together they dissolve what neither can alone.' }),
  // ── unstable and pyrophoric ──
  R('kclo3_dec', 'Potassium chlorate decomposing', '2KClO₃ → 2KCl + 3O₂', [['s:kclo3', 2]], [['s:kcl', 2], ['g:O2', 3]], 0.01, 650, 200, { kind: 'decomposition', dry: true }),
  R('kclo3_mno2', 'Chlorate decomposing over manganese dioxide', '2KClO₃ → 2KCl + 3O₂ (MnO₂)', [['s:kclo3', 2]], [['s:kcl', 2], ['g:O2', 3]], 0.02, 480, 110, { kind: 'decomposition', dry: true, catalysts: [{ ref: 's:mno2', nu: 0 }], explain: 'Manganese dioxide lowers the temperature at which the chlorate gives up its oxygen.' }),
  R('dichromate', 'Ammonium dichromate volcano', '(NH₄)₂Cr₂O₇ → Cr₂O₃ + N₂ + 4H₂O', [['s:nh42cr2o7', 1]], [['s:cr2o3', 1], ['g:N2', 1], ['g:water', 4]], 0.02, 450, 120, { kind: 'decomposition', dry: true, kmax: 0.5, heatFraction: 0.6, flame: '#ff9a30', explain: 'Once started it burns by itself, throwing up a heap of green chromium(III) oxide like a volcano.' }),
  R('nh4cl_dec', 'Ammonium chloride decomposing', 'NH₄Cl → NH₃ + HCl', [['s:nh4cl', 1]], [['g:NH3', 1], ['g:hcl', 1]], 0.01, 613, 160, { kind: 'decomposition', dry: true }),
];

// Mercury, platinum-group metals and bismuth: oxygen, the oxidising acids and displacement.
CLASSIC_RULES.push(
  R('hg_o2', 'Mercury heated in air', '2Hg + O₂ → 2HgO', [['org:Hg', 2], ['g:O2', 1, 1]], [['s:hgo', 2]], 2e-3, 620, 80, { kmax: 0.01, explain: 'Lavoisier heated mercury in air for days and got red mercury(II) oxide.' }),
  R('hgo_dec', 'Mercury(II) oxide heated', '2HgO → 2Hg + O₂', [['s:hgo', 2, 1]], [['org:Hg', 2], ['g:O2', 1]], 0.01, 800, 150, { kind: 'decomposition', dry: true, kmax: 0.2, explain: 'Priestley made oxygen this way in 1774: strong heating splits the oxide back into mercury and oxygen.' }),
  R('hg_hno3', 'Mercury in concentrated nitric acid', 'Hg + 4H⁺ + 2NO₃⁻ → Hg²⁺ + 2NO₂ + 2H₂O', [['org:Hg', 1], ['aq:H+', 4, 1], ['aq:NO3-', 2, 1]], [['aq:Hg2+', 1], ['g:NO2', 2], ['aq:H2O', 2]], 2e-3, 298.15, 50, { maxPH: 0.5, explain: 'Hydrochloric and dilute sulfuric acids leave mercury alone, but nitric acid oxidises it.' }),
  R('hgo_acid', 'Mercury(II) oxide in acid', 'HgO + 2H⁺ → Hg²⁺ + H₂O', [['s:hgo', 1], ['aq:H+', 2, 1]], [['aq:Hg2+', 1], ['aq:H2O', 1]], 0.01, 298.15, 40),
  R('hg_ag', 'Mercury displacing silver', 'Hg + 2Ag⁺ → Hg²⁺ + 2Ag', [['org:Hg', 1], ['aq:Ag+', 2, 1]], [['aq:Hg2+', 1], ['s:Ag', 2]], 0.02, 298.15, 30, { kmax: 1, explain: 'Silver ions are reduced to silver metal by liquid mercury, which forms an amalgam with it as it grows.' }),
  R('bi_hno3', 'Bismuth in nitric acid', 'Bi + 6H⁺ + 3NO₃⁻ → Bi³⁺ + 3NO₂ + 3H₂O', [['s:Bi', 1], ['aq:H+', 6, 1], ['aq:NO3-', 3, 1]], [['aq:Bi3+', 1], ['g:NO2', 3], ['aq:H2O', 3]], 1e-3, 298.15, 50, { maxPH: 0.5 }),
  R('plat_aquaregia', 'Platinum in aqua regia', 'Pt + 4NO₃⁻ + 8H⁺ + 6Cl⁻ → [PtCl₆]²⁻ + 4NO₂ + 4H₂O', [['s:Pt', 1], ['aq:NO3-', 4, 1], ['aq:H+', 8, 1], ['aq:Cl-', 6, 2]], [['aq:PtCl6 2-', 1], ['g:NO2', 4], ['aq:H2O', 4]], 1e-5, 298.15, 65, { maxPH: 0.5, explain: 'Like gold, platinum dissolves only in aqua regia, as the orange hexachloroplatinate ion.' }),
  R('pd_aquaregia', 'Palladium in aqua regia', 'Pd + 2NO₃⁻ + 4H⁺ + 4Cl⁻ → [PdCl₄]²⁻ + 2NO₂ + 2H₂O', [['s:Pd', 1], ['aq:NO3-', 2, 1], ['aq:H+', 4, 1], ['aq:Cl-', 4, 2]], [['aq:PdCl4 2-', 1], ['g:NO2', 2], ['aq:H2O', 2]], 1e-5, 298.15, 60, { maxPH: 0.5, explain: 'Palladium is less noble than platinum and dissolves in aqua regia more readily.' }),
  // ── lithium in liquid ammonia (condensed below −33 °C, or under pressure) ──
  R('li_nh3_dissolve', 'Lithium dissolving in liquid ammonia', 'Li + 4NH₃(l) → Li⁺ + e⁻(NH₃) (blue)', [['s:Li', 1], ['org:NH3', 4, 1]], [['org:li_nh3', 1]], 0.5, 240, 10, {
    kmax: 1, kind: 'catalytic', explain: 'Alkali metals dissolve in liquid ammonia without reacting with it: each atom gives up its outer electron, which sits free in a cage of ammonia molecules. These solvated electrons turn the liquid an intense blue, and at high concentration a shiny bronze, like a liquid metal.',
  }),
  R('li_nh3_dry', 'Lithium–ammonia solution losing its ammonia', 'Li(NH₃)₄ → Li + 4NH₃(g)', [['org:li_nh3', 1, 1]], [['s:Li', 1], ['g:NH3', 4]], 2e-3, 240, 120, {
    kind: 'decomposition', explain: 'When the ammonia boils off, the electrons go back to the lithium and the metal is left behind.',
  }),
  R('li_nh3_amide', 'Lithium–ammonia solution decomposing to lithium amide', 'Li(NH₃)₄ → LiNH₂ + 3NH₃ + ½H₂', [['org:li_nh3', 1, 1]], [['s:linh2', 1], ['org:NH3', 3], ['g:H2', 0.5]], 2e-5, 240, 40, {
    kind: 'decomposition', explain: 'The blue solution is only metastable: slowly, the solvated electrons reduce the ammonia itself, giving lithium amide and hydrogen, and the blue fades.',
  }),
  R('li_nh3_amide_fe', 'Lithium–ammonia solution decomposing over iron', 'Li(NH₃)₄ → LiNH₂ + 3NH₃ + ½H₂ (Fe)', [['org:li_nh3', 1, 1]], [['s:linh2', 1], ['org:NH3', 3], ['g:H2', 0.5]], 5e-3, 240, 40, {
    kind: 'decomposition', catalysts: [{ ref: 's:Fe', nu: 0 }], explain: 'Iron (even a speck of rust) catalyses the breakdown to the amide: the blue disappears in minutes and hydrogen bubbles off. This is how sodium and lithium amide are made.',
  }),
  R('li_nh3_i2', 'Lithium–ammonia solution and iodine', '2Li(NH₃)₄ + I₂ → 2LiI + 8NH₃', [['org:li_nh3', 2, 1], ['s:I2', 1]], [['s:lii', 2], ['org:NH3', 8]], 0.5, 240, 10, {
    kmax: 2, explain: 'The solvated electrons reduce iodine to iodide at once: the blue colour is discharged and lithium iodide is left.',
  }),
  R('li_nh3_water', 'Lithium–ammonia solution and water', '2Li(NH₃)₄ + 2H₂O → 2Li⁺ + 2OH⁻ + H₂ + 8NH₃', [['org:li_nh3', 2, 1], ['aq:H2O', 2]], [['aq:Li+', 2], ['aq:OH-', 2], ['g:H2', 1], ['aq:NH3(aq)', 8]], 0.5, 240, 10, {
    kmax: 2, explain: 'Water destroys the solvated electrons, giving hydrogen and lithium hydroxide: the blue vanishes and the ammonia dissolves in the water.',
  }),
  R('linh2_water', 'Lithium amide and water', 'LiNH₂ + H₂O → Li⁺ + OH⁻ + NH₃', [['s:linh2', 1], ['aq:H2O', 1]], [['aq:Li+', 1], ['aq:OH-', 1], ['aq:NH3(aq)', 1]], 0.05, 298.15, 20, { kmax: 1 }),
  // ── iodine and ammonia: nitrogen triiodide ──
  R('ni3_form', 'Iodine and concentrated ammonia', '3I₂ + 5NH₃ → NI₃·NH₃ + 3NH₄⁺ + 3I⁻', [['s:I2', 3], ['aq:NH3(aq)', 5, 1]], [['s:ni3', 1], ['aq:NH4+', 3], ['aq:I-', 3]], 0.02, 298.15, 30, {
    kmax: 0.5, explain: 'Iodine crystals left in concentrated ammonia turn into a black solid, the ammonia adduct of nitrogen triiodide. Wet, it is harmless; dried, it is so unstable that a touch sets it off. Dilute ammonia mostly just dissolves the iodine as iodide instead.',
  }),
);
// Mercury(II) ions are reduced to liquid mercury by any more reactive metal.
for (const [m, ion, n] of [['Zn', 'Zn2+', 2], ['Cu', 'Cu2+', 2], ['Fe', 'Fe2+', 2], ['Mg', 'Mg2+', 2], ['Sn', 'Sn2+', 2], ['Pb', 'Pb2+', 2], ['Al', 'Al3+', 3]] as [string, string, number][]) {
  const a = n === 3 ? 2 : 1;
  const h = n === 3 ? 3 : 1;
  CLASSIC_RULES.push(R(`hgdisp_${m}`, `${m} displacing mercury`, `${a > 1 ? a : ''}${m} + ${h > 1 ? h : ''}Hg²⁺ → ${a > 1 ? a : ''}${ion.replace(/(\d)\+/, '$1⁺')} + ${h > 1 ? h : ''}Hg`,
    [[`s:${m}`, a], ['aq:Hg2+', h, 1]], [[`aq:${ion}`, a], ['org:Hg', h]], m === 'Cu' ? 0.02 : 0.1, 298.15, 30, { kmax: 2, explain: 'A more reactive metal reduces mercury ions to liquid mercury, which then amalgamates with it.' }));
}

