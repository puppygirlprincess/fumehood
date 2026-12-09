import { combustion, dHfAqTerm, parseTerm, R, SUB, type PTerm } from './registry';
import { SUBSTANCES } from './substances';
import { HALIDES, HALOGEN_SUB } from './halogens';
import { DEHYDRATION_T, HYDRATE_PAIRS } from './hydrates';
import { CLASSIC_RULES } from './classics';
import { periodicRules } from './periodic';
import { organicRules } from './organic';
import { phosphorusRules } from './phosphorus';
import { halideAgentRules } from './halideagents';
import { familyRules } from './families';
import { acetyleneRules } from './acetylene';
import { alloyRules } from './alloys';
import { oxAcidRules } from './oxacids';
import { GENERATED_OXIDES, IONS, OXIDES, OXIDE_ID } from './elementchem';
import { X_MODULES } from './x_index';

// Kinetic reaction rules. Terms are phase-qualified:
//   s:<substance>   undissolved solid            aq:<species>  dissolved (H+, OH-, H2O, ions, acid/base forms)
//   mol:<substance> dissolved molecule / polar liquid    org:<substance> organic layer    g:<substance> gas    cx:<complex>
// Rate (mol/s) = k(T) · Π(concentration^order) · (surface of the solid term, or the phase volume in L).
// Concentrations: mol/L in their phase; gases use partial pressure in atm.

export interface RuleTerm {
  ref: string;
  nu: number;
  order?: number;
}

export interface RuleSpec {
  id: string;
  name: string;
  equation: string;
  reactants: RuleTerm[];
  products: RuleTerm[];
  catalysts?: RuleTerm[];
  A: number;
  Ea: number; // kJ/mol
  /** Upper limit on k (mass-transfer limit), same units as k. */
  kmax?: number;
  /** Fraction of the reaction heat that stays in the vessel (the rest leaves as light and hot gas). */
  heatFraction?: number;
  dry?: boolean; // only when no liquid water is present
  maxPH?: number;
  minPH?: number;
  /** Equilibrium constant on mole numbers for reversible reactions. */
  K?: number;
  kind?: 'combustion' | 'decomposition' | 'redox' | 'acid-metal' | 'water-metal' | 'displacement' | 'catalytic' | 'organic' | 'dehydration' | 'thermite' | 'halogenation';
  /** Rate uses a hot-spot temperature when something is already burning in the vessel. */
  ignitable?: boolean;
  /** Visual flame colour while it runs. */
  flame?: string;
  /** Hot-spot strength for alkali metals (fraction of reaction power concentrated at the surface). */
  hotspot?: number;
  explain?: string;
}

export interface Rule extends RuleSpec {
  r: PTerm[];
  p: PTerm[];
  c: PTerm[];
  rOrders: number[];
  cOrders: number[];
  /** Reaction enthalpy, kJ per unit extent. */
  dH: number;
  solidTerm: number; // index into reactants of the surface-providing solid, −1 if none
  solidCat: number; // index into catalysts, −1 if none
}

/** k at Tref → pre-exponential factor. */
const arr = (kRef: number, Tref: number, Ea: number) => ({ A: kRef * Math.exp((Ea * 1000) / (R * Tref)), Ea });

const SPECS: RuleSpec[] = [];

// ── Metals with acids, water and other metal ions (electrochemical series) ──
interface MetalData {
  id: string;
  ion: string;
  n: number;
  E: number;
  kAcid: number; // k at 25 °C, 1 M H+, unit surface
  EaAcid: number;
  kWater?: number;
  hotspot?: number;
  flame?: string;
}
const METALS: MetalData[] = [
  { id: 'K', ion: 'K+', n: 1, E: -2.93, kAcid: 0.5, EaAcid: 20, kWater: 0.12, hotspot: 1.0, flame: '#c58cff' },
  { id: 'Na', ion: 'Na+', n: 1, E: -2.71, kAcid: 0.3, EaAcid: 20, kWater: 0.04, hotspot: 0.45, flame: '#ffb22e' },
  { id: 'Li', ion: 'Li+', n: 1, E: -3.04, kAcid: 0.05, EaAcid: 25, kWater: 0.006, hotspot: 0.1, flame: '#ff3b3b' },
  { id: 'Ca', ion: 'Ca2+', n: 2, E: -2.87, kAcid: 0.02, EaAcid: 25, kWater: 0.0015, hotspot: 0.05 },
  { id: 'Rb', ion: 'Rb+', n: 1, E: -2.98, kAcid: 0.6, EaAcid: 20, kWater: 0.2, hotspot: 1.0, flame: '#b8284e' },
  { id: 'Cs', ion: 'Cs+', n: 1, E: -3.03, kAcid: 0.8, EaAcid: 20, kWater: 0.35, hotspot: 1.0, flame: '#7a8cff' },
  { id: 'Sr', ion: 'Sr2+', n: 2, E: -2.9, kAcid: 0.03, EaAcid: 25, kWater: 0.004, hotspot: 0.08, flame: '#ff3a3a' },
  { id: 'Ba', ion: 'Ba2+', n: 2, E: -2.91, kAcid: 0.03, EaAcid: 25, kWater: 0.003, hotspot: 0.06, flame: '#9be36b' },
  { id: 'Ra', ion: 'Ra2+', n: 2, E: -2.92, kAcid: 0.03, EaAcid: 25, kWater: 0.003, hotspot: 0.06, flame: '#ff4d6a' },
  { id: 'Be', ion: 'Be2+', n: 2, E: -1.85, kAcid: 1e-5, EaAcid: 60 },
  { id: 'Cd', ion: 'Cd2+', n: 2, E: -0.4, kAcid: 5e-5, EaAcid: 50 },
  { id: 'Mg', ion: 'Mg2+', n: 2, E: -2.37, kAcid: 0.006, EaAcid: 30 },
  { id: 'Al', ion: 'Al3+', n: 3, E: -1.66, kAcid: 2e-5, EaAcid: 70 },
  { id: 'Zn', ion: 'Zn2+', n: 2, E: -0.76, kAcid: 4e-4, EaAcid: 40 },
  { id: 'Fe', ion: 'Fe2+', n: 2, E: -0.44, kAcid: 1.2e-4, EaAcid: 45 },
  { id: 'steel_wool', ion: 'Fe2+', n: 2, E: -0.44, kAcid: 1.2e-4, EaAcid: 45 },
  { id: 'Ni', ion: 'Ni2+', n: 2, E: -0.25, kAcid: 1e-5, EaAcid: 50 },
  { id: 'Sn', ion: 'Sn2+', n: 2, E: -0.14, kAcid: 2e-5, EaAcid: 50 },
  { id: 'Pb', ion: 'Pb2+', n: 2, E: -0.13, kAcid: 3e-6, EaAcid: 50 },
  { id: 'Cu', ion: 'Cu2+', n: 2, E: 0.34, kAcid: 0, EaAcid: 0 },
  { id: 'Ag', ion: 'Ag+', n: 1, E: 0.8, kAcid: 0, EaAcid: 0 },
  { id: 'Au', ion: 'Au3+', n: 3, E: 1.5, kAcid: 0, EaAcid: 0 },
];
// The rest of the metals: rare earths, actinides, manganese, cobalt, chromium, indium, thallium.
for (const r of IONS) if (SUB.has(r.el)) METALS.push({ id: r.el, ion: r.ion, n: r.n, E: r.E, kAcid: r.kAcid, EaAcid: r.Ea, kWater: r.kWater });
const DEPOSIT: Record<string, string> = {
  'Cu2+': 'Cu', 'Ag+': 'Ag', 'Pb2+': 'Pb', 'Sn2+': 'Sn', 'Ni2+': 'Ni', 'Fe2+': 'Fe', 'Zn2+': 'Zn', 'Cd2+': 'Cd', 'Co2+': 'Co', 'In3+': 'In', 'Tl+': 'Tl',
};

