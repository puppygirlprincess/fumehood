import type { ClassicSpec } from './classics';
import type { Substance } from './types';
import type { ChemModule } from './x_types';

// Household bleach (NaOCl + NaCl, pH 11–12). ClO⁻ is the working oxidant; HOCl (pKa 7.5) takes over when the solution is
// acidified. The "never mix bleach with ammonia" classic, the haloform reaction, dechlorination, dye destruction and the
// metals bleach tarnishes. Deliberately left out: nitrogen trichloride.

const SUBSTANCES: Substance[] = [
  { id: 'nh2cl', name: 'Monochloramine', formula: 'NH₂Cl', state: 'g', mm: 51.48, cp: 40, dHf: 53, dHfGas: 53, atoms: { N: 1, H: 2, Cl: 1 }, classes: ['gas', 'oxidizer'], hazards: ['toxic', 'irritant', 'corrosive'], tier: 'B', bp: 272, mp: 207, color: '#e8f0e0', dissolve: { from: 'g', products: [['NH2Cl(aq)', 1]], K: 12 }, notes: 'The toxic vapour made when bleach meets ammonia. Burns the eyes and lungs. Heat of formation estimated.' },
  { id: 'chlorophenol', name: '4-Chlorophenol', formula: 'ClC₆H₄OH', state: 's', mm: 128.56, density: 1.26, cp: 160, dHf: -190, mp: 316, bp: 493, color: '#e9dccf', form: 'crystals', classes: ['organic', 'product'], hazards: ['toxic', 'irritant'], tier: 'B', hidden: true, notes: 'What bleach makes of phenol: the medicinal smell of chlorinated phenols. Heat of formation estimated.' },
];

