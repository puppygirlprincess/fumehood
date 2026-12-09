import type { ClassicSpec } from './classics';
import type { Substance } from './types';
import type { ChemModule } from './x_types';

// Stand-ins for a multistep synthesis route (Evans auxiliary acylation, titanium-enolate syn-aldol, LiOH/H2O2 auxiliary cleavage,
// Curtius rearrangement, copper-mediated N-arylation of a Boc-sulfonamide, Boc removal). The real literature intermediates are
// replaced by simple placeholders ("Aldehyde 13" is a generic aldehyde), but every step is mass-balanced and has plausible conditions.

const AW: Record<string, number> = { C: 12.011, H: 1.008, N: 14.007, O: 15.999, S: 32.06, P: 30.974, Br: 79.904 };
const mmOf = (a: Record<string, number>) => +Object.entries(a).reduce((s, [e, n]) => s + AW[e] * n, 0).toFixed(2);

const mk = (id: string, name: string, formula: string, state: 's' | 'l', atoms: Record<string, number>, dHf: number, mp: number, bp: number, o: Partial<Substance> = {}): Substance => {
  const mm = mmOf(atoms);
  return {
    id, name, formula, state, mm, density: state === 's' ? 1.25 : 1.1, cp: Math.round(mm * 1.3), dHf, dHfGas: state === 'l' ? dHf + 60 : undefined, mp, bp, atoms,
    miscible: false, color: state === 's' ? '#f4f2ea' : '#f1f6f8', form: state === 's' ? 'crystals' : undefined, classes: ['organic'], hazards: [], tier: 'B', category: 'Synthesis route', ...o,
  } as Substance;
};

export const SYNTH_ROUTE_IDS = ['bpaa', 'evans_aux', 'boc_tsnh', 'bpaa_acylox', 'ald13', 'evans_syn_aldol', 'aldol_acid', 'dppa', 'dpp_acid', 'aldol_acyl_azide', 'aldol_isocyanate', 'aldol_boc_amine', 'aldol_amine', 'aldol_n_aryl', 'aldol_ts_amine'];