for (const m of METALS) {
  const name = SUB.get(m.id)!.name;
  if (m.kAcid > 0) {
    SPECS.push({
      id: `acid_${m.id}`,
      name: `${name} dissolving in acid`,
      equation: `${m.id === 'steel_wool' ? 'Fe' : m.id} + ${m.n === 1 ? '' : m.n}H⁺ → ${m.ion.replace('+', '⁺')} + ${m.n / 2 === 0.5 ? '½' : m.n / 2 === 1 ? '' : m.n / 2 === 1.5 ? '1½' : m.n / 2}H₂`,
      reactants: [{ ref: `s:${m.id}`, nu: 1 }, { ref: 'aq:H+', nu: m.n, order: 1 }],
      products: [{ ref: `aq:${m.ion}`, nu: 1 }, { ref: 'g:H2', nu: m.n / 2 }],
      ...arr(m.kAcid, 298.15, m.EaAcid),
      kind: 'acid-metal',
      hotspot: m.hotspot,
      flame: m.flame,
    });
  }
  if (m.kWater) {
    SPECS.push({
      id: `water_${m.id}`,
      name: `${name} reacting with water`,
      equation: `${m.n === 2 ? '' : '2'}${m.id} + 2H₂O → ${m.n === 2 ? '' : '2'}${m.ion.replace('2+', '²⁺').replace('+', '⁺')} + 2OH⁻ + H₂`,
      reactants: [{ ref: `s:${m.id}`, nu: 1 }, { ref: 'aq:H2O', nu: m.n }],
      products: [{ ref: `aq:${m.ion}`, nu: 1 }, { ref: 'aq:OH-', nu: m.n }, { ref: 'g:H2', nu: m.n / 2 }],
      ...arr(m.kWater, 298.15, 25),
      kmax: m.kWater * 6,
      kind: 'water-metal',
      hotspot: m.hotspot,
      flame: m.flame,
      explain: 'Alkali metals push electrons onto water, releasing hydrogen and leaving a hydroxide solution.',
    });
  }
}
// Metals burning in the halogens: 2 M + n X₂ → 2 MXₙ. Very exothermic; aluminium in bromine starts slowly (its oxide skin),
// warms itself and runs away; the alkali metals go at once.
const HAL_K: Record<string, [number, number, string]> = {
  Li: [0.5, 25, '#ff3b3b'], Na: [0.5, 25, '#ffb22e'], K: [0.5, 25, '#c58cff'], Ca: [0.3, 30, '#ff7a3a'], Mg: [0.02, 40, '#fff2c0'],
  Al: [1e-3, 60, '#ffe9b0'], Zn: [5e-3, 50, '#bfe3ff'], Fe: [2e-3, 55, '#ffcf8a'], Cu: [5e-4, 55, '#9be3b0'],
};
for (const [m, x, n, id] of HALIDES) {
  const [k0, Ea, flame] = HAL_K[m];
  const ref = x === 'Cl' ? 'g:Cl2' : x === 'Br' ? 'org:bromine' : 's:I2';
  const kScale = x === 'Cl' ? 20 : x === 'Br' ? 1 : 0.2;
  for (const solid of m === 'Fe' ? ['Fe', 'steel_wool'] : [m]) {
    SPECS.push({
      id: `hal_${solid}_${x}`,
      name: `${SUB.get(solid)!.name} burning in ${SUB.get(HALOGEN_SUB[x])!.name.toLowerCase()}`,
      equation: `2${m} + ${n}${x}₂ → 2${m}${x}${n > 1 ? n : ''}`,
      reactants: [{ ref: `s:${solid}`, nu: 2 }, { ref, nu: n, order: x === 'I' ? undefined : 1 }],
      products: [{ ref: `s:${id}`, nu: 2 }],
      ...arr(k0 * kScale, 298.15, Ea), kmax: 0.5, kind: 'halogenation', hotspot: ['Li', 'Na', 'K', 'Ca'].includes(m) ? 0.5 : 0.25, flame,
      explain: 'A metal and a halogen combine directly, releasing a great deal of heat: the metal can glow white-hot and the halogen vapour boils off in clouds.',
    });
  }
}
// Displacement: a more reactive metal reduces the ions of a less reactive one.
for (const m of METALS) {
  if (m.kWater) continue; // alkali/alkaline-earth metals react with the water instead
  for (const ion of Object.keys(DEPOSIT)) {
    const target = METALS.find((x) => x.ion === ion && x.id === DEPOSIT[ion])!;
    if (target.E <= m.E) continue;
    if (target.id === m.id || (m.id === 'steel_wool' && target.id === 'Fe')) continue;
    // a·n_m = b·n_target electrons
    const nT = target.n;
    const a = nT;
    const b = m.n;
    const g = gcd(a, b);
    const sa = a / g;
    const sb = b / g;
    const base = Math.max(m.kAcid, 1e-5);
    SPECS.push({
      id: `disp_${m.id}_${target.id}`,
      name: `${SUB.get(m.id)!.name} displacing ${SUB.get(target.id)!.name.toLowerCase()}`,
      equation: `${sa > 1 ? sa : ''}${m.id === 'steel_wool' ? 'Fe' : m.id} + ${sb > 1 ? sb : ''}${ion} → ${sa > 1 ? sa : ''}${m.ion} + ${sb > 1 ? sb : ''}${target.id}`,
      reactants: [{ ref: `s:${m.id}`, nu: sa }, { ref: `aq:${ion}`, nu: sb, order: 1 }],
      products: [{ ref: `aq:${m.ion}`, nu: sa }, { ref: `s:${target.id}`, nu: sb }],
      ...arr(Math.min(0.02, base * 8 + 1.5e-3 * (target.E - m.E)), 298.15, 35),
      kind: 'displacement',
    });
  }
}
function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

