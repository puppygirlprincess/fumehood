import type { ClassicSpec } from './classics';
import type { Substance } from './types';
import type { ChemModule } from './x_types';
import { ORGANIC_ION_MASS, ORGANIC_SYS_MASS } from './organic';

// Standard synthesis reagents: trifluoroacetic acid, HMPA, tert-butyl nitrite, borane–THF, 2-methyl-2-butene, p-nosyl chloride,
// the hindered amine bases (triethylamine, DIPEA) and sodium chlorite, with the textbook reactions that use them: Jones oxidation,
// hydride reductions (LiAlH₄, BH₃·THF) and their quenches, Pinnick oxidation with its scavenger, and hydroboration.

const liquid = (id: string, name: string, formula: string, mm: number, density: number, cp: number, dHf: number, dHfGas: number, mp: number, bp: number, atoms: Record<string, number>, o: Partial<Substance> = {}): Substance => ({
  id, name, formula, state: 'l', mm, density, cp, dHf, dHfGas, mp, bp, atoms, miscible: false, color: '#f1f6f8', classes: ['solvent', 'organic'], hazards: ['harmful'], tier: 'B', category: 'Organic chemicals', ...o,
});
const solid = (id: string, name: string, formula: string, mm: number, density: number, cp: number, dHf: number, mp: number, atoms: Record<string, number>, o: Partial<Substance> = {}): Substance => ({
  id, name, formula, state: 's', mm, density, cp, dHf, mp, atoms, color: '#f4f2ea', form: 'powder', classes: ['organic'], hazards: [], tier: 'B', category: 'Organic chemicals', ...o,
});

// masses for the sidebar/solution volume bookkeeping
ORGANIC_SYS_MASS.tfa = 114.02;
ORGANIC_ION_MASS['CF3COOH'] = 114.02;
ORGANIC_ION_MASS['CF3COO-'] = 113.01;
ORGANIC_ION_MASS['Et3NH+'] = 102.2;
ORGANIC_ION_MASS['DIPEAH+'] = 130.25;
ORGANIC_ION_MASS['ClO2-'] = 67.45;
ORGANIC_ION_MASS['NsO-'] = 202.16;

// alkoxyaluminates: what LiAlH₄ becomes when it reduces an ester or reacts with an alcohol (before aqueous work-up)
const ALKOXIDES: [string, string, string, number, string, string, number, number, number][] = [
  // alcohol id, solid id, formula, molar mass, alkoxide group, name, C, H, dHf
  ['methanol', 'lial_ome4', 'LiAl(OCH₃)₄', 158.04, 'OCH₃', 'Lithium tetramethoxyaluminate', 4, 12, -1345],
  ['ethanol', 'lial_oet4', 'LiAl(OC₂H₅)₄', 214.16, 'OC₂H₅', 'Lithium tetraethoxyaluminate', 8, 20, -1500],
  ['isopropanol', 'lial_oipr4', 'LiAl(OCH(CH₃)₂)₄', 270.27, 'OCH(CH₃)₂', 'Lithium tetraisopropoxyaluminate', 12, 28, -1660],
];

