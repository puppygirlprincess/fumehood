import type { Dissolution, Hazard, Substance } from './types';
import { elementSubstances } from './elements';
import { halideSubstances } from './halogens';
import { oxideSubstances } from './elementchem';
import { anhydrousSubstances } from './hydrates';
import { CLASSIC_SUBSTANCES } from './classics';
import { HX_GASES, periodicDissolution, periodicSubstances } from './periodic';
import { organicSubstances } from './organic';
import { ACETYLENE_SUBSTANCES } from './acetylene';
import { alloySubstances } from './alloys';
import { PHOSPHORUS_FIXES, PHOSPHORUS_SUBSTANCES } from './phosphorus';
import { X_MODULES } from './x_index';

// Pure substances. Thermochemistry from NBS/NIST tables (dHf in kJ/mol, standard state at 298 K).
// Tier A entries were checked carefully; tier B entries use the same sources but fewer properties.
// Solubility tables are grams of anhydrous substance per 100 g of water.

const salt = (
  products: [string, number][],
  opts: Partial<Dissolution> = {},
): Dissolution => ({ from: 's', products, ...opts });

const S = (s: Substance) => s;

const solvent = (
  id: string,
  name: string,
  formula: string,
  mm: number,
  density: number,
  cp: number,
  dHf: number,
  dHfGas: number,
  mp: number,
  bp: number,
  antoine: [number, number, number] | null,
  opts: Partial<Substance>,
): Substance => ({
  id,
  name,
  formula,
  state: 'l',
  mm,
  density,
  cp,
  dHf,
  dHfGas,
  mp,
  bp,
  antoine: antoine ? { A: antoine[0], B: antoine[1], C: antoine[2] } : undefined,
  classes: ['solvent', 'organic'],
  hazards: [],
  tier: 'A',
  ...opts,
});

const gas = (
  id: string,
  name: string,
  formula: string,
  mm: number,
  cp: number,
  dHf: number,
  hazards: Hazard[],
  opts: Partial<Substance> = {},
): Substance => ({
  id,
  name,
  formula,
  state: 'g',
  mm,
  cp,
  dHf,
  dHfGas: dHf,
  classes: ['gas'],
  hazards,
  tier: 'A',
  ...opts,
});

const metal = (
  id: string,
  name: string,
  mm: number,
  density: number,
  cp: number,
  mp: number,
  color: string,
  form: Substance['form'],
  hazards: Hazard[] = [],
  opts: Partial<Substance> = {},
): Substance => ({
  id,
  name,
  formula: id,
  state: 's',
  mm,
  density,
  cp,
  dHf: 0,
  mp,
  color,
  form,
  classes: ['metal'],
  hazards,
  tier: 'A',
  atoms: { [id]: 1 },
  ...opts,
});