SPECS.push(
  {
    id: 'mg_hot_water', name: 'Magnesium with hot water', equation: 'Mg + 2H₂O → Mg²⁺ + 2OH⁻ + H₂',
    reactants: [{ ref: 's:Mg', nu: 1 }, { ref: 'aq:H2O', nu: 2 }], products: [{ ref: 'aq:Mg2+', nu: 1 }, { ref: 'aq:OH-', nu: 2 }, { ref: 'g:H2', nu: 1 }],
    ...arr(2e-6, 298.15, 65), kind: 'water-metal',
  },
  {
    id: 'al_naoh', name: 'Aluminium dissolving in alkali', equation: '2Al + 2OH⁻ + 6H₂O → 2[Al(OH)₄]⁻ + 3H₂',
    reactants: [{ ref: 's:Al', nu: 1 }, { ref: 'aq:OH-', nu: 1, order: 1 }, { ref: 'aq:H2O', nu: 3 }],
    products: [{ ref: 'cx:[Al(OH)4]-', nu: 1 }, { ref: 'g:H2', nu: 1.5 }], ...arr(3e-3, 298.15, 45), kind: 'redox',
  },
  {
    id: 'cu_hno3', name: 'Copper with concentrated nitric acid', equation: 'Cu + 4H⁺ + 2NO₃⁻ → Cu²⁺ + 2NO₂ + 2H₂O',
    reactants: [{ ref: 's:Cu', nu: 1 }, { ref: 'aq:H+', nu: 4, order: 2 }, { ref: 'aq:NO3-', nu: 2, order: 1 }],
    products: [{ ref: 'aq:Cu2+', nu: 1 }, { ref: 'g:NO2', nu: 2 }, { ref: 'aq:H2O', nu: 2 }], ...arr(3e-5, 298.15, 40), kind: 'redox',
    explain: 'Nitrate is the oxidiser here, not H⁺: copper is below hydrogen in the reactivity series.',
  },
  // Hydrogen peroxide decomposition, uncatalysed and catalysed.
  {
    id: 'h2o2_slow', name: 'Hydrogen peroxide decomposing', equation: '2H₂O₂ → 2H₂O + O₂',
    reactants: [{ ref: 'mol:h2o2', nu: 1, order: 1 }], products: [{ ref: 'aq:H2O', nu: 1 }, { ref: 'g:O2', nu: 0.5 }],
    ...arr(2e-7, 298.15, 75), kind: 'catalytic',
  },
  {
    id: 'h2o2_mno2', name: 'MnO₂-catalysed peroxide decomposition', equation: '2H₂O₂ → 2H₂O + O₂ (MnO₂ catalyst)',
    reactants: [{ ref: 'mol:h2o2', nu: 1, order: 1 }], products: [{ ref: 'aq:H2O', nu: 1 }, { ref: 'g:O2', nu: 0.5 }],
    catalysts: [{ ref: 's:mno2', nu: 0, order: 1 }], ...arr(0.6, 298.15, 40), kind: 'catalytic',
  },
  {
    id: 'h2o2_iodide', name: 'Iodide-catalysed peroxide decomposition', equation: '2H₂O₂ → 2H₂O + O₂ (I⁻ catalyst)',
    reactants: [{ ref: 'mol:h2o2', nu: 1, order: 1 }], products: [{ ref: 'aq:H2O', nu: 1 }, { ref: 'g:O2', nu: 0.5 }],
    catalysts: [{ ref: 'aq:I-', nu: 0, order: 1 }], ...arr(0.012, 298.15, 56), kind: 'catalytic', minPH: 5,
  },
  {
    id: 'h2o2_fe3', name: 'Iron(III)-catalysed peroxide decomposition', equation: '2H₂O₂ → 2H₂O + O₂ (Fe³⁺ catalyst)',
    reactants: [{ ref: 'mol:h2o2', nu: 1, order: 1 }], products: [{ ref: 'aq:H2O', nu: 1 }, { ref: 'g:O2', nu: 0.5 }],
    catalysts: [{ ref: 'aq:Fe3+', nu: 0, order: 1 }], ...arr(0.004, 298.15, 50), kind: 'catalytic',
  },
  // Permanganate redox (titrations).
  {
    id: 'mno4_fe2', name: 'Permanganate oxidising iron(II)', equation: 'MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O',
    reactants: [{ ref: 'aq:MnO4-', nu: 1, order: 1 }, { ref: 'aq:Fe2+', nu: 5, order: 1 }, { ref: 'aq:H+', nu: 8, order: 1 }],
    products: [{ ref: 'aq:Mn2+', nu: 1 }, { ref: 'aq:Fe3+', nu: 5 }, { ref: 'aq:H2O', nu: 4 }], ...arr(800, 298.15, 30), kind: 'redox',
  },
  {
    id: 'mno4_h2o2', name: 'Permanganate oxidising peroxide', equation: '2MnO₄⁻ + 5H₂O₂ + 6H⁺ → 2Mn²⁺ + 5O₂ + 8H₂O',
    reactants: [{ ref: 'aq:MnO4-', nu: 2, order: 1 }, { ref: 'mol:h2o2', nu: 5, order: 1 }, { ref: 'aq:H+', nu: 6, order: 1 }],
    products: [{ ref: 'aq:Mn2+', nu: 2 }, { ref: 'g:O2', nu: 5 }, { ref: 'aq:H2O', nu: 8 }], ...arr(60, 298.15, 35), kind: 'redox',
  },
  {
    id: 'mno4_ox', name: 'Permanganate oxidising oxalic acid', equation: '2MnO₄⁻ + 5H₂C₂O₄ + 6H⁺ → 2Mn²⁺ + 10CO₂ + 8H₂O',
    reactants: [{ ref: 'aq:MnO4-', nu: 2, order: 1 }, { ref: 'aq:H2C2O4', nu: 5, order: 1 }, { ref: 'aq:H+', nu: 6 }, { ref: 'aq:H2O', nu: 2 }],
    products: [{ ref: 'aq:Mn2+', nu: 2 }, { ref: 'aq:H2CO3', nu: 10 }], ...arr(0.03, 298.15, 70), kind: 'redox',
    explain: 'Slow when cold; Mn²⁺ produced by the reaction catalyses it, so it speeds up once started.',
  },
  {
    id: 'mno4_ox_cat', name: 'Mn²⁺-catalysed permanganate/oxalate', equation: '2MnO₄⁻ + 5H₂C₂O₄ + 6H⁺ → 2Mn²⁺ + 10CO₂ + 8H₂O (Mn²⁺)',
    reactants: [{ ref: 'aq:MnO4-', nu: 2, order: 1 }, { ref: 'aq:H2C2O4', nu: 5, order: 1 }, { ref: 'aq:H+', nu: 6 }, { ref: 'aq:H2O', nu: 2 }],
    products: [{ ref: 'aq:Mn2+', nu: 2 }, { ref: 'aq:H2CO3', nu: 10 }], catalysts: [{ ref: 'aq:Mn2+', nu: 0, order: 1 }],
    ...arr(400, 298.15, 60), kind: 'redox',
  },
  // Iodine chemistry (iodine clock pieces).
  {
    id: 'h2o2_i', name: 'Peroxide oxidising iodide', equation: 'H₂O₂ + 2I⁻ + 2H⁺ → I₂ + 2H₂O',
    reactants: [{ ref: 'mol:h2o2', nu: 1, order: 1 }, { ref: 'aq:I-', nu: 2, order: 1 }, { ref: 'aq:H+', nu: 2 }],
    products: [{ ref: 'mol:I2', nu: 1 }, { ref: 'aq:H2O', nu: 2 }], ...arr(0.02, 298.15, 56), kind: 'redox', maxPH: 5,
  },
  {
    id: 'i2_s2o3', name: 'Thiosulfate reducing iodine', equation: 'I₂ + 2S₂O₃²⁻ → 2I⁻ + S₄O₆²⁻',
    reactants: [{ ref: 'mol:I2', nu: 1, order: 1 }, { ref: 'aq:S2O3^2-', nu: 2, order: 1 }],
    products: [{ ref: 'aq:I-', nu: 2 }, { ref: 'aq:S4O6^2-', nu: 1 }], ...arr(2e4, 298.15, 20), kind: 'redox',
  },
  {
    id: 'i2_ascorbic', name: 'Vitamin C reducing iodine', equation: 'I₂ + C₆H₈O₆ → 2I⁻ + 2H⁺ + C₆H₆O₆',
    reactants: [{ ref: 'mol:I2', nu: 1, order: 1 }, { ref: 'mol:ascorbic', nu: 1, order: 1 }],
    products: [{ ref: 'aq:I-', nu: 2 }, { ref: 'aq:H+', nu: 2 }, { ref: 'mol:dehydroascorbic', nu: 1 }], ...arr(800, 298.15, 25), kind: 'redox',
  },
  {
    id: 'bleach_acid', name: 'Bleach releasing chlorine with acid', equation: 'HOCl + Cl⁻ + H⁺ → Cl₂ + H₂O',
    reactants: [{ ref: 'aq:HOCl', nu: 1, order: 1 }, { ref: 'aq:Cl-', nu: 1, order: 1 }, { ref: 'aq:H+', nu: 1, order: 1 }],
    products: [{ ref: 'g:Cl2', nu: 1 }, { ref: 'aq:H2O', nu: 1 }], ...arr(2e3, 298.15, 30), kind: 'redox',
    explain: 'Never mix bleach with acids: the hypochlorite and chloride combine into toxic chlorine gas.',
  },
  // Halogens in water: X₂ + H₂O ⇌ H⁺ + X⁻ + HOX. K is on mole numbers, tuned so a saturated solution reaches roughly the
  // textbook concentration (bromine water is about pH 3–4, chlorine water about pH 2).
  {
    id: 'br2_water', name: 'Bromine in water', equation: 'Br₂ + H₂O ⇌ H⁺ + Br⁻ + HOBr',
    reactants: [{ ref: 'org:bromine', nu: 1, order: 1 }, { ref: 'aq:H2O', nu: 1 }],
    products: [{ ref: 'aq:H+', nu: 1 }, { ref: 'aq:Br-', nu: 1 }, { ref: 'aq:HOBr', nu: 1 }],
    ...arr(2e-5, 298.15, 30), K: 5e-12, kind: 'redox',
    explain: 'Bromine reacts a little with water, making hydrobromic and hypobromous acid: bromine water is acidic and bleaches.',
  },
  {
    id: 'cl2_water', name: 'Chlorine in water', equation: 'Cl₂ + H₂O ⇌ H⁺ + Cl⁻ + HOCl',
    reactants: [{ ref: 'g:Cl2', nu: 1, order: 1 }, { ref: 'aq:H2O', nu: 1 }],
    products: [{ ref: 'aq:H+', nu: 1 }, { ref: 'aq:Cl-', nu: 1 }, { ref: 'aq:HOCl', nu: 1 }],
    ...arr(1e-2, 298.15, 30), K: 5e-7, kind: 'redox',
    explain: 'Chlorine reacts with water, making hydrochloric and hypochlorous acid: chlorine water is acidic and bleaches.',
  },
  // Organic
  {
    id: 'esterification', name: 'Fischer esterification', equation: 'C₂H₅OH + CH₃COOH ⇌ CH₃COOC₂H₅ + H₂O (H⁺)',
    reactants: [{ ref: 'mol:ethanol', nu: 1, order: 1 }, { ref: 'aq:CH3COOH', nu: 1, order: 1 }],
    products: [{ ref: 'org:ethyl_acetate', nu: 1 }, { ref: 'aq:H2O', nu: 1 }], catalysts: [{ ref: 'aq:H+', nu: 0, order: 1 }],
    ...arr(2e-5, 298.15, 50), K: 4, kind: 'organic', explain: 'Acid-catalysed and reversible (K ≈ 4); heating speeds it up.',
  },
  {
    id: 'sugar_h2so4', name: 'Sulfuric acid dehydrating sugar', equation: 'C₁₂H₂₂O₁₁ → 12C + 11H₂O (conc. H₂SO₄)',
    reactants: [{ ref: 's:sucrose', nu: 1 }], products: [{ ref: 's:carbon_foam', nu: 12 }, { ref: 'aq:H2O', nu: 11 }],
    catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 2 }], ...arr(6e-5, 298.15, 45), kmax: 0.05, kind: 'dehydration',
    explain: 'Concentrated sulfuric acid pulls water out of the sugar; the heat boils it and the steam puffs the carbon up.',
  },
  {
    id: 'glucose_h2so4', name: 'Sulfuric acid dehydrating glucose', equation: 'C₆H₁₂O₆ → 6C + 6H₂O (conc. H₂SO₄)',
    reactants: [{ ref: 's:glucose', nu: 1 }], products: [{ ref: 's:carbon_foam', nu: 6 }, { ref: 'aq:H2O', nu: 6 }],
    catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 2 }], ...arr(5e-5, 298.15, 45), kmax: 0.05, kind: 'dehydration',
  },
  // Thermal decompositions
  {
    id: 'dec_caco3', name: 'Limestone decomposing', equation: 'CaCO₃ → CaO + CO₂',
    reactants: [{ ref: 's:caco3', nu: 1 }], products: [{ ref: 's:cao', nu: 1 }, { ref: 'g:CO2', nu: 1 }], ...arr(0.01, 1173, 180), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_nahco3', name: 'Baking soda decomposing', equation: '2NaHCO₃ → Na₂CO₃ + H₂O + CO₂',
    reactants: [{ ref: 's:nahco3', nu: 2 }], products: [{ ref: 's:na2co3', nu: 1 }, { ref: 'g:water', nu: 1 }, { ref: 'g:CO2', nu: 1 }],
    ...arr(0.01, 433, 100), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_cuso4_5h2o', name: 'Blue vitriol losing its water', equation: 'CuSO₄·5H₂O → CuSO₄ + 5H₂O',
    reactants: [{ ref: 's:cuso4_5h2o', nu: 1 }], products: [{ ref: 's:cuso4', nu: 1 }, { ref: 'g:water', nu: 5 }],
    ...arr(0.02, 405, 80), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_cocl2', name: 'Cobalt chloride losing its water', equation: 'CoCl₂·6H₂O → CoCl₂ + 6H₂O',
    reactants: [{ ref: 's:cocl2_6h2o', nu: 1 }], products: [{ ref: 's:cocl2', nu: 1 }, { ref: 'g:water', nu: 6 }],
    ...arr(0.02, 390, 80), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_cuoh2', name: 'Copper hydroxide turning to oxide', equation: 'Cu(OH)₂ → CuO + H₂O',
    reactants: [{ ref: 's:cuoh2', nu: 1 }], products: [{ ref: 's:cuo', nu: 1 }, { ref: 'aq:H2O', nu: 1 }],
    ...arr(0.005, 353, 120), kind: 'decomposition',
    explain: 'Takes hours at room temperature but only seconds near 80 °C: the pale blue precipitate turns black.',
  },
  {
    id: 'dec_cuco3', name: 'Copper carbonate decomposing', equation: 'CuCO₃ → CuO + CO₂',
    reactants: [{ ref: 's:cuco3', nu: 1 }], products: [{ ref: 's:cuo', nu: 1 }, { ref: 'g:CO2', nu: 1 }], ...arr(0.01, 563, 120), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_mgco3', name: 'Magnesium carbonate decomposing', equation: 'MgCO₃ → MgO + CO₂',
    reactants: [{ ref: 's:mgco3', nu: 1 }], products: [{ ref: 's:mgo', nu: 1 }, { ref: 'g:CO2', nu: 1 }], ...arr(0.01, 700, 150), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_caoh2', name: 'Slaked lime dehydrating', equation: 'Ca(OH)₂ → CaO + H₂O',
    reactants: [{ ref: 's:caoh2', nu: 1 }], products: [{ ref: 's:cao', nu: 1 }, { ref: 'g:water', nu: 1 }], ...arr(0.01, 790, 150), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_kmno4', name: 'Permanganate releasing oxygen', equation: '2KMnO₄ → K₂MnO₄ + MnO₂ + O₂',
    reactants: [{ ref: 's:kmno4', nu: 2 }], products: [{ ref: 's:k2mno4', nu: 1 }, { ref: 's:mno2', nu: 1 }, { ref: 'g:O2', nu: 1 }],
    ...arr(0.01, 513, 150), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_nh4cl', name: 'Ammonium chloride dissociating', equation: 'NH₄Cl → NH₃ + HCl',
    reactants: [{ ref: 's:nh4cl', nu: 1 }], products: [{ ref: 'g:NH3', nu: 1 }, { ref: 'g:hcl', nu: 1 }], ...arr(0.01, 610, 120), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_nh4no3', name: 'Ammonium nitrate decomposing', equation: 'NH₄NO₃ → N₂O + 2H₂O',
    reactants: [{ ref: 's:nh4no3', nu: 1 }], products: [{ ref: 'g:N2O', nu: 1 }, { ref: 'g:water', nu: 2 }], ...arr(0.004, 500, 140), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_agno3', name: 'Silver nitrate decomposing', equation: '2AgNO₃ → 2Ag + 2NO₂ + O₂',
    reactants: [{ ref: 's:agno3', nu: 2 }], products: [{ ref: 's:Ag', nu: 2 }, { ref: 'g:NO2', nu: 2 }, { ref: 'g:O2', nu: 1 }], ...arr(0.01, 713, 160), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_sucrose', name: 'Sugar caramelising and charring', equation: 'C₁₂H₂₂O₁₁ → 12C + 11H₂O',
    reactants: [{ ref: 's:sucrose', nu: 1 }], products: [{ ref: 's:carbon_foam', nu: 12 }, { ref: 'g:water', nu: 11 }], ...arr(0.004, 480, 150), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_glucose', name: 'Glucose charring', equation: 'C₆H₁₂O₆ → 6C + 6H₂O',
    reactants: [{ ref: 's:glucose', nu: 1 }], products: [{ ref: 's:carbon_foam', nu: 6 }, { ref: 'g:water', nu: 6 }], ...arr(0.004, 470, 150), kind: 'decomposition', dry: true,
  },
  {
    id: 'dec_cellulose', name: 'Paper charring', equation: '(C₆H₁₀O₅)ₙ → 6C + 5H₂O',
    reactants: [{ ref: 's:cellulose', nu: 1 }], products: [{ ref: 's:C', nu: 6 }, { ref: 'g:water', nu: 5 }], ...arr(0.002, 560, 150), kind: 'decomposition', dry: true,
  },
  {
    id: 'thermite', name: 'Thermite', equation: 'Fe₂O₃ + 2Al → Al₂O₃ + 2Fe',
    reactants: [{ ref: 's:fe2o3', nu: 1 }, { ref: 's:Al', nu: 2 }], products: [{ ref: 's:al2o3', nu: 1 }, { ref: 's:Fe', nu: 2 }],
    ...arr(0.05, 1400, 250), kmax: 0.4, heatFraction: 0.55, kind: 'thermite', ignitable: true, flame: '#fff2c0', dry: true,
    explain: 'Aluminium steals oxygen from iron oxide. It needs a very hot start (a burning magnesium fuse), then reaches ~2500 °C.',
  },
);

