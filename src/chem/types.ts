// Core chemistry data types. Units: K, atm, mol, g, mL, kJ/mol (enthalpies), J/(mol·K) (heat capacities).

export type Phase = 's' | 'l' | 'g';

/** Hex colour plus the concentration (mol/L) at which a ~3 cm path shows exactly that colour. */
export interface ColorSpec {
  hex: string;
  ref: number;
}

/** A dissolved species: strong ion, a form of an acid–base system, or a complex. */
export interface AqSpecies {
  id: string;
  name: string;
  charge: number;
  /** Standard enthalpy of formation in water, kJ/mol. */
  dHf: number;
  color?: ColorSpec;
  /** Set for forms of an acid–base system. */
  system?: string;
  /** Deprotonation level within the system (0 = reference, fully protonated). */
  k?: number;
}

export interface AcidBaseSystem {
  id: string;
  name: string;
  /** Form ids from fully protonated (k = 0) to fully deprotonated. */
  forms: string[];
  /** pKa values at 25 °C, one per deprotonation step. */
  pKa: number[];
}

export interface Complex {
  id: string;
  metal: string;
  ligand: string;
  n: number;
  /** log10 of the overall formation constant at 25 °C. */
  logBeta: number;
  /** Enthalpy of complex formation, kJ/mol (approximate). */
  dH: number;
}

/** What an equilibrium dissolution produces. A ref is an aqueous species id, "H+", "OH-", "mol:<id>" or "org:<id>". */
export type ProductRef = string;

export interface Dissolution {
  /** Where the undissolved material sits. */
  from: 's' | 'mol' | 'g';
  products: [ProductRef, number][];
  /** Water released (+) or consumed (−) per mol dissolved (hydrates, CO2 + H2O → H2CO3). */
  water?: number;
  /** Solubility in g of anhydrous substance per 100 g water, as [°C, g] points. */
  solTable?: [number, number][];
  /** Equilibrium constant at 25 °C (Ksp, or per-atm constant for gases). Used when no table is given. */
  K?: number;
  /** Solubility in mol per kg water at 25 °C, converted to K (for fully miscible acids, ammonia and the like). */
  molal?: number;
  /** Supersaturation ratio needed before crystals form without a seed. */
  supersat?: number;
  /** Dissolution speed multiplier (1 = typical salt). */
  rate?: number;
}

export interface Flammability {
  lfl: number; // lower flammable limit, volume fraction
  ufl: number;
  ait: number; // autoignition temperature, K
}

export interface Antoine {
  // log10(P / mmHg) = A − B / (C + T/°C)
  A: number;
  B: number;
  C: number;
  tmin?: number; // °C validity hints (informational)
  tmax?: number;
}

export type ChemClass =
  | 'acid'
  | 'base'
  | 'salt'
  | 'metal'
  | 'nonmetal'
  | 'oxide'
  | 'solvent'
  | 'organic'
  | 'gas'
  | 'indicator'
  | 'oxidizer'
  | 'reducer'
  | 'material'
  | 'hydroxide'
  | 'carbonate'
  | 'sulfate'
  | 'nitrate'
  | 'halide'
  | 'phosphate'
  | 'complex'
  | 'product';

export type Hazard =
  | 'flammable'
  | 'oxidizer'
  | 'corrosive'
  | 'toxic'
  | 'harmful'
  | 'irritant'
  | 'environment'
  | 'water-reactive'
  | 'cryogenic'
  | 'compressed-gas'
  | 'health'
  | 'radioactive'
  | 'explosive';

/** A pure substance you can hold in a bottle. */
export interface Substance {
  id: string;
  name: string;
  formula: string;
  state: Phase; // at 25 °C, 1 atm
  mm: number; // g/mol
  density?: number; // g/mL (solids, liquids)
  cp: number; // J/(mol·K) in its standard state
  /** Standard enthalpy of formation in its standard state, kJ/mol. */
  dHf: number;
  /** Enthalpy of formation of the gas, kJ/mol (gives the heat of vaporisation). */
  dHfGas?: number;
  /** Enthalpy of formation when dissolved as a neutral molecule, kJ/mol. */
  dHfAq?: number;
  mp?: number; // K
  bp?: number; // K
  dHfus?: number; // kJ/mol
  antoine?: Antoine;
  /** Liquids: does it mix with water (lives in the polar phase) or form its own layer. */
  miscible?: boolean;
  /** van Laar constants with water: [ln γ∞ of this in water, ln γ∞ of water in this]. */
  vanLaar?: [number, number];
  dissolve?: Dissolution;
  flammable?: Flammability;
  /** Atom counts, used for combustion products. */
  atoms?: Record<string, number>;
  color?: string; // colour of the pure substance (solid or liquid)
  aqColor?: ColorSpec; // colour when dissolved as a molecule
  /** Default physical form for solids, sets surface area. */
  form?: 'powder' | 'crystals' | 'granules' | 'lump' | 'ribbon' | 'wire' | 'pellet' | 'foam' | 'wool';
  classes: ChemClass[];
  hazards: Hazard[];
  notes?: string;
  /** Data fidelity: A = hand-checked core, B = basic properties plus class defaults. */
  tier: 'A' | 'B';
  /** Hidden from the sidebar (reaction products that are not stock reagents). */
  hidden?: boolean;
  /** Set for the pure elements generated from the periodic table. */
  element?: { Z: number; group: string; radioactive: boolean };
  /** Sidebar group, for the generated compounds. */
  category?: string;
}

export interface ReagentPreset {
  id: string;
  name: string;
  /** Recipe per 1 mL (liquids) or per 1 g (solids) or per 1 mL of gas at 25 °C (gases). */
  kind: 'liquid' | 'solid' | 'gas';
  parts: { sub: string; mol: number }[];
  /** Mass of 1 mL of the preset (solutions/liquids). */
  density?: number;
  category: string;
  substance?: string; // the main substance, for hover info
  description?: string;
  defaultAmount: number; // mL, g or mL gas
}
