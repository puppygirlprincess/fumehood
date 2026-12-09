import type { ClassicSpec } from './classics';
import type { Substance } from './types';
import type { ChemModule } from './x_types';
import { X_OXYANION } from './x_oxyanion';
import { X_REDOX } from './x_redox';

// Permanganate redox chemistry: acid → Mn²⁺ (colourless), neutral → MnO₂ (brown), strongly alkaline → manganate (green),
// i.e. the "chameleon" colour change. Reductions are generated from half-reactions and balanced automatically.
// Not modelled on purpose: manganese heptoxide (Mn₂O₇, explosive) from KMnO₄ and concentrated sulfuric acid.

type Atoms = Record<string, number>;
/** [display formula, atoms, charge] */
type Sp = [string, Atoms, number];

/** Species used by the generated rules (also read by the tests to check atom and charge balance). */
export const XK_SPECIES: Record<string, Sp> = {
  'aq:MnO4-': ['MnO₄⁻', { Mn: 1, O: 4 }, -1],
  'aq:MnO4^2-': ['MnO₄²⁻', { Mn: 1, O: 4 }, -2],
  'aq:Mn2+': ['Mn²⁺', { Mn: 1 }, 2],
  's:mno2': ['MnO₂', { Mn: 1, O: 2 }, 0],
  'aq:H+': ['H⁺', { H: 1 }, 1],
  'aq:OH-': ['OH⁻', { O: 1, H: 1 }, -1],
  'aq:H2O': ['H₂O', { H: 2, O: 1 }, 0],
  'aq:H2CO3': ['CO₂', { C: 1, H: 2, O: 3 }, 0],
  'aq:NH4+': ['NH₄⁺', { N: 1, H: 4 }, 1],
  'aq:I-': ['I⁻', { I: 1 }, -1],
  'mol:I2': ['I₂', { I: 2 }, 0],
  'aq:IO3-': ['IO₃⁻', { I: 1, O: 3 }, -1],
  'aq:S2O3^2-': ['S₂O₃²⁻', { S: 2, O: 3 }, -2],
  'aq:SO4^2-': ['SO₄²⁻', { S: 1, O: 4 }, -2],
  'aq:HSO3-': ['HSO₃⁻', { H: 1, S: 1, O: 3 }, -1],
  'aq:SO3^2-': ['SO₃²⁻', { S: 1, O: 3 }, -2],
  'g:SO2': ['SO₂', { S: 1, O: 2 }, 0],
  'aq:H2S(aq)': ['H₂S', { H: 2, S: 1 }, 0],
  's:S': ['S', { S: 1 }, 0],
  'aq:Br-': ['Br⁻', { Br: 1 }, -1],
  'org:bromine': ['Br₂', { Br: 2 }, 0],
  'aq:Cl-': ['Cl⁻', { Cl: 1 }, -1],
  'g:Cl2': ['Cl₂', { Cl: 2 }, 0],
  'aq:Sn2+': ['Sn²⁺', { Sn: 1 }, 2],
  'aq:Sn4+': ['Sn⁴⁺', { Sn: 1 }, 4],
  's:Zn': ['Zn', { Zn: 1 }, 0],
  'aq:Zn2+': ['Zn²⁺', { Zn: 1 }, 2],
  's:Fe': ['Fe', { Fe: 1 }, 0],
  'aq:Fe3+': ['Fe³⁺', { Fe: 1 }, 3],
  'aq:NO2-': ['NO₂⁻', { N: 1, O: 2 }, -1],
  'aq:NO3-': ['NO₃⁻', { N: 1, O: 3 }, -1],
  'mol:ascorbic': ['C₆H₈O₆', { C: 6, H: 8, O: 6 }, 0],
  'mol:dehydroascorbic': ['C₆H₆O₆', { C: 6, H: 6, O: 6 }, 0],
  'aq:HCOOH': ['HCOOH', { C: 1, H: 2, O: 2 }, 0],
  'aq:HCOO-': ['HCOO⁻', { C: 1, H: 1, O: 2 }, -1],
  'glycerol': ['C₃H₈O₃', { C: 3, H: 8, O: 3 }, 0],
  'ethylene_glycol': ['C₂H₆O₂', { C: 2, H: 6, O: 2 }, 0],
  'glucose': ['C₆H₁₂O₆', { C: 6, H: 12, O: 6 }, 0],
  'fructose': ['C₆H₁₂O₆', { C: 6, H: 12, O: 6 }, 0],
  'sucrose': ['C₁₂H₂₂O₁₁', { C: 12, H: 22, O: 11 }, 0],
  'aq:C6H5OH': ['C₆H₅OH', { C: 6, H: 6, O: 1 }, 0],
  'aq:C6H5O-': ['C₆H₅O⁻', { C: 6, H: 5, O: 1 }, -1],
  'aq:HSal': ['C₇H₆O₃', { C: 7, H: 6, O: 3 }, 0],
  'aq:Sal-': ['C₇H₅O₃⁻', { C: 7, H: 5, O: 3 }, -1],
  'aniline': ['C₆H₇N', { C: 6, H: 7, N: 1 }, 0],
  'acetone': ['C₃H₆O', { C: 3, H: 6, O: 1 }, 0],
  'hexene': ['C₆H₁₂', { C: 6, H: 12 }, 0],
  'cyclohexene': ['C₆H₁₀', { C: 6, H: 10 }, 0],
  'styrene': ['C₈H₈', { C: 8, H: 8 }, 0],
  'butene': ['C₄H₈', { C: 4, H: 8 }, 0],
  'butadiene': ['C₄H₆', { C: 4, H: 6 }, 0],
  'aq:C4H9COOH': ['C₄H₉COOH', { C: 5, H: 10, O: 2 }, 0],
  'aq:C2H5COOH': ['C₂H₅COOH', { C: 3, H: 6, O: 2 }, 0],
  'aq:C6H5COOH': ['C₆H₅COOH', { C: 7, H: 6, O: 2 }, 0],
  'aq:H2C2O4': ['(COOH)₂', { C: 2, H: 2, O: 4 }, 0],
};

