import type { ClassicSpec } from './classics';
import type { Substance } from './types';
import type { ChemModule } from './x_types';

// Oxyanions: chromium(VI) (chromate, dichromate, chromium(III) products) and nitrite.

const salt = (products: [string, number][], opts: Record<string, unknown> = {}) => ({ from: 's' as const, products, ...opts });

const solid = (id: string, name: string, formula: string, mm: number, density: number, cp: number, dHf: number, color: string, classes: Substance['classes'], hazards: Substance['hazards'], atoms: Record<string, number>, extra: Partial<Substance> = {}): Substance => ({
  id, name, formula, state: 's', mm, density, cp, dHf, color, form: 'powder', classes, hazards, tier: 'B', atoms, ...extra,
});

export const X_OXYANION: ChemModule = {
  substances: [
    // ── chromium(VI) ──
    solid('na2cro4', 'Sodium chromate', 'Na₂CrO₄', 161.97, 2.72, 142, -1342.2, '#e6c81a', ['salt', 'oxidizer'], ['toxic', 'oxidizer', 'health', 'environment'], { Na: 2, Cr: 1, O: 4 }, {
      dissolve: salt([['Na+', 2], ['CrO4^2-', 1]], { solTable: [[0, 32], [20, 87], [100, 126]] }), form: 'crystals',
      notes: 'Bright yellow. A chromium(VI) compound: toxic and carcinogenic.',
    }),
    solid('k2cro4', 'Potassium chromate', 'K₂CrO₄', 194.19, 2.73, 145, -1403.7, '#f0d21c', ['salt', 'oxidizer'], ['toxic', 'oxidizer', 'health', 'environment'], { K: 2, Cr: 1, O: 4 }, {
      dissolve: salt([['K+', 2], ['CrO4^2-', 1]], { solTable: [[0, 56], [20, 63], [100, 79]] }), form: 'crystals',
      notes: 'Yellow in neutral or alkaline solution; acid turns it orange as dichromate forms. Precipitates lead, barium and silver. Carcinogenic.',
    }),
    solid('k2cr2o7', 'Potassium dichromate', 'K₂Cr₂O₇', 294.18, 2.68, 219, -2061.5, '#e8641a', ['salt', 'oxidizer'], ['toxic', 'oxidizer', 'health', 'environment'], { K: 2, Cr: 2, O: 7 }, {
      dissolve: salt([['K+', 2], ['Cr2O7^2-', 1]], { solTable: [[0, 4.6], [20, 12], [40, 26], [100, 102]] }), form: 'crystals',
      notes: 'Orange. A strong oxidiser in acid: ethanol turns it green (the old breathalyser). Carcinogenic and very toxic to the environment.',
    }),
    solid('cro3', 'Chromium(VI) oxide (chromic acid)', 'CrO₃', 99.99, 2.7, 70, -589.5, '#a01e12', ['oxide', 'oxidizer', 'acid'], ['corrosive', 'toxic', 'oxidizer', 'health', 'environment'], { Cr: 1, O: 3 }, {
      dissolve: salt([['HCrO4-', 1], ['H+', 1]], { water: -1, molal: 10 }), form: 'crystals',
      notes: 'Dark red crystals; dissolves in water to a strongly acidic orange solution. A very powerful oxidiser and carcinogen.',
    }),
    // hidden precipitates
    solid('pbcro4', 'Lead(II) chromate', 'PbCrO₄', 323.19, 6.12, 130, -930.9, '#f5c800', ['salt', 'product'], ['toxic', 'health', 'environment'], { Pb: 1, Cr: 1, O: 4 }, {
      dissolve: salt([['Pb2+', 1], ['CrO4^2-', 1]], { K: 2.8e-13 }), hidden: true, notes: 'Chrome yellow, the old paint pigment.',
    }),
    solid('bacro4', 'Barium chromate', 'BaCrO₄', 253.32, 4.5, 125, -1446, '#ece27a', ['salt', 'product'], ['toxic', 'health'], { Ba: 1, Cr: 1, O: 4 }, {
      dissolve: salt([['Ba2+', 1], ['CrO4^2-', 1]], { K: 1.2e-10 }), hidden: true,
    }),
    solid('ag2cro4', 'Silver chromate', 'Ag₂CrO₄', 331.73, 5.63, 142, -731.7, '#a8321e', ['salt', 'product'], ['toxic', 'health', 'environment'], { Ag: 2, Cr: 1, O: 4 }, {
      dissolve: salt([['Ag+', 2], ['CrO4^2-', 1]], { K: 1.1e-12 }), hidden: true, notes: 'Brick red: the end-point indicator in the Mohr titration of chloride.',
    }),
    solid('cr_oh3', 'Chromium(III) hydroxide', 'Cr(OH)₃', 103.02, 3.1, 100, -1020, '#6c8f6a', ['hydroxide', 'product'], [], { Cr: 1, O: 3, H: 3 }, {
      dissolve: salt([['Cr3+', 1], ['OH-', 3]], { K: 6.3e-31 }), hidden: true, notes: 'Grey-green and amphoteric: dissolves in excess alkali as the green hydroxochromate.',
    }),
    // ── nitrite ──
    solid('nano2', 'Sodium nitrite', 'NaNO₂', 69.0, 2.17, 90, -358.7, '#f3f1e6', ['salt', 'oxidizer'], ['toxic', 'oxidizer', 'environment'], { Na: 1, N: 1, O: 2 }, {
      dissolve: salt([['Na+', 1], ['NO2-', 1]], { solTable: [[0, 72], [20, 84], [100, 163]] }), form: 'crystals',
      notes: 'Curing salt. With acid it gives nitrous acid, which breaks down to nitric oxide: brown fumes in air.',
    }),
    solid('kno2', 'Potassium nitrite', 'KNO₂', 85.1, 1.92, 107, -369.8, '#f3f1e6', ['salt', 'oxidizer'], ['toxic', 'oxidizer', 'environment'], { K: 1, N: 1, O: 2 }, {
      dissolve: salt([['K+', 1], ['NO2-', 1]], { solTable: [[0, 280], [20, 312], [100, 413]] }), form: 'crystals',
    }),
    solid('nh4no2', 'Ammonium nitrite', 'NH₄NO₂', 64.04, 1.69, 100, -256.5, '#f1efe6', ['salt'], ['toxic'], { N: 2, H: 4, O: 2 }, {
      dissolve: salt([['NH4+', 1], ['NO2-', 1]], { solTable: [[0, 118], [20, 130], [60, 200]] }), hidden: true,
      notes: 'Unstable: the dry salt, or its warm concentrated solution, breaks down to nitrogen and water.',
    }),
  ],
  species: [
    { id: 'Cr3+', name: 'chromium(III) ion', charge: 3, dHf: -256, color: { hex: '#3f9a63', ref: 0.15 } },
    { id: 'HCrO4-', name: 'hydrogen chromate', charge: -1, dHf: -878.2, system: 'chrom', k: 0, color: { hex: '#f2a516', ref: 0.03 } },
    { id: 'CrO4^2-', name: 'chromate', charge: -2, dHf: -881.15, system: 'chrom', k: 1, color: { hex: '#f1d21c', ref: 0.03 } },
    { id: 'Cr2O7^2-', name: 'dichromate', charge: -2, dHf: -1490.3, color: { hex: '#ee7a14', ref: 0.03 } },
    { id: 'HNO2', name: 'nitrous acid', charge: 0, dHf: -119.2, system: 'hno2', k: 0, color: { hex: '#c9dff0', ref: 1 } },
    { id: 'NO2-', name: 'nitrite', charge: -1, dHf: -104.6, system: 'hno2', k: 1 },
    { id: '[Cr(OH)4]-', name: 'tetrahydroxochromate(III)', charge: -1, dHf: 0, color: { hex: '#2f9e55', ref: 0.1 } },
  ],
  systems: [
    { id: 'chrom', name: 'hydrogen chromate / chromate', forms: ['HCrO4-', 'CrO4^2-'], pKa: [6.5] },
    { id: 'hno2', name: 'nitrous acid / nitrite', forms: ['HNO2', 'NO2-'], pKa: [3.3] },
  ],
  complexes: [
    { id: '[Cr(OH)4]-', metal: 'Cr3+', ligand: 'OH-', n: 4, logBeta: 29.8, dH: -50 },
  ],
  rules: (subs) => {
    const out: ClassicSpec[] = [];
    const has = (...ids: string[]) => ids.every((i) => subs.has(i));
    const R = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, T: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
      out.push({ id: `xo_${id}`, name, equation: eq, reactants: r.map(([ref, nu, order]) => ({ ref, nu, order })), products: p.map(([ref, nu]) => ({ ref, nu })), k, T, Ea, kind: 'redox', ...extra } as ClassicSpec);
    const ref = (id: string) => {
      const s = subs.get(id)!;
      return s.state === 'g' ? `g:${id}` : s.state === 's' ? `s:${id}` : s.miscible ? `mol:${id}` : `org:${id}`;
    };
    const F = (id: string) => subs.get(id)!.formula;

    // ── chromate <-> dichromate (pH dependent) ───────────────────────────────
    R('dichromate_form', 'Chromate turning to dichromate in acid', '2 HCrO₄⁻ → Cr₂O₇²⁻ + H₂O', [['aq:HCrO4-', 2, 2]], [['aq:Cr2O7^2-', 1], ['aq:H2O', 1]], 5e3, 298.15, 10, { kmax: 60, maxPH: 5.8, explain: 'Acid turns yellow chromate orange: hydrogen chromate ions join in pairs as dichromate. Alkali reverses it.' });
    R('dichromate_alk', 'Dichromate turning to chromate in alkali', 'Cr₂O₇²⁻ + 2 OH⁻ → 2 CrO₄²⁻ + H₂O', [['aq:Cr2O7^2-', 1, 1], ['aq:OH-', 2]], [['aq:CrO4^2-', 2], ['aq:H2O', 1]], 5, 298.15, 10, { kmax: 30, minPH: 8, explain: 'In alkali the orange dichromate splits into two yellow chromate ions.' });

    // ── dichromate oxidations in acid ────────────────────────────────────────
    const ox = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
      R(id, name, eq, [['aq:Cr2O7^2-', 1, 1], ...r], [['aq:Cr3+', 2], ...p], k, 298.15, Ea, { kmax: 20, ...extra });

    const ALC: [string, string][] = [['methanol', 'formaldehyde'], ['ethanol', 'acetaldehyde'], ['propanol', 'propanal'], ['butanol', 'butanal'], ['pentanol', 'pentanal'], ['isopropanol', 'acetone'], ['butan2ol', 'butanone']];
    for (const [a, b] of ALC) {
      if (!has(a, b)) continue;
      ox(`${a}`, `${subs.get(a)!.name} oxidised by dichromate`, `Cr₂O₇²⁻ + 3 ${F(a)} + 8 H⁺ → 2 Cr³⁺ + 3 ${F(b)} + 7 H₂O`, [[ref(a), 3, 1], ['aq:H+', 8, 1]], [[ref(b), 3], ['aq:H2O', 7]], 0.05, 55, {
        kind: 'organic',
        explain: a === 'ethanol'
          ? 'The old breathalyser: acidified orange dichromate oxidises ethanol to acetaldehyde and turns green as chromium(III) forms.'
          : 'Orange dichromate in acid oxidises the alcohol; the colour turns green as chromium(VI) is reduced to chromium(III).',
      });
    }
    if (has('acetaldehyde')) ox('acetaldehyde', 'Acetaldehyde oxidised by dichromate', 'Cr₂O₇²⁻ + 3 CH₃CHO + 8 H⁺ → 2 Cr³⁺ + 3 CH₃COOH + 4 H₂O', [[ref('acetaldehyde'), 3, 1], ['aq:H+', 8, 1]], [['aq:CH3COOH', 3], ['aq:H2O', 4]], 0.1, 50, { kind: 'organic' });
    if (has('benzyl_alcohol', 'benzoic')) R('benzyl_alcohol', 'Benzyl alcohol oxidised by dichromate', '2 Cr₂O₇²⁻ + 3 C₆H₅CH₂OH + 16 H⁺ → 4 Cr³⁺ + 3 C₆H₅COOH + 11 H₂O', [['aq:Cr2O7^2-', 2, 1], [ref('benzyl_alcohol'), 3, 1], ['aq:H+', 16, 1]], [['aq:Cr3+', 4], ['aq:C6H5COOH', 3], ['aq:H2O', 11]], 0.1, 298.15, 50, { kmax: 20, kind: 'organic', explain: 'Orange dichromate in acid oxidises benzyl alcohol all the way to benzoic acid while turning green.' });
    ox('fe2', 'Dichromate and iron(II)', 'Cr₂O₇²⁻ + 6 Fe²⁺ + 14 H⁺ → 2 Cr³⁺ + 6 Fe³⁺ + 7 H₂O', [['aq:Fe2+', 6, 1], ['aq:H+', 14, 1]], [['aq:Fe3+', 6], ['aq:H2O', 7]], 5, 40, { explain: 'A classic redox titration: dichromate oxidises iron(II) to iron(III) and is itself reduced to green chromium(III).' });
    ox('iodide', 'Dichromate and iodide', 'Cr₂O₇²⁻ + 6 I⁻ + 14 H⁺ → 2 Cr³⁺ + 3 I₂ + 7 H₂O', [['aq:I-', 6, 1], ['aq:H+', 14, 1]], [['mol:I2', 3], ['aq:H2O', 7]], 2, 40, { explain: 'Acidified dichromate oxidises iodide to brown iodine.' });
    if (has('S')) ox('h2s', 'Dichromate and hydrogen sulfide', 'Cr₂O₇²⁻ + 3 H₂S + 8 H⁺ → 2 Cr³⁺ + 3 S + 7 H₂O', [['aq:H2S(aq)', 3, 1], ['aq:H+', 8, 1]], [['s:S', 3], ['aq:H2O', 7]], 3, 35, { explain: 'Hydrogen sulfide turns orange dichromate green and leaves a pale cloud of sulfur.' });
    ox('h2so3', 'Dichromate and sulfurous acid', 'Cr₂O₇²⁻ + 3 H₂SO₃ + 2 H⁺ → 2 Cr³⁺ + 3 SO₄²⁻ + 4 H₂O', [['aq:H2SO3', 3, 1], ['aq:H+', 2, 1]], [['aq:SO4^2-', 3], ['aq:H2O', 4]], 3, 40, { explain: 'Sulfur dioxide or sulfite turns acidified dichromate from orange to green: a test for sulfur dioxide.' });
    ox('hso3', 'Dichromate and hydrogen sulfite', 'Cr₂O₇²⁻ + 3 HSO₃⁻ + 5 H⁺ → 2 Cr³⁺ + 3 SO₄²⁻ + 4 H₂O', [['aq:HSO3-', 3, 1], ['aq:H+', 5, 1]], [['aq:SO4^2-', 3], ['aq:H2O', 4]], 3, 40);
    ox('nitrite', 'Dichromate and nitrite', 'Cr₂O₇²⁻ + 3 NO₂⁻ + 8 H⁺ → 2 Cr³⁺ + 3 NO₃⁻ + 4 H₂O', [['aq:NO2-', 3, 1], ['aq:H+', 8, 1]], [['aq:NO3-', 3], ['aq:H2O', 4]], 1, 45);
    if (has('CO2')) ox('oxalic', 'Dichromate and oxalic acid', 'Cr₂O₇²⁻ + 3 H₂C₂O₄ + 8 H⁺ → 2 Cr³⁺ + 6 CO₂ + 7 H₂O', [['aq:H2C2O4', 3, 1], ['aq:H+', 8, 1]], [['g:CO2', 6], ['aq:H2O', 7]], 0.2, 60, { explain: 'Dichromate burns oxalic acid away to carbon dioxide while it turns green.' });
    if (has('Cl2')) ox('hcl', 'Dichromate and concentrated hydrochloric acid', 'Cr₂O₇²⁻ + 6 Cl⁻ + 14 H⁺ → 2 Cr³⁺ + 3 Cl₂ + 7 H₂O', [['aq:Cl-', 6, 2], ['aq:H+', 14, 1]], [['g:Cl2', 3], ['aq:H2O', 7]], 1e-5, 60, { explain: 'Only in concentrated hydrochloric acid is dichromate strong enough to oxidise chloride to chlorine gas.' });

    // ── nitrite ──────────────────────────────────────────────────────────────
    if (has('NO')) R('hno2_disprop', 'Nitrous acid breaking down', '3 HNO₂ → H⁺ + NO₃⁻ + 2 NO + H₂O', [['aq:HNO2', 3, 2]], [['aq:H+', 1], ['aq:NO3-', 1], ['g:NO', 2], ['aq:H2O', 1]], 0.05, 298.15, 50, { kmax: 2, kind: 'decomposition', explain: 'Nitrous acid is unstable. Acidify a nitrite and it breaks down to nitric acid and colourless nitric oxide, which turns brown as it meets air.' });
    if (has('NO')) R('nitrite_iodide', 'Nitrite and iodide in acid', '2 HNO₂ + 2 I⁻ + 2 H⁺ → 2 NO + I₂ + 2 H₂O', [['aq:HNO2', 2, 1], ['aq:I-', 2, 1], ['aq:H+', 2, 1]], [['g:NO', 2], ['mol:I2', 1], ['aq:H2O', 2]], 5, 298.15, 40, { kmax: 20, explain: 'Nitrite in acid oxidises iodide to brown iodine: with starch this is the classic nitrite test.' });
    if (has('NO')) R('nitrite_fe2', 'Nitrite and iron(II) in acid', 'HNO₂ + Fe²⁺ + H⁺ → NO + Fe³⁺ + H₂O', [['aq:HNO2', 1, 1], ['aq:Fe2+', 1, 1], ['aq:H+', 1, 1]], [['g:NO', 1], ['aq:Fe3+', 1], ['aq:H2O', 1]], 3, 298.15, 40, { kmax: 20, explain: 'Iron(II) reduces nitrous acid to nitric oxide and is oxidised to iron(III): the first step of the brown ring test.' });
    if (has('N2')) R('nitrite_ammonium', 'Ammonium nitrite breaking down', 'NH₄⁺ + NO₂⁻ → N₂ + 2 H₂O', [['aq:NH4+', 1, 1], ['aq:NO2-', 1, 1]], [['g:N2', 1], ['aq:H2O', 2]], 2e-4, 330, 85, { kmax: 0.2, kind: 'decomposition', explain: 'Warm a solution of ammonium chloride and sodium nitrite and ammonium nitrite forms and falls apart into nitrogen gas and water: the classic laboratory preparation of nitrogen.' });
    if (has('nh4no2', 'N2')) R('nh4no2_decomp', 'Solid ammonium nitrite decomposing', 'NH₄NO₂ → N₂ + 2 H₂O', [['s:nh4no2', 1]], [['g:N2', 1], ['g:water', 2]], 0.01, 340, 90, { dry: true, kmax: 0.2, kind: 'decomposition', explain: 'Dry ammonium nitrite is unstable and gives off nitrogen and steam, with a lot of heat.' });
    if (has('urea', 'CO2', 'N2')) R('nitrite_urea', 'Nitrous acid and urea', 'CO(NH₂)₂ + 2 HNO₂ → 2 N₂ + CO₂ + 3 H₂O', [['mol:urea', 1, 1], ['aq:HNO2', 2, 1]], [['g:N2', 2], ['g:CO2', 1], ['aq:H2O', 3]], 0.05, 298.15, 50, { kmax: 2, explain: 'Urea (like sulfamic acid) destroys nitrous acid, giving nitrogen and carbon dioxide: it is used to quench excess nitrite after diazotisation.' });
    return out;
  },
};
