import { MM_WATER, SUB } from './registry';
import { SUBSTANCES } from './substances';

// Sidebar reagents: every stock substance plus common lab solutions.
// A recipe lists substances per unit (1 mL for liquids/solutions, 1 g for solids, 1 mL of gas at 25 °C and 1 atm).
// `dissolved: true` puts the solute straight into solution (its dissolution products), as it would be in the bottle.

export interface PresetPart {
  sub: string;
  mol: number;
  dissolved?: boolean;
}

export interface Preset {
  id: string;
  name: string;
  kind: 'liquid' | 'solid' | 'gas';
  category: string;
  parts: PresetPart[];
  substance: string; // for the hover card
  defaultAmount: number;
  unit: 'mL' | 'g';
  description?: string;
  /** Colour hint for the sidebar icon. */
  tint?: string;
}

const GAS_MOL_PER_ML = 1 / 24465; // ideal gas at 25 °C, 1 atm

/** Solution of `sub` at `molar` mol/L with solution density `density` g/mL. */
function molar(sub: string, M: number, density: number, extra: PresetPart[] = []): PresetPart[] {
  const s = SUB.get(sub)!;
  const soluteG = (M * s.mm) / 1000;
  const extraG = extra.reduce((a, p) => a + p.mol * SUB.get(p.sub)!.mm, 0);
  const waterG = density - soluteG - extraG;
  return [{ sub: 'water', mol: waterG / MM_WATER }, { sub, mol: M / 1000, dissolved: true }, ...extra];
}
/** Solution by weight fraction. */
function wt(sub: string, frac: number, density: number, dissolved = true): PresetPart[] {
  const s = SUB.get(sub)!;
  const soluteG = density * frac;
  return [{ sub: 'water', mol: (density - soluteG) / MM_WATER }, { sub, mol: soluteG / s.mm, dissolved }];
}

const CATEGORY_OF = (id: string): string => {
  const s = SUB.get(id)!;
  if (s.element) return s.element.group;
  if (s.category) return s.category;
  if (s.state === 'g') return 'Gases';
  if (s.classes.includes('metal')) return 'Metals';
  if (s.classes.includes('indicator')) return 'Indicators';
  if (s.classes.includes('solvent')) return 'Solvents';
  if (s.classes.includes('acid')) return 'Acids';
  if (s.classes.includes('base')) return 'Bases';
  if (s.classes.includes('nonmetal')) return 'Elements';
  if (s.classes.includes('oxide')) return 'Oxides';
  if (s.classes.includes('organic')) return 'Organics';
  if (s.classes.includes('salt') || s.classes.includes('hydroxide')) return 'Salts';
  return 'Materials';
};

const DEFAULT_SOLID_G: Record<string, number> = {
  galactose: 3, maltose: 3, lactose: 3, ribose: 2, glycine: 2, alanine: 2, citric: 3, tartaric: 3, succinic: 3, malonic: 3, lactic: 3, salicylic: 1, Hg: 5, Rb: 0.3, Cs: 0.3, Sr: 0.3, Ba: 0.5, Po: 0.001, Ra: 0.01, U: 5, Th: 5, Pu: 1, Cf: 0.001, Na: 0.3, K: 0.2, Li: 0.3, Ca: 0.5, Mg: 0.2, Ag: 1, Au: 1, Ga: 2, I2: 0.5, kmno4: 0.5, steel_wool: 1, P_red: 0.5, C: 1,
  dry_ice: 5, ice: 20, fe2o3: 5, wax: 5, cellulose: 0.5, starch: 0.5,
};

const SUBSTANCE_PRESETS: Preset[] = SUBSTANCES.filter((s) => !s.hidden).map((s) => ({
  id: s.id,
  name: s.name,
  kind: s.state === 'g' ? 'gas' : s.state === 'l' ? 'liquid' : 'solid',
  category: CATEGORY_OF(s.id),
  parts: [{ sub: s.id, mol: s.state === 'g' ? GAS_MOL_PER_ML : s.state === 'l' ? (s.density ?? 1) / s.mm : 1 / s.mm }],
  substance: s.id,
  defaultAmount: s.state === 'g' ? 100 : s.state === 'l' ? 10 : DEFAULT_SOLID_G[s.id] ?? 2,
  unit: s.state === 's' ? 'g' : 'mL',
  tint: s.color,
}));

