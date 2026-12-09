import type { ClassicSpec } from './classics';
import type { Substance } from './types';
import type { ChemModule } from './x_types';

// Iron(III) as an oxidant, thiosulfate in acid and with oxidants, concentrated sulfuric acid as dehydrating agent and
// oxidant, and the oxides of iron and aluminium dissolving in acid or alkali.

export const X_REDOX: ChemModule = {
  substances: [
    { id: 'ag2s2o3', name: 'Silver thiosulfate', formula: 'Ag₂S₂O₃', state: 's', mm: 327.9, density: 5.0, cp: 120, dHf: -470, color: '#f4f4f0', form: 'powder', classes: ['salt', 'product'], hazards: [], tier: 'B', hidden: true,
      dissolve: { from: 's', products: [['Ag+', 2], ['S2O3^2-', 1]], K: 1e-12 }, notes: 'White, and unstable: it darkens through yellow and brown to black silver sulfide. Heat of formation estimated.' },
  ],
  species: [
    { id: 'Sn4+', name: 'tin(IV) ion', charge: 4, dHf: 30.5 },
    { id: 'FeS2O3+', name: 'thiosulfatoiron(III)', charge: 1, dHf: -712, color: { hex: '#5a2a8c', ref: 0.002 } },
  ],
  systems: [],
  complexes: [
    { id: 'FeS2O3+', metal: 'Fe3+', ligand: 'S2O3^2-', n: 1, logBeta: 2.1, dH: -8 },
  ],
  rules: (subs: Map<string, Substance>): ClassicSpec[] => {
    const out: ClassicSpec[] = [];
    const has = (...ids: string[]) => ids.every((i) => subs.has(i));
    const R = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, T: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
      out.push({ id: `xr_${id}`, name, equation: eq, reactants: r.map(([ref, nu, order]) => ({ ref, nu, order })), products: p.map(([ref, nu]) => ({ ref, nu })), k, T, Ea, kind: 'redox', ...extra } as ClassicSpec);

    // ── iron(III) as an oxidant ──────────────────────────────────────────────
    if (has('I2')) R('fe3_iodide', 'Iron(III) oxidising iodide', '2 Fe³⁺ + 2 I⁻ → 2 Fe²⁺ + I₂', [['aq:Fe3+', 2, 1], ['aq:I-', 2, 1]], [['aq:Fe2+', 2], ['mol:I2', 1]], 0.05, 298.15, 40, { explain: 'Iron(III) is a strong enough oxidant to take electrons from iodide: the solution turns brown as iodine forms and is held as triiodide.' });
    R('fe3_thiosulfate', 'Iron(III) oxidising thiosulfate', '2 Fe³⁺ + 2 S₂O₃²⁻ → 2 Fe²⁺ + S₄O₆²⁻', [['aq:Fe3+', 2, 1], ['aq:S2O3^2-', 2, 1]], [['aq:Fe2+', 2], ['aq:S4O6^2-', 1]], 0.08, 298.15, 50, { explain: 'First the two ions combine into a violet complex; then the iron(III) is reduced and the violet fades to colourless, leaving tetrathionate.' });
    if (has('Cu')) R('fe3_cu', 'Iron(III) etching copper', '2 Fe³⁺ + Cu → 2 Fe²⁺ + Cu²⁺', [['aq:Fe3+', 2, 1], ['s:Cu', 1]], [['aq:Fe2+', 2], ['aq:Cu2+', 1]], 2e-3, 298.15, 45, { explain: 'The reaction used to etch printed circuit boards: iron(III) chloride dissolves the unprotected copper.' });
    if (has('Fe')) R('fe3_fe', 'Iron(III) and iron', '2 Fe³⁺ + Fe → 3 Fe²⁺', [['aq:Fe3+', 2, 1], ['s:Fe', 1]], [['aq:Fe2+', 3]], 3e-3, 298.15, 45, { explain: 'Iron metal reduces iron(III) to iron(II): rusty-brown solutions go pale green.' });
    if (has('Zn')) R('fe3_zn', 'Iron(III) and zinc', '2 Fe³⁺ + Zn → 2 Fe²⁺ + Zn²⁺', [['aq:Fe3+', 2, 1], ['s:Zn', 1]], [['aq:Fe2+', 2], ['aq:Zn2+', 1]], 0.02, 298.15, 40);
    R('fe3_sn2', 'Iron(III) oxidising tin(II)', '2 Fe³⁺ + Sn²⁺ → 2 Fe²⁺ + Sn⁴⁺', [['aq:Fe3+', 2, 1], ['aq:Sn2+', 1, 1]], [['aq:Fe2+', 2], ['aq:Sn4+', 1]], 0.05, 298.15, 40, { explain: 'Tin(II) chloride is used to reduce iron(III): the yellow colour of Fe³⁺ disappears.' });
    if (has('S')) R('fe3_h2s', 'Iron(III) oxidising hydrogen sulfide', '2 Fe³⁺ + H₂S → 2 Fe²⁺ + S + 2 H⁺', [['aq:Fe3+', 2, 1], ['aq:H2S(aq)', 1, 1]], [['aq:Fe2+', 2], ['s:S', 1], ['aq:H+', 2]], 0.05, 298.15, 40, { explain: 'Hydrogen sulfide is oxidised to a milky colloid of sulfur.' });
    R('fe3_sulfite', 'Iron(III) oxidising sulfite', '2 Fe³⁺ + SO₃²⁻ + H₂O → 2 Fe²⁺ + SO₄²⁻ + 2 H⁺', [['aq:Fe3+', 2, 1], ['aq:SO3^2-', 1, 1], ['aq:H2O', 1]], [['aq:Fe2+', 2], ['aq:SO4^2-', 1], ['aq:H+', 2]], 0.05, 298.15, 40);
    if (has('ascorbic', 'dehydroascorbic')) R('fe3_ascorbic', 'Vitamin C reducing iron(III)', '2 Fe³⁺ + C₆H₈O₆ → 2 Fe²⁺ + C₆H₆O₆ + 2 H⁺', [['aq:Fe3+', 2, 1], ['mol:ascorbic', 1, 1]], [['aq:Fe2+', 2], ['mol:dehydroascorbic', 1], ['aq:H+', 2]], 0.01, 298.15, 40, { explain: 'Ascorbic acid is a mild reducing agent: it turns iron(III) into iron(II) and itself into dehydroascorbic acid.' });
    R('fe2_nitric', 'Iron(II) oxidised by nitric acid', '3 Fe²⁺ + 4 H⁺ + NO₃⁻ → 3 Fe³⁺ + NO + 2 H₂O', [['aq:Fe2+', 3, 1], ['aq:H+', 4, 1], ['aq:NO3-', 1, 1]], [['aq:Fe3+', 3], ['g:NO', 1], ['aq:H2O', 2]], 1e-4, 298.15, 60, { maxPH: 2, explain: 'The chemistry behind the brown-ring test: in acid, nitrate oxidises iron(II) to iron(III) and is reduced to nitrogen monoxide.' });

    // ── thiosulfate in acid and with oxidants ────────────────────────────────
    if (has('S', 'SO2')) R('s2o3_acid', 'Thiosulfate in acid (sulfur clock)', 'S₂O₃²⁻ + 2 H⁺ → S + SO₂ + H₂O', [['aq:S2O3^2-', 1, 1], ['aq:H+', 2, 1]], [['s:S', 1], ['g:SO2', 1], ['aq:H2O', 1]], 5e-3, 298.15, 60, { kind: 'decomposition', explain: 'Acid destroys thiosulfate and a cloud of fine sulfur appears; the stronger the acid, the faster the solution turns milky. The smell of sulfur dioxide comes with it.' });
    if (has('ag2s2o3')) R('ag_thiosulfate_age', 'Silver thiosulfate turning black', 'Ag₂S₂O₃ + H₂O → Ag₂S + SO₄²⁻ + 2 H⁺', [['s:ag2s2o3', 1], ['aq:H2O', 1]], [['s:ag2s', 1], ['aq:SO4^2-', 1], ['aq:H+', 2]], 1e-3, 298.15, 60, { kind: 'decomposition', explain: 'The white precipitate darkens through yellow and brown to black silver sulfide.' });
    if (has('ag2s')) R('ag_thiosulfate', 'Silver and thiosulfate to silver sulfide', '2 Ag⁺ + S₂O₃²⁻ + H₂O → Ag₂S + SO₄²⁻ + 2 H⁺', [['aq:Ag+', 2, 1], ['aq:S2O3^2-', 1, 1], ['aq:H2O', 1]], [['s:ag2s', 1], ['aq:SO4^2-', 1], ['aq:H+', 2]], 1e-4, 298.15, 50);
    if (has('cus')) R('cu_thiosulfate', 'Copper(II) and thiosulfate on warming', 'Cu²⁺ + S₂O₃²⁻ + H₂O → CuS + SO₄²⁻ + 2 H⁺', [['aq:Cu2+', 1, 1], ['aq:S2O3^2-', 1, 1], ['aq:H2O', 1]], [['s:cus', 1], ['aq:SO4^2-', 1], ['aq:H+', 2]], 1e-4, 350, 70, { explain: 'On warming, copper(II) and thiosulfate give a brown-black precipitate of copper sulfide.' });
    R('s2o3_cl2', 'Thiosulfate as antichlor', 'S₂O₃²⁻ + 4 Cl₂ + 5 H₂O → 2 SO₄²⁻ + 8 Cl⁻ + 10 H⁺', [['aq:S2O3^2-', 1, 1], ['g:Cl2', 4, 1], ['aq:H2O', 5]], [['aq:SO4^2-', 2], ['aq:Cl-', 8], ['aq:H+', 10]], 1, 298.15, 20, { kmax: 5, explain: 'Thiosulfate destroys chlorine: this is why it is used as an antichlor to remove bleach from fabric and water.' });
    if (has('bromine')) R('s2o3_br2', 'Thiosulfate destroying bromine', 'S₂O₃²⁻ + 4 Br₂ + 5 H₂O → 2 SO₄²⁻ + 8 Br⁻ + 10 H⁺', [['aq:S2O3^2-', 1, 1], ['org:bromine', 4, 1], ['aq:H2O', 5]], [['aq:SO4^2-', 2], ['aq:Br-', 8], ['aq:H+', 10]], 0.5, 298.15, 20, { kmax: 3 });
    if (has('h2o2')) R('s2o3_h2o2', 'Thiosulfate and hydrogen peroxide', '2 S₂O₃²⁻ + H₂O₂ + 2 H⁺ → S₄O₆²⁻ + 2 H₂O', [['aq:S2O3^2-', 2, 1], ['mol:h2o2', 1, 1], ['aq:H+', 2]], [['aq:S4O6^2-', 1], ['aq:H2O', 2]], 0.02, 298.15, 50, { maxPH: 6 });

    // ── concentrated sulfuric acid ───────────────────────────────────────────
    const H = (a: string, b: number): [string, number, number?] => [a, b, 1];
    if (has('ki', 'I2', 'H2S')) R('ki_h2so4_h2s', 'Iodide in concentrated sulfuric acid (to H₂S)', '8 KI + 9 H₂SO₄ → 8 KHSO₄ + 4 I₂ + H₂S + 4 H₂O', [['s:ki', 8, 1], H('mol:h2so4', 9)], [['aq:K+', 8], ['aq:HSO4-', 8], ['s:I2', 4], ['g:H2S', 1], ['aq:H2O', 4]], 2e-4, 298.15, 50, { explain: 'Hydrogen iodide is such a good reducing agent that concentrated sulfuric acid is reduced all the way to hydrogen sulfide, with purple iodine and a rotten-egg smell.' });
    if (has('ki', 'I2', 'S')) R('ki_h2so4_s', 'Iodide in concentrated sulfuric acid (to S)', '6 KI + 7 H₂SO₄ → 6 KHSO₄ + 3 I₂ + S + 4 H₂O', [['s:ki', 6, 1], H('mol:h2so4', 7)], [['aq:K+', 6], ['aq:HSO4-', 6], ['s:I2', 3], ['s:S', 1], ['aq:H2O', 4]], 1e-4, 298.15, 50, {});
    if (has('ki', 'I2', 'SO2')) R('ki_h2so4_so2', 'Iodide in concentrated sulfuric acid (to SO₂)', '2 KI + 3 H₂SO₄ → 2 KHSO₄ + I₂ + SO₂ + 2 H₂O', [['s:ki', 2, 1], H('mol:h2so4', 3)], [['aq:K+', 2], ['aq:HSO4-', 2], ['s:I2', 1], ['g:SO2', 1], ['aq:H2O', 2]], 1e-4, 298.15, 50, {});
    if (has('kbr', 'bromine', 'SO2')) R('kbr_h2so4', 'Bromide in concentrated sulfuric acid', '2 KBr + 3 H₂SO₄ → 2 KHSO₄ + Br₂ + SO₂ + 2 H₂O', [['s:kbr', 2, 1], H('mol:h2so4', 3)], [['aq:K+', 2], ['aq:HSO4-', 2], ['org:bromine', 1], ['g:SO2', 1], ['aq:H2O', 2]], 1e-4, 298.15, 55, { explain: 'Hydrogen bromide is oxidised by concentrated sulfuric acid to red-brown bromine, which is why HBr cannot be made this way as it can HCl.' });
    if (has('Zn', 'SO2')) R('zn_h2so4_so2', 'Zinc in hot concentrated sulfuric acid', 'Zn + 2 H₂SO₄ → Zn²⁺ + SO₄²⁻ + SO₂ + 2 H₂O', [['s:Zn', 1, 1], H('mol:h2so4', 2)], [['aq:Zn2+', 1], ['aq:SO4^2-', 1], ['g:SO2', 1], ['aq:H2O', 2]], 1e-4, 400, 70, {});
    if (has('Zn', 'H2S')) R('zn_h2so4_h2s', 'Zinc reducing concentrated sulfuric acid to H₂S', '4 Zn + 5 H₂SO₄ → 4 Zn²⁺ + 4 SO₄²⁻ + H₂S + 4 H₂O', [['s:Zn', 4, 1], H('mol:h2so4', 5)], [['aq:Zn2+', 4], ['aq:SO4^2-', 4], ['g:H2S', 1], ['aq:H2O', 4]], 5e-5, 400, 70, {});
    if (has('Fe', 'SO2')) R('fe_h2so4_conc', 'Iron in hot concentrated sulfuric acid', '2 Fe + 6 H₂SO₄ → 2 Fe³⁺ + 3 SO₄²⁻ + 3 SO₂ + 6 H₂O', [['s:Fe', 2, 1], H('mol:h2so4', 6)], [['aq:Fe3+', 2], ['aq:SO4^2-', 3], ['g:SO2', 3], ['aq:H2O', 6]], 2e-5, 400, 80, { explain: 'Cold concentrated sulfuric acid leaves iron alone (it passivates), but the hot acid attacks it.' });
    if (has('Al', 'SO2')) R('al_h2so4_conc', 'Aluminium in hot concentrated sulfuric acid', '2 Al + 6 H₂SO₄ → 2 Al³⁺ + 3 SO₄²⁻ + 3 SO₂ + 6 H₂O', [['s:Al', 2, 1], H('mol:h2so4', 6)], [['aq:Al3+', 2], ['aq:SO4^2-', 3], ['g:SO2', 3], ['aq:H2O', 6]], 2e-5, 420, 85, {});
    for (const [n, name, M] of [['kno3', 'Potassium nitrate', 'K+'], ['nano3', 'Sodium nitrate', 'Na+']] as const)
      if (has(n, 'hno3')) R(`${n}_h2so4`, `${name} and concentrated sulfuric acid`, `${n === 'kno3' ? 'KNO₃' : 'NaNO₃'} + H₂SO₄ → ${n === 'kno3' ? 'KHSO₄' : 'NaHSO₄'} + HNO₃`, [[`s:${n}`, 1, 1], H('mol:h2so4', 1)], [[`aq:${M}`, 1], ['aq:HSO4-', 1], ['g:hno3', 1]], 5e-3, 298.15, 50, { kind: 'redox', explain: 'The old way to make nitric acid: the less volatile sulfuric acid drives it out of a nitrate as fuming vapour.' });
    if (has('CO', 'CO2')) R('oxalic_h2so4', 'Oxalic acid in concentrated sulfuric acid', 'H₂C₂O₄ → CO + CO₂ + H₂O', [['aq:H2C2O4', 1, 1]], [['g:CO', 1], ['g:CO2', 1], ['aq:H2O', 1]], 1e-4, 380, 90, { catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 1 }], kind: 'dehydration', explain: 'Hot concentrated sulfuric acid dehydrates oxalic acid to a mixture of carbon monoxide and carbon dioxide.' });
    if (has('cellulose', 'carbon_foam')) R('cellulose_h2so4', 'Sulfuric acid charring cellulose', '(C₆H₁₀O₅)ₙ → 6 C + 5 H₂O (conc. H₂SO₄)', [['s:cellulose', 1]], [['s:carbon_foam', 6], ['aq:H2O', 5]], 5e-5, 298.15, 45, { catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 2 }], kmax: 0.05, kind: 'dehydration', explain: 'Concentrated sulfuric acid strips the water from paper and cotton, leaving black carbon.' });
    if (has('starch', 'carbon_foam')) R('starch_h2so4', 'Sulfuric acid charring starch', '(C₆H₁₀O₅)ₙ → 6 C + 5 H₂O (conc. H₂SO₄)', [['s:starch', 1]], [['s:carbon_foam', 6], ['aq:H2O', 5]], 5e-5, 298.15, 45, { catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 2 }], kmax: 0.05, kind: 'dehydration' });
    if (has('nahco3')) R('nahco3_h2so4', 'Baking soda and concentrated sulfuric acid', 'NaHCO₃ + H₂SO₄ → Na⁺ + HSO₄⁻ + CO₂ + H₂O', [['s:nahco3', 1, 1], H('mol:h2so4', 1)], [['aq:Na+', 1], ['aq:HSO4-', 1], ['g:CO2', 1], ['aq:H2O', 1]], 0.05, 298.15, 30, { kind: 'decomposition', kmax: 1 });
    if (has('na2co3')) R('na2co3_h2so4', 'Soda ash and concentrated sulfuric acid', 'Na₂CO₃ + 2 H₂SO₄ → 2 Na⁺ + 2 HSO₄⁻ + CO₂ + H₂O', [['s:na2co3', 1, 1], H('mol:h2so4', 2)], [['aq:Na+', 2], ['aq:HSO4-', 2], ['g:CO2', 1], ['aq:H2O', 1]], 0.05, 298.15, 30, { kind: 'decomposition', kmax: 1 });

    // ── oxides in acid and alkali ────────────────────────────────────────────
    if (has('fe2o3')) R('fe2o3_acid', 'Rust dissolving in acid', 'Fe₂O₃ + 6 H⁺ → 2 Fe³⁺ + 3 H₂O', [['s:fe2o3', 1], ['aq:H+', 6, 1]], [['aq:Fe3+', 2], ['aq:H2O', 3]], 5e-5, 298.15, 60, { kind: 'redox', explain: 'Acid dissolves rust slowly in the cold and quickly when warm, giving a yellow-brown solution of iron(III).' });
    if (has('al2o3')) {
      R('al2o3_acid', 'Alumina dissolving in acid', 'Al₂O₃ + 6 H⁺ → 2 Al³⁺ + 3 H₂O', [['s:al2o3', 1], ['aq:H+', 6, 1]], [['aq:Al3+', 2], ['aq:H2O', 3]], 1e-6, 298.15, 70, { kind: 'redox', explain: 'Aluminium oxide is amphoteric: it dissolves in acid (very slowly, as a hard crystalline powder) and also in alkali.' });
      R('al2o3_base', 'Alumina dissolving in alkali', 'Al₂O₃ + 2 OH⁻ + 3 H₂O → 2 [Al(OH)₄]⁻', [['s:al2o3', 1], ['aq:OH-', 2, 1], ['aq:H2O', 3]], [['aq:[Al(OH)4]-', 2]], 1e-6, 298.15, 70, { kind: 'redox' });
    }
    return out;
  },
};
