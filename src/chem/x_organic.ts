import type { ClassicSpec } from './classics';
import type { Substance } from './types';
import type { ChemModule } from './x_types';
import { ORGANIC_ION_MASS, ORGANIC_SYS_MASS } from './organic';

// More classic organic chemistry: aspirin and acetanilide (acylation by acetic anhydride and acetyl chloride), methyl benzoate,
// the aldol, Claisen–Schmidt and Cannizzaro reactions, phenol–formaldehyde resin (Bakelite) and the Williamson ether synthesis.

const liquid = (id: string, name: string, formula: string, mm: number, density: number, cp: number, dHf: number, dHfGas: number, mp: number, bp: number, atoms: Record<string, number>, o: Partial<Substance> = {}): Substance => ({
  id, name, formula, state: 'l', mm, density, cp, dHf, dHfGas, mp, bp, atoms, miscible: false, color: '#f1f6f8', classes: ['solvent', 'organic'], hazards: ['harmful'], tier: 'B', category: 'Organic chemicals', ...o,
});
const solid = (id: string, name: string, formula: string, mm: number, density: number, cp: number, dHf: number, mp: number, atoms: Record<string, number>, o: Partial<Substance> = {}): Substance => ({
  id, name, formula, state: 's', mm, density, cp, dHf, mp, atoms, color: '#f4f2ea', form: 'powder', classes: ['organic'], hazards: [], tier: 'B', category: 'Organic chemicals', ...o,
});

// aspirin's own acid–base pair
ORGANIC_SYS_MASS.aspirin = 180.16;
ORGANIC_ION_MASS['HAsp'] = 180.16;
ORGANIC_ION_MASS['Asp-'] = 179.15;