export const X_SYNTH_ROUTE: ChemModule = {
  substances: [
    mk('bpaa', '(2-Bromophenyl)acetic acid', 'C₈H₇BrO₂', 's', { C: 8, H: 7, Br: 1, O: 2 }, -420, 377, 600, { hazards: ['irritant'], classes: ['acid', 'organic'], notes: 'Starting material for the route: the aryl bromide is kept for the later copper-mediated amination, the acid becomes the N-acyl oxazolidinone. Heat of formation estimated.' }),
    mk('evans_aux', '(R)-4-Benzyloxazolidin-2-one (Evans auxiliary)', 'C₁₀H₁₁NO₂', 's', { C: 10, H: 11, N: 1, O: 2 }, -380, 361, 700, { hazards: ['irritant'], notes: 'A chiral auxiliary: once acylated, its benzyl group shields one face of the enolate so the aldol adds with high syn and enantio-selectivity. Recovered unchanged after cleavage. Heat of formation estimated.' }),
    mk('boc_tsnh', 'N-Boc-p-toluenesulfonamide (N-Boc-tosylamide)', 'C₁₂H₁₇NO₄S', 's', { C: 12, H: 17, N: 1, O: 4, S: 1 }, -750, 396, 700, { hazards: ['irritant'], notes: 'An acidic, protected sulfonamide nitrogen nucleophile for the copper-mediated N-arylation (Goldberg/Ullmann-type). Heat of formation estimated.' }),
    mk('bpaa_acylox', 'N-(2-Bromophenylacetyl) oxazolidinone', 'C₁₈H₁₆BrNO₃', 's', { C: 18, H: 16, Br: 1, N: 1, O: 3 }, -504, 380, 800, { hidden: true, notes: 'Stand-in intermediate: the Evans auxiliary acylated by (2-bromophenyl)acetic acid, the substrate for the titanium-enolate aldol.' }),
    mk('ald13', 'Aldehyde 13 (placeholder: 3-phenylpropanal)', 'C₉H₁₀O', 'l', { C: 9, H: 10, O: 1 }, -170, 253, 496, { hazards: ['irritant'], classes: ['organic', 'solvent'], notes: 'A generic stand-in for the unspecified literature aldehyde "13" of the route: any simple aldehyde with an alpha-hydrogen-free electrophilic carbonyl would behave the same way in the simulation.' }),
    mk('evans_syn_aldol', 'Evans syn-aldol adduct', 'C₂₇H₂₆BrNO₄', 's', { C: 27, H: 26, Br: 1, N: 1, O: 4 }, -699, 400, 900, { hidden: true, notes: 'Stand-in intermediate: the beta-hydroxy N-acyl oxazolidinone from the titanium-enolate aldol, with two new adjacent stereocentres (syn).' }),
    mk('aldol_acid', 'Aldol free carboxylic acid (auxiliary removed)', 'C₁₇H₁₇BrO₃', 's', { C: 17, H: 17, Br: 1, O: 3 }, -610, 390, 800, { hidden: true, classes: ['acid', 'organic'], notes: 'Stand-in intermediate: the beta-hydroxy acid released when LiOH/H2O2 cleaves the auxiliary.' }),
    mk('dppa', 'Diphenylphosphoryl azide (DPPA)', 'C₁₂H₁₀N₃O₃P', 'l', { C: 12, H: 10, N: 3, O: 3, P: 1 }, -300, 250, 430, { hazards: ['toxic', 'irritant'], notes: 'The azide source for a one-pot Curtius rearrangement: it converts a carboxylic acid to the acyl azide under mild base. Stand-in reagent for the route. Heat of formation estimated.' }),
    mk('dpp_acid', 'Diphenyl phosphate', 'C₁₂H₁₁O₄P', 's', { C: 12, H: 11, O: 4, P: 1 }, -950, 345, 700, { hidden: true, classes: ['acid', 'organic'], notes: 'By-product of the DPPA azide transfer.' }),
    mk('aldol_acyl_azide', 'Aldol acyl azide', 'C₁₇H₁₆BrN₃O₂', 'l', { C: 17, H: 16, Br: 1, N: 3, O: 2 }, 60, 280, 500, { hidden: true, hazards: ['explosive', 'toxic'], notes: 'Stand-in intermediate: the acyl azide of the Curtius step. Acyl azides lose nitrogen on warming, so it is never isolated.' }),
    mk('aldol_isocyanate', 'Aldol isocyanate', 'C₁₇H₁₆BrNO₂', 'l', { C: 17, H: 16, Br: 1, N: 1, O: 2 }, -40, 280, 520, { hidden: true, hazards: ['toxic', 'irritant'], notes: 'Stand-in intermediate: the isocyanate from the Curtius rearrangement (the R group migrates to nitrogen with retention). Trapped by tert-butanol (Boc carbamate) or water (amine).' }),
    mk('aldol_boc_amine', 'Aldol Boc-amine (aryl bromide)', 'C₂₁H₂₆BrNO₃', 's', { C: 21, H: 26, Br: 1, N: 1, O: 3 }, -442, 380, 850, { hidden: true, notes: 'Stand-in intermediate: the tert-butyl carbamate from trapping the isocyanate with tert-butanol. Still carries the aryl bromide for the copper-mediated amination.' }),
    mk('aldol_amine', 'Aldol primary amine (aryl bromide)', 'C₁₆H₁₈BrNO', 's', { C: 16, H: 18, Br: 1, N: 1, O: 1 }, 47, 370, 800, { hidden: true, classes: ['base', 'organic'], notes: 'Stand-in intermediate: the free amine from hydrolysing the isocyanate (carbamic acid, then loss of CO2).' }),
    mk('aldol_n_aryl', 'N-Boc-N-tosyl aryl amine (Cu coupling product)', 'C₃₃H₄₂N₂O₇S', 's', { C: 33, H: 42, N: 2, O: 7, S: 1 }, -1075, 410, 900, { hidden: true, notes: 'Stand-in intermediate: the aryl bromide coupled to the Boc-protected sulfonamide nitrogen by copper(I) iodide and a base.' }),
    mk('aldol_ts_amine', 'N-Aryl tosylamide (Boc removed)', 'C₂₈H₃₄N₂O₅S', 's', { C: 28, H: 34, N: 2, O: 5, S: 1 }, -675, 400, 900, { hidden: true, notes: 'Stand-in end product of the route: the Boc group is stripped with trifluoroacetic acid, leaving the N-aryl tosylamide.' }),
  ],
  species: [],
  systems: [],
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
    const cat = (...refs: string[]) => refs.map((rf) => ({ ref: rf, nu: 0, order: 1 }));

    // ── 1. N-acylation of the Evans auxiliary ───────────────────────────────
    R('xr_acylation', 'Evans auxiliary N-acylation (route stand-in)', 'Aux–H + ArCH₂COOH → Aux–C(O)CH₂Ar + H₂O', [['s:evans_aux', 1, 1], ['s:bpaa', 1, 1]], [['s:bpaa_acylox', 1], ['aq:H2O', 1]], 2e-4, 330, 60, { catalysts: has('triethylamine') ? cat(ref('triethylamine')) : undefined, kmax: 0.05, explain: 'Step 1 of the stand-in synthesis route: the oxazolidinone nitrogen is acylated by (2-bromophenyl)acetic acid (in practice via an acid chloride or mixed anhydride, with a base) to give the N-acyl oxazolidinone. The chiral auxiliary is now attached to the substrate.' });

    // ── 2. titanium-enolate Evans syn-aldol ─────────────────────────────────
    if (has('ticl4')) {
      const ex = 'Step 2: TiCl₄ and a hindered amine base (DIPEA or triethylamine) turn the N-acyl oxazolidinone into a titanium enolate; it adds to the aldehyde through a chair transition state, giving the syn-aldol with the benzyl group steering the face. It must be run cold (about −78 °C, 195 K): warmer and the enolate loses its selectivity. The aldehyde here is the placeholder "Aldehyde 13".';
      const A: [string, number, number?][] = [['s:bpaa_acylox', 1, 1], ['org:ald13', 1, 1]];
      const P: [string, number][] = [['s:evans_syn_aldol', 1]];
      const base = ['dipea', 'triethylamine'].filter((b) => has(b));
      for (const b of base) R(`xr_aldol_${b}`, `Titanium-enolate Evans aldol (${b === 'dipea' ? 'DIPEA' : 'triethylamine'} base)`, 'Aux–C(O)CH₂Ar + RCHO → Aux–C(O)CH(Ar)CH(OH)R', A, P, 0.02, 195, 30, { catalysts: [...cat('org:ticl4'), ...cat(ref(b))], kmax: 0.5, explain: ex });
      R('xr_aldol_nobase', 'Titanium-enolate aldol (no base: sluggish)', 'Aux–C(O)CH₂Ar + RCHO → Aux–C(O)CH(Ar)CH(OH)R', A, P, 1e-5, 195, 40, { catalysts: cat('org:ticl4'), kmax: 0.01, explain: ex + ' Without the amine base the enolate hardly forms.' });
    }

    // ── 3. LiOH / H2O2 auxiliary cleavage ───────────────────────────────────
    if (has('lioh')) {
      const ex = 'Step 3: lithium hydroperoxide (LiOH with H₂O₂) attacks the exocyclic carbonyl of the N-acyl oxazolidinone rather than the ring carbonyl, releasing the free carboxylic acid and the intact auxiliary, which can be recovered and reused. Run cold in THF/water.';
      const eq = 'Aux–C(O)R + H₂O → HOOC–R + Aux–H';
      const A: [string, number, number?][] = [['s:evans_syn_aldol', 1, 1], ['aq:H2O', 1]];
      const P: [string, number][] = [['s:aldol_acid', 1], ['s:evans_aux', 1]];
      if (has('h2o2')) R('xr_cleave_lioh_h2o2', 'Auxiliary cleavage, LiOH/H₂O₂', eq, A, P, 2e-3, 273.15, 45, { catalysts: [...cat('aq:OH-'), ...cat('mol:h2o2')], minPH: 11, kmax: 0.2, explain: ex });
      R('xr_cleave_lioh', 'Auxiliary cleavage, LiOH alone (slow, attacks the ring)', eq, A, P, 2e-5, 273.15, 55, { catalysts: cat('aq:OH-'), minPH: 11, kmax: 0.02, explain: ex + ' Hydroxide alone is slower and also opens the oxazolidinone ring, so the peroxide variant is preferred.' });
    }

    // ── 4. Curtius rearrangement ────────────────────────────────────────────
    const curtiusNote = ' Step 4: a carboxylic acid is converted to the acyl azide (here with diphenylphosphoryl azide and a base), which on heating in toluene loses N₂ as the alkyl group migrates to nitrogen, giving an isocyanate; tert-butanol traps it as the Boc carbamate, water gives the amine.';
    const bases = ['triethylamine', 'dipea'].filter((b) => has(b));
    R('xr_acylazide', 'Acid to acyl azide with DPPA', 'RCOOH + (PhO)₂P(O)N₃ → RCON₃ + (PhO)₂P(O)OH', [['s:aldol_acid', 1, 1], [ref('dppa'), 1, 1]], [['org:aldol_acyl_azide', 1], ['s:dpp_acid', 1]], bases.length ? 1e-3 : 1e-5, 298.15, 50, { catalysts: bases.length ? cat(ref(bases[0])) : undefined, kmax: 0.1, explain: curtiusNote });
    if (has('N2')) {
      R('xr_curtius', 'Curtius rearrangement (heat in toluene)', 'RCON₃ → RN=C=O + N₂', [['org:aldol_acyl_azide', 1, 1]], [['org:aldol_isocyanate', 1], ['g:N2', 1]], 5e-3, 353, 100, { kind: 'decomposition', kmax: 1, explain: 'The acyl azide loses nitrogen gas on heating (about 80 °C in toluene) as the R group shifts from carbon to nitrogen with retention of configuration, forming the isocyanate. The nitrogen evolution is the visible sign it is going; it is slow when cold.' + curtiusNote });
    }
    if (has('tbutanol')) R('xr_isocyanate_tbuoh', 'Isocyanate trapped by tert-butanol (Boc amine)', 'RN=C=O + (CH₃)₃COH → RNHCO₂C(CH₃)₃', [['org:aldol_isocyanate', 1, 1], [ref('tbutanol'), 1, 1]], [['s:aldol_boc_amine', 1]], 5e-3, 353, 60, { kmax: 0.5, explain: 'The isocyanate is attacked by tert-butanol to give the Boc carbamate directly, so the amine comes out already protected.' + curtiusNote });
    if (has('CO2')) R('xr_isocyanate_water', 'Isocyanate hydrolysed to the amine', 'RN=C=O + H₂O → RNH₂ + CO₂', [['org:aldol_isocyanate', 1, 1], ['aq:H2O', 1]], [['s:aldol_amine', 1], ['g:CO2', 1]], 1e-3, 333, 60, { kmax: 0.2, explain: 'Water adds to the isocyanate to give a carbamic acid, which loses CO₂ to leave the free amine.' + curtiusNote });

    // ── 5. copper-mediated N-arylation ──────────────────────────────────────
    if (has('cui')) {
      R('xr_cu_arylation', 'CuI-mediated N-arylation of Boc-tosylamide', 'ArBr + TsNHBoc + OH⁻ → ArN(Boc)Ts + Br⁻ + H₂O', [['s:aldol_boc_amine', 1, 1], ['s:boc_tsnh', 1, 1], ['aq:OH-', 1, 1]], [['s:aldol_n_aryl', 1], ['aq:Br-', 1], ['aq:H2O', 1]], 3e-4, 373, 70, { catalysts: cat('s:cui'), minPH: 9, kmax: 0.05, explain: 'Step 5: a copper(I) iodide-catalysed Goldberg/Ullmann-type coupling. Base deprotonates the sulfonamide N–H; the copper amide displaces the aryl bromide on heating (about 100 °C), forming the new aryl C–N bond and a bromide salt.' });
    }

    // ── 6. Boc removal with TFA ─────────────────────────────────────────────
    if (has('tfa') && has('tbutanol', 'CO2')) {
      R('xr_boc_tfa', 'Boc removal with trifluoroacetic acid', 'RN(Boc)Ts + H₂O → RNHTs + CO₂ + (CH₃)₃COH', [['s:aldol_n_aryl', 1, 1], ['aq:H2O', 1]], [['s:aldol_ts_amine', 1], ['g:CO2', 1], [ref('tbutanol'), 1]], 0.01, 298.15, 50, { catalysts: cat('aq:CF3COOH'), kmax: 0.5, explain: 'Step 6: strong acid protonates the Boc carbonyl; the tert-butyl cation leaves (as tert-butanol with water, or isobutene) and the carbamic acid loses CO₂, unmasking the N–H. Done in DCM with TFA at room temperature, with gas evolution.' });
    }
    return out;
  },
};