export const SUBSTANCES: Substance[] = [
  // ───────────── Water and solvents ─────────────
  S({
    id: 'water', name: 'Water', formula: 'H₂O', state: 'l', mm: 18.015, density: 0.997, cp: 75.3,
    dHf: -285.83, dHfGas: -241.83, mp: 273.15, bp: 373.15, dHfus: 6.01, miscible: true,
    classes: ['solvent'], hazards: [], tier: 'A', atoms: { H: 2, O: 1 }, color: '#dbeefa',
  }),
  S({
    id: 'ice', name: 'Ice', formula: 'H₂O(s)', state: 's', mm: 18.015, density: 0.917, cp: 37.8,
    dHf: -291.84, mp: 273.15, classes: ['solvent'], hazards: [], tier: 'A', color: '#eef8ff', form: 'lump',
  }),
  solvent('ethanol', 'Ethanol', 'C₂H₅OH', 46.07, 0.789, 112.3, -277.6, -234.8, 159, 351.4, [8.20417, 1642.89, 230.3], {
    miscible: true, vanLaar: [1.6798, 0.9227], flammable: { lfl: 0.033, ufl: 0.19, ait: 636 },
    atoms: { C: 2, H: 6, O: 1 }, hazards: ['flammable'],
  }),
  solvent('methanol', 'Methanol', 'CH₃OH', 32.04, 0.792, 81.1, -239.2, -201.0, 175.6, 337.8, [8.08097, 1582.271, 239.726], {
    miscible: true, vanLaar: [0.58, 0.46], flammable: { lfl: 0.06, ufl: 0.36, ait: 737 },
    atoms: { C: 1, H: 4, O: 1 }, hazards: ['flammable', 'toxic'],
  }),
  solvent('isopropanol', 'Isopropanol', 'C₃H₇OH', 60.1, 0.786, 156.5, -318.1, -272.6, 184, 355.5, [8.87829, 2010.33, 252.636], {
    miscible: true, vanLaar: [2.4702, 1.0938], flammable: { lfl: 0.02, ufl: 0.127, ait: 672 },
    atoms: { C: 3, H: 8, O: 1 }, hazards: ['flammable', 'irritant'],
  }),
  solvent('acetone', 'Acetone', 'C₃H₆O', 58.08, 0.784, 125.5, -248.4, -217.1, 178.5, 329.2, [7.11714, 1210.595, 229.664], {
    miscible: true, vanLaar: [2.1041, 1.5555], flammable: { lfl: 0.025, ufl: 0.128, ait: 738 },
    atoms: { C: 3, H: 6, O: 1 }, hazards: ['flammable', 'irritant'],
  }),
  solvent('acetonitrile', 'Acetonitrile', 'CH₃CN', 41.05, 0.786, 91.4, 31.4, 74.0, 229.3, 354.8, [7.33986, 1482.29, 250.523], {
    miscible: true, vanLaar: [1.9, 1.2], flammable: { lfl: 0.03, ufl: 0.16, ait: 797 },
    atoms: { C: 2, H: 3, N: 1 }, hazards: ['flammable', 'toxic'], tier: 'B',
  }),
  solvent('glycerol', 'Glycerol', 'C₃H₅(OH)₃', 92.09, 1.261, 221.9, -669.6, -577.9, 291, 563, null, {
    miscible: true, vanLaar: [-0.2, -0.3], atoms: { C: 3, H: 8, O: 3 }, tier: 'B',
  }),
  solvent('hexane', 'Hexane', 'C₆H₁₄', 86.18, 0.655, 195.6, -198.7, -166.9, 178, 341.9, [6.87601, 1171.17, 224.41], {
    miscible: false, flammable: { lfl: 0.011, ufl: 0.075, ait: 498 }, atoms: { C: 6, H: 14 }, hazards: ['flammable', 'health'],
  }),
  solvent('heptane', 'Heptane', 'C₇H₁₆', 100.2, 0.684, 224.7, -224.2, -187.6, 182.6, 371.6, [6.89385, 1264.37, 216.636], {
    miscible: false, flammable: { lfl: 0.0105, ufl: 0.067, ait: 496 }, atoms: { C: 7, H: 16 }, hazards: ['flammable'],
  }),
  solvent('cyclohexane', 'Cyclohexane', 'C₆H₁₂', 84.16, 0.779, 156.0, -156.4, -123.4, 279.6, 353.9, [6.8413, 1201.53, 222.65], {
    miscible: false, flammable: { lfl: 0.013, ufl: 0.08, ait: 518 }, atoms: { C: 6, H: 12 }, hazards: ['flammable'], dHfus: 2.68,
  }),
  solvent('toluene', 'Toluene', 'C₆H₅CH₃', 92.14, 0.867, 157.3, 12.4, 50.1, 178, 383.8, [6.95464, 1344.8, 219.482], {
    miscible: false, flammable: { lfl: 0.011, ufl: 0.071, ait: 753 }, atoms: { C: 7, H: 8 }, hazards: ['flammable', 'health'],
  }),
  solvent('ether', 'Diethyl ether', '(C₂H₅)₂O', 74.12, 0.713, 172.5, -279.5, -252.1, 157, 307.6, [6.92032, 1064.07, 228.8], {
    miscible: false, flammable: { lfl: 0.019, ufl: 0.36, ait: 433 }, atoms: { C: 4, H: 10, O: 1 }, hazards: ['flammable', 'harmful'],
    notes: 'Vapour is 2.6× denser than air and creeps along surfaces. Autoignites at only 160 °C.',
  }),
  solvent('ethyl_acetate', 'Ethyl acetate', 'CH₃COOC₂H₅', 88.11, 0.902, 170.7, -479.3, -443.6, 189.6, 350.2, [7.10179, 1244.95, 217.881], {
    miscible: false, flammable: { lfl: 0.02, ufl: 0.115, ait: 699 }, atoms: { C: 4, H: 8, O: 2 }, hazards: ['flammable', 'irritant'],
  }),
  solvent('dcm', 'Dichloromethane', 'CH₂Cl₂', 84.93, 1.326, 102.3, -124.2, -95.4, 176, 312.8, [7.0803, 1138.91, 231.45], {
    miscible: false, atoms: { C: 1, H: 2, Cl: 2 }, hazards: ['health', 'harmful'], notes: 'Denser than water: forms the bottom layer.',
  }),
  solvent('chloroform', 'Chloroform', 'CHCl₃', 119.38, 1.489, 114.2, -134.1, -103.2, 209.6, 334.3, [6.95465, 1170.966, 226.232], {
    miscible: false, atoms: { C: 1, H: 1, Cl: 3 }, hazards: ['toxic', 'health'],
  }),
  S({
    id: 'veg_oil', name: 'Vegetable oil', formula: '(C₁₇H₃₃COO)₃C₃H₅', state: 'l', mm: 885.4, density: 0.91, cp: 1770,
    dHf: -2190, dHfGas: -1900, bp: 650, mp: 268, miscible: false, color: '#f3d36b', atoms: { C: 57, H: 104, O: 6 },
    flammable: { lfl: 0.006, ufl: 0.07, ait: 680 }, classes: ['organic'], hazards: ['flammable'], tier: 'B',
    notes: 'Triolein as a stand-in for a typical cooking oil. Smokes and ignites when strongly overheated.',
  }),
  S({
    id: 'ln2', name: 'Liquid nitrogen', formula: 'N₂(l)', state: 'l', mm: 28.01, density: 0.807, cp: 57.0, dHf: -5.57, dHfGas: 0,
    mp: 63.2, bp: 77.4, antoine: { A: 6.49457, B: 255.68, C: 266.55 }, miscible: false, color: '#f4fbff',
    classes: ['gas'], hazards: ['cryogenic'], tier: 'A', notes: 'Boils at −196 °C. Freezes most things it touches.',
  }),
  S({
    id: 'bromine', name: 'Bromine', formula: 'Br₂', state: 'l', mm: 159.81, density: 3.1, cp: 75.7, dHf: 0, dHfGas: 30.91,
    mp: 266, bp: 332, antoine: { A: 6.83298, B: 1133.0, C: 228.0 }, miscible: false, color: '#8a2a0e',
    classes: ['nonmetal', 'oxidizer'], hazards: ['toxic', 'corrosive', 'oxidizer'], tier: 'B',
  }),

  // ───────────── Acids ─────────────
  S({
    id: 'h2so4', name: 'Sulfuric acid', formula: 'H₂SO₄', state: 'l', mm: 98.08, density: 1.83, cp: 138.9, dHf: -814.0,
    mp: 283.5, bp: 610, miscible: true, dissolve: { from: 'mol', products: [['H+', 1], ['HSO4-', 1]], molal: 18 },
    classes: ['acid'], hazards: ['corrosive'], tier: 'A',
    notes: 'Mixing with water releases a lot of heat. Always add acid to water, never water to acid.',
  }),
  S({
    id: 'hno3', name: 'Nitric acid', formula: 'HNO₃', state: 'l', mm: 63.01, density: 1.51, cp: 109.9, dHf: -174.1, dHfGas: -133.9,
    mp: 231, bp: 356, miscible: true, dissolve: { from: 'mol', products: [['H+', 1], ['NO3-', 1]], molal: 40 },
    classes: ['acid', 'oxidizer'], hazards: ['corrosive', 'oxidizer'], tier: 'A',
  }),
  gas('hcl', 'Hydrogen chloride', 'HCl', 36.46, 29.1, -92.31, ['corrosive', 'toxic'], {
    atoms: { H: 1, Cl: 1 },
    dissolve: { from: 'g', products: [['H+', 1], ['Cl-', 1]], K: 2.8e6 },
    classes: ['acid', 'gas'], notes: 'Extremely soluble in water, forming hydrochloric acid. Concentrated acid fumes.',
  }),
  S({
    id: 'acetic', name: 'Acetic acid (glacial)', formula: 'CH₃COOH', state: 'l', mm: 60.05, density: 1.049, cp: 123.1,
    dHf: -484.3, dHfGas: -432.8, mp: 289.8, bp: 391.1, dHfus: 11.7, antoine: { A: 7.80307, B: 1651.2, C: 225 }, miscible: true,
    dissolve: { from: 'mol', products: [['CH3COOH', 1]], molal: 500 }, flammable: { lfl: 0.04, ufl: 0.16, ait: 700 },
    atoms: { C: 2, H: 4, O: 2 }, classes: ['acid', 'organic'], hazards: ['corrosive', 'flammable'], tier: 'A',
    notes: 'Freezes at 16.6 °C, hence "glacial".',
  }),
  S({
    id: 'h3po4', name: 'Phosphoric acid', formula: 'H₃PO₄', state: 'l', mm: 98.0, density: 1.88, cp: 145, dHf: -1271.7,
    mp: 315, bp: 680, miscible: true, dissolve: { from: 'mol', products: [['H3PO4', 1]], molal: 200 },
    classes: ['acid', 'phosphate'], hazards: ['corrosive'], tier: 'A',
  }),
  S({
    id: 'oxalic', name: 'Oxalic acid dihydrate', formula: 'H₂C₂O₄·2H₂O', state: 's', mm: 126.07, density: 1.65, cp: 160,
    dHf: -1422.6, mp: 375, dissolve: salt([['H2C2O4', 1]], { water: 2, solTable: [[0, 3.5], [20, 9.5], [50, 31], [80, 84]] }),
    color: '#ffffff', form: 'crystals', classes: ['acid', 'organic', 'reducer'], hazards: ['toxic', 'corrosive'], tier: 'B',
  }),
  S({
    id: 'boric', name: 'Boric acid', formula: 'H₃BO₃', state: 's', mm: 61.83, density: 1.435, cp: 86.1, dHf: -1094.3, mp: 444,
    dissolve: salt([['B(OH)3', 1]], { solTable: [[0, 2.5], [20, 4.7], [50, 10.3], [100, 27.5]] }),
    color: '#ffffff', form: 'crystals', classes: ['acid'], hazards: ['health'], tier: 'B',
  }),
  S({
    id: 'benzoic', name: 'Benzoic acid', formula: 'C₆H₅COOH', state: 's', mm: 122.12, density: 1.27, cp: 146.8, dHf: -385.2,
    dHfGas: -294.0, mp: 395.5, bp: 522, dHfus: 18.0,
    dissolve: salt([['C6H5COOH', 1]], { solTable: [[0, 0.17], [25, 0.34], [50, 0.95], [75, 2.2], [95, 6.8]], supersat: 1.3 }),
    flammable: { lfl: 0.01, ufl: 0.1, ait: 843 }, atoms: { C: 7, H: 6, O: 2 },
    color: '#fbfbf6', form: 'crystals', classes: ['acid', 'organic'], hazards: ['irritant'], tier: 'A',
    notes: 'Twenty times more soluble in boiling water than cold: the classic recrystallisation compound.',
  }),
  S({
    id: 'ascorbic', name: 'Ascorbic acid (vitamin C)', formula: 'C₆H₈O₆', state: 's', mm: 176.12, density: 1.65, cp: 188,
    dHf: -1164.6, dHfAq: -1150, mp: 463, dissolve: salt([['mol:ascorbic', 1]], { solTable: [[20, 33], [45, 50]] }),
    color: '#fffdf0', form: 'powder', classes: ['acid', 'organic', 'reducer'], hazards: [], tier: 'B',
    notes: 'A reducing agent: decolourises iodine.',
  }),
  S({
    id: 'dehydroascorbic', name: 'Dehydroascorbic acid', formula: 'C₆H₆O₆', state: 's', mm: 174.11, density: 1.6, cp: 180,
    dHf: -1320, dHfAq: -1310, miscible: true, classes: ['organic', 'product'], hazards: [], tier: 'B', hidden: true,
  }),

  // ───────────── Bases and oxides ─────────────
  S({
    id: 'naoh', name: 'Sodium hydroxide', formula: 'NaOH', state: 's', mm: 40.0, density: 2.13, cp: 59.5, dHf: -425.8, mp: 591,
    dissolve: salt([['Na+', 1], ['OH-', 1]], { solTable: [[0, 42], [20, 109], [50, 145], [100, 337]], rate: 1.5 }),
    color: '#fafafa', form: 'pellet', classes: ['base', 'hydroxide'], hazards: ['corrosive'], tier: 'A',
    notes: 'Dissolving it releases heat (−44.5 kJ/mol).',
  }),
  S({
    id: 'koh', name: 'Potassium hydroxide', formula: 'KOH', state: 's', mm: 56.11, density: 2.044, cp: 64.9, dHf: -424.6, mp: 679,
    dissolve: salt([['K+', 1], ['OH-', 1]], { solTable: [[0, 97], [20, 112], [100, 178]], rate: 1.5 }),
    color: '#fafafa', form: 'pellet', classes: ['base', 'hydroxide'], hazards: ['corrosive'], tier: 'A',
  }),
  S({
    id: 'lioh', name: 'Lithium hydroxide', formula: 'LiOH', state: 's', mm: 23.95, density: 1.46, cp: 49.6, dHf: -484.9, mp: 735,
    dissolve: salt([['Li+', 1], ['OH-', 1]], { solTable: [[0, 12.7], [20, 12.8], [100, 17.5]] }),
    color: '#fafafa', form: 'powder', classes: ['base', 'hydroxide'], hazards: ['corrosive'], tier: 'B',
  }),
  S({
    id: 'caoh2', name: 'Calcium hydroxide (slaked lime)', formula: 'Ca(OH)₂', state: 's', mm: 74.09, density: 2.21, cp: 87.5, dHf: -985.2,
    dissolve: salt([['Ca2+', 1], ['OH-', 2]], { solTable: [[0, 0.189], [20, 0.173], [50, 0.128], [100, 0.076]] }),
    color: '#ffffff', form: 'powder', classes: ['base', 'hydroxide'], hazards: ['irritant'], tier: 'A',
    notes: 'Its saturated solution is limewater, which turns milky with CO₂. Less soluble when hot.',
  }),
  S({
    id: 'mgoh2', name: 'Magnesium hydroxide', formula: 'Mg(OH)₂', state: 's', mm: 58.32, density: 2.34, cp: 77.0, dHf: -924.5,
    dissolve: salt([['Mg2+', 1], ['OH-', 2]], { K: 5.6e-12 }), color: '#ffffff', form: 'powder',
    classes: ['base', 'hydroxide'], hazards: [], tier: 'A',
  }),
  S({
    id: 'cao', name: 'Calcium oxide (quicklime)', formula: 'CaO', state: 's', mm: 56.08, density: 3.34, cp: 42.0, dHf: -635.1, mp: 2886,
    dissolve: salt([['Ca2+', 1], ['OH-', 2]], { water: -1, K: 5e5, rate: 0.6, supersat: 1e12 }), color: '#f4f1ea', form: 'lump',
    classes: ['base', 'oxide'], hazards: ['corrosive'], tier: 'A', notes: 'Reacts with water to give slaked lime, releasing a lot of heat.',
  }),
  S({
    id: 'mgo', name: 'Magnesium oxide', formula: 'MgO', state: 's', mm: 40.3, density: 3.58, cp: 37.2, dHf: -601.6, mp: 3098,
    dissolve: salt([['Mg2+', 1], ['OH-', 2]], { water: -1, K: 1e-6, rate: 0.05, supersat: 1e12 }), color: '#ffffff', form: 'powder',
    classes: ['base', 'oxide'], hazards: [], tier: 'B',
  }),
  S({
    id: 'na2co3', name: 'Sodium carbonate', formula: 'Na₂CO₃', state: 's', mm: 105.99, density: 2.54, cp: 112.3, dHf: -1130.7, mp: 1124,
    dissolve: salt([['Na+', 2], ['CO3^2-', 1]], { solTable: [[0, 7], [20, 21.5], [35, 49], [100, 45.5]] }),
    color: '#ffffff', form: 'powder', classes: ['base', 'salt', 'carbonate'], hazards: ['irritant'], tier: 'A',
  }),
  S({
    id: 'nahco3', name: 'Sodium bicarbonate (baking soda)', formula: 'NaHCO₃', state: 's', mm: 84.01, density: 2.2, cp: 87.6, dHf: -950.8,
    dissolve: salt([['Na+', 1], ['HCO3-', 1]], { solTable: [[0, 6.9], [20, 9.6], [60, 16.4]] }),
    color: '#ffffff', form: 'powder', classes: ['base', 'salt', 'carbonate'], hazards: [], tier: 'A',
    notes: 'Fizzes with acids (CO₂). Decomposes above ~80 °C to sodium carbonate, water and CO₂.',
  }),
  S({
    id: 'caco3', name: 'Calcium carbonate (marble chips)', formula: 'CaCO₃', state: 's', mm: 100.09, density: 2.71, cp: 83.5, dHf: -1207.6,
    dissolve: salt([['Ca2+', 1], ['CO3^2-', 1]], { K: 3.3e-9 }), color: '#f2efe9', form: 'granules',
    classes: ['salt', 'carbonate'], hazards: [], tier: 'A', notes: 'Decomposes to quicklime and CO₂ at about 840 °C.',
  }),
  S({
    id: 'mgco3', name: 'Magnesium carbonate', formula: 'MgCO₃', state: 's', mm: 84.31, density: 2.96, cp: 75.5, dHf: -1095.8,
    dissolve: salt([['Mg2+', 1], ['CO3^2-', 1]], { K: 6.8e-6 }), color: '#ffffff', form: 'powder',
    classes: ['salt', 'carbonate'], hazards: [], tier: 'B',
  }),
  S({
    id: 'cuco3', name: 'Copper(II) carbonate', formula: 'CuCO₃', state: 's', mm: 123.56, density: 4.0, cp: 90, dHf: -595.0,
    dissolve: salt([['Cu2+', 1], ['CO3^2-', 1]], { K: 1.4e-10 }), color: '#5fae8a', form: 'powder',
    classes: ['salt', 'carbonate'], hazards: ['harmful'], tier: 'B', notes: 'Green. Turns black (CuO) when heated.',
  }),
  S({
    id: 'baco3', name: 'Barium carbonate', formula: 'BaCO₃', state: 's', mm: 197.34, density: 4.29, cp: 85.4, dHf: -1216.3,
    dissolve: salt([['Ba2+', 1], ['CO3^2-', 1]], { K: 2.6e-9 }), color: '#ffffff', form: 'powder',
    classes: ['salt', 'carbonate'], hazards: ['toxic'], tier: 'B', hidden: true,
  }),

  // ───────────── Salts ─────────────
  S({
    id: 'nacl', name: 'Sodium chloride', formula: 'NaCl', state: 's', mm: 58.44, density: 2.165, cp: 50.5, dHf: -411.2, mp: 1074,
    dissolve: salt([['Na+', 1], ['Cl-', 1]], { solTable: [[0, 35.7], [20, 35.9], [60, 37.1], [100, 39.2]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'halide'], hazards: [], tier: 'A',
  }),
  S({
    id: 'kcl', name: 'Potassium chloride', formula: 'KCl', state: 's', mm: 74.55, density: 1.98, cp: 51.3, dHf: -436.5, mp: 1043,
    dissolve: salt([['K+', 1], ['Cl-', 1]], { solTable: [[0, 28], [20, 34.2], [60, 45.8], [100, 56.3]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'halide'], hazards: [], tier: 'A',
  }),
  S({
    id: 'cacl2', name: 'Calcium chloride', formula: 'CaCl₂', state: 's', mm: 110.98, density: 2.15, cp: 72.9, dHf: -795.4, mp: 1045,
    dissolve: salt([['Ca2+', 1], ['Cl-', 2]], { solTable: [[0, 59.5], [20, 74.5], [60, 137], [100, 159]] }),
    color: '#ffffff', form: 'granules', classes: ['salt', 'halide'], hazards: ['irritant'], tier: 'A',
    notes: 'Strongly exothermic when dissolved (used in hot packs).',
  }),
  S({
    id: 'kbr', name: 'Potassium bromide', formula: 'KBr', state: 's', mm: 119.0, density: 2.74, cp: 52.3, dHf: -393.8, mp: 1007,
    dissolve: salt([['K+', 1], ['Br-', 1]], { solTable: [[0, 53.5], [20, 65.3], [100, 102]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'halide'], hazards: [], tier: 'A',
  }),
  S({
    id: 'ki', name: 'Potassium iodide', formula: 'KI', state: 's', mm: 166.0, density: 3.12, cp: 52.9, dHf: -327.9, mp: 954,
    dissolve: salt([['K+', 1], ['I-', 1]], { solTable: [[0, 128], [20, 144], [100, 206]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'halide', 'reducer'], hazards: [], tier: 'A',
  }),
  S({
    id: 'kno3', name: 'Potassium nitrate', formula: 'KNO₃', state: 's', mm: 101.1, density: 2.11, cp: 96.4, dHf: -494.6, mp: 607,
    dissolve: salt([['K+', 1], ['NO3-', 1]], { solTable: [[0, 13.3], [20, 31.6], [40, 63.9], [60, 110], [80, 169], [100, 246]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'nitrate', 'oxidizer'], hazards: ['oxidizer'], tier: 'A',
    notes: 'Solubility rises steeply with temperature, so hot saturated solutions crystallise as they cool.',
  }),
  S({
    id: 'nano3', name: 'Sodium nitrate', formula: 'NaNO₃', state: 's', mm: 84.99, density: 2.26, cp: 92.9, dHf: -467.9, mp: 581,
    dissolve: salt([['Na+', 1], ['NO3-', 1]], { solTable: [[0, 73], [20, 88], [100, 180]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'nitrate', 'oxidizer'], hazards: ['oxidizer'], tier: 'B',
  }),
  S({
    id: 'nh4cl', name: 'Ammonium chloride', formula: 'NH₄Cl', state: 's', mm: 53.49, density: 1.53, cp: 84.1, dHf: -314.4,
    dissolve: salt([['NH4+', 1], ['Cl-', 1]], { solTable: [[0, 29.4], [20, 37.2], [60, 55.3], [100, 77.3]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'halide'], hazards: ['harmful'], tier: 'A',
    notes: 'Dissolves endothermically. On strong heating splits into NH₃ and HCl, which recombine as white smoke.',
  }),
  S({
    id: 'nh4no3', name: 'Ammonium nitrate', formula: 'NH₄NO₃', state: 's', mm: 80.04, density: 1.725, cp: 139.3, dHf: -365.6, mp: 443,
    dissolve: salt([['NH4+', 1], ['NO3-', 1]], { solTable: [[0, 118], [20, 192], [60, 421], [100, 871]] }),
    color: '#ffffff', form: 'granules', classes: ['salt', 'nitrate', 'oxidizer'], hazards: ['oxidizer'], tier: 'A',
    notes: 'Dissolving it absorbs heat (+25.7 kJ/mol): instant cold packs.',
  }),
  S({
    id: 'nh42so4', name: 'Ammonium sulfate', formula: '(NH₄)₂SO₄', state: 's', mm: 132.14, density: 1.77, cp: 187.5, dHf: -1180.85,
    dissolve: salt([['NH4+', 2], ['SO4^2-', 1]], { solTable: [[0, 70.6], [20, 75.4], [100, 103.8]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'sulfate'], hazards: [], tier: 'B',
  }),
  S({
    id: 'cuso4_5h2o', name: 'Copper(II) sulfate pentahydrate', formula: 'CuSO₄·5H₂O', state: 's', mm: 249.69, density: 2.286, cp: 280,
    dHf: -2279.6, dissolve: salt([['Cu2+', 1], ['SO4^2-', 1]], { water: 5, solTable: [[0, 14.3], [20, 20.7], [60, 40], [100, 75.4]], supersat: 1.15 }),
    color: '#2f7ad8', form: 'crystals', classes: ['salt', 'sulfate'], hazards: ['harmful', 'environment'], tier: 'A',
    notes: 'Bright blue crystals. Heating drives off the water and leaves white anhydrous CuSO₄.',
  }),
  S({
    id: 'cuso4', name: 'Copper(II) sulfate (anhydrous)', formula: 'CuSO₄', state: 's', mm: 159.61, density: 3.6, cp: 98.9, dHf: -771.4,
    dissolve: salt([['Cu2+', 1], ['SO4^2-', 1]], { solTable: [[0, 14.3], [20, 20.7], [60, 40], [100, 75.4]], supersat: 1e12 }),
    color: '#e9ece8', form: 'powder', classes: ['salt', 'sulfate'], hazards: ['harmful', 'environment'], tier: 'A',
    notes: 'Turns blue and warm with water: a test for water.',
  }),
  S({
    id: 'feso4_7h2o', name: 'Iron(II) sulfate heptahydrate', formula: 'FeSO₄·7H₂O', state: 's', mm: 278.01, density: 1.895, cp: 394,
    dHf: -3014.6, dissolve: salt([['Fe2+', 1], ['SO4^2-', 1]], { water: 7, solTable: [[0, 15.6], [20, 26.6], [50, 48.6]] }),
    color: '#a8d8a0', form: 'crystals', classes: ['salt', 'sulfate', 'reducer'], hazards: ['harmful'], tier: 'A',
  }),
  S({
    id: 'fecl3_6h2o', name: 'Iron(III) chloride hexahydrate', formula: 'FeCl₃·6H₂O', state: 's', mm: 270.3, density: 1.82, cp: 450,
    dHf: -2223.8, dissolve: salt([['Fe3+', 1], ['Cl-', 3]], { water: 6, solTable: [[0, 74.4], [20, 91.9], [80, 525]] }),
    color: '#c98a1e', form: 'lump', classes: ['salt', 'halide'], hazards: ['corrosive'], tier: 'B',
  }),
  S({
    id: 'mgso4_7h2o', name: 'Magnesium sulfate (Epsom salt)', formula: 'MgSO₄·7H₂O', state: 's', mm: 246.47, density: 1.68, cp: 372,
    dHf: -3388.7, dissolve: salt([['Mg2+', 1], ['SO4^2-', 1]], { water: 7, solTable: [[0, 22], [20, 35.1], [60, 54.6], [100, 50]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'sulfate'], hazards: [], tier: 'A',
  }),
  S({
    id: 'zncl2', name: 'Zinc chloride', formula: 'ZnCl₂', state: 's', mm: 136.29, density: 2.907, cp: 71.3, dHf: -415.1, mp: 563,
    dissolve: salt([['Zn2+', 1], ['Cl-', 2]], { solTable: [[0, 342], [20, 395], [100, 614]] }),
    color: '#ffffff', form: 'granules', classes: ['salt', 'halide'], hazards: ['corrosive', 'environment'], tier: 'B',
  }),
  S({
    id: 'agno3', name: 'Silver nitrate', formula: 'AgNO₃', state: 's', mm: 169.87, density: 4.35, cp: 93.1, dHf: -124.4, mp: 485,
    dissolve: salt([['Ag+', 1], ['NO3-', 1]], { solTable: [[0, 122], [20, 216], [100, 733]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'nitrate', 'oxidizer'], hazards: ['corrosive', 'oxidizer', 'environment'], tier: 'A',
    notes: 'Precipitates halides: AgCl white, AgBr cream, AgI yellow.',
  }),
  S({
    id: 'pbno32', name: 'Lead(II) nitrate', formula: 'Pb(NO₃)₂', state: 's', mm: 331.2, density: 4.53, cp: 146, dHf: -451.9, mp: 743,
    dissolve: salt([['Pb2+', 1], ['NO3-', 2]], { solTable: [[0, 37.6], [20, 54.3], [100, 127]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'nitrate', 'oxidizer'], hazards: ['toxic', 'oxidizer', 'environment'], tier: 'A',
  }),
  S({
    id: 'bacl2_2h2o', name: 'Barium chloride dihydrate', formula: 'BaCl₂·2H₂O', state: 's', mm: 244.26, density: 3.1, cp: 160, dHf: -1460.1,
    dissolve: salt([['Ba2+', 1], ['Cl-', 2]], { water: 2, solTable: [[0, 31.2], [20, 35.8], [100, 59.4]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'halide'], hazards: ['toxic'], tier: 'A',
    notes: 'Test for sulfate: white BaSO₄ precipitate.',
  }),
  S({
    id: 'kmno4', name: 'Potassium permanganate', formula: 'KMnO₄', state: 's', mm: 158.03, density: 2.7, cp: 117.6, dHf: -837.2,
    dissolve: salt([['K+', 1], ['MnO4-', 1]], { solTable: [[0, 2.8], [20, 6.4], [40, 12.6], [60, 22.2]] }),
    color: '#4b0d5a', form: 'crystals', classes: ['salt', 'oxidizer'], hazards: ['oxidizer', 'harmful', 'environment'], tier: 'A',
    notes: 'Intensely purple even at 0.001 M. A strong oxidiser in acid.',
  }),
  S({
    id: 'k2mno4', name: 'Potassium manganate', formula: 'K₂MnO₄', state: 's', mm: 197.13, density: 2.78, cp: 160, dHf: -1184.1,
    color: '#2d6b2a', form: 'powder', classes: ['salt', 'oxidizer', 'product'], hazards: ['oxidizer'], tier: 'B', hidden: true,
  }),
  S({
    id: 'naclo', name: 'Sodium hypochlorite', formula: 'NaOCl', state: 's', mm: 74.44, density: 1.11, cp: 90, dHf: -350,
    dissolve: salt([['Na+', 1], ['ClO-', 1]], { solTable: [[0, 29.3], [20, 29.3]] }), color: '#f4f6df', form: 'powder',
    classes: ['salt', 'oxidizer', 'base'], hazards: ['corrosive', 'oxidizer', 'environment'], tier: 'B', hidden: true,
    notes: 'The active ingredient of bleach. Releases toxic chlorine gas when mixed with acids.',
  }),
  S({
    id: 'na2s2o3_5h2o', name: 'Sodium thiosulfate pentahydrate', formula: 'Na₂S₂O₃·5H₂O', state: 's', mm: 248.18, density: 1.667, cp: 361,
    dHf: -2607.9, mp: 321,
    dissolve: salt([['Na+', 2], ['S2O3^2-', 1]], { water: 5, solTable: [[0, 50], [20, 70.1], [60, 206], [100, 231]], supersat: 2.0 }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'reducer'], hazards: [], tier: 'A',
  }),
  S({
    id: 'naac_3h2o', name: 'Sodium acetate trihydrate', formula: 'CH₃COONa·3H₂O', state: 's', mm: 136.08, density: 1.45, cp: 229,
    dHf: -1603.3, mp: 331,
    dissolve: salt([['Na+', 1], ['CH3COO-', 1]], { water: 3, solTable: [[0, 36.2], [20, 46.4], [60, 139.5], [100, 170]], supersat: 3.0 }),
    color: '#ffffff', form: 'crystals', classes: ['salt'], hazards: [], tier: 'A',
    notes: 'Forms stable supersaturated solutions. A seed crystal sets it off and it gets warm ("hot ice").',
  }),
  S({
    id: 'na2so3', name: 'Sodium sulfite', formula: 'Na₂SO₃', state: 's', mm: 126.04, density: 2.63, cp: 120.3, dHf: -1100.8,
    dissolve: salt([['Na+', 2], ['SO3^2-', 1]], { solTable: [[0, 14], [20, 27], [40, 37]] }),
    color: '#ffffff', form: 'powder', classes: ['salt', 'reducer'], hazards: ['harmful'], tier: 'B',
  }),
  S({
    id: 'kscn', name: 'Potassium thiocyanate', formula: 'KSCN', state: 's', mm: 97.18, density: 1.89, cp: 88.5, dHf: -200.2, mp: 446,
    dissolve: salt([['K+', 1], ['SCN-', 1]], { solTable: [[0, 177], [20, 217], [100, 674]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt'], hazards: ['harmful'], tier: 'A',
    notes: 'Turns blood red with iron(III).',
  }),
  S({
    id: 'niso4_6h2o', name: 'Nickel(II) sulfate hexahydrate', formula: 'NiSO₄·6H₂O', state: 's', mm: 262.85, density: 2.07, cp: 340,
    dHf: -2682.8, dissolve: salt([['Ni2+', 1], ['SO4^2-', 1]], { water: 6, solTable: [[0, 27.2], [20, 44.4], [100, 76.7]] }),
    color: '#2fa662', form: 'crystals', classes: ['salt', 'sulfate'], hazards: ['toxic', 'health'], tier: 'B',
  }),
  S({
    id: 'cocl2_6h2o', name: 'Cobalt(II) chloride hexahydrate', formula: 'CoCl₂·6H₂O', state: 's', mm: 237.93, density: 1.92, cp: 343,
    dHf: -2115.4, dissolve: salt([['Co2+', 1], ['Cl-', 2]], { water: 6, solTable: [[0, 43.5], [20, 52.9], [100, 106]] }),
    color: '#b8205a', form: 'crystals', classes: ['salt', 'halide'], hazards: ['toxic', 'health'], tier: 'B',
    notes: 'Pink when hydrated, blue when dry or in concentrated chloride. A humidity indicator.',
  }),
  S({
    id: 'cocl2', name: 'Cobalt(II) chloride (anhydrous)', formula: 'CoCl₂', state: 's', mm: 129.84, density: 3.36, cp: 78.5, dHf: -312.5,
    dissolve: salt([['Co2+', 1], ['Cl-', 2]], { solTable: [[0, 43.5], [20, 52.9], [100, 106]], supersat: 1e12 }),
    color: '#2747b8', form: 'powder', classes: ['salt', 'halide', 'product'], hazards: ['toxic'], tier: 'B', hidden: true,
  }),
  S({
    id: 'na3po4', name: 'Trisodium phosphate', formula: 'Na₃PO₄', state: 's', mm: 163.94, density: 2.54, cp: 153.5, dHf: -1917.4,
    dissolve: salt([['Na+', 3], ['PO4^3-', 1]], { solTable: [[0, 5.4], [20, 14.5], [100, 94.6]] }),
    color: '#ffffff', form: 'powder', classes: ['salt', 'phosphate', 'base'], hazards: ['irritant'], tier: 'B',
  }),
  S({
    id: 'na2hpo4', name: 'Disodium hydrogen phosphate', formula: 'Na₂HPO₄', state: 's', mm: 141.96, density: 1.7, cp: 135.3, dHf: -1748.1,
    dissolve: salt([['Na+', 2], ['HPO4^2-', 1]], { solTable: [[0, 1.7], [20, 7.7], [50, 80]] }),
    color: '#ffffff', form: 'powder', classes: ['salt', 'phosphate'], hazards: [], tier: 'B',
  }),
  S({
    id: 'al2so43', name: 'Aluminium sulfate', formula: 'Al₂(SO₄)₃·18H₂O', state: 's', mm: 666.4, density: 1.69, cp: 1000, dHf: -8878.9,
    dissolve: salt([['Al3+', 2], ['SO4^2-', 3]], { water: 18, solTable: [[0, 31.2], [20, 36.4], [100, 89]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'sulfate'], hazards: ['irritant'], tier: 'B',
  }),
  S({
    id: 'na2so4_10h2o', name: 'Sodium sulfate decahydrate', formula: 'Na₂SO₄·10H₂O', state: 's', mm: 322.2, density: 1.46, cp: 592, dHf: -4327.3,
    mp: 305.5, dissolve: salt([['Na+', 2], ['SO4^2-', 1]], { water: 10, solTable: [[0, 4.8], [20, 19.5], [32, 49.7], [40, 48.1], [100, 42.7]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'sulfate'], hazards: [], tier: 'B',
  }),

  // ───────────── Insoluble salts and precipitates ─────────────
  S({
    id: 'agcl', name: 'Silver chloride', formula: 'AgCl', state: 's', mm: 143.32, density: 5.56, cp: 50.8, dHf: -127.0,
    dissolve: salt([['Ag+', 1], ['Cl-', 1]], { K: 1.77e-10 }), color: '#f7f7f2', form: 'powder',
    classes: ['salt', 'halide', 'product'], hazards: [], tier: 'A',
  }),
  S({
    id: 'agbr', name: 'Silver bromide', formula: 'AgBr', state: 's', mm: 187.77, density: 6.47, cp: 52.4, dHf: -100.4,
    dissolve: salt([['Ag+', 1], ['Br-', 1]], { K: 5.35e-13 }), color: '#f1e9c8', form: 'powder',
    classes: ['salt', 'halide', 'product'], hazards: [], tier: 'A', hidden: true,
  }),
  S({
    id: 'agi', name: 'Silver iodide', formula: 'AgI', state: 's', mm: 234.77, density: 5.68, cp: 56.8, dHf: -61.8,
    dissolve: salt([['Ag+', 1], ['I-', 1]], { K: 8.5e-17 }), color: '#efe07a', form: 'powder',
    classes: ['salt', 'halide', 'product'], hazards: [], tier: 'A', hidden: true,
  }),
  S({
    id: 'ag2o', name: 'Silver(I) oxide', formula: 'Ag₂O', state: 's', mm: 231.74, density: 7.14, cp: 65.9, dHf: -31.1,
    dissolve: salt([['Ag+', 2], ['OH-', 2]], { water: -1, K: 4e-16 }), color: '#4a3a2c', form: 'powder',
    classes: ['oxide', 'product'], hazards: [], tier: 'B', hidden: true,
  }),
  S({
    id: 'pbi2', name: 'Lead(II) iodide', formula: 'PbI₂', state: 's', mm: 461.0, density: 6.16, cp: 77.4, dHf: -175.5,
    dissolve: salt([['Pb2+', 1], ['I-', 2]], { K: 9.8e-9, supersat: 1.2 }), color: '#f2c81d', form: 'crystals',
    classes: ['salt', 'halide', 'product'], hazards: ['toxic'], tier: 'A', hidden: true,
    notes: 'Dissolves in hot water and recrystallises as glittering golden plates on cooling ("golden rain").',
  }),
  S({
    id: 'pbcl2', name: 'Lead(II) chloride', formula: 'PbCl₂', state: 's', mm: 278.1, density: 5.85, cp: 77.0, dHf: -359.4,
    dissolve: salt([['Pb2+', 1], ['Cl-', 2]], { K: 1.7e-5 }), color: '#fbfbfb', form: 'crystals',
    classes: ['salt', 'halide', 'product'], hazards: ['toxic'], tier: 'B', hidden: true,
  }),
  S({
    id: 'baso4', name: 'Barium sulfate', formula: 'BaSO₄', state: 's', mm: 233.39, density: 4.5, cp: 101.8, dHf: -1473.2,
    dissolve: salt([['Ba2+', 1], ['SO4^2-', 1]], { K: 1.1e-10 }), color: '#ffffff', form: 'powder',
    classes: ['salt', 'sulfate', 'product'], hazards: [], tier: 'A',
  }),
  S({
    id: 'caso4_2h2o', name: 'Calcium sulfate dihydrate (gypsum)', formula: 'CaSO₄·2H₂O', state: 's', mm: 172.17, density: 2.32, cp: 186,
    dHf: -2022.6, dissolve: salt([['Ca2+', 1], ['SO4^2-', 1]], { water: 2, K: 4.9e-5 }), color: '#ffffff', form: 'powder',
    classes: ['salt', 'sulfate'], hazards: [], tier: 'B',
  }),
  S({
    id: 'ca3po42', name: 'Calcium phosphate', formula: 'Ca₃(PO₄)₂', state: 's', mm: 310.18, density: 3.14, cp: 227.8, dHf: -4120.8,
    dissolve: salt([['Ca2+', 3], ['PO4^3-', 2]], { K: 2e-29 }), color: '#ffffff', form: 'powder',
    classes: ['salt', 'phosphate', 'product'], hazards: [], tier: 'B', hidden: true,
  }),
  S({
    id: 'cuoh2', name: 'Copper(II) hydroxide', formula: 'Cu(OH)₂', state: 's', mm: 97.56, density: 3.37, cp: 95, dHf: -449.8,
    dissolve: salt([['Cu2+', 1], ['OH-', 2]], { K: 2.2e-20 }), color: '#6fb3e0', form: 'powder',
    classes: ['hydroxide', 'product'], hazards: ['harmful'], tier: 'A', notes: 'Pale blue. Turns into black CuO when warmed.',
  }),
  S({
    id: 'feoh3', name: 'Iron(III) hydroxide', formula: 'Fe(OH)₃', state: 's', mm: 106.87, density: 3.4, cp: 101, dHf: -823.0,
    dissolve: salt([['Fe3+', 1], ['OH-', 3]], { K: 2.8e-39 }), color: '#9a4e1c', form: 'powder',
    classes: ['hydroxide', 'product'], hazards: [], tier: 'A', hidden: true,
  }),
  S({
    id: 'feoh2', name: 'Iron(II) hydroxide', formula: 'Fe(OH)₂', state: 's', mm: 89.86, density: 3.4, cp: 97, dHf: -569.0,
    dissolve: salt([['Fe2+', 1], ['OH-', 2]], { K: 4.9e-17 }), color: '#5d8a52', form: 'powder',
    classes: ['hydroxide', 'product'], hazards: [], tier: 'B', hidden: true,
  }),
  S({
    id: 'aloh3', name: 'Aluminium hydroxide', formula: 'Al(OH)₃', state: 's', mm: 78.0, density: 2.42, cp: 93, dHf: -1276.0,
    dissolve: salt([['Al3+', 1], ['OH-', 3]], { K: 3e-34 }), color: '#f4f6f8', form: 'powder',
    classes: ['hydroxide', 'product'], hazards: [], tier: 'B', hidden: true, notes: 'Amphoteric: dissolves in excess NaOH.',
  }),
  S({
    id: 'znoh2', name: 'Zinc hydroxide', formula: 'Zn(OH)₂', state: 's', mm: 99.42, density: 3.05, cp: 72.4, dHf: -641.9,
    dissolve: salt([['Zn2+', 1], ['OH-', 2]], { K: 3e-17 }), color: '#ffffff', form: 'powder',
    classes: ['hydroxide', 'product'], hazards: [], tier: 'B', hidden: true,
  }),
  S({
    id: 'cdoh2', name: 'Cadmium hydroxide', formula: 'Cd(OH)₂', state: 's', mm: 146.43, density: 4.79, cp: 85, dHf: -560.7,
    dissolve: salt([['Cd2+', 1], ['OH-', 2]], { K: 7.2e-15 }), color: '#ffffff', form: 'powder',
    classes: ['hydroxide', 'product'], hazards: ['toxic', 'environment'], tier: 'B', hidden: true,
    notes: 'White precipitate from any cadmium salt and alkali; dissolves in acid.',
  }),
  S({
    id: 'cdso4', name: 'Cadmium sulfate', formula: 'CdSO₄', state: 's', mm: 208.47, density: 4.69, cp: 99.6, dHf: -935.0, mp: 1273,
    dissolve: salt([['Cd2+', 1], ['SO4^2-', 1]], { solTable: [[0, 75.5], [20, 76.6], [100, 60.8]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'sulfate'], hazards: ['toxic', 'environment'], tier: 'B',
  }),
  S({
    id: 'cdno32', name: 'Cadmium nitrate', formula: 'Cd(NO₃)₂', state: 's', mm: 236.42, density: 3.6, cp: 140, dHf: -456.3, mp: 633,
    dissolve: salt([['Cd2+', 1], ['NO3-', 2]], { solTable: [[0, 109], [20, 150], [60, 326]] }),
    color: '#ffffff', form: 'crystals', classes: ['salt', 'nitrate', 'oxidizer'], hazards: ['toxic', 'oxidizer', 'environment'], tier: 'B',
  }),
  S({
    id: 'nioh2', name: 'Nickel(II) hydroxide', formula: 'Ni(OH)₂', state: 's', mm: 92.71, density: 4.1, cp: 80, dHf: -529.7,
    dissolve: salt([['Ni2+', 1], ['OH-', 2]], { K: 5.5e-16 }), color: '#5dbb6f', form: 'powder',
    classes: ['hydroxide', 'product'], hazards: ['toxic'], tier: 'B', hidden: true,
  }),
  S({
    id: 'cooh2', name: 'Cobalt(II) hydroxide', formula: 'Co(OH)₂', state: 's', mm: 92.95, density: 3.6, cp: 80, dHf: -539.7,
    dissolve: salt([['Co2+', 1], ['OH-', 2]], { K: 5.9e-15 }), color: '#c47494', form: 'powder',
    classes: ['hydroxide', 'product'], hazards: ['toxic'], tier: 'B', hidden: true,
  }),
  S({
    id: 'cuo', name: 'Copper(II) oxide', formula: 'CuO', state: 's', mm: 79.55, density: 6.31, cp: 42.3, dHf: -157.3, mp: 1599,
    dissolve: salt([['Cu2+', 1], ['OH-', 2]], { water: -1, K: 2e-21, rate: 0.08, supersat: 1e12 }), color: '#1d1b1a', form: 'powder',
    classes: ['oxide'], hazards: ['harmful'], tier: 'A', notes: 'Black. Dissolves slowly in warm acid to give blue Cu²⁺.',
  }),
  S({
    id: 'zno', name: 'Zinc oxide', formula: 'ZnO', state: 's', mm: 81.38, density: 5.61, cp: 40.3, dHf: -350.5, mp: 2247,
    dissolve: salt([['Zn2+', 1], ['OH-', 2]], { water: -1, K: 1e-16, rate: 0.1, supersat: 1e12 }), color: '#ffffff', form: 'powder',
    classes: ['oxide'], hazards: [], tier: 'B',
  }),
  S({
    id: 'fe2o3', name: 'Iron(III) oxide (rust)', formula: 'Fe₂O₃', state: 's', mm: 159.69, density: 5.24, cp: 103.9, dHf: -824.2, mp: 1838,
    color: '#8c3a1d', form: 'powder', classes: ['oxide'], hazards: [], tier: 'A',
  }),
  S({
    id: 'al2o3', name: 'Aluminium oxide', formula: 'Al₂O₃', state: 's', mm: 101.96, density: 3.95, cp: 79.0, dHf: -1675.7, mp: 2345,
    color: '#f5f2ee', form: 'powder', classes: ['oxide', 'product'], hazards: [], tier: 'A',
  }),
  S({
    id: 'mno2', name: 'Manganese dioxide', formula: 'MnO₂', state: 's', mm: 86.94, density: 5.03, cp: 54.1, dHf: -520.0,
    color: '#26221f', form: 'powder', classes: ['oxide', 'oxidizer'], hazards: ['harmful'], tier: 'A',
    notes: 'Catalyses the decomposition of hydrogen peroxide without being used up.',
  }),
  S({
    id: 'sio2', name: 'Sand (silicon dioxide)', formula: 'SiO₂', state: 's', mm: 60.08, density: 2.65, cp: 44.4, dHf: -910.7, mp: 1983,
    color: '#e3d3a8', form: 'granules', classes: ['oxide', 'material'], hazards: [], tier: 'A',
  }),
  S({
    id: 'silica_gel', name: 'Silica gel (chromatography grade)', formula: 'SiO₂', state: 's', mm: 60.08, density: 2.2, cp: 44.4, dHf: -910.7, mp: 1983,
    color: '#f2f0ea', form: 'powder', classes: ['oxide', 'material'], hazards: [], tier: 'A',
    notes: 'Fine porous silica. Pack it in a chromatography column or a plug: polar compounds stick to it and non-polar ones run through first.',
  }),
  S({
    id: 'p4o10', name: 'Phosphorus pentoxide', formula: 'P₄O₁₀', state: 's', mm: 283.89, density: 2.39, cp: 211.7, dHf: -2984.0,
    dissolve: salt([['H3PO4', 4]], { water: -6, K: 1e9, supersat: 1e12, rate: 2 }), color: '#ffffff', form: 'powder',
    classes: ['oxide', 'acid', 'product'], hazards: ['corrosive'], tier: 'B', hidden: true,
  }),

  // ───────────── Metals ─────────────
  metal('Na', 'Sodium', 22.99, 0.968, 28.2, 370.9, '#c9cdd2', 'pellet', ['water-reactive', 'flammable', 'corrosive'], {
    bp: 1156, notes: 'Fizzes across water, releasing hydrogen and forming NaOH. Large pieces can ignite or explode.',
  }),
  metal('K', 'Potassium', 39.1, 0.862, 29.6, 336.5, '#bfc4ca', 'pellet', ['water-reactive', 'flammable', 'corrosive'], {
    bp: 1032, notes: 'Reacts with water vigorously enough to ignite the hydrogen (lilac flame).',
  }),
  metal('Li', 'Lithium', 6.94, 0.534, 24.8, 453.7, '#b7bdc3', 'pellet', ['water-reactive', 'flammable', 'corrosive'], {
    bp: 1615, notes: 'The gentlest of the alkali metals with water.',
  }),
  metal('Ca', 'Calcium', 40.08, 1.55, 25.9, 1115, '#d7d9d2', 'granules', ['water-reactive', 'flammable'], {}),
  metal('Mg', 'Magnesium', 24.305, 1.738, 24.9, 923, '#d6d8db', 'ribbon', ['flammable'], {
    flammable: { lfl: 0, ufl: 1, ait: 746 }, notes: 'Burns with a blinding white flame once ignited. Reacts briskly with acids.',
  }),
  metal('Al', 'Aluminium', 26.98, 2.7, 24.2, 933.5, '#d3d6da', 'granules', ['flammable'], {
    notes: 'Protected by an oxide skin, so it reacts slowly at first and then speeds up as it warms.',
  }),
  metal('Zn', 'Zinc', 65.38, 7.14, 25.4, 692.7, '#a9b0b8', 'granules', [], {}),
  metal('Fe', 'Iron filings', 55.845, 7.87, 25.1, 1811, '#6e7177', 'powder', [], {}),
  metal('steel_wool', 'Steel wool', 55.845, 7.87, 25.1, 1811, '#8b8e93', 'wool', ['flammable'], {
    formula: 'Fe', atoms: { Fe: 1 }, notes: 'Fine iron fibres. Burns with sparks in a flame.',
  }),
  metal('Cu', 'Copper turnings', 63.55, 8.96, 24.4, 1358, '#c3703d', 'wire', [], {}),
  metal('Ag', 'Silver', 107.87, 10.49, 25.4, 1235, '#cfd3d6', 'powder', [], { notes: 'Grows as grey crystals when displaced from solution.' }),
  metal('Sn', 'Tin', 118.71, 7.26, 27.1, 505, '#b8bcc1', 'granules', [], {}),
  metal('Pb', 'Lead', 207.2, 11.34, 26.4, 600.6, '#7b7f87', 'granules', ['toxic'], {}),
  metal('Ni', 'Nickel', 58.69, 8.9, 26.1, 1728, '#a9aaa3', 'granules', ['health'], {}),
  metal('Au', 'Gold', 196.97, 19.3, 25.4, 1337, '#e3b341', 'granules', [], { notes: 'Unreactive towards almost everything here.' }),
  metal('Ga', 'Gallium', 69.72, 5.91, 25.9, 302.9, '#c4c8cc', 'lump', [], { dHfus: 5.59, notes: 'Melts at 29.8 °C.' }),

  // ───────────── Non-metals ─────────────
  S({
    id: 'S', name: 'Sulfur', formula: 'S', state: 's', mm: 32.06, density: 2.07, cp: 22.6, dHf: 0, mp: 388.4, bp: 717.8, dHfus: 1.72,
    flammable: { lfl: 0, ufl: 1, ait: 505 }, atoms: { S: 1 }, color: '#f2d324', form: 'powder',
    classes: ['nonmetal'], hazards: ['flammable'], tier: 'A', notes: 'Burns with a blue flame to toxic SO₂.',
  }),
  S({
    id: 'I2', name: 'Iodine', formula: 'I₂', state: 's', mm: 253.81, density: 4.93, cp: 54.4, dHf: 0, dHfGas: 62.42, dHfAq: 22.6,
    mp: 386.9, bp: 457.4, dHfus: 15.5, dissolve: salt([['mol:I2', 1]], { K: 1.3e-3, rate: 0.3 }), aqColor: { hex: '#b8661c', ref: 0.0012 },
    color: '#3a2a4a', form: 'crystals', classes: ['nonmetal', 'oxidizer'], hazards: ['harmful', 'environment'], tier: 'A',
    notes: 'Sublimes into a violet vapour. Barely soluble in water but dissolves in hexane (violet) and iodide (brown).',
  }),
  S({
    id: 'C', name: 'Charcoal (activated carbon)', formula: 'C', state: 's', mm: 12.011, density: 0.5, cp: 8.5, dHf: 0,
    flammable: { lfl: 0, ufl: 1, ait: 640 }, atoms: { C: 1 }, color: '#1c1c1c', form: 'powder',
    classes: ['nonmetal', 'material'], hazards: ['flammable'], tier: 'A',
  }),
  S({
    id: 'graphite', name: 'Graphite', formula: 'C', state: 's', mm: 12.011, density: 2.27, cp: 8.5, dHf: 0, atoms: { C: 1 },
    color: '#3b3c3e', form: 'lump', classes: ['nonmetal', 'material'], hazards: [], tier: 'A',
  }),
  S({
    id: 'carbon_foam', name: 'Carbon foam', formula: 'C', state: 's', mm: 12.011, density: 0.12, cp: 8.5, dHf: 0, atoms: { C: 1 },
    color: '#121212', form: 'foam', classes: ['nonmetal', 'product'], hazards: [], tier: 'B', hidden: true,
  }),
  S({
    id: 'P_red', name: 'Red phosphorus', formula: 'P', state: 's', mm: 30.97, density: 2.34, cp: 21.2, dHf: -17.6,
    flammable: { lfl: 0, ufl: 1, ait: 533 }, atoms: { P: 1 }, color: '#8e2c2a', form: 'powder',
    classes: ['nonmetal'], hazards: ['flammable'], tier: 'B', notes: 'Burns to dense white P₄O₁₀ smoke.',
  }),
  S({
    id: 'Si', name: 'Silicon', formula: 'Si', state: 's', mm: 28.09, density: 2.33, cp: 20.0, dHf: 0, mp: 1687,
    color: '#596069', form: 'lump', classes: ['nonmetal', 'material'], hazards: [], tier: 'B',
  }),

  // ───────────── Organic solids ─────────────
  S({
    id: 'sucrose', name: 'Sucrose (table sugar)', formula: 'C₁₂H₂₂O₁₁', state: 's', mm: 342.3, density: 1.587, cp: 425, dHf: -2226.1,
    dHfAq: -2215.9, mp: 459, dissolve: salt([['mol:sucrose', 1]], { solTable: [[0, 179], [20, 201], [50, 260], [100, 487]], rate: 0.5 }),
    flammable: { lfl: 0, ufl: 1, ait: 623 }, atoms: { C: 12, H: 22, O: 11 }, color: '#ffffff', form: 'crystals',
    classes: ['organic'], hazards: [], tier: 'A',
    notes: 'Concentrated sulfuric acid strips the water out of it, leaving a column of black carbon.',
  }),
  S({
    id: 'glucose', name: 'Glucose', formula: 'C₆H₁₂O₆', state: 's', mm: 180.16, density: 1.54, cp: 218.6, dHf: -1273.3, dHfAq: -1262.2,
    mp: 419, dissolve: salt([['mol:glucose', 1]], { solTable: [[0, 54], [20, 91], [50, 244]], rate: 0.6 }),
    flammable: { lfl: 0, ufl: 1, ait: 623 }, atoms: { C: 6, H: 12, O: 6 }, color: '#ffffff', form: 'powder',
    classes: ['organic', 'reducer'], hazards: [], tier: 'A',
  }),
  S({
    id: 'urea', name: 'Urea', formula: 'CO(NH₂)₂', state: 's', mm: 60.06, density: 1.32, cp: 93.1, dHf: -333.1, dHfAq: -317.7, mp: 406,
    dissolve: salt([['mol:urea', 1]], { solTable: [[0, 67], [20, 108], [60, 251]] }), color: '#ffffff', form: 'granules',
    classes: ['organic'], hazards: [], tier: 'A', notes: 'Dissolves endothermically.',
  }),
  S({
    id: 'pseudoephedrine_hcl', name: 'Pseudoephedrine hydrochloride', formula: 'C₁₀H₁₅NO·HCl', state: 's', mm: 201.69, density: 1.2,
    cp: 310, dHf: -474, mp: 455, dissolve: salt([['PseH+', 1], ['Cl-', 1]], { solTable: [[0, 150], [25, 200], [60, 280]], rate: 0.7 }),
    flammable: { lfl: 0, ufl: 1, ait: 660 }, atoms: { C: 10, H: 16, N: 1, O: 1, Cl: 1 }, color: '#ffffff', form: 'crystals',
    classes: ['organic', 'salt'], hazards: ['harmful'], tier: 'B',
    notes: 'Decongestant. Very soluble; the dissolved cation is a weak acid (pKa ≈ 9.7), so its solution is slightly acidic.',
  }),
  S({
    id: 'pseudoephedrine', name: 'Pseudoephedrine', formula: 'C₁₀H₁₅NO', state: 's', mm: 165.23, density: 1.1, cp: 280, dHf: -260,
    dHfAq: -240, mp: 392, dissolve: salt([['Pse(aq)', 1]], { solTable: [[20, 2], [50, 4]], supersat: 1.3 }),
    flammable: { lfl: 0, ufl: 1, ait: 660 }, atoms: { C: 10, H: 15, N: 1, O: 1 }, color: '#fbfbf6', form: 'crystals',
    classes: ['organic', 'base', 'product'], hazards: ['harmful'], tier: 'B', hidden: true,
    notes: 'The free base: only sparingly soluble, so it comes out of solution when a pseudoephedrine salt solution is made alkaline.',
  }),
  S({
    id: 'naphthalene', name: 'Naphthalene', formula: 'C₁₀H₈', state: 's', mm: 128.17, density: 1.14, cp: 165.7, dHf: 78.5, dHfGas: 150.6,
    mp: 353.2, bp: 491.1, dHfus: 19.0, miscible: false, flammable: { lfl: 0.009, ufl: 0.059, ait: 799 }, atoms: { C: 10, H: 8 },
    color: '#fbfbfb', form: 'crystals', classes: ['organic'], hazards: ['flammable', 'harmful'], tier: 'B',
    notes: 'Mothballs. Sublimes slowly at room temperature.',
  }),
  S({
    id: 'stearic', name: 'Stearic acid', formula: 'C₁₇H₃₅COOH', state: 's', mm: 284.48, density: 0.94, cp: 501, dHf: -947.7, mp: 342.6,
    bp: 634, dHfus: 61.2, dHfGas: -781.2, miscible: false, flammable: { lfl: 0.005, ufl: 0.05, ait: 668 }, atoms: { C: 18, H: 36, O: 2 },
    color: '#fbfaf4', form: 'granules', classes: ['organic', 'acid'], hazards: [], tier: 'B', notes: 'Melts at 69 °C: good for cooling-curve experiments.',
  }),
  S({
    id: 'wax', name: 'Paraffin wax', formula: 'C₂₅H₅₂', state: 's', mm: 352.7, density: 0.9, cp: 780, dHf: -720, dHfGas: -560, mp: 333,
    bp: 653, dHfus: 55, miscible: false, flammable: { lfl: 0.006, ufl: 0.06, ait: 518 }, atoms: { C: 25, H: 52 },
    color: '#f3efe1', form: 'lump', classes: ['organic', 'material'], hazards: ['flammable'], tier: 'B',
    notes: 'Never put water on burning wax: the water flashes to steam and throws burning wax out.',
  }),
  S({
    id: 'cellulose', name: 'Cellulose (filter paper)', formula: '(C₆H₁₀O₅)ₙ', state: 's', mm: 162.14, density: 0.8, cp: 225, dHf: -963,
    flammable: { lfl: 0, ufl: 1, ait: 506 }, atoms: { C: 6, H: 10, O: 5 }, color: '#f8f8f2', form: 'foam',
    classes: ['organic', 'material'], hazards: ['flammable'], tier: 'B',
  }),
  S({
    id: 'starch', name: 'Starch', formula: '(C₆H₁₀O₅)ₙ', state: 's', mm: 162.14, density: 1.5, cp: 225, dHf: -960, dHfAq: -955,
    dissolve: salt([['mol:starch', 1]], { solTable: [[20, 0.5], [60, 3], [90, 10]], rate: 0.3 }), flammable: { lfl: 0, ufl: 1, ait: 683 },
    atoms: { C: 6, H: 10, O: 5 }, color: '#fbfbf7', form: 'powder', classes: ['organic', 'indicator'], hazards: [], tier: 'B',
    notes: 'Turns deep blue-black with iodine.',
  }),
  S({
    id: 'detergent', name: 'Washing-up liquid', formula: 'C₁₂H₂₅SO₄Na (SDS)', state: 'l', mm: 288.4, density: 1.03, cp: 600,
    dHf: -1200, dHfAq: -1200, miscible: true, color: '#9fd8a8', classes: ['organic'], hazards: ['irritant'], tier: 'B',
    notes: 'A surfactant: traps gas bubbles as foam.',
  }),

  // ───────────── Peroxide ─────────────
  S({
    id: 'h2o2', name: 'Hydrogen peroxide', formula: 'H₂O₂', state: 'l', mm: 34.01, density: 1.45, cp: 89.1, dHf: -187.8, dHfAq: -191.17,
    dHfGas: -136.3, mp: 272.7, bp: 423.4, miscible: true, vanLaar: [-0.3, -0.3], classes: ['oxidizer'],
    hazards: ['oxidizer', 'corrosive'], tier: 'A', notes: 'Slowly decomposes to water and oxygen; catalysts (MnO₂, iodide) make it fast.',
  }),

  // ───────────── Indicators (solids dissolved as trace solutions) ─────────────
  ...([
    ['php', 'Phenolphthalein', 'HIn-php', 'colourless below pH 8.2, pink above'],
    ['btb', 'Bromothymol blue', 'HIn-btb', 'yellow below pH 6, blue above 7.6'],
    ['mo', 'Methyl orange', 'HIn-mo', 'red below pH 3.1, yellow above 4.4'],
    ['mr', 'Methyl red', 'HIn-mr', 'red below pH 4.4, yellow above 6.2'],
    ['tb', 'Thymol blue', 'H2In-tb', 'red → yellow (pH 1.2–2.8), yellow → blue (pH 8.0–9.6)'],
    ['lit', 'Litmus', 'HIn-lit', 'red in acid, blue in base'],
  ] as const).map(([id, name, form, notes]) =>
    S({
      id: `ind_${id}`, name, formula: 'indicator dye', state: 's', mm: 318, density: 1.3, cp: 300, dHf: 0,
      dissolve: salt([[form, 1]], { K: 0.5, rate: 2 }), color: '#f4f4f4', form: 'powder', classes: ['indicator'],
      hazards: [], tier: 'B', hidden: true, notes,
    }),
  ),

  // ───────────── Gases ─────────────
  gas('O2', 'Oxygen', 'O₂', 32.0, 29.4, 0, ['oxidizer', 'compressed-gas'], { notes: 'Supports combustion: a glowing splint relights.' }),
  gas('N2', 'Nitrogen', 'N₂', 28.01, 29.1, 0, ['compressed-gas']),
  gas('H2', 'Hydrogen', 'H₂', 2.016, 28.8, 0, ['flammable', 'compressed-gas'], {
    flammable: { lfl: 0.04, ufl: 0.75, ait: 858 }, atoms: { H: 2 }, notes: 'Burns with a squeaky pop when mixed with air.',
  }),
  gas('He', 'Helium', 'He', 4.003, 20.8, 0, ['compressed-gas']),
  gas('Ar', 'Argon', 'Ar', 39.95, 20.8, 0, ['compressed-gas']),
  gas('CO2', 'Carbon dioxide', 'CO₂', 44.01, 37.1, -393.51, ['compressed-gas'], {
    dissolve: { from: 'g', products: [['H2CO3', 1]], water: -1, K: 0.034 },
    notes: 'Denser than air. Turns limewater milky. Dissolves in water as carbonic acid.',
  }),
  gas('CH4', 'Methane', 'CH₄', 16.04, 35.7, -74.6, ['flammable', 'compressed-gas'], {
    flammable: { lfl: 0.05, ufl: 0.15, ait: 810 }, atoms: { C: 1, H: 4 },
  }),
  gas('NH3', 'Ammonia', 'NH₃', 17.03, 35.1, -45.94, ['toxic', 'corrosive', 'compressed-gas'], {
    dissolve: { from: 'g', products: [['NH3(aq)', 1]], K: 59 }, classes: ['gas', 'base'],
    notes: 'Extremely soluble in water.',
  }),
  gas('Cl2', 'Chlorine', 'Cl₂', 70.9, 33.9, 0, ['toxic', 'oxidizer', 'compressed-gas'], {
    color: '#c8d84a', classes: ['gas', 'oxidizer'], notes: 'Yellow-green and highly toxic.',
  }),
  gas('NO2', 'Nitrogen dioxide', 'NO₂', 46.01, 37.2, 33.18, ['toxic', 'oxidizer'], {
    color: '#9a3b12', notes: 'Brown. Pairs up into colourless N₂O₄ when cooled.',
  }),
  gas('N2O4', 'Dinitrogen tetroxide', 'N₂O₄', 92.01, 79.2, 9.16, ['toxic', 'oxidizer'], { hidden: true }),
  gas('SO2', 'Sulfur dioxide', 'SO₂', 64.07, 39.9, -296.83, ['toxic'], {
    dissolve: { from: 'g', products: [['H2SO3', 1]], water: -1, K: 1.23 }, hidden: true,
  }),
  gas('CO', 'Carbon monoxide', 'CO', 28.01, 29.1, -110.53, ['toxic', 'flammable'], {
    flammable: { lfl: 0.125, ufl: 0.74, ait: 882 }, atoms: { C: 1, O: 1 }, hidden: true,
  }),
  gas('N2O', 'Nitrous oxide', 'N₂O', 44.01, 38.6, 82.05, ['oxidizer'], { hidden: true }),
  S({
    id: 'dry_ice', name: 'Dry ice', formula: 'CO₂(s)', state: 's', mm: 44.01, density: 1.56, cp: 47, dHf: -419.2, dHfGas: -393.51,
    bp: 194.7, color: '#f3f7fb', form: 'pellet', classes: ['gas'], hazards: ['cryogenic'], tier: 'A',
    notes: 'Sublimes at −78.5 °C without melting.',
  }),

  // Smoke particulates (world only)
  S({ id: 'smoke_nh4cl', name: 'Ammonium chloride smoke', formula: 'NH₄Cl(s)', state: 's', mm: 53.49, cp: 84, dHf: -314.4, classes: ['product'], hazards: [], tier: 'B', hidden: true }),
  S({ id: 'smoke_mgo', name: 'Magnesium oxide smoke', formula: 'MgO(s)', state: 's', mm: 40.3, cp: 37, dHf: -601.6, classes: ['product'], hazards: [], tier: 'B', hidden: true }),
  S({ id: 'smoke_p4o10', name: 'Phosphorus pentoxide smoke', formula: 'P₄O₁₀(s)', state: 's', mm: 283.9, cp: 211, dHf: -2984, classes: ['product'], hazards: ['corrosive'], tier: 'B', hidden: true }),
  S({ id: 'soot', name: 'Soot', formula: 'C', state: 's', mm: 12.011, cp: 8.5, dHf: 0, classes: ['product'], hazards: [], tier: 'B', hidden: true }),
];

SUBSTANCES.push(...elementSubstances(new Set(SUBSTANCES.map((s) => s.id))));
SUBSTANCES.push(...halideSubstances(new Set(SUBSTANCES.map((s) => s.id))));
SUBSTANCES.push(...oxideSubstances(SUBSTANCES));
SUBSTANCES.push(...anhydrousSubstances(SUBSTANCES));
SUBSTANCES.push(...CLASSIC_SUBSTANCES.filter((c) => !SUBSTANCES.some((s) => s.id === c.id)));
SUBSTANCES.push(...HX_GASES.filter((c) => !SUBSTANCES.some((s) => s.id === c.id)));
SUBSTANCES.push(...periodicSubstances(SUBSTANCES));
periodicDissolution(new Map(SUBSTANCES.map((s) => [s.id, s])));
SUBSTANCES.push(...organicSubstances(SUBSTANCES));
SUBSTANCES.push(...ACETYLENE_SUBSTANCES.filter((c) => !SUBSTANCES.some((s) => s.id === c.id)));
SUBSTANCES.push(...PHOSPHORUS_SUBSTANCES.filter((c) => !SUBSTANCES.some((s) => s.id === c.id)));
for (const s of SUBSTANCES) if (PHOSPHORUS_FIXES[s.id]) Object.assign(s, PHOSPHORUS_FIXES[s.id]);
SUBSTANCES.push(...alloySubstances(SUBSTANCES).filter((c) => !SUBSTANCES.some((s) => s.id === c.id)));
for (const m of X_MODULES) {
  for (const c of m.substances) {
    const existing = SUBSTANCES.find((s) => s.id === c.id);
    if (!existing) SUBSTANCES.push(c);
    else {
      if (!existing.dissolve && c.dissolve) {
        existing.dissolve = c.dissolve;
        existing.dHf = c.dHf;
      }
      if (existing.hidden && !c.hidden) Object.assign(existing, c);
    }
  }
}
