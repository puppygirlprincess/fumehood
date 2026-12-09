import type { ClassicSpec } from './classics';
import type { Substance } from './types';
import type { ChemModule } from './x_types';

// Biochemistry and soap: fermentation (with a heat-kill rule for the yeast), sugar and starch hydrolysis, urea hydrolysis (urease),
// hard-water soap scum and soap/acid chemistry, copper glycinate.
// Limitation: rates only follow Arrhenius, so the fall-off above the enzyme optimum is modelled by separate (very high Ea) rules that
// turn the yeast / urease into denatured biomass, which removes the catalyst. Alcohol poisoning of the yeast is not modelled.

const solid = (id: string, name: string, formula: string, mm: number, density: number, cp: number, dHf: number, mp: number, atoms: Record<string, number>, o: Partial<Substance> = {}): Substance => ({
  id, name, formula, state: 's', mm, density, cp, dHf, mp, atoms, color: '#f4f2ea', form: 'powder', classes: ['organic', 'salt'], hazards: [], tier: 'B', hidden: true, ...o,
});

const SOAP_NOTE = ' Heat of formation estimated.';

export const X_BIO: ChemModule = {
  substances: [
    solid('calcium_oleate', 'Calcium oleate (soap scum)', '(C₁₇H₃₃COO)₂Ca', 603.0, 1.0, 700, -1943, 450, { C: 36, H: 66, O: 4, Ca: 1 }, {
      dissolve: { from: 's', products: [['Ca2+', 1], ['C17H33COO-', 2]], K: 1e-14 }, classes: ['organic', 'salt', 'product'],
      notes: 'The curds that form when soap meets hard water: calcium ions pull the soap out of solution as an insoluble scum.' + SOAP_NOTE,
    }),
    solid('magnesium_oleate', 'Magnesium oleate (soap scum)', '(C₁₇H₃₃COO)₂Mg', 587.4, 1.0, 700, -1867, 450, { C: 36, H: 66, O: 4, Mg: 1 }, {
      dissolve: { from: 's', products: [['Mg2+', 1], ['C17H33COO-', 2]], K: 1e-13 }, classes: ['organic', 'salt', 'product'],
      notes: 'Insoluble magnesium soap, the other half of soap scum.' + SOAP_NOTE,
    }),
    solid('sodium_stearate', 'Sodium stearate (soap)', 'C₁₇H₃₅COONa', 306.46, 1.0, 400, -1190, 560, { C: 18, H: 35, O: 2, Na: 1 }, {
      hidden: false, color: '#f6f3e8', dissolve: { from: 's', products: [['Na+', 1], ['C17H35COO-', 1]], solTable: [[20, 3], [60, 20]] },
      notes: 'Hard soap: the sodium salt of stearic acid.' + SOAP_NOTE,
    }),
    solid('calcium_stearate', 'Calcium stearate (soap scum)', '(C₁₇H₃₅COO)₂Ca', 607.0, 1.08, 700, -2443, 430, { C: 36, H: 70, O: 4, Ca: 1 }, {
      dissolve: { from: 's', products: [['Ca2+', 1], ['C17H35COO-', 2]], K: 1e-16 }, classes: ['organic', 'salt', 'product'],
      notes: 'Insoluble white scum from stearate soap in hard water.' + SOAP_NOTE,
    }),
    solid('magnesium_stearate', 'Magnesium stearate (soap scum)', '(C₁₇H₃₅COO)₂Mg', 591.3, 1.03, 700, -2367, 400, { C: 36, H: 70, O: 4, Mg: 1 }, {
      dissolve: { from: 's', products: [['Mg2+', 1], ['C17H35COO-', 2]], K: 1e-15 }, classes: ['organic', 'salt', 'product'],
      notes: 'Insoluble magnesium soap.' + SOAP_NOTE,
    }),
    solid('urease', 'Urease (jack bean meal)', 'urease (per protein unit)', 162.14, 1.2, 220, -950, 450, { C: 6, H: 10, O: 5 }, {
      hidden: false, color: '#d8c9a0', classes: ['organic', 'material'],
      notes: 'The enzyme from jack beans that splits urea into ammonia and carbon dioxide. Here a catalyst: it works near body temperature and is denatured by heat.',
    }),
    solid('yoghurt_culture', 'Yoghurt culture (lactic bacteria)', 'culture (per cell unit)', 162.14, 1.1, 220, -950, 450, { C: 6, H: 10, O: 5 }, {
      hidden: false, color: '#efe6cf', classes: ['organic', 'material'],
      notes: 'Lactobacillus bacteria that ferment sugar to lactic acid. Here a catalyst: it works near 40 °C and is killed by heat.',
    }),
    solid('denatured_biomass', 'Denatured biomass', 'dead protein/cells (per unit)', 162.14, 1.1, 220, -950, 450, { C: 6, H: 10, O: 5 }, {
      color: '#8a6d45', classes: ['organic', 'product'], notes: 'What is left of yeast, bacteria or enzyme after it has been cooked: it no longer catalyses anything.',
    }),
  ],
  species: [
    { id: 'C17H35COO-', name: 'stearate', charge: -1, dHf: -950 },
    { id: '[Cu(Gly)2]', name: 'bis(glycinato)copper(II)', charge: 0, dHf: 0, color: { hex: '#2a55d6', ref: 0.05 } },
  ],
  systems: [],
  complexes: [
    { id: '[Cu(Gly)2]', metal: 'Cu2+', ligand: 'Gly-', n: 2, logBeta: 15.0, dH: -50 },
  ],
  rules: (subs) => {
    const out: ClassicSpec[] = [];
    const has = (...ids: string[]) => ids.every((i) => subs.has(i));
    const R = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, T: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
      out.push({ id, name, equation: eq, reactants: r.map(([ref, nu, order]) => ({ ref, nu, order })), products: p.map(([ref, nu]) => ({ ref, nu })), k, T, Ea, kind: 'organic', ...extra } as ClassicSpec);
    const YEAST: [{ ref: string; nu: number; order: number }] = [{ ref: 's:yeast', nu: 0, order: 1 }];
    const H = { ref: 'aq:H+', nu: 0, order: 1 };

    // ── 1. fermentation (yeast) and its heat kill ─────────────────────────────
    if (has('yeast', 'ethanol')) {
      if (has('fructose')) R('xi_ferment_fructose', 'Fermentation of fructose by yeast', 'C₆H₁₂O₆ → 2 C₂H₅OH + 2 CO₂', [['mol:fructose', 1, 1]], [['mol:ethanol', 2], ['g:CO2', 2]], 2e-4, 308, 40, { catalysts: YEAST, kmax: 0.02, kind: 'catalytic', explain: 'Yeast ferments fructose as readily as glucose: the carbon dioxide bubbles off and ethanol is left behind. Warm (30–40 °C) is best; too hot kills the yeast.' });
      if (has('sucrose')) R('xi_ferment_sucrose', 'Sucrose fermented by yeast', 'C₁₂H₂₂O₁₁ + H₂O → 4 C₂H₅OH + 4 CO₂', [['mol:sucrose', 1, 1], ['aq:H2O', 1]], [['mol:ethanol', 4], ['g:CO2', 4]], 2e-4, 308, 40, { catalysts: YEAST, kmax: 0.02, kind: 'catalytic', explain: 'Yeast carries the enzyme invertase, which splits sucrose into glucose and fructose, and then ferments both. Sugar water with yeast gives a slow stream of carbon dioxide.' });
      if (has('maltose')) R('xi_ferment_maltose', 'Maltose fermented by yeast', 'C₁₂H₂₂O₁₁ + H₂O → 4 C₂H₅OH + 4 CO₂', [['mol:maltose', 1, 1], ['aq:H2O', 1]], [['mol:ethanol', 4], ['g:CO2', 4]], 1e-4, 308, 40, { catalysts: YEAST, kmax: 0.01, kind: 'catalytic', explain: 'Brewer\'s yeast splits maltose with maltase and ferments the glucose: the sugar in malted barley becomes beer.' });
      if (has('glucose', 'maltose')) R('xi_maltase', 'Maltose split by maltase (yeast)', 'C₁₂H₂₂O₁₁ + H₂O → 2 C₆H₁₂O₆', [['mol:maltose', 1, 1], ['aq:H2O', 1]], [['mol:glucose', 2]], 1e-4, 308, 40, { catalysts: YEAST, kmax: 0.01, kind: 'catalytic' });
      if (has('glucose', 'fructose', 'sucrose')) R('xi_invertase', 'Sucrose split by invertase (yeast)', 'C₁₂H₂₂O₁₁ + H₂O → glucose + fructose', [['mol:sucrose', 1, 1], ['aq:H2O', 1]], [['mol:glucose', 1], ['mol:fructose', 1]], 3e-4, 308, 40, { catalysts: YEAST, kmax: 0.02, kind: 'catalytic', explain: 'Invertase, an enzyme in yeast, turns sucrose into invert sugar (glucose + fructose).' });
      if (has('denatured_biomass')) R('xi_yeast_kill', 'Yeast killed by heat', 'yeast → denatured biomass', [['s:yeast', 1, 1]], [['s:denatured_biomass', 1]], 1e-3, 335, 350, { kind: 'decomposition', explain: 'Yeast is alive: above about 50–60 °C its enzymes are denatured and the fermentation stops for good, even if it is cooled again.' });
    }
    if (has('glucose', 'lactic', 'yoghurt_culture')) {
      R('xi_ferment_lactic', 'Lactic acid fermentation', 'C₆H₁₂O₆ → 2 CH₃CH(OH)COOH', [['mol:glucose', 1, 1]], [['aq:HLac', 2]], 1e-4, 313, 40, { catalysts: [{ ref: 's:yoghurt_culture', nu: 0, order: 1 }], kmax: 0.01, kind: 'catalytic', explain: 'Lactic bacteria turn sugar into lactic acid: that is how milk becomes yoghurt and cabbage becomes sauerkraut. The pH falls as it goes.' });
      if (has('denatured_biomass')) R('xi_culture_kill', 'Bacterial culture killed by heat', 'culture → denatured biomass', [['s:yoghurt_culture', 1, 1]], [['s:denatured_biomass', 1]], 1e-3, 335, 350, { kind: 'decomposition' });
    }

    // ── 2. sugar and starch hydrolysis by acid ────────────────────────────────
    if (has('sucrose', 'glucose', 'fructose')) {
      R('xi_invert_acid', 'Sucrose inverted by acid', 'C₁₂H₂₂O₁₁ + H₂O → glucose + fructose (H⁺)', [['mol:sucrose', 1, 1], ['aq:H2O', 1]], [['mol:glucose', 1], ['mol:fructose', 1]], 2e-4, 350, 105, { catalysts: [H], kmax: 0.05, explain: 'Acid splits the glycosidic bond of sucrose. It goes much faster when hot and when the acid is stronger; the product, invert sugar, is sweeter than sugar.' });
      if (has('citric')) R('xi_invert_citric', 'Sucrose inverted by citric acid', 'C₁₂H₂₂O₁₁ + H₂O → glucose + fructose (citric acid)', [['mol:sucrose', 1, 1], ['aq:H2O', 1]], [['mol:glucose', 1], ['mol:fructose', 1]], 1e-5, 350, 105, { catalysts: [{ ref: 'aq:H3Cit', nu: 0, order: 1 }], kmax: 0.02, explain: 'Warm sugar syrup with a little citric acid (or lemon juice) slowly inverts: how invert sugar syrup is made in the kitchen.' });
    }
    if (has('starch', 'glucose')) R('xi_starch_acid', 'Dissolved starch hydrolysed by acid', '(C₆H₁₀O₅)ₙ + n H₂O → n C₆H₁₂O₆ (H⁺)', [['mol:starch', 1, 1], ['aq:H2O', 1]], [['mol:glucose', 1]], 5e-5, 370, 95, { catalysts: [H], kmax: 0.05, explain: 'Boiled with dilute acid, starch breaks down to glucose. The blue-black iodine test turns negative as the starch is used up.' });
    if (has('maltose', 'glucose')) R('xi_maltose_acid', 'Maltose hydrolysed by acid', 'C₁₂H₂₂O₁₁ + H₂O → 2 C₆H₁₂O₆ (H⁺)', [['mol:maltose', 1, 1], ['aq:H2O', 1]], [['mol:glucose', 2]], 1e-5, 350, 105, { catalysts: [H], kmax: 0.05 });
    if (has('lactose', 'glucose', 'galactose')) R('xi_lactose_acid', 'Lactose hydrolysed by acid', 'C₁₂H₂₂O₁₁ + H₂O → glucose + galactose (H⁺)', [['mol:lactose', 1, 1], ['aq:H2O', 1]], [['mol:glucose', 1], ['mol:galactose', 1]], 1e-5, 350, 105, { catalysts: [H], kmax: 0.05, explain: 'Milk sugar splits into glucose and galactose: the reaction that lactase does in the gut.' });
    if (has('cellulose', 'glucose')) R('xi_cellulose_acid', 'Cellulose hydrolysed by strong acid', '(C₆H₁₀O₅)ₙ + n H₂O → n C₆H₁₂O₆ (conc. H⁺)', [['s:cellulose', 1], ['aq:H2O', 1]], [['mol:glucose', 1]], 1e-7, 370, 120, { catalysts: [{ ref: 'aq:H+', nu: 0, order: 2 }], kmax: 1e-3, explain: 'Cellulose is far tougher than starch: only hot concentrated acid breaks it, and slowly. This is why we cannot digest paper.' });

    // ── 3. urea ───────────────────────────────────────────────────────────────
    if (has('urea')) {
      if (has('urease')) {
        R('xi_urea_urease', 'Urea split by urease', 'CO(NH₂)₂ + H₂O → 2 NH₃ + CO₂', [['mol:urea', 1, 1], ['aq:H2O', 1]], [['g:NH3', 2], ['g:CO2', 1]], 0.5, 310, 40, { catalysts: [{ ref: 's:urease', nu: 0, order: 1 }], kmax: 5, kind: 'catalytic', explain: 'Urease is one of the most efficient enzymes known: it speeds up urea hydrolysis about 10¹⁴ times, giving ammonia and carbon dioxide (the smell of stale urine). Heat denatures it.' });
        if (has('denatured_biomass')) R('xi_urease_kill', 'Urease denatured by heat', 'urease → denatured biomass', [['s:urease', 1, 1]], [['s:denatured_biomass', 1]], 1e-3, 335, 350, { kind: 'decomposition' });
      }
      R('xi_urea_acid', 'Urea hydrolysed by hot acid', 'CO(NH₂)₂ + 2 H⁺ + H₂O → 2 NH₄⁺ + CO₂', [['mol:urea', 1, 1], ['aq:H+', 2, 1], ['aq:H2O', 1]], [['aq:NH4+', 2], ['g:CO2', 1]], 1e-7, 370, 90, { kind: 'decomposition', explain: 'Boiled with acid, urea hydrolyses slowly; the ammonia is held back as ammonium.' });
      R('xi_urea_alkali', 'Urea hydrolysed by hot alkali', 'CO(NH₂)₂ + 2 OH⁻ → CO₃²⁻ + 2 NH₃', [['mol:urea', 1, 1], ['aq:OH-', 2, 1]], [['aq:CO3^2-', 1], ['g:NH3', 2]], 1e-7, 370, 90, { kind: 'decomposition', explain: 'Boiled with alkali, urea gives carbonate and ammonia gas, which you can smell and test with damp litmus.' });
    }

    // ── 4. soap ───────────────────────────────────────────────────────────────
    const soaps: [string, string, string][] = [['oleate', 'C17H33COO-', 'oleic'], ['stearate', 'C17H35COO-', 'stearic']];
    for (const [nm, an, acid] of soaps) {
      const ref = acid === 'oleic' ? 'org:oleic' : 's:stearic';
      for (const [metal, ion, Mname] of [['calcium', 'Ca2+', 'Ca'], ['magnesium', 'Mg2+', 'Mg']] as const) {
        const sid = `${metal}_${nm}`;
        if (!has(sid)) continue;
        R(`xi_scum_${sid}`, `Soap in hard water (${metal} ${nm})`, `${Mname}²⁺ + 2 ${nm}⁻ → (${nm})₂${Mname}`, [[`aq:${ion}`, 1, 1], [`aq:${an}`, 2, 2]], [[`s:${sid}`, 1]], 50, 298.15, 20, { kmax: 1e3, kind: 'displacement', explain: 'Hard water contains calcium and magnesium ions, which turn soap into an insoluble, curdy scum. A synthetic detergent does not: its calcium salt is soluble.' });
      }
      if (has(acid)) {
        R(`xi_soap_acid_${nm}`, `Soap and acid (${nm})`, `${nm}⁻ + H⁺ → ${acid} acid`, [[`aq:${an}`, 1, 1], ['aq:H+', 1, 1]], [[ref, 1]], 200, 298.15, 15, { kmax: 1e4, maxPH: 6, kind: 'displacement', explain: 'A weak fatty acid is set free when soap meets a stronger acid: it separates as an oily layer or a greasy solid.' });
        R(`xi_soap_base_${nm}`, `Fatty acid and alkali (${nm})`, `${acid} acid + OH⁻ → ${nm}⁻ + H₂O`, [[ref, 1, 1], ['aq:OH-', 1, 1]], [[`aq:${an}`, 1], ['aq:H2O', 1]], 1e-2, 298.15, 40, { kmax: 5, kind: 'displacement', explain: 'A fatty acid is neutralised by alkali to its soap: this is the heart of saponification.' });
      }
    }
    if (has('sodium_stearate', 'stearic', 'naoh')) R('xi_saponify_stearic', 'Stearic acid and sodium hydroxide', 'C₁₇H₃₅COOH + NaOH → C₁₇H₃₅COONa + H₂O', [['s:stearic', 1, 1], ['s:naoh', 1]], [['s:sodium_stearate', 1], ['aq:H2O', 1]], 1e-3, 340, 50, { kmax: 0.05, explain: 'Melted stearic acid and sodium hydroxide make sodium stearate, a hard soap.' });
    if (has('sodium_oleate', 'oleic', 'naoh')) R('xi_saponify_oleic', 'Oleic acid and sodium hydroxide', 'C₁₇H₃₃COOH + NaOH → C₁₇H₃₃COONa + H₂O', [['org:oleic', 1, 1], ['s:naoh', 1]], [['s:sodium_oleate', 1], ['aq:H2O', 1]], 1e-3, 340, 50, { kmax: 0.05 });

    return out;
  },
};
