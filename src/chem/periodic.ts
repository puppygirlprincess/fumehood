import { ELEMENT_ALIAS } from './elements';
import { IONS, OXIDES, OXIDE_ID } from './elementchem';
import type { ClassicSpec } from './classics';
import { HALIDES } from './halogens';
import type { AqSpecies, Substance } from './types';

// Element-by-element chemistry, generated. For every element from lithium to bismuth (and thorium and uranium) it has
// the binary compounds an element of that kind really forms: halides (fluoride, chloride, bromide, iodide) in its common
// oxidation states, sulfides, and the hydrides, nitrides and carbides of the elements that make them. From those it
// generates the reactions that really occur between them: direct combination of the element with each halogen, sulfur,
// hydrogen, nitrogen and carbon; hydrolysis of the volatile halides, hydrides, nitrides and carbides in water; metals
// reducing the halides of other metals (the Kroll and sodium processes); and metals reducing the oxides of other metals
// (thermites) wherever the reaction is exothermic.
//
// Heats of formation are tabulated where I know them (the hand-written compounds elsewhere) and otherwise ESTIMATED from the
// electronegativity difference (Pauling: roughly 96.5·Δχ² kJ per bond, with a correction per halogen). That is good to
// about 20–30 %, which is why those substances say so in their notes. Rate constants come from how electropositive the
// metal is. Radioactive elements other than thorium and uranium are left out.

const HALOGENS = ['F', 'Cl', 'Br', 'I'] as const;
type Hal = (typeof HALOGENS)[number];
const CHI_X: Record<Hal, number> = { F: 3.98, Cl: 3.16, Br: 2.96, I: 2.66 };
const FACT_X: Record<Hal, number> = { F: 0.62, Cl: 0.86, Br: 0.92, I: 1.0 };
const MASS_X: Record<Hal, number> = { F: 19.0, Cl: 35.45, Br: 79.904, I: 126.904 };
const HX: Record<Hal, string> = { F: 'hf', Cl: 'hcl', Br: 'hbr', I: 'hi' };
const X2: Record<Hal, string> = { F: 'F2', Cl: 'Cl2', Br: 'bromine', I: 'I2' };
const X2REF: Record<Hal, string> = { F: 'g:F2', Cl: 'g:Cl2', Br: 'org:bromine', I: 's:I2' };

