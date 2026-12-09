import type { ChemModule } from './x_types';
import type { Dissolution, Substance } from './types';

// Insoluble salts and hydroxides that were missing: lead(II) sulfate, hydroxide, carbonate and phosphate, silver
// thiocyanate, carbonate and phosphate, calcium oxalate and fluoride, the first-row carbonates and hydroxides of iron,
// manganese, cobalt, nickel and zinc, struvite, and the barium, strontium and aluminium salts. Every one is a hidden
// product that precipitates from its Ksp (25 °C) against ions that already exist. Copper(I) thiocyanate is left out
// because there is no copper(I) ion in the aqueous table.

const salt = (products: [string, number][], K: number): Dissolution => ({ from: 's', products, K });

const precip = (
  id: string, name: string, formula: string, mm: number, density: number, cp: number, dHf: number, color: string,
  dissolve: Dissolution, hazards: Substance['hazards'], classes: Substance['classes'], notes?: string,
): Substance => ({
  id, name, formula, state: 's', mm, density, cp, dHf, color, form: 'powder', dissolve, classes, hazards, tier: 'B', hidden: true,
  ...(notes ? { notes } : {}),
});

export const X_PRECIP_SUBSTANCES: Substance[] = [
  // ── lead ──────────────────────────────────────────────────────────────────
  precip('pbso4', 'Lead(II) sulfate', 'PbSO₄', 303.26, 6.2, 131.8, -919.9, '#f7f7f2',
    salt([['Pb2+', 1], ['SO4^2-', 1]], 1.6e-8), ['toxic'], ['salt', 'sulfate', 'product'],
    'White. Forms when dilute sulfuric acid meets a lead(II) salt, so lead is taken out of solution as sulfate.'),
  precip('pboh2', 'Lead(II) hydroxide', 'Pb(OH)₂', 241.21, 7.6, 105, -515.0, '#f2f2ee',
    salt([['Pb2+', 1], ['OH-', 2]], 1.4e-20), ['toxic'], ['hydroxide', 'product'],
    'White. Precipitated when sodium hydroxide meets a lead(II) salt.'),
  precip('pbco3', 'Lead(II) carbonate', 'PbCO₃', 267.21, 6.6, 116, -699.1, '#fbfbfb',
    salt([['Pb2+', 1], ['CO3^2-', 1]], 7.4e-14), ['toxic'], ['salt', 'carbonate', 'product'],
    'White, the mineral cerussite. Made from lead(II) nitrate and sodium carbonate.'),
  precip('pb3po42', 'Lead(II) phosphate', 'Pb₃(PO₄)₂', 811.54, 6.9, 400, -2595, '#f2f2ee',
    salt([['Pb2+', 3], ['PO4^3-', 2]], 8e-43), ['toxic'], ['salt', 'phosphate', 'product'],
    'White. Heat of formation estimated.'),

  // ── silver ────────────────────────────────────────────────────────────────
  precip('agscn', 'Silver thiocyanate', 'AgSCN', 165.95, 3.7, 84.5, 87.9, '#f4f4ee',
    salt([['Ag+', 1], ['SCN-', 1]], 1.0e-12), [], ['salt', 'product'],
    'White curd. Used in the Volhard titration of silver with thiocyanate.'),
  precip('ag2co3', 'Silver carbonate', 'Ag₂CO₃', 275.75, 6.1, 165, -505.8, '#f0e6a0',
    salt([['Ag+', 2], ['CO3^2-', 1]], 8.5e-12), [], ['salt', 'carbonate', 'product'],
    'Pale yellow. Gives off CO₂ when heated and leaves a dark silver residue.'),
  precip('ag3po4', 'Silver phosphate', 'Ag₃PO₄', 418.58, 6.0, 225, -992, '#e8c23a',
    salt([['Ag+', 3], ['PO4^3-', 1]], 8.9e-17), [], ['salt', 'phosphate', 'product'],
    'Bright yellow. Heat of formation estimated.'),

  // ── alkaline earths ───────────────────────────────────────────────────────
  precip('cac2o4', 'Calcium oxalate', 'CaC₂O₄', 128.10, 2.2, 108, -1366.1, '#fbfbf8',
    salt([['Ca2+', 1], ['C2O4^2-', 1]], 2.3e-9), ['harmful'], ['salt', 'product'],
    'White. The kidney-stone mineral; it precipitates from calcium salts and oxalate or oxalic acid.'),
  precip('caf2', 'Calcium fluoride', 'CaF₂', 78.07, 3.18, 67.0, -1219.6, '#ffffff',
    salt([['Ca2+', 1], ['F-', 2]], 3.9e-11), ['toxic'], ['salt', 'halide', 'product'],
    'Fluorite. Insoluble, so calcium salts precipitate fluoride from solution.'),
  precip('bac2o4','Barium oxalate', 'BaC₂O₄', 225.35, 2.3, 150, -1279, '#ffffff',
    salt([['Ba2+', 1], ['C2O4^2-', 1]], 1.6e-7), ['toxic'], ['salt', 'product'], 'White. Heat of formation estimated.'),
  precip('ba3po42', 'Barium phosphate', 'Ba₃(PO₄)₂', 601.92, 4.6, 300, -4120, '#ffffff',
    salt([['Ba2+', 3], ['PO4^3-', 2]], 6e-39), ['toxic'], ['salt', 'phosphate', 'product'], 'White. Heat of formation estimated.'),
  precip('srso4', 'Strontium sulfate', 'SrSO₄', 183.68, 3.96, 100, -1453.1, '#ffffff',
    salt([['Sr2+', 1], ['SO4^2-', 1]], 3.4e-7), [], ['salt', 'sulfate', 'product'], 'White, the mineral celestine.'),
  precip('cahpo4', 'Calcium hydrogen phosphate', 'CaHPO₄', 136.06, 2.3, 100, -1798.7, '#ffffff',
    salt([['Ca2+', 1], ['HPO4^2-', 1]], 2.7e-7), [], ['salt', 'phosphate', 'product'],
    'White, dicalcium phosphate. Heat of formation estimated.'),

  // ── first-row transition metals ──────────────────────────────────────────
  precip('feco3', 'Iron(II) carbonate', 'FeCO₃', 115.85, 3.8, 82, -759.4, '#c8c4b8',
    salt([['Fe2+', 1], ['CO3^2-', 1]], 3.1e-11), [], ['salt', 'carbonate', 'product'],
    'Grey-white (siderite). Goes brown on standing, as the iron(II) is oxidised.'),
  precip('znco3', 'Zinc carbonate', 'ZnCO₃', 125.39, 4.4, 80, -812.8, '#fbfbf8',
    salt([['Zn2+', 1], ['CO3^2-', 1]], 1.5e-10), [], ['salt', 'carbonate', 'product'], 'White (smithsonite).'),
  precip('mnco3', 'Manganese(II) carbonate', 'MnCO₃', 114.95, 3.6, 91, -894.1, '#f2d6dc',
    salt([['Mn2+', 1], ['CO3^2-', 1]], 2.2e-11), ['harmful'], ['salt', 'carbonate', 'product'], 'Pale pink (rhodochrosite).'),
  precip('mnoh2', 'Manganese(II) hydroxide', 'Mn(OH)₂', 88.95, 3.3, 95, -695.5, '#eeeee8',
    salt([['Mn2+', 1], ['OH-', 2]], 1.9e-13), ['harmful'], ['hydroxide', 'product'],
    'White, but it turns brown as it is oxidised by air.'),
  precip('coco3', 'Cobalt(II) carbonate', 'CoCO₃', 118.94, 4.1, 80, -719.2, '#e9a6b6',
    salt([['Co2+', 1], ['CO3^2-', 1]], 1.4e-13), ['harmful'], ['salt', 'carbonate', 'product'], 'Pink.'),
  precip('nico3', 'Nickel(II) carbonate', 'NiCO₃', 118.70, 4.4, 80, -727.0, '#c4e3b8',
    salt([['Ni2+', 1], ['CO3^2-', 1]], 1.4e-7), ['harmful'], ['salt', 'carbonate', 'product'], 'Pale green.'),
  precip('zn3po42', 'Zinc phosphate', 'Zn₃(PO₄)₂', 386.1, 3.9, 300, -2892, '#fbfbf8',
    salt([['Zn2+', 3], ['PO4^3-', 2]], 9e-33), [], ['salt', 'phosphate', 'product'], 'White. Heat of formation estimated.'),
  precip('fepo4', 'Iron(III) phosphate', 'FePO₄', 150.82, 3.4, 95, -1285, '#e9d9b8',
    salt([['Fe3+', 1], ['PO4^3-', 1]], 1.3e-22), [], ['salt', 'phosphate', 'product'],
    'Pale buff. Heat of formation estimated.'),

  // ── aluminium, magnesium ─────────────────────────────────────────────────
  precip('alpo4', 'Aluminium phosphate', 'AlPO₄', 121.95, 2.56, 88, -1733.8, '#ffffff',
    salt([['Al3+', 1], ['PO4^3-', 1]], 9.8e-21), [], ['salt', 'phosphate', 'product'], 'White.'),
  precip('mgnh4po4', 'Magnesium ammonium phosphate (struvite)', 'MgNH₄PO₄', 137.31, 1.7, 150, -1870, '#ffffff',
    salt([['Mg2+', 1], ['NH4+', 1], ['PO4^3-', 1]], 2.5e-13), [], ['salt', 'phosphate', 'product'],
    'White crystals of struvite, the mineral in urinary stones. It forms when magnesium, ammonium and phosphate meet in basic solution.'),
];

export const X_PRECIP: ChemModule = {
  substances: X_PRECIP_SUBSTANCES,
  species: [],
  systems: [],
  complexes: [],
  rules: () => [],
};