// Burning solids in air (needs oxygen in the headspace; ignites at its autoignition temperature).
const SOLID_FUEL_PRODUCTS: Record<string, { o2: number; products: [string, number][]; flame: string; kmax: number }> = {
  Mg: { o2: 0.5, products: [['s:mgo', 0.7], ['g:smoke_mgo', 0.3]], flame: '#ffffff', kmax: 0.12 },
  steel_wool: { o2: 0.75, products: [['s:fe2o3', 0.5]], flame: '#ffb347', kmax: 0.08 },
  S: { o2: 1, products: [['g:SO2', 1]], flame: '#5b7cff', kmax: 0.03 },
  C: { o2: 1, products: [['g:CO2', 1]], flame: '#ff7a2a', kmax: 0.03 },
  P_red: { o2: 1.25, products: [['g:smoke_p4o10', 0.25]], flame: '#fff6d8', kmax: 0.1 },
  P_white: { o2: 5, products: [['g:smoke_p4o10', 1]], flame: '#fff6d8', kmax: 0.2 },
};
for (const s of SUBSTANCES) {
  if (s.state !== 's' || !s.flammable) continue;
  let spec = SOLID_FUEL_PRODUCTS[s.id];
  if (!spec) {
    const c = combustion(s.id);
    if (!c) continue;
    spec = {
      o2: c.o2,
      products: c.products.map(([id, n]) => [`g:${id}`, n] as [string, number]),
      flame: '#ffa43a',
      kmax: 0.02,
    };
  }
  const ait = s.flammable.ait;
  SPECS.push({
    id: `burn_${s.id}`,
    name: `${s.name} burning`,
    equation: `${s.formula} + ${spec.o2}O₂ → …`,
    reactants: [{ ref: `s:${s.id}`, nu: 1 }, { ref: 'g:O2', nu: spec.o2, order: 1 }],
    products: spec.products.map(([ref, nu]) => ({ ref, nu })),
    ...arr(0.05, ait, 150),
    kmax: spec.kmax,
    heatFraction: 0.3,
    kind: 'combustion',
    ignitable: true,
    flame: spec.flame,
  });
}