// symbol, name, mass, Pauling electronegativity, common oxidation states
type Row = [string, string, number, number, number[]];
const ELS: Row[] = [
  ['Li', 'lithium', 6.94, 0.98, [1]], ['Be', 'beryllium', 9.012, 1.57, [2]], ['B', 'boron', 10.81, 2.04, [3]], ['Na', 'sodium', 22.99, 0.93, [1]],
  ['Mg', 'magnesium', 24.305, 1.31, [2]], ['Al', 'aluminium', 26.98, 1.61, [3]], ['Si', 'silicon', 28.086, 1.9, [4]], ['P', 'phosphorus', 30.974, 2.19, [3, 5]],
  ['K', 'potassium', 39.098, 0.82, [1]], ['Ca', 'calcium', 40.078, 1.0, [2]], ['Sc', 'scandium', 44.956, 1.36, [3]], ['Ti', 'titanium', 47.867, 1.54, [4, 3]],
  ['V', 'vanadium', 50.942, 1.63, [3, 4]], ['Cr', 'chromium', 51.996, 1.66, [3, 2]], ['Mn', 'manganese', 54.938, 1.55, [2, 3]], ['Fe', 'iron', 55.845, 1.83, [3, 2]],
  ['Co', 'cobalt', 58.933, 1.88, [2, 3]], ['Ni', 'nickel', 58.693, 1.91, [2]], ['Cu', 'copper', 63.546, 1.9, [2, 1]], ['Zn', 'zinc', 65.38, 1.65, [2]],
  ['Ga', 'gallium', 69.723, 1.81, [3]], ['Ge', 'germanium', 72.63, 2.01, [4]], ['As', 'arsenic', 74.922, 2.18, [3]], ['Rb', 'rubidium', 85.468, 0.82, [1]],
  ['Sr', 'strontium', 87.62, 0.95, [2]], ['Y', 'yttrium', 88.906, 1.22, [3]], ['Zr', 'zirconium', 91.224, 1.33, [4]], ['Nb', 'niobium', 92.906, 1.6, [5]],
  ['Mo', 'molybdenum', 95.95, 2.16, [5]], ['Ru', 'ruthenium', 101.07, 2.2, [3]], ['Rh', 'rhodium', 102.906, 2.28, [3]], ['Pd', 'palladium', 106.42, 2.2, [2]],
  ['Ag', 'silver', 107.868, 1.93, [1]], ['Cd', 'cadmium', 112.414, 1.69, [2]], ['In', 'indium', 114.818, 1.78, [3]], ['Sn', 'tin', 118.71, 1.96, [4, 2]],
  ['Sb', 'antimony', 121.76, 2.05, [3]], ['Cs', 'caesium', 132.905, 0.79, [1]], ['Ba', 'barium', 137.327, 0.89, [2]], ['La', 'lanthanum', 138.905, 1.1, [3]],
  ['Ce', 'cerium', 140.116, 1.12, [3]], ['Pr', 'praseodymium', 140.908, 1.13, [3]], ['Nd', 'neodymium', 144.242, 1.14, [3]], ['Sm', 'samarium', 150.36, 1.17, [3]],
  ['Eu', 'europium', 151.964, 1.2, [3, 2]], ['Gd', 'gadolinium', 157.25, 1.2, [3]], ['Tb', 'terbium', 158.925, 1.1, [3]], ['Dy', 'dysprosium', 162.5, 1.22, [3]],
  ['Ho', 'holmium', 164.93, 1.23, [3]], ['Er', 'erbium', 167.259, 1.24, [3]], ['Tm', 'thulium', 168.934, 1.25, [3]], ['Yb', 'ytterbium', 173.045, 1.1, [3, 2]],
  ['Lu', 'lutetium', 174.967, 1.27, [3]], ['Hf', 'hafnium', 178.49, 1.3, [4]], ['Ta', 'tantalum', 180.948, 1.5, [5]], ['W', 'tungsten', 183.84, 2.36, [6, 5]],
  ['Re', 'rhenium', 186.207, 1.9, [5]], ['Os', 'osmium', 190.23, 2.2, [4]], ['Ir', 'iridium', 192.217, 2.2, [3]], ['Pt', 'platinum', 195.084, 2.28, [4, 2]],
  ['Au', 'gold', 196.967, 2.54, [3]], ['Hg', 'mercury', 200.592, 2.0, [2]], ['Tl', 'thallium', 204.38, 1.62, [1, 3]], ['Pb', 'lead', 207.2, 2.33, [2, 4]],
  ['Bi', 'bismuth', 208.98, 2.02, [3]], ['Th', 'thorium', 232.038, 1.3, [4]], ['U', 'uranium', 238.029, 1.38, [4]],
  // radioactive elements: halides, sulfides, hydrides and the rest follow from the same rules as the stable ones
  ['Tc', 'technetium', 97.907, 1.9, [4]], ['Pm', 'promethium', 144.913, 1.13, [3]], ['Po', 'polonium', 208.98, 2.0, [4]], ['Fr', 'francium', 223.02, 0.7, [1]],
  ['Ra', 'radium', 226.03, 0.9, [2]], ['Ac', 'actinium', 227.03, 1.1, [3]], ['Pa', 'protactinium', 231.04, 1.5, [5]], ['Np', 'neptunium', 237.05, 1.36, [4]],
  ['Pu', 'plutonium', 239.05, 1.28, [4, 3]], ['Am', 'americium', 241.06, 1.3, [3]], ['Cm', 'curium', 244.06, 1.3, [3]], ['Bk', 'berkelium', 247.07, 1.3, [3]], ['Cf', 'californium', 251.08, 1.3, [3]],
];
const CHI: Record<string, number> = Object.fromEntries(ELS.map((e) => [e[0], e[3]]));
const NAME: Record<string, string> = Object.fromEntries(ELS.map((e) => [e[0], e[1]]));
const MASS: Record<string, number> = { ...Object.fromEntries(ELS.map((e) => [e[0], e[2]])), S: 32.06, N: 14.007, C: 12.011, H: 1.008, O: 16.0 };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const TOXIC = new Set(['Be', 'As', 'Cd', 'Hg', 'Tl', 'Pb', 'Sb']);
const RADIO = new Set(['Th', 'U', 'Tc', 'Pm', 'Po', 'Fr', 'Ra', 'Ac', 'Pa', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf']);
/** Volatile covalent halides: liquids (chlorides, bromides) or gases (fluorides). */
const LIQ_X = new Set(['Ti', 'Si', 'Ge', 'Sn', 'V', 'As', 'P']);
const GAS_F = new Set(['B', 'Si', 'Ge', 'P']);
/** Halides that react with water (hydrolyse) rather than dissolving. */
const HYDROLYSING = new Set(['B', 'Si', 'Ge', 'Sn', 'Ti', 'Zr', 'Hf', 'V', 'Nb', 'Ta', 'W', 'Mo', 'Sb', 'Bi', 'As', 'Al', 'Ga', 'Be', 'Th', 'U', 'Sc', 'Y']);

/** The substance id of an element (the hand-written ids for the old ones). */
const elId = (sym: string) => ELEMENT_ALIAS[sym] ?? sym;
const sub = (n: number) => (n > 1 ? String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d]) : '');
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const dn = (n: number) => (n > 1 ? String(n) : '');