type Regime = 'acid' | 'neu' | 'alk' | 'alk2';
interface Oxidant { ne: number; left: [string, number][]; right: [string, number][] }
const OXIDANT: Record<Regime, Oxidant> = {
  acid: { ne: 5, left: [['aq:MnO4-', 1], ['aq:H+', 8]], right: [['aq:Mn2+', 1], ['aq:H2O', 4]] },
  neu: { ne: 3, left: [['aq:MnO4-', 1], ['aq:H2O', 2]], right: [['s:mno2', 1], ['aq:OH-', 4]] },
  alk: { ne: 1, left: [['aq:MnO4-', 1]], right: [['aq:MnO4^2-', 1]] },
  alk2: { ne: 2, left: [['aq:MnO4^2-', 1], ['aq:H2O', 2]], right: [['s:mno2', 1], ['aq:OH-', 4]] },
};
const PH: Record<Regime, { minPH?: number; maxPH?: number }> = { acid: { maxPH: 4 }, neu: { minPH: 4, maxPH: 12 }, alk: { minPH: 12 }, alk2: { minPH: 12 } };
const REGIME_LABEL: Record<Regime, string> = { acid: 'in acid', neu: 'in neutral solution', alk: 'in alkali (to manganate)', alk2: 'in alkali (manganate to MnO₂)' };

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

interface Red {
  /** Reaction ref of the reductant, and the key in XK_SPECIES (defaults to the ref) */
  ref: string;
  sp?: string;
  nr?: number;
  order?: number;
}