// Every element burns in air to its oxide at its ignition temperature (elements with a hand-written rule are skipped).
for (const r of OXIDES) {
  const s = SUB.get(r.el);
  const ox = OXIDE_ID[r.el];
  if (!s || s.state !== 's' || !ox || s.flammable || !SUB.has(ox)) continue;
  const o2 = r.nO / (2 * r.nM);
  SPECS.push({
    id: `burn_${s.id}`,
    name: `${s.name.replace(/ \(.*\)$/, '')} burning`,
    equation: `${s.formula} + ${o2}O₂ → ${SUB.get(ox)!.formula}/${r.nM}`,
    reactants: [{ ref: `s:${s.id}`, nu: 1 }, { ref: 'g:O2', nu: o2, order: 1 }],
    products: [{ ref: `s:${ox}`, nu: 1 / r.nM }],
    ...arr(0.05, r.ait, 150),
    kmax: 0.02 * (r.speed ?? 1),
    heatFraction: 0.3,
    kind: 'combustion',
    ignitable: true,
    flame: r.flame ?? '#ffcf8a',
  });
}
// Basic oxides with water (the alkali and alkaline-earth oxides make their hydroxides) and with acid (the new oxides).
for (const r of OXIDES) {
  const ox = OXIDE_ID[r.el];
  const m = METALS.find((x) => x.id === r.el);
  if (!ox || !m || !GENERATED_OXIDES.has(ox)) continue;
  if (r.nM * m.n !== 2 * r.nO) continue;
  const name = SUB.get(ox)!.name;
  if (m.kWater && ['Li', 'Na', 'K', 'Rb', 'Cs', 'Sr', 'Ba', 'Ra'].includes(r.el)) {
    SPECS.push({
      id: `oxwater_${ox}`, name: `${name} dissolving in water`, equation: `${SUB.get(ox)!.formula} + H₂O → ${r.nM} ${m.ion} + ${2 * r.nO} OH⁻`,
      reactants: [{ ref: `s:${ox}`, nu: 1 }, { ref: 'aq:H2O', nu: r.nO }], products: [{ ref: `aq:${m.ion}`, nu: r.nM }, { ref: 'aq:OH-', nu: 2 * r.nO }],
      ...arr(0.2, 298.15, 25), kmax: 3, kind: 'redox', explain: 'A basic oxide reacts with water to make its hydroxide, giving off heat.',
    });
  }
  SPECS.push({
    id: `oxacid_${ox}`, name: `${name} dissolving in acid`, equation: `${SUB.get(ox)!.formula} + ${2 * r.nO}H⁺ → ${r.nM} ${m.ion} + ${r.nO} H₂O`,
    reactants: [{ ref: `s:${ox}`, nu: 1 }, { ref: 'aq:H+', nu: 2 * r.nO, order: 1 }], products: [{ ref: `aq:${m.ion}`, nu: r.nM }, { ref: 'aq:H2O', nu: r.nO }],
    ...arr(2e-4, 298.15, 50), kind: 'redox',
  });
}