interface Compound {
  id: string;
  el: string;
  v: number;
  /** Anion symbol: F Cl Br I S N H C */
  x: string;
  a: number;
  b: number;
}
const COMPOUNDS: Compound[] = [];

const estimate = (el: string, x: Hal, v: number) => -v * 96.5 * Math.pow(Math.max(0.3, CHI_X[x] - CHI[el]), 2) * FACT_X[x];

function nameOf(el: string, v: number, anion: string): string {
  const multi = ELS.find((e) => e[0] === el)![4].length > 1 || ['Sn', 'Pb', 'Fe', 'Cu', 'Tl', 'Eu', 'Yb'].includes(el);
  return `${cap(NAME[el])}${multi ? `(${ROMAN[v]})` : ''} ${anion}`;
}

/** The compounds that do not exist yet. */
export function periodicSubstances(existing: Substance[]): Substance[] {
  const out: Substance[] = [];
  const ids = new Set(existing.map((s) => s.id));
  const atomsKey = (a: Record<string, number>) => Object.keys(a).sort().map((k) => `${k}${a[k]}`).join('');
  const have = new Set(existing.filter((s) => s.atoms).map((s) => atomsKey(s.atoms!)));
  const push = (c: Compound, name: string, formula: string, atoms: Record<string, number>, mm: number, dHf: number, over: Partial<Substance>) => {
    COMPOUNDS.push(c);
    if (ids.has(c.id) || have.has(atomsKey(atoms))) return;
    ids.add(c.id);
    const n = Object.values(atoms).reduce((p, q) => p + q, 0);
    out.push({
      id: c.id, name, formula, state: 's', mm, density: Math.min(9, Math.max(1.3, mm / (11 * n))), cp: 25 * n, dHf, atoms,
      color: '#d8d6d0', form: 'crystals', classes: ['salt'], hazards: [], tier: 'B',
      notes: 'Heat of formation estimated from electronegativity.', category: { F: 'Halides', Cl: 'Halides', Br: 'Halides', I: 'Halides', S: 'Sulfides', H: 'Hydrides', N: 'Nitrides', C: 'Carbides' }[c.x], ...over,
    });
  };
  const hz = (el: string): Substance['hazards'] => (RADIO.has(el) ? ['radioactive', 'toxic'] : TOXIC.has(el) ? ['toxic'] : []);
  for (const [el, , , chi, vals] of ELS) {
    for (const v of vals) {
      // halides
      for (const x of HALOGENS) {
        const id = `${el.toLowerCase()}${x.toLowerCase()}${dn(v)}`;
        const mm = MASS[el] + v * MASS_X[x];
        const dHf = estimate(el, x, v);
        const dchi = CHI_X[x] - chi;
        const liquid = x !== 'F' && LIQ_X.has(el) && (v >= 4 || el === 'P' || el === 'As');
        const gas = x === 'F' && GAS_F.has(el);
        const ionic = dchi > 1.6 && v <= 3;
        const covalent = HYDROLYSING.has(el) && !ionic;
        const over: Partial<Substance> = {
          classes: ['salt', 'halide'], hazards: [...hz(el), ...(covalent || x === 'F' ? (['corrosive'] as const) : [])], mp: ionic ? Math.min(1500, 450 + 300 * dchi) : 300 + 0.5 * mm,
          bp: ionic ? undefined : 450 + 0.8 * mm,
        };
        if (liquid) {
          Object.assign(over, { state: 'l', miscible: false, density: Math.min(3.2, Math.max(1.4, mm / 120)), dHfGas: dHf + 35, mp: 200 + 0.2 * mm, bp: 330 + 0.4 * mm, color: '#f0eee0', form: undefined });
        }
        if (gas) Object.assign(over, { state: 'g', dHfGas: dHf, density: undefined, form: undefined, bp: 250 + 0.4 * mm, mp: 150 + 0.3 * mm });
        push({ id, el, v, x, a: 1, b: v }, nameOf(el, v, { F: 'fluoride', Cl: 'chloride', Br: 'bromide', I: 'iodide' }[x]), `${el}${x}${sub(v)}`, { [el]: 1, [x]: v }, mm, dHf, over);
      }
      // sulfides: M_a S_b with a·v = 2b
      const a = v % 2 === 0 ? 1 : 2;
      const b = (a * v) / 2;
      const sid = `${el.toLowerCase()}${dn(a)}s${dn(b)}`;
      const dS = -b * 2 * (35 + 0.5 * 96.5 * Math.pow(Math.max(0.2, 2.58 - chi), 2)) * 0.7;
      push({ id: sid, el, v, x: 'S', a, b }, nameOf(el, v, 'sulfide'), `${el}${sub(a)}S${sub(b)}`, { [el]: a, S: b }, a * MASS[el] + b * MASS.S, dS, {
        density: Math.min(9, 3 + MASS[el] / 40), color: '#3a3a3e', hazards: hz(el), mp: 1300,
      });
    }
  }
  const mk = (el: string, anion: 'H' | 'N' | 'C', a: number, b: number, dHf: number, over: Partial<Substance> = {}) => {
    const mm = a * MASS[el] + b * MASS[anion];
    const id = `${el.toLowerCase()}${dn(a)}${anion.toLowerCase()}${dn(b)}`;
    const formula = `${el}${sub(a)}${anion}${sub(b)}`;
    const nm = { H: 'hydride', N: 'nitride', C: 'carbide' }[anion];
    push({ id, el, v: 0, x: anion, a, b }, `${cap(NAME[el])} ${nm}`, formula, { [el]: a, [anion]: b }, mm, dHf, { density: Math.min(9, 1.5 + MASS[el] / 30), hazards: hz(el), mp: 1800, classes: anion === 'H' ? ['reducer'] : ['salt'], ...over });
  };
  // hydrides: [element, H atoms per atom, ΔHf kJ/mol]
  const H: [string, number, number][] = [['Li', 1, -90.5], ['Na', 1, -56.3], ['K', 1, -57.7], ['Rb', 1, -52.3], ['Cs', 1, -54.2], ['Mg', 2, -75.3], ['Ca', 2, -181.5], ['Sr', 2, -180.3], ['Ba', 2, -177.0],
    ['Sc', 2, -200], ['Y', 2, -230], ['La', 2, -207], ['Ce', 2, -205], ['Pr', 2, -200], ['Nd', 2, -190], ['Sm', 2, -190], ['Eu', 2, -170], ['Gd', 2, -200], ['Tb', 2, -200], ['Dy', 2, -200], ['Ho', 2, -200],
    ['Er', 2, -200], ['Tm', 2, -190], ['Yb', 2, -170], ['Lu', 2, -200], ['Ti', 2, -144], ['Zr', 2, -169], ['Hf', 2, -134], ['V', 1, -30], ['Nb', 1, -30], ['Ta', 1, -30], ['Th', 2, -140], ['U', 3, -127]];
  for (const [el, n, dH] of H) mk(el, 'H', 1, n, dH, { hazards: ['water-reactive', 'flammable', ...(RADIO.has(el) ? (['radioactive'] as const) : [])] });
  // nitrides: [element, atoms of M, atoms of N, ΔHf]
  const N: [string, number, number, number][] = [['Be', 3, 2, -588], ['B', 1, 1, -254], ['Al', 1, 1, -318], ['Ga', 1, 1, -110], ['Si', 3, 4, -743], ['Ca', 3, 2, -439], ['Sr', 3, 2, -390], ['Ba', 3, 2, -364],
    ['Sc', 1, 1, -313], ['Y', 1, 1, -300], ['La', 1, 1, -300], ['Ti', 1, 1, -338], ['Zr', 1, 1, -365], ['Hf', 1, 1, -369], ['V', 1, 1, -217], ['Nb', 1, 1, -237], ['Ta', 1, 1, -251], ['Cr', 1, 1, -117], ['U', 1, 1, -290]];
  for (const [el, a, b, dH] of N) mk(el, 'N', a, b, dH);
  // carbides
  const C: [string, number, number, number][] = [['Be', 2, 1, -117], ['Al', 4, 3, -209], ['B', 4, 1, -71], ['Si', 1, 1, -73], ['Ti', 1, 1, -184], ['Zr', 1, 1, -197], ['Hf', 1, 1, -226], ['V', 1, 1, -102],
    ['Nb', 1, 1, -140], ['Ta', 1, 1, -144], ['Cr', 3, 2, -81], ['Mo', 2, 1, -46], ['W', 1, 1, -40], ['Fe', 3, 1, 25], ['Mn', 3, 1, -15], ['U', 1, 1, -98], ['Sc', 1, 1, -100], ['Y', 1, 1, -90]];
  for (const [el, a, b, dH] of C) mk(el, 'C', a, b, dH, { hazards: [], mp: 2800, color: '#4a4a50' });
  return out;
}