export const X_SYNTH_REAGENTS: ChemModule = {
  substances: [
    liquid('tfa', 'Trifluoroacetic acid (TFA)', 'CF₃COOH', 114.02, 1.489, 140, -1069.9, -1031.4, 258.8, 345.2, { C: 2, H: 1, F: 3, O: 2 }, {
      miscible: true, classes: ['acid', 'organic', 'solvent'], hazards: ['corrosive', 'harmful', 'environment'],
      dissolve: { from: 'mol', products: [['CF3COOH', 1]], molal: 500 },
      notes: 'A colourless, fuming, pungent liquid and a strong organic acid (pKa about 0.2, about 100 000 times stronger than acetic acid) that mixes with water in all proportions. The three fluorines pull electrons off the carboxylate and stabilise it. The standard reagent for stripping Boc protecting groups and for cleaving peptides from resin; very corrosive, and the vapour burns the lungs.',
    }),
    liquid('hmpa', 'Hexamethylphosphoramide (HMPA)', 'C₆H₁₈N₃OP', 179.2, 1.03, 380, -520, -480, 280.2, 506, { C: 6, H: 18, N: 3, O: 1, P: 1 }, {
      miscible: true, hazards: ['toxic', 'health'],
      notes: 'A polar aprotic solvent that wraps tightly round metal cations (lithium especially), freeing the anion and speeding up organolithium and enolate reactions. A suspected human carcinogen, so it is used sparingly and replaced by DMPU where possible. Heats of formation estimated.',
    }),
    liquid('tbn', 'tert-Butyl nitrite', '(CH₃)₃CONO', 103.12, 0.867, 200, -200, -170, 200, 337, { C: 4, H: 9, N: 1, O: 2 }, {
      hazards: ['flammable', 'toxic'], color: '#f4eab0', flammable: { lfl: 0.02, ufl: 0.15, ait: 510 },
      notes: 'A pale yellow, volatile alkyl nitrite used to nitrosate and diazotise under non-aqueous conditions (Sandmeyer-type reactions, converting amines to diazonium salts in organic solvents). Water or moisture hydrolyses it to tert-butanol and nitrous acid. Flammable, and the vapour dilates blood vessels (like amyl nitrite). Heats of formation estimated.',
    }),
    liquid('bh3_thf', 'Borane–THF complex (BH₃·THF)', 'BH₃·C₄H₈O', 85.94, 0.89, 190, -290, -260, 165, 339, { B: 1, C: 4, H: 11, O: 1 }, {
      miscible: true, hazards: ['flammable', 'water-reactive', 'corrosive'], flammable: { lfl: 0.02, ufl: 0.12, ait: 594 },
      notes: 'Borane is a gas that dimerises to toxic diborane unless it is held by a Lewis base; the THF complex (usually sold as a 1 M solution, stabilised) is the convenient form. Reduces carboxylic acids to alcohols faster than it touches esters, hydroborates alkenes, and gives off hydrogen with water and alcohols. Store cold: it loses borane slowly. Heats of formation estimated.',
    }),
    liquid('methylbutene', '2-Methyl-2-butene', 'C₅H₁₀', 70.13, 0.662, 150, -68.1, -41.8, 139, 311.7, { C: 5, H: 10 }, {
      hazards: ['flammable', 'harmful'], flammable: { lfl: 0.014, ufl: 0.087, ait: 563 },
      notes: 'A volatile, highly flammable alkene. Used as a scavenger for hypochlorous acid in Pinnick oxidations, and (with borane) to make disiamylborane, a bulky hydroborating agent.',
    }),
    solid('nosyl_cl', '4-Nitrobenzenesulfonyl chloride (nosyl chloride)', '4-O₂NC₆H₄SO₂Cl', 221.62, 1.6, 190, -230, 350.5, { C: 6, H: 4, Cl: 1, N: 1, O: 4, S: 1 }, {
      form: 'crystals', color: '#f1ecc0', hazards: ['corrosive', 'water-reactive'], dHfAq: -240,
      notes: 'Pale yellow crystals. Turns amines into nosylamides, a protecting group that is removed under mild conditions with a thiol (the Fukuyama amine synthesis). Fumes of HCl with moist air, and it is hydrolysed slowly by water to the sulfonic acid. Heats of formation estimated.',
    }),
    liquid('dipea', 'N,N-Diisopropylethylamine (DIPEA, Hünig’s base)', '(i-Pr)₂NEt', 129.24, 0.742, 300, -190, -152, 223, 399, { C: 8, H: 19, N: 1 }, {
      hazards: ['flammable', 'corrosive', 'toxic'], flammable: { lfl: 0.007, ufl: 0.07, ait: 503 },
      notes: 'A hindered tertiary amine base: the two isopropyl groups shield the nitrogen so it takes protons (pKa of the ammonium about 11) but is almost useless as a nucleophile. Used to mop up acid in couplings and alkylations without competing. Fishy smell; only slightly soluble in water. Heats of formation estimated.',
    }),
    liquid('triethylamine', 'Triethylamine (Et₃N)', '(C₂H₅)₃N', 101.19, 0.726, 216, -127.7, -92.7, 158.4, 362, { C: 6, H: 15, N: 1 }, {
      hazards: ['flammable', 'corrosive', 'toxic'], flammable: { lfl: 0.012, ufl: 0.08, ait: 505 },
      notes: 'The workhorse tertiary amine base (the ammonium has pKa 10.75), smelling strongly of fish and ammonia. Scavenges the HCl given off by acylations and sulfonylations, leaving the solid hydrochloride. Slightly soluble in cold water, less so when warm.',
    }),
    solid('naclo2', 'Sodium chlorite', 'NaClO₂', 90.44, 2.5, 100, -307, 463, { Na: 1, Cl: 1, O: 2 }, {
      classes: ['salt', 'oxidizer'], hazards: ['oxidizer', 'toxic', 'corrosive'], form: 'crystals', color: '#f3f1e6', category: 'Salts',
      dissolve: { from: 's', products: [['Na+', 1], ['ClO2-', 1]], solTable: [[0, 34], [20, 39.5], [60, 55]] },
      notes: 'The oxidant of the Pinnick oxidation, which converts aldehydes to carboxylic acids without touching double bonds, with a scavenger to eat the hypochlorous acid it makes. Acid turns it to chlorine dioxide, an explosive yellow gas; mixed with organics or reducing agents it can ignite. Decomposes on heating.',
    }),
    // hidden products
    solid('disiamylborane', 'Disiamylborane', '((CH₃)₂CHCH(CH₃))₂BH', 154.1, 0.8, 300, -250, 320, { B: 1, C: 10, H: 23 }, {
      hidden: true, hazards: ['flammable', 'water-reactive'], color: '#eef3f5',
      notes: 'Made by adding borane to two molecules of 2-methyl-2-butene. Bulky, so it hydroborates only the least hindered carbon of an alkene. Pyrophoric when dry. Heat of formation estimated.',
    }),
    liquid('trimethyl_borate', 'Trimethyl borate', 'B(OCH₃)₃', 103.91, 0.915, 190, -850, -810, 244, 341, { B: 1, C: 3, H: 9, O: 3 }, {
      hidden: true, hazards: ['flammable', 'irritant'], notes: 'What borane gives with methanol (and boric acid with methanol and a little acid). Boils at 68 °C and burns with a green flame. Water hydrolyses it back to boric acid and methanol. Heat of formation estimated.',
    }),
    liquid('mb_chlorohydrin', '3-Chloro-2-methyl-2-butanol', 'C₅H₁₁ClO', 122.59, 1.0, 220, -350, -300, 230, 410, { C: 5, H: 11, Cl: 1, O: 1 }, {
      hidden: true, hazards: ['irritant'], notes: 'The chlorohydrin formed when hypochlorous acid adds to 2-methyl-2-butene: the scavenger product in a Pinnick oxidation. Heat of formation estimated.',
    }),
    ...ALKOXIDES.map(([, id, formula, mm, , name, C, H, dHf]) =>
      solid(id, name, formula, mm, 1.1, 220, dHf, 400, { Li: 1, Al: 1, C, H, O: 4 }, {
        hidden: true, hazards: ['water-reactive', 'flammable'], color: '#eceae4',
        notes: 'The alkoxyaluminate left when lithium aluminium hydride has given up all four hydrides, to an alcohol or by reducing an ester. Water hydrolyses it to the alcohol, lithium and aluminate. Heat of formation estimated.',
      }),
    ),
  ],
  species: [
    { id: 'CF3COOH', name: 'trifluoroacetic acid (dissolved)', charge: 0, dHf: -1075, system: 'tfa', k: 0 },
    { id: 'CF3COO-', name: 'trifluoroacetate', charge: -1, dHf: -1075.3, system: 'tfa', k: 1 },
    { id: 'Et3NH+', name: 'triethylammonium', charge: 1, dHf: -200 },
    { id: 'DIPEAH+', name: 'diisopropylethylammonium', charge: 1, dHf: -245 },
    { id: 'ClO2-', name: 'chlorite', charge: -1, dHf: -66.5 },
    { id: 'NsO-', name: '4-nitrobenzenesulfonate', charge: -1, dHf: -530 },
  ],
  systems: [{ id: 'tfa', name: 'trifluoroacetic acid / trifluoroacetate', forms: ['CF3COOH', 'CF3COO-'], pKa: [0.23] }],
  complexes: [],
  rules: (subs) => {
    const out: ClassicSpec[] = [];
    const has = (...ids: string[]) => ids.every((i) => subs.has(i));
    const ref = (id: string) => {
      const s = subs.get(id)!;
      return s.state === 'g' ? `g:${id}` : s.state === 's' ? `s:${id}` : s.miscible ? `mol:${id}` : `org:${id}`;
    };
    const F = (id: string) => subs.get(id)!.formula;
    const R = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, T: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
      out.push({ id: `xs_${id}`, name, equation: eq, reactants: r.map(([rf, nu, order]) => ({ ref: rf, nu, order })), products: p.map(([rf, nu]) => ({ ref: rf, nu })), k, T, Ea, kind: 'organic', ...extra } as ClassicSpec);

    // ── 1. Jones oxidation (chromic acid in acetone/sulfuric acid; Cr(VI) orange → Cr(III) green) ──
    if (has('cro3', 'h2so4')) {
      const exJ = 'Jones reagent is chromium trioxide in dilute sulfuric acid, added to the substrate in acetone. The orange chromium(VI) oxidises the alcohol and is itself reduced to green chromium(III): the colour change is the progress indicator. Secondary alcohols stop at the ketone, primary alcohols go on to the carboxylic acid (through the aldehyde hydrate).';
      if (has('isopropanol', 'acetone')) R('jones_ipa', 'Jones oxidation of isopropanol', '2 HCrO₄⁻ + 3 (CH₃)₂CHOH + 8 H⁺ → 2 Cr³⁺ + 3 (CH₃)₂CO + 8 H₂O', [['aq:HCrO4-', 2, 1], [ref('isopropanol'), 3, 1], ['aq:H+', 8, 1]], [['aq:Cr3+', 2], [ref('acetone'), 3], ['aq:H2O', 8]], 0.5, 298.15, 45, { kmax: 20, explain: exJ, kind: 'redox' });
      if (has('ethanol', 'acetic')) R('jones_ethanol', 'Jones oxidation of ethanol to acetic acid', '4 HCrO₄⁻ + 3 C₂H₅OH + 16 H⁺ → 4 Cr³⁺ + 3 CH₃COOH + 13 H₂O', [['aq:HCrO4-', 4, 1], [ref('ethanol'), 3, 1], ['aq:H+', 16, 1]], [['aq:Cr3+', 4], ['aq:CH3COOH', 3], ['aq:H2O', 13]], 0.2, 298.15, 50, { kmax: 20, explain: exJ, kind: 'redox' });
      if (has('benzyl_alcohol', 'benzoic')) R('jones_benzyl', 'Jones oxidation of benzyl alcohol to benzoic acid', '4 HCrO₄⁻ + 3 C₆H₅CH₂OH + 16 H⁺ → 4 Cr³⁺ + 3 C₆H₅COOH + 13 H₂O', [['aq:HCrO4-', 4, 1], [ref('benzyl_alcohol'), 3, 1], ['aq:H+', 16, 1]], [['aq:Cr3+', 4], ['aq:C6H5COOH', 3], ['aq:H2O', 13]], 0.2, 298.15, 50, { kmax: 20, explain: exJ, kind: 'redox' });
    }

    // ── 2. LiAlH₄ with alcohols, esters and acids, and the work-up ─────────────────
    if (has('lialh4')) {
      for (const [alc, id, , , grp] of ALKOXIDES) {
        if (!has(alc, id)) continue;
        R(`lialh4_${alc}`, `Lithium aluminium hydride and ${subs.get(alc)!.name.toLowerCase()}`, `LiAlH₄ + 4 ${F(alc)} → LiAl(${grp})₄ + 4 H₂`, [['s:lialh4', 1], [ref(alc), 4, 1]], [[`s:${id}`, 1], ['g:H2', 4]], 0.1, 298.15, 30, { kmax: 1, kind: 'water-metal', hotspot: 0.1, flame: '#ffb22e', explain: 'Alcohols are quenched by the hydride like water, but more gently: each O–H gives off one hydrogen and leaves an alkoxyaluminate. Add the alcohol slowly and cold, then finish with water.' });
        R(`${id}_water`, `${subs.get(id)!.name} hydrolysed`, `LiAl(${grp})₄ + 4 H₂O → 4 ${F(alc)} + Li⁺ + [Al(OH)₄]⁻`, [[`s:${id}`, 1], ['aq:H2O', 4]], [[ref(alc), 4], ['aq:Li+', 1], ['aq:[Al(OH)4]-', 1]], 0.2, 298.15, 30, { kmax: 3, kind: 'redox', explain: 'Water cleaves the alkoxyaluminate, releasing the alcohol and leaving soluble aluminate.' });
      }
      if (has('ethyl_acetate', 'lial_oet4')) R('lialh4_ethyl_acetate', 'Lithium aluminium hydride reducing ethyl acetate', 'LiAlH₄ + 2 CH₃COOC₂H₅ → LiAl(OC₂H₅)₄', [['s:lialh4', 1], [ref('ethyl_acetate'), 2, 1]], [['s:lial_oet4', 1]], 0.01, 298.15, 40, { kmax: 0.1, kind: 'redox', explain: 'Hydride adds to the ester carbonyl twice: the first expels ethoxide to give acetaldehyde, which is reduced at once to ethoxide. Both the alcohol parts of the ester end up on aluminium; water work-up releases two ethanols per ester.' });
      if (has('acetic', 'ethanol')) R('lialh4_acetic', 'Lithium aluminium hydride reducing acetic acid', '3 LiAlH₄ + 4 CH₃COOH + 8 H₂O → 4 C₂H₅OH + 3 Li⁺ + 3 [Al(OH)₄]⁻ + 4 H₂', [['s:lialh4', 3, 1], ['aq:CH3COOH', 4, 1], ['aq:H2O', 8]], [['mol:ethanol', 4], ['aq:Li+', 3], ['aq:[Al(OH)4]-', 3], ['g:H2', 4]], 0.05, 298.15, 35, { kmax: 2, kind: 'redox', hotspot: 0.3, explain: 'A carboxylic acid first loses its acidic proton to the hydride (giving hydrogen), then the carboxylate is reduced all the way to the primary alcohol. Overall, net of work-up, shown here.' });
    }

    // ── 3. BH₃·THF ─────────────────────────────────────────────────────────────────
    if (has('bh3_thf', 'thf', 'boric')) {
      R('bh3_water', 'Borane–THF and water', 'BH₃·THF + 3 H₂O → B(OH)₃ + 3 H₂ + THF', [['mol:bh3_thf', 1, 1], ['aq:H2O', 3]], [['aq:B(OH)3', 1], ['g:H2', 3], ['mol:thf', 1]], 1, 298.15, 25, { kmax: 5, kind: 'water-metal', hotspot: 0.3, flame: '#ffb22e', explain: 'Water hydrolyses borane at once, giving boric acid and three hydrogens: this is the quench for a borane reaction. Add it slowly and cold, because the hydrogen is flammable.' });
      if (has('methanol', 'trimethyl_borate')) R('bh3_methanol', 'Borane–THF and methanol', 'BH₃·THF + 3 CH₃OH → B(OCH₃)₃ + 3 H₂ + THF', [['mol:bh3_thf', 1, 1], ['mol:methanol', 3, 1]], [['org:trimethyl_borate', 1], ['g:H2', 3], ['mol:thf', 1]], 0.5, 298.15, 25, { kmax: 5, kind: 'water-metal', hotspot: 0.2, explain: 'Methanol is the usual way to quench borane reductions: it burns the excess off as hydrogen and volatile trimethyl borate (which is then stripped off with the solvent).' });
      if (has('acetic', 'ethanol')) R('bh3_acetic', 'Borane–THF reducing acetic acid', '3 CH₃COOH + 2 BH₃·THF + 3 H₂O → 3 C₂H₅OH + 2 B(OH)₃ + 2 THF', [['aq:CH3COOH', 3, 1], ['mol:bh3_thf', 2, 1], ['aq:H2O', 3]], [['mol:ethanol', 3], ['aq:B(OH)3', 2], ['mol:thf', 2]], 0.05, 298.15, 40, { kmax: 2, kind: 'redox', hotspot: 0.2, explain: 'Borane attacks the carboxylic acid (via an acyloxyborane) far faster than an ester, so it reduces a CO₂H selectively to CH₂OH while leaving esters and nitro groups alone. The boron ends up as boric acid after work-up.' });
      if (has('benzoic', 'benzyl_alcohol')) R('bh3_benzoic', 'Borane–THF reducing benzoic acid', '3 C₆H₅COOH + 2 BH₃·THF + 3 H₂O → 3 C₆H₅CH₂OH + 2 B(OH)₃ + 2 THF', [['s:benzoic', 3, 1], ['mol:bh3_thf', 2, 1], ['aq:H2O', 3]], [['org:benzyl_alcohol', 3], ['aq:B(OH)3', 2], ['mol:thf', 2]], 0.02, 298.15, 40, { kmax: 1, kind: 'redox', explain: 'Benzoic acid is reduced by borane to benzyl alcohol; the selectivity for acids over esters makes BH₃·THF the reagent of choice for reducing a CO₂H next to an ester.' });
      if (has('methylbutene', 'disiamylborane')) R('hydroboration_sia', 'Borane–THF and 2-methyl-2-butene (disiamylborane)', '2 (CH₃)₂C=CHCH₃ + BH₃·THF → ((CH₃)₂CHCH(CH₃))₂BH + THF', [['org:methylbutene', 2, 1], ['mol:bh3_thf', 1, 1]], [['s:disiamylborane', 1], ['mol:thf', 1]], 0.1, 273.15, 30, { kmax: 2, kind: 'organic', explain: 'B–H adds across the C=C, boron going to the less hindered carbon. Two molecules of this very branched alkene stop at the dialkylborane: bulky disiamylborane, selective for terminal alkenes and alkynes.' });
    }

    // ── 4. Pinnick oxidation (NaClO₂ and a scavenger) ──────────────────────────────
    if (has('naclo2')) {
      const exP = 'The Pinnick (Lindgren) oxidation turns an aldehyde into a carboxylic acid under mildly acidic conditions with chlorite, leaving C=C bonds and most other groups alone. The by-product is hypochlorous acid, which is mopped up with a scavenger (2-methyl-2-butene) so it does not chlorinate the substrate.';
      if (has('acetaldehyde', 'acetic')) R('pinnick_acetaldehyde', 'Pinnick oxidation of acetaldehyde', 'CH₃CHO + ClO₂⁻ + H⁺ → CH₃COOH + HOCl', [['g:acetaldehyde', 1, 1], ['aq:ClO2-', 1, 1], ['aq:H+', 1, 1]], [['aq:CH3COOH', 1], ['aq:HOCl', 1]], 0.2, 298.15, 40, { kmax: 5, maxPH: 7, kind: 'redox', explain: exP });
      if (has('benzaldehyde', 'benzoic')) R('pinnick_benzaldehyde', 'Pinnick oxidation of benzaldehyde', 'C₆H₅CHO + ClO₂⁻ + H⁺ → C₆H₅COOH + HOCl', [['org:benzaldehyde', 1, 1], ['aq:ClO2-', 1, 1], ['aq:H+', 1, 1]], [['s:benzoic', 1], ['aq:HOCl', 1]], 0.1, 298.15, 40, { kmax: 5, maxPH: 7, kind: 'redox', explain: exP });
      if (has('methylbutene', 'mb_chlorohydrin')) R('pinnick_scavenger', 'HOCl scavenged by 2-methyl-2-butene', '(CH₃)₂C=CHCH₃ + HOCl → (CH₃)₂C(OH)CHClCH₃', [['org:methylbutene', 1, 1], ['aq:HOCl', 1, 1]], [['org:mb_chlorohydrin', 1]], 1, 298.15, 30, { kmax: 10, kind: 'organic', explain: 'Hypochlorous acid adds across the electron-rich double bond of 2-methyl-2-butene to give a chlorohydrin, taking the HOCl out of play so it cannot chlorinate the product or destroy the chlorite.' });
    }

    // ── 5. tert-butyl nitrite and nosyl chloride hydrolyse ────────────────────────
    if (has('tbn', 'tbutanol')) R('tbn_hydrolysis', 'tert-Butyl nitrite hydrolysing', '(CH₃)₃CONO + H₂O → (CH₃)₃COH + HNO₂', [['org:tbn', 1, 1], ['aq:H2O', 1]], [[ref('tbutanol'), 1], ['aq:HNO2', 1]], 1e-4, 298.15, 60, { catalysts: [{ ref: 'aq:H+', nu: 0, order: 1 }], explain: 'Water, faster with acid, swaps the nitrite group for hydroxyl: tert-butanol and nitrous acid. This is why the reagent must be kept dry.' });
    if (has('nosyl_cl')) R('nosyl_hydrolysis', 'Nosyl chloride hydrolysing', '4-O₂NC₆H₄SO₂Cl + H₂O → 4-O₂NC₆H₄SO₃⁻ + 2 H⁺ + Cl⁻', [['s:nosyl_cl', 1, 1], ['aq:H2O', 1]], [['aq:NsO-', 1], ['aq:H+', 2], ['aq:Cl-', 1]], 1e-4, 298.15, 70, { kmax: 0.05, explain: 'A sulfonyl chloride is slowly hydrolysed by water to the sulfonic acid and hydrochloric acid, which is why it fumes in moist air and must be kept dry.' });

    // ── 6. amine bases take protons ────────────────────────────────────────────────
    for (const [id, ion, nm, pKa] of [['triethylamine', 'Et3NH+', 'triethylammonium', 10.75], ['dipea', 'DIPEAH+', 'diisopropylethylammonium', 11]] as const) {
      if (!has(id)) continue;
      const nmx = subs.get(id)!.name.split(' (')[0].toLowerCase();
      R(`${id}_acid`, `${subs.get(id)!.name.split(' (')[0]} neutralising acid`, `${F(id)} + H⁺ → ${nm}`, [[`org:${id}`, 1, 1], ['aq:H+', 1, 1]], [[`aq:${ion}`, 1]], 1, 298.15, 10, { kmax: 5, maxPH: pKa - 1, explain: `${nmx} is a base (the ${nm} ion has pKa about ${pKa}): it mops up acid, going into solution as the ammonium salt.` });
      R(`${id}_base`, `${subs.get(id)!.name.split(' (')[0]} freed by alkali`, `${nm} + OH⁻ → ${F(id)} + H₂O`, [[`aq:${ion}`, 1, 1], ['aq:OH-', 1, 1]], [[`org:${id}`, 1], ['aq:H2O', 1]], 5, 298.15, 10, { kmax: 5, minPH: pKa + 0.5, explain: `Strong alkali deprotonates the ${nm} ion, freeing the amine, which separates as an oily layer.` });
    }
    return out;
  },
};