// Textbook reactions that were missing (classics.ts).
for (const { k, T, Ea, ...spec } of CLASSIC_RULES) SPECS.push({ ...spec, ...arr(k, T, Ea) });

// Element-by-element chemistry (periodic.ts): combination, hydrolysis, and metals reducing halides and oxides.
for (const { k, T, Ea, ...spec } of periodicRules(SUB)) if (!SPECS.some((s) => s.id === spec.id)) SPECS.push({ ...spec, ...arr(k, T, Ea) });

// Organic chemistry by functional group (organic.ts).
for (const { k, T, Ea, ...spec } of organicRules(SUB)) if (!SPECS.some((s) => s.id === spec.id)) SPECS.push({ ...spec, ...arr(k, T, Ea) });

// Phosphorus(V) halides as halogenating agents (phosphorus.ts).
for (const { k, T, Ea, ...spec } of phosphorusRules(SUB)) if (!SPECS.some((s) => s.id === spec.id)) SPECS.push({ ...spec, ...arr(k, T, Ea) });

// Covalent halides as halogenating agents, the whole family (halideagents.ts).
for (const { k, T, Ea, ...spec } of halideAgentRules(SUB)) if (!SPECS.some((s) => s.id === spec.id)) SPECS.push({ ...spec, ...arr(k, T, Ea) });