/** Hydrogen halides that did not exist, as gases that dissolve to acids. */
export const HX_GASES: Substance[] = [
  { id: 'hf', name: 'Hydrogen fluoride', formula: 'HF', state: 'g', mm: 20.006, cp: 29.1, dHf: -273.3, dHfGas: -273.3, atoms: { H: 1, F: 1 }, classes: ['acid', 'gas'], hazards: ['toxic', 'corrosive'], tier: 'B', dissolve: { from: 'g', products: [['HF(aq)', 1]], K: 1e4 }, notes: 'A weak acid but a deadly contact poison: it eats glass and bone.' },
  { id: 'hbr', name: 'Hydrogen bromide', formula: 'HBr', state: 'g', mm: 80.912, cp: 29.1, dHf: -36.3, dHfGas: -36.3, atoms: { H: 1, Br: 1 }, classes: ['acid', 'gas'], hazards: ['toxic', 'corrosive'], tier: 'B', dissolve: { from: 'g', products: [['H+', 1], ['Br-', 1]], K: 3e8 } },
  { id: 'hi', name: 'Hydrogen iodide', formula: 'HI', state: 'g', mm: 127.912, cp: 29.2, dHf: 26.5, dHfGas: 26.5, atoms: { H: 1, I: 1 }, classes: ['acid', 'gas'], hazards: ['toxic', 'corrosive'], tier: 'B', dissolve: { from: 'g', products: [['H+', 1], ['I-', 1]], K: 1e9 } },
];
export const HX_SPECIES: AqSpecies[] = [
  { id: 'HF(aq)', name: 'hydrofluoric acid', charge: 0, dHf: -320.1, system: 'hf', k: 0 },
  { id: 'F-', name: 'fluoride', charge: -1, dHf: -332.6, system: 'hf', k: 1 },
];