export const X_BLEACH: ChemModule = {
  substances: SUBSTANCES,
  species: [{ id: 'NH2Cl(aq)', name: 'monochloramine (dissolved)', charge: 0, dHf: 28 }],
  systems: [],
  complexes: [],
  rules: (subs) => {
    const out: ClassicSpec[] = [];
    const has = (...ids: string[]) => ids.every((i) => subs.has(i));
    const R = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, T: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
      out.push({ id: `xb_${id}`, name, equation: eq, reactants: r.map(([ref, nu, order]) => ({ ref, nu, order })), products: p.map(([ref, nu]) => ({ ref, nu })), k, T, Ea, kind: 'redox', ...extra } as ClassicSpec);
    const CLO: [string, number, number?] = ['aq:ClO-', 1, 1];

    // 1. ammonia: chloramines and, with excess bleach, nitrogen
    if (has('nh2cl')) {
      R('nh3', 'Bleach and ammonia', 'NH₃ + ClO⁻ → NH₂Cl + OH⁻', [['aq:NH3(aq)', 1, 1], CLO], [['aq:NH2Cl(aq)', 1], ['aq:OH-', 1]], 2, 298.15, 30, { kmax: 3, explain: 'Never mix bleach and ammonia: they make monochloramine, a toxic gas that burns the eyes and lungs. (Many household cleaners contain ammonia.)' });
      R('nh4', 'Hypochlorous acid and ammonium', 'NH₄⁺ + HOCl → NH₂Cl + H⁺ + H₂O', [['aq:NH4+', 1, 1], ['aq:HOCl', 1, 1]], [['aq:NH2Cl(aq)', 1], ['aq:H+', 1], ['aq:H2O', 1]], 500, 298.15, 30, { kmax: 3, maxPH: 9.5, explain: 'In neutral or slightly acid water chlorine reacts with ammonium to form chloramines, which is also how swimming pools get their "chlorine smell".' });
    }
    if (has('N2')) {
      R('nh3_breakpoint', 'Bleach destroying ammonia', '2 NH₃ + 3 ClO⁻ → N₂ + 3 Cl⁻ + 3 H₂O', [['aq:NH3(aq)', 2, 1], ['aq:ClO-', 3, 1]], [['g:N2', 1], ['aq:Cl-', 3], ['aq:H2O', 3]], 3e-3, 298.15, 50, { kmax: 0.3, explain: 'With enough bleach the ammonia is oxidised all the way to nitrogen gas (breakpoint chlorination).' });
      if (has('nh2cl')) R('nh2cl_breakpoint', 'Chloramine and excess hypochlorite', '2 NH₂Cl + ClO⁻ → N₂ + 3 Cl⁻ + 2 H⁺ + H₂O', [['aq:NH2Cl(aq)', 2, 1], CLO], [['g:N2', 1], ['aq:Cl-', 3], ['aq:H+', 2], ['aq:H2O', 1]], 0.05, 298.15, 50, { kmax: 0.5 });
    }

    // 2. haloform reaction
    if (has('chloroform', 'acetone')) R('acetone', 'Acetone and bleach (haloform)', 'CH₃COCH₃ + 3 ClO⁻ → CHCl₃ + CH₃COO⁻ + 2 OH⁻', [['mol:acetone', 1, 1], ['aq:ClO-', 3, 1]], [['org:chloroform', 1], ['aq:CH3COO-', 1], ['aq:OH-', 2]], 4e-4, 298.15, 50, { kmax: 0.1, explain: 'The haloform reaction: a methyl ketone and hypochlorite give chloroform and an acetate. It was the first route to chloroform, from bleaching powder and acetone.' });
    if (has('chloroform', 'acetaldehyde')) R('acetaldehyde', 'Acetaldehyde and bleach (haloform)', 'CH₃CHO + 3 ClO⁻ → CHCl₃ + HCOO⁻ + 2 OH⁻', [['g:acetaldehyde', 1, 1], ['aq:ClO-', 3, 1]], [['org:chloroform', 1], ['aq:HCOO-', 1], ['aq:OH-', 2]], 1e-3, 298.15, 50, { kmax: 0.2 });
    if (has('acetaldehyde', 'ethanol')) R('ethanol', 'Bleach oxidising ethanol', 'C₂H₅OH + ClO⁻ → CH₃CHO + Cl⁻ + H₂O', [['mol:ethanol', 1, 1], CLO], [['g:acetaldehyde', 1], ['aq:Cl-', 1], ['aq:H2O', 1]], 3e-4, 298.15, 50, { kmax: 0.05, explain: 'Bleach oxidises ethanol to acetaldehyde, which in turn gives chloroform: so ethanol and bleach also end as chloroform.' });
    if (has('isopropanol', 'acetone')) R('isopropanol', 'Bleach oxidising isopropanol', '(CH₃)₂CHOH + ClO⁻ → (CH₃)₂CO + Cl⁻ + H₂O', [['mol:isopropanol', 1, 1], CLO], [['mol:acetone', 1], ['aq:Cl-', 1], ['aq:H2O', 1]], 3e-4, 298.15, 50, { kmax: 0.05, explain: 'Rubbing alcohol and bleach give acetone, which then reacts with more bleach to make chloroform.' });
    if (has('methanol', 'formaldehyde')) R('methanol', 'Bleach oxidising methanol', 'CH₃OH + ClO⁻ → CH₂O + Cl⁻ + H₂O', [['mol:methanol', 1, 1], CLO], [['mol:formaldehyde', 1], ['aq:Cl-', 1], ['aq:H2O', 1]], 1e-4, 298.15, 50, { kmax: 0.02 });
    if (has('formaldehyde')) R('formaldehyde', 'Bleach oxidising formaldehyde', 'CH₂O + ClO⁻ → HCOO⁻ + Cl⁻ + H⁺', [['mol:formaldehyde', 1, 1], CLO], [['aq:HCOO-', 1], ['aq:Cl-', 1], ['aq:H+', 1]], 5e-3, 298.15, 45, { kmax: 0.5 });
    R('formate', 'Bleach oxidising formate', 'HCOO⁻ + ClO⁻ + OH⁻ → CO₃²⁻ + Cl⁻ + H₂O', [['aq:HCOO-', 1, 1], CLO, ['aq:OH-', 1]], [['aq:CO3^2-', 1], ['aq:Cl-', 1], ['aq:H2O', 1]], 1e-4, 298.15, 55, { kmax: 0.02 });
    R('formic', 'Bleach oxidising formic acid', 'HCOOH + ClO⁻ → H₂CO₃ + Cl⁻', [['aq:HCOOH', 1, 1], CLO], [['aq:H2CO3', 1], ['aq:Cl-', 1]], 2e-2, 298.15, 45, { kmax: 0.5 });

    // 3. halides
    R('iodide', 'Bleach oxidising iodide', 'ClO⁻ + 2 I⁻ + H₂O → I₂ + Cl⁻ + 2 OH⁻', [CLO, ['aq:I-', 2, 1], ['aq:H2O', 1]], [['mol:I2', 1], ['aq:Cl-', 1], ['aq:OH-', 2]], 5, 298.15, 25, { kmax: 20, explain: 'Hypochlorite oxidises iodide to brown iodine (turning starch blue-black). Excess bleach goes on to colourless iodate.' });
    R('iodide_acid', 'Hypochlorous acid oxidising iodide', 'HOCl + 2 I⁻ + H⁺ → I₂ + Cl⁻ + H₂O', [['aq:HOCl', 1, 1], ['aq:I-', 2, 1], ['aq:H+', 1, 1]], [['mol:I2', 1], ['aq:Cl-', 1], ['aq:H2O', 1]], 1e5, 298.15, 20, { kmax: 50 });
    R('iodine_iodate', 'Excess bleach oxidising iodine', '5 ClO⁻ + I₂ + 2 OH⁻ → 2 IO₃⁻ + 5 Cl⁻ + H₂O', [['mol:I2', 1, 1], ['aq:ClO-', 5, 1], ['aq:OH-', 2]], [['aq:IO3-', 2], ['aq:Cl-', 5], ['aq:H2O', 1]], 0.05, 298.15, 40, { kmax: 2 });
    R('bromide', 'Bleach oxidising bromide', 'ClO⁻ + Br⁻ → BrO⁻ + Cl⁻', [CLO, ['aq:Br-', 1, 1]], [['aq:BrO-', 1], ['aq:Cl-', 1]], 2e-3, 298.15, 50, { kmax: 0.2, explain: 'Hypochlorite oxidises bromide to hypobromite; in acid this comes off as orange bromine.' });
    if (has('bromine')) R('bromide_acid', 'Hypochlorous acid oxidising bromide', 'HOCl + 2 Br⁻ + H⁺ → Br₂ + Cl⁻ + H₂O', [['aq:HOCl', 1, 1], ['aq:Br-', 2, 1], ['aq:H+', 1, 1]], [['org:bromine', 1], ['aq:Cl-', 1], ['aq:H2O', 1]], 1e3, 298.15, 40, { kmax: 20 });

    // 4. reducing agents (dechlorination)
    R('thiosulfate', 'Thiosulfate removing bleach', 'S₂O₃²⁻ + 4 ClO⁻ + 2 OH⁻ → 2 SO₄²⁻ + 4 Cl⁻ + H₂O', [['aq:S2O3^2-', 1, 1], ['aq:ClO-', 4, 1], ['aq:OH-', 2]], [['aq:SO4^2-', 2], ['aq:Cl-', 4], ['aq:H2O', 1]], 1, 298.15, 25, { kmax: 50, explain: 'Sodium thiosulfate is the standard dechlorinator: it reduces hypochlorite to harmless chloride.' });
    R('sulfite', 'Sulfite removing bleach', 'SO₃²⁻ + ClO⁻ → SO₄²⁻ + Cl⁻', [['aq:SO3^2-', 1, 1], CLO], [['aq:SO4^2-', 1], ['aq:Cl-', 1]], 50, 298.15, 25, { kmax: 100 });
    R('bisulfite', 'Hydrogen sulfite removing bleach', 'HSO₃⁻ + ClO⁻ → SO₄²⁻ + Cl⁻ + H⁺', [['aq:HSO3-', 1, 1], CLO], [['aq:SO4^2-', 1], ['aq:Cl-', 1], ['aq:H+', 1]], 50, 298.15, 25, { kmax: 100 });
    R('fe2', 'Bleach oxidising iron(II)', '2 Fe²⁺ + ClO⁻ + H₂O → 2 Fe³⁺ + Cl⁻ + 2 OH⁻', [['aq:Fe2+', 2, 1], CLO, ['aq:H2O', 1]], [['aq:Fe3+', 2], ['aq:Cl-', 1], ['aq:OH-', 2]], 20, 298.15, 25, { kmax: 50, explain: 'Hypochlorite oxidises iron(II) to iron(III), which in the alkaline solution settles as rust-brown iron(III) hydroxide.' });
    if (has('feoh2', 'feoh3')) R('feoh2', 'Bleach oxidising iron(II) hydroxide', '2 Fe(OH)₂ + ClO⁻ + H₂O → 2 Fe(OH)₃ + Cl⁻', [['s:feoh2', 2, 1], CLO, ['aq:H2O', 1]], [['s:feoh3', 2], ['aq:Cl-', 1]], 5, 298.15, 25, { kmax: 20 });
    if (has('mno2')) R('mn2', 'Bleach oxidising manganese(II)', 'Mn²⁺ + ClO⁻ + 2 OH⁻ → MnO₂ + Cl⁻ + H₂O', [['aq:Mn2+', 1, 1], CLO, ['aq:OH-', 2]], [['s:mno2', 1], ['aq:Cl-', 1], ['aq:H2O', 1]], 5, 298.15, 30, { kmax: 20, explain: 'Hypochlorite oxidises manganese(II) to brown manganese dioxide.' });
    R('oxalate', 'Bleach oxidising oxalate', 'C₂O₄²⁻ + ClO⁻ + 2 OH⁻ → 2 CO₃²⁻ + Cl⁻ + H₂O', [['aq:C2O4^2-', 1, 1], ['aq:ClO-', 1, 1], ['aq:OH-', 2]], [['aq:CO3^2-', 2], ['aq:Cl-', 1], ['aq:H2O', 1]], 3e-3, 298.15, 50, { kmax: 0.3 });
    R('oxalic', 'Bleach oxidising oxalic acid', 'H₂C₂O₄ + ClO⁻ + H₂O → 2 H₂CO₃ + Cl⁻', [['aq:H2C2O4', 1, 1], CLO, ['aq:H2O', 1]], [['aq:H2CO3', 2], ['aq:Cl-', 1]], 0.1, 298.15, 40, { kmax: 2 });
    R('hoxalate', 'Bleach oxidising hydrogen oxalate', 'HC₂O₄⁻ + ClO⁻ + H₂O → H₂CO₃ + HCO₃⁻ + Cl⁻', [['aq:HC2O4-', 1, 1], CLO, ['aq:H2O', 1]], [['aq:H2CO3', 1], ['aq:HCO3-', 1], ['aq:Cl-', 1]], 0.05, 298.15, 40, { kmax: 1 });
    if (has('ascorbic', 'dehydroascorbic')) R('ascorbic', 'Bleach oxidising vitamin C', 'C₆H₈O₆ + ClO⁻ → C₆H₆O₆ + Cl⁻ + H₂O', [['mol:ascorbic', 1, 1], CLO], [['mol:dehydroascorbic', 1], ['aq:Cl-', 1], ['aq:H2O', 1]], 20, 298.15, 25, { kmax: 50, explain: 'Vitamin C is a strong reducing agent and is used to neutralise chlorine in tap water.' });
    if (has('glucose')) R('glucose', 'Bleach oxidising glucose', 'C₆H₁₂O₆ + 12 ClO⁻ → 6 H₂CO₃ + 12 Cl⁻', [['mol:glucose', 1, 1], ['aq:ClO-', 12, 1]], [['aq:H2CO3', 6], ['aq:Cl-', 12]], 1e-5, 298.15, 60, { kmax: 1e-3 });
    if (has('h2o2')) R('h2o2', 'Bleach and hydrogen peroxide', 'H₂O₂ + ClO⁻ → O₂ + Cl⁻ + H₂O', [['mol:h2o2', 1, 1], CLO], [['g:O2', 1], ['aq:Cl-', 1], ['aq:H2O', 1]], 5, 298.15, 30, { kmax: 20, hotspot: 0.1, explain: 'Hydrogen peroxide and hypochlorite destroy each other, giving oxygen (first as the excited singlet form, which glows red) and chloride. It froths vigorously.' });

    // 5. urea
    if (has('urea')) R('urea', 'Bleach and urea', 'CO(NH₂)₂ + 3 ClO⁻ + 2 OH⁻ → N₂ + CO₃²⁻ + 3 Cl⁻ + 3 H₂O', [['mol:urea', 1, 1], ['aq:ClO-', 3, 1], ['aq:OH-', 2]], [['g:N2', 1], ['aq:CO3^2-', 1], ['aq:Cl-', 3], ['aq:H2O', 3]], 1e-4, 298.15, 60, { kmax: 0.02, explain: 'Hypochlorite oxidises the urea in urine to nitrogen gas, carbonate and chloride (and chloramines on the side).' });

    // 6. dyes: every indicator form is oxidised to a colourless compound
    const DYES: [string, number][] = [['HIn-lit', 0], ['In-lit', -1], ['HIn-php', 0], ['In-php', -1], ['HIn-btb', 0], ['In-btb', -1], ['HIn-mo', 0], ['In-mo', -1], ['HIn-mr', 0], ['In-mr', -1], ['H2In-tb', 0], ['HIn-tb', -1], ['In-tb', -2]];
    for (const [sp, z] of DYES) {
      R(`dye_${sp.toLowerCase()}`, `Bleach destroying ${sp}`, `${sp} + ClO⁻ → Cl⁻ + colourless products`, [[`aq:${sp}`, 1, 1], CLO], [['aq:Cl-', 1], ...(z < 0 ? ([['aq:OH-', -z]] as [string, number][]) : [])], 0.3, 298.15, 30, { kmax: 5, explain: 'Bleach works by oxidising the coloured, conjugated part of a dye so that it no longer absorbs visible light: the colour is destroyed, not just masked.' });
    }

    // 7. metals
    if (has('cuo')) R('cu', 'Bleach tarnishing copper', 'Cu + ClO⁻ → CuO + Cl⁻', [['s:Cu', 1, 1], CLO], [['s:cuo', 1], ['aq:Cl-', 1]], 2e-5, 298.15, 50, { kmax: 1e-3, explain: 'Bleach attacks copper and turns it black with copper oxide.' });
    if (has('zno')) R('zn', 'Bleach attacking zinc', 'Zn + ClO⁻ → ZnO + Cl⁻', [['s:Zn', 1, 1], CLO], [['s:zno', 1], ['aq:Cl-', 1]], 2e-5, 298.15, 50, { kmax: 1e-3 });
    if (has('feoh3')) R('fe', 'Bleach rusting iron', '2 Fe + 3 ClO⁻ + 3 H₂O → 2 Fe(OH)₃ + 3 Cl⁻', [['s:Fe', 2, 1], ['aq:ClO-', 3, 1], ['aq:H2O', 3]], [['s:feoh3', 2], ['aq:Cl-', 3]], 2e-5, 298.15, 50, { kmax: 1e-3, explain: 'Bleach corrodes steel quickly: never leave iron or steel in it.' });

    // 8. phenol
    if (has('chlorophenol', 'phenol')) R('phenol', 'Bleach chlorinating phenol', 'C₆H₅OH + ClO⁻ → ClC₆H₄OH + OH⁻', [['aq:C6H5OH', 1, 1], CLO], [['s:chlorophenol', 1], ['aq:OH-', 1]], 1e-3, 298.15, 45, { kmax: 0.1, explain: 'Hypochlorite chlorinates the ring of phenol, giving chlorophenols (the smell of "chlorine" in some tap waters).' });
    if (has('chlorophenol', 'phenol')) R('phenoxide', 'Bleach chlorinating phenoxide', 'C₆H₅O⁻ + ClO⁻ + H₂O → ClC₆H₄OH + 2 OH⁻', [['aq:C6H5O-', 1, 1], CLO, ['aq:H2O', 1]], [['s:chlorophenol', 1], ['aq:OH-', 2]], 0.05, 298.15, 40, { kmax: 2 });
    return out;
  },
};