/** Balanced reactants/products for `nr` reductants oxidised to `prods` by permanganate in the given regime, or null. */
export function balanceMn(red: Red, prods: [string, number][], reg: Regime): { r: [string, number][]; p: [string, number][]; eq: string } | null {
  const spec = XK_SPECIES[red.sp ?? red.ref];
  if (!spec) return null;
  const nr = red.nr ?? 1;
  const sum = (el: string) => prods.reduce((a, [ref, n]) => a + n * (XK_SPECIES[ref]?.[1][el] ?? 0), 0);
  const qp = prods.reduce((a, [ref, n]) => a + n * (XK_SPECIES[ref]?.[2] ?? 0), 0);
  const w = sum('O') - nr * (spec[1].O ?? 0);
  const x = nr * (spec[1].H ?? 0) + 2 * w - sum('H');
  const e = qp + x - nr * spec[2];
  if (!(e > 0)) return null;
  const ox = OXIDANT[reg];
  const g = gcd(e, ox.ne);
  const fR = ox.ne / g;
  const fO = e / g;
  const net = new Map<string, number>();
  const add = (ref: string, n: number) => net.set(ref, (net.get(ref) ?? 0) + n);
  add(red.ref, -fR * nr);
  for (const [ref, n] of prods) add(ref, fR * n);
  add('aq:H2O', -fR * w);
  add('aq:H+', fR * x);
  for (const [ref, n] of ox.left) add(ref, -fO * n);
  for (const [ref, n] of ox.right) add(ref, fO * n);
  if (reg !== 'acid') {
    const a = net.get('aq:H+') ?? 0;
    net.set('aq:H+', 0);
    add('aq:H2O', a);
    add('aq:OH-', -a);
  }
  // cancel water and the acid/base pair that appear on both sides
  const r: [string, number][] = [];
  const p: [string, number][] = [];
  for (const [ref, n] of net) {
    if (Math.abs(n) < 1e-9) continue;
    if (n < 0) r.push([ref, -n]);
    else p.push([ref, n]);
  }
  // keep the oxidant first among the reactants, in the same order as the other rules
  const fmt = (l: [string, number][]) => l.map(([ref, n]) => `${n === 1 ? '' : `${n} `}${(XK_SPECIES[ref] ?? XK_SPECIES[ref.slice(ref.indexOf(':') + 1)])?.[0] ?? ref}`).join(' + ');
  return { r, p, eq: `${fmt(r)} → ${fmt(p)}` };
}