// Acetylene chemistry (acetylene.ts).
for (const { k, T, Ea, ...spec } of acetyleneRules(SUB)) if (!SPECS.some((s) => s.id === spec.id)) SPECS.push({ ...spec, ...arr(k, T, Ea) });

// Alloys and amalgams (alloys.ts), built after the metal reactivity table so they can reuse it.
for (const { k, T, Ea, ...spec } of alloyRules(SUB, (el) => METALS.find((x) => x.id === el))) if (!SPECS.some((s) => s.id === spec.id)) SPECS.push({ ...spec, ...arr(k, T, Ea) });

// Oxidising acids on the metals and metalloids that ordinary acids leave alone (oxacids.ts).
for (const { k, T, Ea, ...spec } of oxAcidRules(SUB)) if (!SPECS.some((s) => s.id === spec.id)) SPECS.push({ ...spec, ...arr(k, T, Ea) });

// Extra chemistry modules (x_*.ts).
for (const m of X_MODULES) for (const { k, T, Ea, ...spec } of m.rules(SUB)) if (!SPECS.some((s) => s.id === spec.id)) SPECS.push({ ...spec, ...arr(k, T, Ea) });

// Gap-filling families for compounds nothing else reacts (families.ts).
{
  const used = new Set<string>();
  for (const sp of SPECS) for (const r of sp.reactants) used.add(r.ref.replace(/^[a-z]+:/, ''));
  const metalOf = (el: string) => {
    const m = METALS.find((x) => x.id === el);
    return m ? { ion: m.ion, n: m.n, E: m.E } : undefined;
  };
  for (const { k, T, Ea, ...spec } of familyRules(SUB, metalOf, used)) if (!SPECS.some((s) => s.id === spec.id)) SPECS.push({ ...spec, ...arr(k, T, Ea) });
}