/** Ion of an element in an oxidation state, where the data has one. */
function ionOf(el: string, v: number): string | undefined {
  const fromTable = IONS.find((r) => r.el === el && r.n === v)?.ion;
  if (fromTable) return fromTable;
  const known: Record<string, string> = { Li1: 'Li+', Na1: 'Na+', K1: 'K+', Mg2: 'Mg2+', Ca2: 'Ca2+', Al3: 'Al3+', Zn2: 'Zn2+', Fe2: 'Fe2+', Fe3: 'Fe3+', Cu2: 'Cu2+', Ag1: 'Ag+', Pb2: 'Pb2+', Sn2: 'Sn2+', Ni2: 'Ni2+', Rb1: 'Rb+', Cs1: 'Cs+', Sr2: 'Sr2+', Ba2: 'Ba2+', Be2: 'Be2+', Cd2: 'Cd2+' };
  return known[`${el}${v}`];
}

const INSOLUBLE_HALIDE = new Set(['Ag', 'Pb', 'Tl', 'Cu', 'Hg']);
/** Dissolution entries for the ionic halides whose ion the aqueous data has. */
export function periodicDissolution(subs: Map<string, Substance>) {
  for (const c of COMPOUNDS) {
    const s = subs.get(c.id);
    if (!s || s.dissolve || s.state !== 's' || !['Cl', 'Br', 'I', 'F'].includes(c.x) || c.a !== 1) continue;
    const ion = ionOf(c.el, c.v);
    if (!ion || INSOLUBLE_HALIDE.has(c.el) || HYDROLYSING.has(c.el)) continue;
    if (c.x === 'F' && c.v > 1) continue;
    s.dissolve = { from: 's', products: [[ion, 1], [`${c.x}-`, c.v]], solTable: [[0, 40], [20, 60], [100, 100]] };
  }
}