export const X_KMNO4: ChemModule = {
  substances: [],
  species: [
    { id: 'MnO4^2-', name: 'manganate', charge: -2, dHf: -653.0, color: { hex: '#1f8a3a', ref: 0.002 } },
  ],
  systems: [],
  complexes: [],
  rules: (subs) => {
    const out: ClassicSpec[] = [];
    const has = (...ids: string[]) => ids.every((i) => subs.has(i));
    const hasSpecies = (id: string) => [...X_OXYANION.species, ...X_REDOX.species].some((s) => s.id === id);
    const refOf = (id: string) => {
      const s = subs.get(id)!;
      return s.state === 'g' ? `g:${id}` : s.state === 's' ? `s:${id}` : s.miscible ? `mol:${id}` : `org:${id}`;
    };
    const molRef = (id: string) => (subs.get(id)!.state === 's' ? `mol:${id}` : refOf(id));

    interface Gen {
      key: string;
      name: string;
      red: Red;
      prods: [string, number][];
      /** k (M⁻¹ s⁻¹ at 298 K) per regime; Ea in kJ/mol */
      k: Partial<Record<Regime, number>>;
      Ea: number;
      explain?: Partial<Record<Regime, string>>;
      kmax?: number;
      hOrder?: number;
      extra?: Partial<ClassicSpec>;
      /** per-regime reductant (e.g. formic acid vs formate) */
      redByReg?: Partial<Record<Regime, Red>>;
    }
    const gen = (g: Gen) => {
      for (const reg of Object.keys(g.k) as Regime[]) {
        const red = g.redByReg?.[reg] ?? g.red;
        const b = balanceMn(red, g.prods, reg);
        if (!b) continue;
        const solid = red.ref.startsWith('s:');
        const reactants = b.r.map(([ref, nu]) => ({
          ref,
          nu,
          order: ref === red.ref ? (solid ? undefined : red.order ?? 1) : ref === 'aq:MnO4-' || ref === 'aq:MnO4^2-' ? 1 : ref === 'aq:H+' && g.hOrder ? g.hOrder : undefined,
        }));
        out.push({
          id: `xk_${g.key}_${reg}`,
          name: `${g.name} and permanganate ${REGIME_LABEL[reg]}`,
          equation: b.eq,
          reactants,
          products: b.p.map(([ref, nu]) => ({ ref, nu })),
          k: g.k[reg]!,
          T: 298.15,
          Ea: g.Ea,
          kind: 'redox',
          kmax: g.kmax ?? 5,
          ...PH[reg],
          ...(g.explain?.[reg] ? { explain: g.explain[reg] } : {}),
          ...g.extra,
        } as ClassicSpec);
      }
    };
    const ACID_NOTE = 'In acid permanganate is reduced all the way to colourless manganese(II): the purple simply disappears.';
    const NEU_NOTE = 'In neutral solution permanganate stops at brown manganese dioxide.';

    // ── manganate: the green intermediate of alkaline permanganate ──────────
    out.push({
      id: 'xk_manganate_disprop', name: 'Manganate disproportionating', equation: '3 MnO₄²⁻ + 2 H₂O → 2 MnO₄⁻ + MnO₂ + 4 OH⁻',
      reactants: [{ ref: 'aq:MnO4^2-', nu: 3, order: 1 }, { ref: 'aq:H2O', nu: 2 }], products: [{ ref: 'aq:MnO4-', nu: 2 }, { ref: 's:mno2', nu: 1 }, { ref: 'aq:OH-', nu: 4 }],
      k: 2, T: 298.15, Ea: 40, kind: 'redox', maxPH: 12, kmax: 10,
      explain: 'Green manganate is only stable in strongly alkaline solution. Below about pH 12 it disproportionates at once into purple permanganate and brown manganese dioxide.',
    } as ClassicSpec);

    // ── inorganic reductants ────────────────────────────────────────────────
    gen({ key: 'iodide', name: 'Iodide', red: { ref: 'aq:I-', nr: 2 }, prods: [['mol:I2', 1]], k: { acid: 50, neu: 5 }, Ea: 30,
      explain: { acid: 'Acidified permanganate oxidises iodide to iodine: the purple turns brown with I₂.', neu: 'Even without acid iodide reduces permanganate, to brown MnO₂ and iodine.' } });
    gen({ key: 'iodate', name: 'Iodide (to iodate)', red: { ref: 'aq:I-' }, prods: [['aq:IO3-', 1]], k: { neu: 0.05, alk: 0.5 }, Ea: 40,
      explain: { neu: 'Excess permanganate goes further than iodine and makes colourless iodate.' } });
    gen({ key: 'thiosulfate', name: 'Thiosulfate', red: { ref: 'aq:S2O3^2-' }, prods: [['aq:SO4^2-', 2]], k: { acid: 20, neu: 2, alk: 0.5 }, Ea: 40,
      explain: { neu: 'Permanganate takes thiosulfate all the way to sulfate, unlike iodine, which stops at tetrathionate.' } });
    gen({ key: 'bisulfite', name: 'Hydrogen sulfite', red: { ref: 'aq:HSO3-' }, prods: [['aq:SO4^2-', 1]], k: { acid: 100, neu: 50 }, Ea: 30,
      explain: { acid: 'Sulfite and SO₂ decolourise acidified permanganate: a classic test for sulfur dioxide.' } });
    gen({ key: 'sulfite', name: 'Sulfite', red: { ref: 'aq:SO3^2-' }, prods: [['aq:SO4^2-', 1]], k: { neu: 50, alk: 20 }, Ea: 30 });
    gen({ key: 'so2', name: 'Sulfur dioxide', red: { ref: 'g:SO2' }, prods: [['aq:SO4^2-', 1]], k: { acid: 50, neu: 50 }, Ea: 30,
      explain: { acid: 'Bubbled through acidified permanganate, sulfur dioxide turns it from purple to colourless.' } });
    gen({ key: 'h2s', name: 'Hydrogen sulfide', red: { ref: 'aq:H2S(aq)' }, prods: [['s:S', 1]], k: { acid: 10, neu: 5 }, Ea: 30,
      explain: { acid: 'Hydrogen sulfide reduces permanganate and is itself oxidised to a milky cloud of sulfur.' } });
    gen({ key: 'bromide', name: 'Bromide', red: { ref: 'aq:Br-', nr: 2 }, prods: [['org:bromine', 1]], k: { acid: 1e-3 }, Ea: 50, hOrder: 2, kmax: 1,
      explain: { acid: 'Only in strong acid is permanganate a strong enough oxidiser to take bromide to bromine.' } });
    // The classic laboratory preparation of chlorine
    gen({ key: 'chloride', name: 'Chloride (concentrated HCl)', red: { ref: 'aq:Cl-', nr: 10 }, prods: [['g:Cl2', 5]], k: { acid: 3e-4 }, Ea: 50, hOrder: 2, kmax: 0.5,
      explain: { acid: 'Solid potassium permanganate dropped into concentrated hydrochloric acid gives chlorine gas without heating: 2 KMnO₄ + 16 HCl → 2 KCl + 2 MnCl₂ + 5 Cl₂ + 8 H₂O. It is the classic quick preparation. Do it only in a fume hood.' } });
    if (hasSpecies('Sn4+')) gen({ key: 'tin2', name: 'Tin(II)', red: { ref: 'aq:Sn2+' }, prods: [['aq:Sn4+', 1]], k: { acid: 100 }, Ea: 30 });
    gen({ key: 'zinc', name: 'Zinc', red: { ref: 's:Zn' }, prods: [['aq:Zn2+', 1]], k: { acid: 0.05, neu: 0.01 }, Ea: 40, kmax: 1,
      explain: { acid: 'Zinc reduces acidified permanganate to colourless manganese(II) while it dissolves.' } });
    gen({ key: 'iron', name: 'Iron', red: { ref: 's:Fe' }, prods: [['aq:Fe3+', 1]], k: { acid: 0.02, neu: 0.005 }, Ea: 45, kmax: 1 });
    if (hasSpecies('NO2-')) gen({ key: 'nitrite', name: 'Nitrite', red: { ref: 'aq:NO2-' }, prods: [['aq:NO3-', 1]], k: { acid: 50, neu: 5, alk: 1 }, Ea: 35,
      explain: { acid: 'Nitrite is oxidised to nitrate: acidified permanganate is decolourised by it, a standard titration of nitrite.' } });
    out.push({
      id: 'xk_mn2_comproportion', name: 'Permanganate and manganese(II)', equation: '2 MnO₄⁻ + 3 Mn²⁺ + 2 H₂O → 5 MnO₂ + 4 H⁺',
      reactants: [{ ref: 'aq:MnO4-', nu: 2, order: 1 }, { ref: 'aq:Mn2+', nu: 3, order: 1 }, { ref: 'aq:H2O', nu: 2 }], products: [{ ref: 's:mno2', nu: 5 }, { ref: 'aq:H+', nu: 4 }],
      k: 0.5, T: 298.15, Ea: 45, kind: 'redox', minPH: 2, kmax: 2,
      explain: 'Permanganate and manganese(II) comproportionate to brown manganese dioxide: the same brown precipitate appears when a permanganate titration is run too fast or in too little acid.',
    } as ClassicSpec);
    gen({ key: 'ascorbic', name: 'Ascorbic acid', red: { ref: 'mol:ascorbic' }, prods: [['mol:dehydroascorbic', 1]], k: { acid: 100, neu: 30, alk: 10 }, Ea: 25,
      explain: { acid: 'Vitamin C is a strong reducing agent and decolourises permanganate at once.' } });
    gen({ key: 'formic', name: 'Formic acid', red: { ref: 'aq:HCOOH' }, prods: [['aq:H2CO3', 1]], k: { acid: 0.5, neu: 2, alk: 5 }, Ea: 45,
      redByReg: { neu: { ref: 'aq:HCOO-' }, alk: { ref: 'aq:HCOO-' } },
      explain: { acid: 'Formic acid is easily oxidised, to carbon dioxide: the purple fades.' } });

    // ── organic reductants ──────────────────────────────────────────────────
    const SUGAR_ALK = 'The chameleon reaction: in strong alkali permanganate is reduced by the sugar first to green manganate (one electron) and then, on standing, to brown manganese dioxide.';
    if (has('glycerol')) gen({ key: 'glycerol', name: 'Glycerol', red: { ref: refOf('glycerol'), sp: 'glycerol' }, prods: [['aq:H2CO3', 3]], k: { acid: 0.01, neu: 0.002, alk: 0.1, alk2: 0.02 }, Ea: 55,
      explain: { alk: SUGAR_ALK, neu: NEU_NOTE } });
    if (has('ethylene_glycol')) gen({ key: 'eglycol', name: 'Ethylene glycol', red: { ref: refOf('ethylene_glycol'), sp: 'ethylene_glycol' }, prods: [['aq:H2CO3', 2]], k: { neu: 1e-3, alk: 0.05, alk2: 0.01 }, Ea: 55 });
    for (const [id, nC, k] of [['glucose', 6, 1], ['fructose', 6, 1], ['sucrose', 12, 0.1]] as const) {
      if (!has(id)) continue;
      gen({ key: id, name: subs.get(id)!.name, red: { ref: molRef(id), sp: id }, prods: [['aq:H2CO3', nC]], k: { acid: 5e-4, neu: 1e-3, alk: 0.5 * k, alk2: 0.05 * k }, Ea: 50,
        explain: { alk: SUGAR_ALK, neu: NEU_NOTE } });
    }
    gen({ key: 'phenol', name: 'Phenol', red: { ref: 'aq:C6H5OH' }, prods: [['aq:H2CO3', 6]], k: { acid: 0.05, neu: 0.05, alk: 0.5 }, Ea: 50,
      redByReg: { alk: { ref: 'aq:C6H5O-' } }, explain: { neu: 'Phenol is oxidised and broken up by permanganate: the purple is lost and brown MnO₂ settles.' } });
    gen({ key: 'salicylic', name: 'Salicylic acid', red: { ref: 'aq:HSal' }, prods: [['aq:H2CO3', 7]], k: { acid: 1e-3, neu: 5e-3 }, Ea: 55,
      redByReg: { neu: { ref: 'aq:Sal-' } } });
    if (has('aniline')) gen({ key: 'aniline', name: 'Aniline', red: { ref: refOf('aniline'), sp: 'aniline' }, prods: [['aq:H2CO3', 6], ['aq:NH4+', 1]], k: { acid: 1e-3, neu: 0.01 }, Ea: 50,
      explain: { neu: 'Aniline is easily oxidised, here taken all the way to carbon dioxide and ammonium (in reality a dark tarry mixture forms first).' } });
    if (has('acetone')) gen({ key: 'acetone', name: 'Acetone', red: { ref: refOf('acetone'), sp: 'acetone' }, prods: [['aq:H2CO3', 3]], k: { alk: 5e-4 }, Ea: 60,
      explain: { alk: 'Acetone resists permanganate in neutral and acid solution, but hot strong alkali slowly breaks it down.' } });

    // alkenes: the Baeyer test, beyond ethene and propene (those, with their diols, are in organic.ts)
    const BAEYER = 'The purple turns brown (manganese dioxide) when permanganate meets a double bond: the Baeyer test for unsaturation.';
    if (has('hexene')) gen({ key: 'hexene', name: '1-Hexene', red: { ref: 'org:hexene', sp: 'hexene' }, prods: [['aq:C4H9COOH', 1], ['aq:H2CO3', 1]], k: { acid: 3e-3, neu: 3e-3 }, Ea: 40, explain: { neu: BAEYER } });
    if (has('cyclohexene')) gen({ key: 'cyclohexene', name: 'Cyclohexene', red: { ref: 'org:cyclohexene', sp: 'cyclohexene' }, prods: [['aq:H2CO3', 6]], k: { acid: 3e-3, neu: 3e-3 }, Ea: 40, explain: { neu: BAEYER } });
    if (has('styrene')) gen({ key: 'styrene', name: 'Styrene', red: { ref: 'org:styrene', sp: 'styrene' }, prods: [['aq:C6H5COOH', 1], ['aq:H2CO3', 1]], k: { acid: 3e-3, neu: 3e-3 }, Ea: 40, explain: { neu: BAEYER } });
    if (has('butene')) gen({ key: 'butene', name: '1-Butene', red: { ref: 'g:butene', sp: 'butene' }, prods: [['aq:C2H5COOH', 1], ['aq:H2CO3', 1]], k: { acid: 3e-3, neu: 3e-3 }, Ea: 40, explain: { neu: BAEYER } });
    if (has('butadiene')) gen({ key: 'butadiene', name: '1,3-Butadiene', red: { ref: 'g:butadiene', sp: 'butadiene' }, prods: [['aq:H2C2O4', 1], ['aq:H2CO3', 2]], k: { acid: 5e-3, neu: 5e-3 }, Ea: 40, explain: { neu: BAEYER } });

    // ── solid permanganate and glycerol ─────────────────────────────────────
    if (has('kmno4', 'glycerol', 'mno2', 'koh')) {
      out.push({
        id: 'xk_glycerol_fire', name: 'Potassium permanganate crystals and glycerol', equation: '14 KMnO₄ + 3 C₃H₈O₃ → 14 MnO₂ + 14 KOH + 9 CO₂ + 5 H₂O',
        reactants: [{ ref: 's:kmno4', nu: 14 }, { ref: refOf('glycerol'), nu: 3 }],
        products: [{ ref: 's:mno2', nu: 14 }, { ref: 's:koh', nu: 14 }, { ref: 'g:CO2', nu: 9 }, { ref: 'g:water', nu: 5 }],
        k: 2e-5, T: 298.15, Ea: 100, kind: 'combustion', ignitable: true, dry: true, kmax: 0.3, heatFraction: 0.7, hotspot: 0.3, flame: '#c58cff',
        explain: 'Crystals of potassium permanganate wetted with glycerol do nothing for half a minute, then warm up, smoke and burst into a violet flame. The oxidation is exothermic and speeds up as it heats itself: a thermal runaway.',
      } as ClassicSpec);
    }
    return out;
  },
};