export const X_ORGANIC: ChemModule = {
  substances: [
    solid('aspirin', 'Aspirin (acetylsalicylic acid)', 'C₉H₈O₄', 180.16, 1.4, 160, -805, 408, { C: 9, H: 8, O: 4 }, {
      form: 'crystals', color: '#ffffff', classes: ['acid', 'organic'], hazards: ['harmful'],
      dissolve: { from: 's', products: [['HAsp', 1]], solTable: [[0, 0.18], [20, 0.33], [37, 1.0], [60, 2.5], [90, 8]], rate: 0.4, supersat: 1.2 },
      notes: 'Made by acetylating the phenol group of salicylic acid with acetic anhydride. A weak acid (pKa 3.5) that slowly hydrolyses back to salicylic acid and acetic acid in water, and quickly in alkali (an old aspirin tablet smells of vinegar). Unlike salicylic acid it has no free phenol group, so iron(III) chloride gives no purple colour. Heat of formation estimated.',
    }),
    liquid('methyl_benzoate', 'Methyl benzoate', 'C₈H₈O₂', 136.15, 1.088, 220, -343, -287.9, 258, 472, { C: 8, H: 8, O: 2 }, {
      notes: 'A colourless liquid with a sweet, fruity smell, the ester of benzoic acid and methanol. Made by heating the two with a little sulfuric acid; alkali hydrolyses it back.',
    }),
    solid('acetanilide', 'Acetanilide', 'C₈H₉NO', 135.17, 1.22, 180, -210, 387.5, { C: 8, H: 9, N: 1, O: 1 }, {
      form: 'crystals', hazards: ['harmful'], dHfAq: -205,
      dissolve: { from: 's', products: [['mol:acetanilide', 1]], solTable: [[0, 0.3], [20, 0.5], [60, 2.0], [100, 5.5]], rate: 0.4, supersat: 1.2 },
      notes: 'White flakes, the amide made by acetylating aniline. Once an early fever-reducing drug (antifebrin). Much more soluble hot than cold, so it recrystallises from water.',
    }),
    liquid('aldol', 'Aldol (3-hydroxybutanal)', 'C₄H₈O₂', 88.11, 1.1, 175, -400, -355, 253, 400, { C: 4, H: 8, O: 2 }, {
      miscible: true, vanLaar: [2.1, 1.5], hazards: ['irritant'],
      notes: 'The product of two acetaldehydes joining in dilute alkali: a carbon–carbon bond between the carbonyl carbon of one and the carbon next to the carbonyl of the other. Loses water on warming to give crotonaldehyde. Boiling point is nominal, it decomposes. Heat of formation estimated.',
    }),
    liquid('crotonaldehyde', 'Crotonaldehyde (2-butenal)', 'C₄H₆O', 70.09, 0.85, 150, -125, -100.2, 199, 377, { C: 4, H: 6, O: 1 }, {
      hazards: ['toxic', 'flammable', 'irritant'], color: '#f6ecc0',
      notes: 'The unsaturated aldehyde from dehydrating aldol. A tear-gas-like irritant. Heat of formation estimated.',
    }),
    solid('dibenzalacetone', 'Dibenzalacetone', 'C₁₇H₁₄O', 234.29, 1.1, 280, 110, 384, { C: 17, H: 14, O: 1 }, {
      form: 'crystals', color: '#f2cf1c', hidden: true, hazards: ['irritant'],
      notes: 'Bright yellow crystals from the Claisen–Schmidt condensation of benzaldehyde (2 equivalents) with acetone in alkali. Insoluble in water, so it comes straight out of the mixture. Heat of formation estimated.',
    }),
    solid('bakelite', 'Bakelite (phenol–formaldehyde resin)', '(C₇H₆O)ₙ', 106.12, 1.3, 120, -70, 800, { C: 7, H: 6, O: 1 }, {
      form: 'lump', color: '#6b3a1e', hidden: true, classes: ['organic', 'material'],
      notes: 'The first fully synthetic plastic (1907). Phenol and formaldehyde link into a three-dimensional network that sets hard and will not melt again: a thermoset. Per repeating unit. Heat of formation estimated.',
    }),
  ],
  species: [
    { id: 'HAsp', name: 'aspirin (dissolved)', charge: 0, dHf: -800, system: 'aspirin', k: 0 },
    { id: 'Asp-', name: 'acetylsalicylate', charge: -1, dHf: -800.3, system: 'aspirin', k: 1 },
  ],
  systems: [{ id: 'aspirin', name: 'aspirin / acetylsalicylate', forms: ['HAsp', 'Asp-'], pKa: [3.5] }],
  complexes: [],
  rules: (subs) => {
    const out: ClassicSpec[] = [];
    const has = (...ids: string[]) => ids.every((i) => subs.has(i));
    const ref = (id: string) => {
      const s = subs.get(id)!;
      return s.state === 'g' ? `g:${id}` : s.state === 's' ? `s:${id}` : s.miscible ? `mol:${id}` : `org:${id}`;
    };
    const R = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, T: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
      out.push({ id, name, equation: eq, reactants: r.map(([rf, nu, order]) => ({ ref: rf, nu, order })), products: p.map(([rf, nu]) => ({ ref: rf, nu })), k, T, Ea, kind: 'organic', ...extra } as ClassicSpec);

    // ── 1. aspirin ──────────────────────────────────────────────────────────
    if (has('aspirin', 'salicylic', 'acetic_anhydride', 'acetic')) {
      const eq = 'HOC₆H₄COOH + (CH₃CO)₂O → CH₃COOC₆H₄COOH + CH₃COOH';
      const ex = 'Acetic anhydride acetylates the phenol OH of salicylic acid, giving aspirin and acetic acid. A few drops of strong acid (sulfuric or phosphoric) speed it up, and gentle warming (about 50–60 °C) is enough. Pour the mixture into cold water to destroy the excess anhydride and crystallise the aspirin.';
      const A: [string, number, number?][] = [['s:salicylic', 1, 1], ['org:acetic_anhydride', 1, 1]];
      const P: [string, number][] = [['s:aspirin', 1], ['aq:CH3COOH', 1]];
      R('xg_aspirin_h2so4', 'Aspirin synthesis (sulfuric acid catalyst)', eq, A, P, 0.05, 333, 50, { catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 1 }], kmax: 2, hotspot: 0.05, explain: ex });
      if (has('h3po4')) R('xg_aspirin_h3po4', 'Aspirin synthesis (phosphoric acid catalyst)', eq, A, P, 0.03, 333, 50, { catalysts: [{ ref: 'aq:H3PO4', nu: 0, order: 1 }], kmax: 2, explain: ex });
      R('xg_aspirin_hplus', 'Aspirin synthesis (aqueous acid catalyst)', eq, A, P, 0.01, 333, 55, { catalysts: [{ ref: 'aq:H+', nu: 0, order: 1 }], kmax: 1, explain: ex });
      R('xg_aspirin_plain', 'Aspirin synthesis, uncatalysed', eq, A, P, 5e-4, 333, 65, { kmax: 0.1, explain: 'Without an acid catalyst the acetylation is slow even when warm.' });
      // hydrolysis
      R('xg_aspirin_water', 'Aspirin hydrolysing in water', 'CH₃COOC₆H₄COOH + H₂O → HOC₆H₄COOH + CH₃COOH', [['aq:HAsp', 1, 1], ['aq:H2O', 1]], [['aq:HSal', 1], ['aq:CH3COOH', 1]], 3e-8, 298.15, 80, { explain: 'The ester bond in aspirin is slowly attacked by water, more quickly when warm or damp: old aspirin smells of vinegar (acetic acid) and gives a purple colour with iron(III) chloride.' });
      R('xg_aspirin_base', 'Aspirin hydrolysed by alkali', 'CH₃COOC₆H₄COO⁻ + OH⁻ → HOC₆H₄COO⁻ + CH₃COO⁻', [['aq:Asp-', 1, 1], ['aq:OH-', 1, 1]], [['aq:Sal-', 1], ['aq:CH3COO-', 1]], 2e-4, 298.15, 60, { explain: 'Alkali splits the ester completely, giving salicylate and acetate. Acidifying afterwards precipitates salicylic acid again.' });
    }
    // ── 2. acylation of aniline, alcohols, ammonia ─────────────────────────
    if (has('acetanilide', 'aniline', 'acetic_anhydride', 'acetic')) {
      R('xg_acetanilide', 'Aniline and acetic anhydride', 'C₆H₅NH₂ + (CH₃CO)₂O → C₆H₅NHCOCH₃ + CH₃COOH', [['org:aniline', 1, 1], ['org:acetic_anhydride', 1, 1]], [['s:acetanilide', 1], ['aq:CH3COOH', 1]], 0.3, 298.15, 40, { kmax: 3, hotspot: 0.1, explain: 'The amine nitrogen attacks the anhydride and is acetylated: acetanilide crystallises out as white flakes. The acetic acid by-product is left in solution.' });
    }
    if (has('acetanilide', 'aniline', 'acetyl_chloride', 'hcl')) {
      R('xg_acyl_aniline', 'Aniline and acetyl chloride', 'C₆H₅NH₂ + CH₃COCl → C₆H₅NHCOCH₃ + HCl', [['org:aniline', 1, 1], ['org:acetyl_chloride', 1, 1]], [['s:acetanilide', 1], ['g:hcl', 1]], 1, 298.15, 25, { kmax: 10, hotspot: 0.3, explain: 'Acetyl chloride is a far stronger acetylating agent than the anhydride. The reaction is violent and fumes hydrogen chloride.' });
    }
    if (has('acetyl_chloride', 'methanol', 'methyl_acetate', 'hcl')) {
      R('xg_acyl_methanol', 'Acetyl chloride and methanol', 'CH₃COCl + CH₃OH → CH₃COOCH₃ + HCl', [['org:acetyl_chloride', 1, 1], ['mol:methanol', 1, 1]], [[ref('methyl_acetate'), 1], ['g:hcl', 1]], 1, 298.15, 25, { kmax: 10, hotspot: 0.2, explain: 'Like ethanol, methanol is acetylated at once by acetyl chloride, giving methyl acetate and fuming hydrogen chloride.' });
    }
    if (has('acetic_anhydride', 'methanol', 'methyl_acetate', 'acetic')) {
      R('xg_anhydride_methanol', 'Acetic anhydride and methanol', '(CH₃CO)₂O + CH₃OH → CH₃COOCH₃ + CH₃COOH', [['org:acetic_anhydride', 1, 1], ['mol:methanol', 1, 1]], [[ref('methyl_acetate'), 1], ['aq:CH3COOH', 1]], 1e-4, 298.15, 60, { catalysts: [{ ref: 'aq:H+', nu: 0, order: 1 }], explain: 'An anhydride acetylates alcohols; with a little acid and warmth methanol gives methyl acetate.' });
    }
    if (has('acetyl_chloride', 'acetamide')) {
      R('xg_acyl_ammonia', 'Acetyl chloride and ammonia', 'CH₃COCl + 2 NH₃ → CH₃CONH₂ + NH₄⁺ + Cl⁻', [['org:acetyl_chloride', 1, 1], ['aq:NH3(aq)', 2, 1]], [['s:acetamide', 1], ['aq:NH4+', 1], ['aq:Cl-', 1]], 1, 298.15, 25, { kmax: 10, hotspot: 0.3, explain: 'Ammonia is acetylated at once to the amide; the second ammonia mops up the hydrogen chloride as ammonium chloride.' });
    }
    // ── 4. esterification extensions ───────────────────────────────────────
    if (has('methyl_benzoate', 'benzoic', 'methanol')) {
      const eq = 'C₆H₅COOH + CH₃OH ⇌ C₆H₅COOCH₃ + H₂O';
      const ex = 'Fischer esterification: benzoic acid and methanol with a strong acid catalyst, heated. It is an equilibrium, so a big excess of methanol (or removing the water) pushes it to the ester. Alkali hydrolyses the ester back, completely.';
      R('xg_ester_methyl_benzoate', 'Methyl benzoate by esterification (aqueous acid)', eq, [['mol:methanol', 1, 1], ['aq:C6H5COOH', 1, 1]], [['org:methyl_benzoate', 1], ['aq:H2O', 1]], 1e-5, 333, 55, { catalysts: [{ ref: 'aq:H+', nu: 0, order: 1 }], K: 3, explain: ex });
      R('xg_ester_methyl_benzoate_s', 'Methyl benzoate by esterification (sulfuric acid)', eq, [['mol:methanol', 1, 1], ['s:benzoic', 1, 1]], [['org:methyl_benzoate', 1], ['aq:H2O', 1]], 2e-4, 333, 55, { catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 1 }], K: 3, explain: ex });
      R('xg_saponify_methyl_benzoate', 'Methyl benzoate hydrolysed by alkali', 'C₆H₅COOCH₃ + OH⁻ → C₆H₅COO⁻ + CH₃OH', [['org:methyl_benzoate', 1, 1], ['aq:OH-', 1, 1]], [['aq:C6H5COO-', 1], ['mol:methanol', 1]], 5e-3, 298.15, 50, { explain: 'Alkali hydrolyses the ester completely to benzoate and methanol.' });
    }
    if (has('methyl_salicylate', 'salicylic', 'methanol')) {
      R('xg_ester_methyl_salicylate', 'Oil of wintergreen from salicylic acid and methanol', 'HOC₆H₄COOH + CH₃OH ⇌ HOC₆H₄COOCH₃ + H₂O', [['mol:methanol', 1, 1], ['s:salicylic', 1, 1]], [['org:methyl_salicylate', 1], ['aq:H2O', 1]], 2e-4, 333, 55, { catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 1 }], K: 3, explain: 'Salicylic acid heated with methanol and a little sulfuric acid gives methyl salicylate, oil of wintergreen: the smell of liniment.' });
    }
    // ── 5. carbonyl condensations ──────────────────────────────────────────
    if (has('acetaldehyde', 'aldol')) {
      R('xg_aldol', 'Aldol addition of acetaldehyde', '2 CH₃CHO → CH₃CH(OH)CH₂CHO', [['g:acetaldehyde', 2, 1]], [['mol:aldol', 1]], 5e-3, 273.15, 45, { catalysts: [{ ref: 'aq:OH-', nu: 0, order: 1 }], minPH: 10, kmax: 0.5, explain: 'In cold dilute alkali the CH₃ next to the C=O loses a proton, and the resulting enolate adds to a second acetaldehyde. The product has both an –OH and a C=O group: aldol. Warming drives it on to crotonaldehyde.' });
      if (has('crotonaldehyde'))
        R('xg_aldol_dehydr', 'Aldol dehydrating to crotonaldehyde', 'CH₃CH(OH)CH₂CHO → CH₃CH=CHCHO + H₂O', [['mol:aldol', 1, 1]], [['org:crotonaldehyde', 1], ['aq:H2O', 1]], 1e-4, 333, 80, { catalysts: [{ ref: 'aq:OH-', nu: 0, order: 1 }], minPH: 10, kind: 'dehydration', explain: 'Warm alkali removes water from aldol to leave the conjugated C=C, giving crotonaldehyde. This is the second half of the aldol condensation.' });
    }
    if (has('dibenzalacetone', 'benzaldehyde', 'acetone')) {
      R('xg_dibenzalacetone', 'Benzaldehyde and acetone (Claisen–Schmidt)', '2 C₆H₅CHO + (CH₃)₂CO → (C₆H₅CH=CH)₂CO + 2 H₂O', [['org:benzaldehyde', 2, 1], ['mol:acetone', 1, 1]], [['s:dibenzalacetone', 1], ['aq:H2O', 2]], 5e-3, 298.15, 45, { catalysts: [{ ref: 'aq:OH-', nu: 0, order: 1 }], minPH: 10, kmax: 0.2, explain: 'In dilute alkali acetone (which can enolise on both sides) condenses with two benzaldehydes, which have no α-hydrogen of their own. The product, dibenzalacetone, is a bright yellow solid that is insoluble in water.' });
    }
    if (has('benzaldehyde', 'benzyl_alcohol')) {
      R('xg_cannizzaro_benzaldehyde', 'Benzaldehyde in concentrated alkali (Cannizzaro)', '2 C₆H₅CHO + OH⁻ → C₆H₅CH₂OH + C₆H₅COO⁻', [['org:benzaldehyde', 2, 1], ['aq:OH-', 1, 1]], [['org:benzyl_alcohol', 1], ['aq:C6H5COO-', 1]], 1e-5, 298.15, 60, { minPH: 13, kmax: 0.01, explain: 'An aldehyde with no α-hydrogen cannot do the aldol reaction, so in concentrated alkali one molecule is reduced to the alcohol while another is oxidised to the carboxylate: the Cannizzaro reaction. It needs a high hydroxide concentration.' });
    }
    if (has('formaldehyde', 'methanol')) {
      R('xg_cannizzaro_formaldehyde', 'Formaldehyde in alkali (Cannizzaro)', '2 CH₂O + OH⁻ → CH₃OH + HCOO⁻', [['mol:formaldehyde', 2, 1], ['aq:OH-', 1, 1]], [['mol:methanol', 1], ['aq:HCOO-', 1]], 0.02, 298.15, 55, { minPH: 12, kmax: 0.1, explain: 'Formaldehyde has no α-hydrogen either, so in strong alkali half of it becomes methanol and half becomes formate.' });
    }
    // ── 6. Bakelite ────────────────────────────────────────────────────────
    if (has('bakelite', 'phenol', 'formaldehyde')) {
      const exb = 'Phenol and formaldehyde join through CH₂ bridges at the ortho and para positions of the ring, building a three-dimensional network that hardens to the brown, infusible resin Bakelite. Either acid or alkali will catalyse it, and it needs warming; the water given off bubbles out as the resin sets.';
      R('xg_bakelite_acid', 'Phenol and formaldehyde (acid catalysed)', 'C₆H₅OH + CH₂O → (C₆H₄(OH)CH₂)ₙ + H₂O', [['aq:C6H5OH', 1, 1], ['mol:formaldehyde', 1, 1]], [['s:bakelite', 1], ['aq:H2O', 1]], 2e-3, 340, 70, { catalysts: [{ ref: 'aq:H+', nu: 0, order: 1 }], maxPH: 4, kmax: 0.05, explain: exb });
      R('xg_bakelite_base', 'Phenoxide and formaldehyde (base catalysed)', 'C₆H₅O⁻ + CH₂O → (C₆H₄(OH)CH₂)ₙ + OH⁻', [['aq:C6H5O-', 1, 1], ['mol:formaldehyde', 1, 1]], [['s:bakelite', 1], ['aq:OH-', 1]], 2e-2, 340, 70, { kmax: 0.05, explain: exb });
    }
    // ── 7. Williamson ether synthesis ──────────────────────────────────────
    if (has('na_ethoxide', 'bromoethane', 'ether', 'nabr')) {
      R('xg_williamson', 'Williamson ether synthesis', 'C₂H₅ONa + C₂H₅Br → (C₂H₅)₂O + NaBr', [['s:na_ethoxide', 1, 1], ['org:bromoethane', 1, 1]], [['org:ether', 1], ['s:nabr', 1]], 1e-3, 330, 70, { kmax: 0.1, explain: 'An alkoxide ion attacks a primary haloalkane and displaces the halide (SN2), joining the two alkyl groups through oxygen. The reliable way to make unsymmetrical ethers, and works best with primary halides.' });
    }
    return out;
  },
};