// ── reactions ──────────────────────────────────────────────────────────────

type T = [string, number, number?];
let counter = 0;
const rule = (id: string, name: string, eq: string, r: T[], p: T[], k: number, Tref: number, Ea: number, extra: Partial<ClassicSpec> = {}): ClassicSpec => ({
  id, name, equation: eq, reactants: r.map(([ref, nu, order]) => ({ ref, nu, order })), products: p.map(([ref, nu]) => ({ ref, nu })), k, T: Tref, Ea, kind: 'redox', ...extra,
});
void counter;

/** How readily a metal reacts: 0 (very reactive) .. 1 (noble). */
const nobility = (el: string) => Math.max(0, Math.min(1, (CHI[el] - 0.8) / 1.8));

export function periodicRules(subs: Map<string, Substance>): ClassicSpec[] {
  const out: ClassicSpec[] = [];
  const get = (id: string) => subs.get(id);
  const formula = (id: string) => get(id)!.formula;
  const ok = (...ids: string[]) => ids.every((i) => subs.has(i));
  const phase = (id: string) => ({ s: 's', l: 'org', g: 'g' }[get(id)!.state]);
  const ref = (id: string) => `${phase(id)}:${id}`;
  const dHfOf = (id: string) => get(id)!.dHf;
  for (const c of COMPOUNDS) {
    const sid = elId(c.el);
    if (!subs.has(sid) || !subs.has(c.id)) continue;
    const nb = nobility(c.el);
    const cs = get(c.id)!;
    const k0 = 0.3 * Math.pow(10, -3.5 * nb);
    const done = HALIDES.some((r) => r[3] === c.id) && c.x !== 'F'; // metal + Cl₂/Br₂/I₂ already has a rule (halogens.ts)
    const Tig = 300 + 700 * nb;
    const Ea = 40 + 80 * nb;
    if (['F', 'Cl', 'Br', 'I'].includes(c.x)) {
      const x = c.x as Hal;
      // direct combination: M + (v/2) X2 → MXv
      const kx = k0 * { F: 20, Cl: 3, Br: 1, I: 0.2 }[x];
      const eq = `${formula(sid)} + ${c.v / 2 === 1 ? '' : c.v / 2}${x}₂ → ${cs.formula}`;
      if (!done) out.push(rule(`pc_${sid}_${c.id}`, `${cap(NAME[c.el])} and ${{ F: 'fluorine', Cl: 'chlorine', Br: 'bromine', I: 'iodine' }[x]}`, eq, [[`s:${sid}`, 1], [X2REF[x], c.v / 2, x === 'I' ? undefined : 1]], [[ref(c.id), 1]], kx, Tig + (x === 'F' ? -150 : x === 'I' ? 150 : 0), Ea, {
        kmax: 0.5, kind: 'halogenation', hotspot: nb < 0.2 ? 0.4 : 0.15, flame: '#ffe9b0', ...(x === 'I' ? { dry: true } : {}),
      }));
      // hydrolysis of covalent halides: MXv + (v/2) H2O → oxide + v HX
      const oxId = OXIDE_ID[c.el];
      const oxRow = OXIDES.find((o) => o.el === c.el);
      if (oxId && oxRow && subs.has(oxId) && HYDROLYSING.has(c.el) && Math.abs((2 * oxRow.nO) / oxRow.nM - c.v) < 1e-9 && subs.has(HX[x])) {
        out.push(rule(`ph_${c.id}`, `${cs.name} hydrolysing`, `${cs.formula} + ${c.v / 2 === 1 ? '' : c.v / 2}H₂O → ${formula(oxId)}/${oxRow.nM} + ${c.v}H${x}`, [[ref(c.id), 1], ['aq:H2O', c.v / 2]], [[`s:${oxId}`, 1 / oxRow.nM], [`g:${HX[x]}`, c.v]], 0.3, 298.15, 25, {
          kmax: 3, hotspot: 0.2, explain: 'A covalent halide reacts with water at once, giving off fumes of the hydrogen halide.',
        }));
      }
      // metals reducing the halide: MXv + (v/r) R → M + (v/r) RXr
      for (const R of ['Na', 'K', 'Li', 'Mg', 'Ca', 'Al', 'Zn']) {
        if (R === c.el) continue;
        const rid = elId(R);
        const rv = ELS.find((e) => e[0] === R)![4][0];
        const rh = `${R.toLowerCase()}${x.toLowerCase()}${dn(rv)}`;
        if (!ok(rid, rh) || CHI[R] > CHI[c.el] - 0.15) continue;
        const f = c.v / rv;
        const dH = f * dHfOf(rh) - dHfOf(c.id);
        if (dH > -60) continue;
        out.push(rule(`pr_${c.id}_${R}`, `${cap(NAME[R])} reducing ${cs.name.toLowerCase()}`, `${cs.formula} + ${f === 1 ? '' : f}${R} → ${c.el} + ${f === 1 ? '' : f}${formula(rh)}`, [[ref(c.id), 1], [`s:${rid}`, f]], [[`s:${sid}`, 1], [ref(rh), f]], 0.02, 700, 120, {
          kmax: 0.4, kind: 'thermite', ignitable: true, heatFraction: 0.6, flame: '#ffe9b0', dry: true, explain: 'A more electropositive metal strips the halogen from a less electropositive one: the route by which titanium and zirconium are made.',
        }));
      }
    } else if (c.x === 'S') {
      const eq = `${c.a}${c.el} + ${c.b}S → ${cs.formula}`;
      if (!ok('S') || c.id === 'fes' || c.id === 'zns' || c.id === 'cu2s' || c.id === 'mgs' || c.id === 'al2s3' || c.id === 'pbs') continue;
      out.push(rule(`pc_${sid}_${c.id}`, `${cap(NAME[c.el])} and sulfur`, eq, [[`s:${sid}`, c.a], ['s:S', c.b]], [[`s:${c.id}`, 1]], 0.05 * Math.pow(10, -2 * nb), 500 + 600 * nb, 80 + 40 * nb, { kmax: 0.3, kind: 'combustion', ignitable: true, heatFraction: 0.5, flame: '#a8c8ff', dry: true }));
    } else if (c.x === 'H') {
      out.push(rule(`pc_${sid}_${c.id}`, `${cap(NAME[c.el])} and hydrogen`, `${c.el} + ${c.b / 2}H₂ → ${cs.formula}`, [[`s:${sid}`, 1], ['g:H2', c.b / 2, 1]], [[`s:${c.id}`, 1]], 0.01, 600 + 300 * nb, 100, { kmax: 0.1, dry: true }));
      const oxId = OXIDE_ID[c.el];
      const oxRow = OXIDES.find((o) => o.el === c.el);
      const v = c.b;
      if (oxId && oxRow && subs.has(oxId) && Math.abs((2 * oxRow.nO) / oxRow.nM - v) < 1e-9 && c.id !== 'nah' && c.id !== 'cah2') {
        out.push(rule(`ph_${c.id}`, `${cs.name} and water`, `${cs.formula} + ${v / 2}H₂O → ${formula(oxId)}/${oxRow.nM} + ${v}H₂`, [[`s:${c.id}`, 1], ['aq:H2O', v / 2]], [[`s:${oxId}`, 1 / oxRow.nM], ['g:H2', v]], 0.05, 298.15, 30, { kmax: 1, kind: 'water-metal', hotspot: 0.2 }));
      }
    } else if (c.x === 'N') {
      if (!['mg3n2', 'li3n'].includes(c.id)) out.push(rule(`pc_${sid}_${c.id}`, `${cap(NAME[c.el])} and nitrogen`, `${c.a}${c.el} + ${c.b / 2}N₂ → ${cs.formula}`, [[`s:${sid}`, c.a], ['g:N2', c.b / 2, 1]], [[`s:${c.id}`, 1]], 1e-3, 900 + 500 * nb, 150, { kmax: 0.05, dry: true, ignitable: true }));
      const oxId = OXIDE_ID[c.el];
      const oxRow = OXIDES.find((o) => o.el === c.el);
      if (oxId && oxRow && subs.has(oxId) && !['mg3n2', 'li3n'].includes(c.id)) {
        const vv = (3 * c.b) / c.a;
        if (Math.abs((2 * oxRow.nO) / oxRow.nM - vv) < 1e-9 && subs.has('NH3')) {
          out.push(rule(`ph_${c.id}`, `${cs.name} and water`, `${cs.formula} + ${(3 * c.b) / 2}H₂O → ${c.a / oxRow.nM}${formula(oxId)} + ${c.b}NH₃`, [[`s:${c.id}`, 1], ['aq:H2O', (3 * c.b) / 2]], [[`s:${oxId}`, c.a / oxRow.nM], ['g:NH3', c.b]], 0.01, 298.15, 50, { kmax: 0.3, dry: false }));
        }
      }
    } else if (c.x === 'C') {
      out.push(rule(`pc_${sid}_${c.id}`, `${cap(NAME[c.el])} and carbon`, `${c.a}${c.el} + ${c.b}C → ${cs.formula}`, [[`s:${sid}`, c.a], ['s:C', c.b]], [[`s:${c.id}`, 1]], 1e-3, 1500 + 600 * nb, 200, { kmax: 0.03, dry: true }));
      if (c.id === 'al4c3' && subs.has('CH4') && subs.has('aloh3')) {
        out.push(rule('ph_al4c3', 'Aluminium carbide and water', 'Al₄C₃ + 12H₂O → 4Al(OH)₃ + 3CH₄', [['s:al4c3', 1], ['aq:H2O', 12]], [['s:aloh3', 4], ['g:CH4', 3]], 0.02, 298.15, 40, { kmax: 0.5 }));
      }
      if (c.id === 'be2c' && subs.has('CH4')) {
        out.push(rule('ph_be2c', 'Beryllium carbide and water', 'Be₂C + 4H₂O → 2Be(OH)₂ + CH₄', [['s:be2c', 1], ['aq:H2O', 4]], [['aq:Be2+', 2], ['aq:OH-', 4], ['g:CH4', 1]], 0.01, 298.15, 50, { kmax: 0.3 }));
      }
    }
  }
  // metals reducing oxides (thermites): wherever it is exothermic
  const REDUCERS = ['Li', 'Na', 'K', 'Mg', 'Ca', 'Al', 'Zn'];
  for (const ox of OXIDES) {
    const mid = OXIDE_ID[ox.el];
    const mel = elId(ox.el);
    if (!mid || !subs.has(mid) || !subs.has(mel) || ox.el === 'Fr' || ox.el === 'Ra') continue;
    for (const R of REDUCERS) {
      if (R === ox.el) continue;
      const rox = OXIDES.find((o) => o.el === R);
      const rid = OXIDE_ID[R];
      if (!rox || !rid || !subs.has(rid) || !subs.has(elId(R))) continue;
      if (CHI[R] !== undefined && CHI[ox.el] !== undefined && CHI[R] > CHI[ox.el] - 0.15) continue;
      const nR = (ox.nO * rox.nM) / rox.nO; // moles of R
      const nRox = ox.nO / rox.nO;
      const dH = nRox * rox.dHf - ox.dHf;
      if (dH > -60 || nR > 12 || ['fe2o3_Al', 'cuo_Al', 'cuo_Mg'].includes(`${mid}_${R}`)) continue;
      out.push(rule(`pt_${mid}_${R}`, `${cap(NAME[R] ?? R)} reducing ${get(mid)!.name.toLowerCase()}`, `${formula(mid)} + ${nR}${R} → ${ox.nM}${ox.el} + ${nRox}${formula(rid)}`, [[`s:${mid}`, 1], [`s:${elId(R)}`, nR]], [[`s:${elId(ox.el)}`, ox.nM], [`s:${rid}`, nRox]], 0.03, 1100 + 100 * (ox.nO > 3 ? 1 : 0), 200, {
        kmax: 0.5, kind: 'thermite', ignitable: true, heatFraction: 0.55, flame: '#fff2c0', dry: true, explain: 'A metal that holds oxygen more tightly strips it from the oxide of another: the thermite family.',
      }));
    }
  }
  void phase;
  return out;
}