// Hydrates losing their water when heated.
for (const { hydrate, anhydrous, n } of HYDRATE_PAIRS) {
  const id = `dec_${hydrate}`;
  if (SPECS.some((s) => s.id === id) || !SUB.has(anhydrous)) continue;
  SPECS.push({
    id, name: `${SUB.get(hydrate)!.name} losing its water`, equation: `${SUB.get(hydrate)!.formula} → ${SUB.get(anhydrous)!.formula} + ${n} H₂O`,
    reactants: [{ ref: `s:${hydrate}`, nu: 1 }], products: [{ ref: `s:${anhydrous}`, nu: 1 }, { ref: 'g:water', nu: n }],
    ...arr(0.02, DEHYDRATION_T[hydrate] ?? 400, 80), kind: 'decomposition', dry: true,
  });
}
// Hydroxides, oxides and nitrates decomposing on heating (only where every substance exists).
{
  const ox = (el: string) => OXIDE_ID[el];
  const T: { id: string; r: [string, number][]; p: [string, number][]; T: number; Ea: number }[] = [
    { id: 'mgoh2', r: [['s:mgoh2', 1]], p: [['s:' + ox('Mg'), 1], ['g:water', 1]], T: 623, Ea: 150 },
    { id: 'aloh3', r: [['s:aloh3', 2]], p: [['s:' + ox('Al'), 1], ['g:water', 3]], T: 573, Ea: 150 },
    { id: 'feoh3', r: [['s:feoh3', 2]], p: [['s:' + ox('Fe'), 1], ['g:water', 3]], T: 473, Ea: 120 },
    { id: 'znoh2', r: [['s:znoh2', 1]], p: [['s:' + ox('Zn'), 1], ['g:water', 1]], T: 398, Ea: 120 },
    { id: 'nioh2', r: [['s:nioh2', 1]], p: [['s:' + ox('Ni'), 1], ['g:water', 1]], T: 503, Ea: 130 },
    { id: 'ag2o', r: [['s:ag2o', 2]], p: [['s:Ag', 4], ['g:O2', 1]], T: 573, Ea: 120 },
    { id: 'agno3', r: [['s:agno3', 1]], p: [['s:Ag', 1], ['g:NO2', 1], ['g:O2', 0.5]], T: 713, Ea: 200 },
    { id: 'pbno32', r: [['s:pbno32', 2]], p: [['s:' + ox('Pb'), 2], ['g:NO2', 4], ['g:O2', 1]], T: 743, Ea: 200 },
    { id: 'baco3', r: [['s:baco3', 1]], p: [['s:' + ox('Ba'), 1], ['g:CO2', 1]], T: 1500, Ea: 250 },
  ];
  for (const t of T) {
    const id = `dec_${t.id}`;
    const ids = [...t.r, ...t.p].map(([ref]) => ref.slice(2));
    if (SPECS.some((s) => s.id === id) || ids.some((i) => !SUB.has(i))) continue;
    SPECS.push({
      id, name: `${SUB.get(t.id)!.name} decomposing`, equation: `${t.r.map(([r, n]) => (n > 1 ? n : '') + SUB.get(r.slice(2))!.formula).join(' + ')} → ${t.p.map(([r, n]) => (n !== 1 ? n : '') + SUB.get(r.slice(2))!.formula).join(' + ')}`,
      reactants: t.r.map(([ref, nu]) => ({ ref, nu })), products: t.p.map(([ref, nu]) => ({ ref, nu })),
      ...arr(0.01, t.T, t.Ea), kind: 'decomposition', dry: true,
    });
  }
}

function compile(spec: RuleSpec): Rule {
  const r = spec.reactants.map((t) => parseTerm(t.ref, t.nu));
  const p = spec.products.map((t) => parseTerm(t.ref, t.nu));
  const c = (spec.catalysts ?? []).map((t) => parseTerm(t.ref, t.nu));
  const dH =
    p.reduce((a, t) => a + t.nu * dHfAqTerm(t), 0) - r.reduce((a, t) => a + t.nu * dHfAqTerm(t), 0);
  return {
    ...spec,
    r,
    p,
    c,
    rOrders: spec.reactants.map((t) => t.order ?? 0),
    cOrders: (spec.catalysts ?? []).map((t) => t.order ?? 0),
    dH,
    solidTerm: r.findIndex((t) => t.kind === 's'),
    solidCat: c.findIndex((t) => t.kind === 's'),
  };
}

export const RULES: Rule[] = SPECS.map(compile);
export const RULE_BY_ID = new Map(RULES.map((r) => [r.id, r]));

/** Checks atom/charge sanity is out of scope here; this verifies every term resolves and enthalpies are finite. */
export function validateRules(): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();
  for (const r of RULES) {
    if (seen.has(r.id)) errs.push(`duplicate rule ${r.id}`);
    seen.add(r.id);
    if (!Number.isFinite(r.dH)) errs.push(`${r.id}: bad dH`);
    if (!(r.A > 0)) errs.push(`${r.id}: bad A`);
    for (const t of [...r.r, ...r.p, ...r.c]) {
      if ((t.kind === 's' || t.kind === 'g' || t.kind === 'mol' || t.kind === 'org') && !SUB.has(t.id))
        errs.push(`${r.id}: unknown substance ${t.id}`);
    }
  }
  return errs;
}