const SOLUTIONS: Preset[] = [
  { id: 'hcl_1m', name: 'Hydrochloric acid 1 M', kind: 'liquid', category: 'Acids', parts: molar('hcl', 1, 1.016), substance: 'hcl', defaultAmount: 10, unit: 'mL' },
  { id: 'hcl_6m', name: 'Hydrochloric acid 6 M', kind: 'liquid', category: 'Acids', parts: molar('hcl', 6, 1.1), substance: 'hcl', defaultAmount: 10, unit: 'mL' },
  { id: 'hcl_conc', name: 'Hydrochloric acid 37 %', kind: 'liquid', category: 'Acids', parts: wt('hcl', 0.37, 1.18), substance: 'hcl', defaultAmount: 10, unit: 'mL', description: 'Concentrated; fumes HCl gas.' },
  { id: 'h2so4_1m', name: 'Sulfuric acid 1 M', kind: 'liquid', category: 'Acids', parts: molar('h2so4', 1, 1.06), substance: 'h2so4', defaultAmount: 10, unit: 'mL' },
  { id: 'h2so4_conc', name: 'Sulfuric acid 98 %', kind: 'liquid', category: 'Acids', parts: wt('h2so4', 0.98, 1.84, false), substance: 'h2so4', defaultAmount: 10, unit: 'mL', description: 'Concentrated. A strong dehydrating agent.' },
  { id: 'hno3_2m', name: 'Nitric acid 2 M', kind: 'liquid', category: 'Acids', parts: molar('hno3', 2, 1.065), substance: 'hno3', defaultAmount: 10, unit: 'mL' },
  { id: 'hno3_conc', name: 'Nitric acid 68 %', kind: 'liquid', category: 'Acids', parts: wt('hno3', 0.68, 1.41), substance: 'hno3', defaultAmount: 10, unit: 'mL' },
  { id: 'acetic_1m', name: 'Acetic acid 1 M', kind: 'liquid', category: 'Acids', parts: molar('acetic', 1, 1.007), substance: 'acetic', defaultAmount: 10, unit: 'mL' },
  { id: 'vinegar', name: 'Vinegar (5 % acetic acid)', kind: 'liquid', category: 'Acids', parts: wt('acetic', 0.05, 1.006), substance: 'acetic', defaultAmount: 20, unit: 'mL' },
  { id: 'h3po4_85', name: 'Phosphoric acid 85 %', kind: 'liquid', category: 'Acids', parts: wt('h3po4', 0.85, 1.685), substance: 'h3po4', defaultAmount: 5, unit: 'mL' },
  { id: 'naoh_01m', name: 'Sodium hydroxide 0.1 M', kind: 'liquid', category: 'Bases', parts: molar('naoh', 0.1, 1.004), substance: 'naoh', defaultAmount: 10, unit: 'mL' },
  { id: 'naoh_1m', name: 'Sodium hydroxide 1 M', kind: 'liquid', category: 'Bases', parts: molar('naoh', 1, 1.04), substance: 'naoh', defaultAmount: 10, unit: 'mL' },
  { id: 'nh3_2m', name: 'Ammonia solution 2 M', kind: 'liquid', category: 'Bases', parts: molar('NH3', 2, 0.983), substance: 'NH3', defaultAmount: 10, unit: 'mL' },
  { id: 'nh3_conc', name: 'Ammonia solution 25 %', kind: 'liquid', category: 'Bases', parts: wt('NH3', 0.25, 0.91), substance: 'NH3', defaultAmount: 10, unit: 'mL' },
  { id: 'limewater', name: 'Limewater', kind: 'liquid', category: 'Bases', parts: molar('caoh2', 0.021, 1.0), substance: 'caoh2', defaultAmount: 10, unit: 'mL', description: 'Saturated calcium hydroxide. Turns milky with CO₂.' },
  { id: 'na2co3_1m', name: 'Sodium carbonate 1 M', kind: 'liquid', category: 'Bases', parts: molar('na2co3', 1, 1.1), substance: 'na2co3', defaultAmount: 10, unit: 'mL' },
  { id: 'h2o2_3', name: 'Hydrogen peroxide 3 %', kind: 'liquid', category: 'Oxidisers', parts: wt('h2o2', 0.03, 1.01, false), substance: 'h2o2', defaultAmount: 20, unit: 'mL' },
  { id: 'h2o2_30', name: 'Hydrogen peroxide 30 %', kind: 'liquid', category: 'Oxidisers', parts: wt('h2o2', 0.3, 1.11, false), substance: 'h2o2', defaultAmount: 10, unit: 'mL' },
  { id: 'bleach', name: 'Bleach (5 % NaOCl)', kind: 'liquid', category: 'Oxidisers', parts: molar('naclo', 0.7, 1.08, [{ sub: 'naoh', mol: 0.0001, dissolved: true }, { sub: 'nacl', mol: 0.0007, dissolved: true }]), substance: 'naclo', defaultAmount: 10, unit: 'mL' },
  { id: 'kmno4_002m', name: 'Potassium permanganate 0.02 M', kind: 'liquid', category: 'Oxidisers', parts: molar('kmno4', 0.02, 1.0), substance: 'kmno4', defaultAmount: 10, unit: 'mL' },
  { id: 'cuso4_05m', name: 'Copper(II) sulfate 0.5 M', kind: 'liquid', category: 'Salt solutions', parts: molar('cuso4', 0.5, 1.08), substance: 'cuso4_5h2o', defaultAmount: 10, unit: 'mL' },
  { id: 'agno3_01m', name: 'Silver nitrate 0.1 M', kind: 'liquid', category: 'Salt solutions', parts: molar('agno3', 0.1, 1.013), substance: 'agno3', defaultAmount: 5, unit: 'mL' },
  { id: 'pbno32_05m', name: 'Lead(II) nitrate 0.5 M', kind: 'liquid', category: 'Salt solutions', parts: molar('pbno32', 0.5, 1.15), substance: 'pbno32', defaultAmount: 5, unit: 'mL' },
  { id: 'ki_05m', name: 'Potassium iodide 0.5 M', kind: 'liquid', category: 'Salt solutions', parts: molar('ki', 0.5, 1.06), substance: 'ki', defaultAmount: 5, unit: 'mL' },
  { id: 'kcl_2m', name: 'Potassium chloride 2 M', kind: 'liquid', category: 'Salt solutions', parts: molar('kcl', 2, 1.09), substance: 'kcl', defaultAmount: 10, unit: 'mL' },
  { id: 'nacl_1m', name: 'Sodium chloride 1 M', kind: 'liquid', category: 'Salt solutions', parts: molar('nacl', 1, 1.04), substance: 'nacl', defaultAmount: 10, unit: 'mL' },
  { id: 'brine', name: 'Saturated brine', kind: 'liquid', category: 'Salt solutions', parts: wt('nacl', 0.264, 1.2), substance: 'nacl', defaultAmount: 10, unit: 'mL' },
  { id: 'bacl2_05m', name: 'Barium chloride 0.5 M', kind: 'liquid', category: 'Salt solutions', parts: molar('bacl2_2h2o', 0.5, 1.09), substance: 'bacl2_2h2o', defaultAmount: 5, unit: 'mL' },
  { id: 'fecl3_05m', name: 'Iron(III) chloride 0.5 M', kind: 'liquid', category: 'Salt solutions', parts: molar('fecl3_6h2o', 0.5, 1.07, [{ sub: 'hcl', mol: 0.0001, dissolved: true }]), substance: 'fecl3_6h2o', defaultAmount: 5, unit: 'mL' },
  { id: 'feso4_05m', name: 'Iron(II) sulfate 0.5 M (acidified)', kind: 'liquid', category: 'Salt solutions', parts: molar('feso4_7h2o', 0.5, 1.08, [{ sub: 'h2so4', mol: 0.0005, dissolved: true }]), substance: 'feso4_7h2o', defaultAmount: 5, unit: 'mL' },
  { id: 'na2s2o3_01m', name: 'Sodium thiosulfate 0.1 M', kind: 'liquid', category: 'Salt solutions', parts: molar('na2s2o3_5h2o', 0.1, 1.01), substance: 'na2s2o3_5h2o', defaultAmount: 10, unit: 'mL' },
  { id: 'kscn_05m', name: 'Potassium thiocyanate 0.5 M', kind: 'liquid', category: 'Salt solutions', parts: molar('kscn', 0.5, 1.02), substance: 'kscn', defaultAmount: 5, unit: 'mL' },
  { id: 'cocl2_05m', name: 'Cobalt(II) chloride 0.5 M', kind: 'liquid', category: 'Salt solutions', parts: molar('cocl2_6h2o', 0.5, 1.06), substance: 'cocl2_6h2o', defaultAmount: 5, unit: 'mL' },
  { id: 'niso4_05m', name: 'Nickel(II) sulfate 0.5 M', kind: 'liquid', category: 'Salt solutions', parts: molar('niso4_6h2o', 0.5, 1.07), substance: 'niso4_6h2o', defaultAmount: 5, unit: 'mL' },
  { id: 'cdso4_05m', name: 'Cadmium sulfate 0.5 M', kind: 'liquid', category: 'Salt solutions', parts: molar('cdso4', 0.5, 1.09), substance: 'cdso4', defaultAmount: 5, unit: 'mL' },
  { id: 'cacl2_1m', name: 'Calcium chloride 1 M', kind: 'liquid', category: 'Salt solutions', parts: molar('cacl2', 1, 1.08), substance: 'cacl2', defaultAmount: 10, unit: 'mL' },
  { id: 'mgso4_1m', name: 'Magnesium sulfate 1 M', kind: 'liquid', category: 'Salt solutions', parts: molar('mgso4_7h2o', 1, 1.12), substance: 'mgso4_7h2o', defaultAmount: 10, unit: 'mL' },
  { id: 'starch_sol', name: 'Starch solution 1 %', kind: 'liquid', category: 'Indicators', parts: wt('starch', 0.01, 1.0), substance: 'starch', defaultAmount: 2, unit: 'mL', description: 'Turns blue-black with iodine.' },
  { id: 'php_sol', name: 'Phenolphthalein solution', kind: 'liquid', category: 'Indicators', parts: [{ sub: 'ethanol', mol: 0.0105 }, { sub: 'water', mol: 0.0135 }, { sub: 'ind_php', mol: 3e-5, dissolved: true }], substance: 'ind_php', defaultAmount: 0.5, unit: 'mL', description: 'Colourless in acid, pink above pH ~8.2.' },
  { id: 'btb_sol', name: 'Bromothymol blue solution', kind: 'liquid', category: 'Indicators', parts: [{ sub: 'water', mol: 0.0553 }, { sub: 'ind_btb', mol: 6e-5, dissolved: true }], substance: 'ind_btb', defaultAmount: 0.5, unit: 'mL' },
  { id: 'mo_sol', name: 'Methyl orange solution', kind: 'liquid', category: 'Indicators', parts: [{ sub: 'water', mol: 0.0553 }, { sub: 'ind_mo', mol: 4e-5, dissolved: true }], substance: 'ind_mo', defaultAmount: 0.5, unit: 'mL' },
  { id: 'litmus_sol', name: 'Litmus solution', kind: 'liquid', category: 'Indicators', parts: [{ sub: 'water', mol: 0.0553 }, { sub: 'ind_lit', mol: 8e-5, dissolved: true }], substance: 'ind_lit', defaultAmount: 0.5, unit: 'mL' },
  {
    id: 'universal', name: 'Universal indicator', kind: 'liquid', category: 'Indicators',
    parts: [{ sub: 'ethanol', mol: 0.008 }, { sub: 'water', mol: 0.03 }, { sub: 'ind_tb', mol: 3e-5, dissolved: true }, { sub: 'ind_mr', mol: 3e-5, dissolved: true }, { sub: 'ind_btb', mol: 6e-5, dissolved: true }, { sub: 'ind_php', mol: 6e-5, dissolved: true }],
    substance: 'ind_btb', defaultAmount: 0.5, unit: 'mL', description: 'Mix of four indicators: red (acid) through green (neutral) to purple (alkaline).',
  },
  { id: 'vodka', name: 'Ethanol 40 % (vodka)', kind: 'liquid', category: 'Solvents', parts: wt('ethanol', 0.34, 0.95, false), substance: 'ethanol', defaultAmount: 50, unit: 'mL', description: 'Try distilling it.' },
  { id: 'rubbing', name: 'Isopropanol 70 %', kind: 'liquid', category: 'Solvents', parts: wt('isopropanol', 0.65, 0.88, false), substance: 'isopropanol', defaultAmount: 20, unit: 'mL' },
];

export const PRESETS: Preset[] = [...SUBSTANCE_PRESETS, ...SOLUTIONS];
export const PRESET_BY_ID = new Map(PRESETS.map((p) => [p.id, p]));

export const CATEGORIES = [
  'Acids', 'Bases', 'Salts', 'Salt solutions', 'Oxidisers', 'Metals', 'Elements', 'Alkali metals', 'Alkaline earths', 'Transition metals', 'Post-transition metals', 'Metalloids',
  'Nonmetals', 'Halogens', 'Noble gases', 'Lanthanides', 'Actinides', 'Superheavy elements', 'Radioactive', 'Halides', 'Sulfides', 'Hydrides', 'Nitrides', 'Carbides', 'Organic chemicals', 'Synthesis route', 'Organic salts and solids', 'Polymers', 'Oxides', 'Solvents', 'Organics', 'Indicators', 'Gases', 'Materials',
];
