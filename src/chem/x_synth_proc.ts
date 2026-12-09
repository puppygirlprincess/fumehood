import type { ClassicSpec } from './classics';
import type { Substance } from './types';
import type { ChemModule } from './x_types';

// A standard Evans-auxiliary laboratory procedure (adapted from a published sequence), runnable from stock reagents:
//   Step 1  mixed-anhydride N-acylation: (2-bromophenyl)acetic acid + pivaloyl chloride + Et3N in THF gives the mixed anhydride;
//           the Evans auxiliary + n-BuLi gives its lithium salt (and butane); the two combine to the N-acyl oxazolidinone
//           (lithium pivalate leaves); aqueous NH4Cl quench.
//   Step 2  Evans alkylation: LDA or NaHMDS at 195 K makes the enolate, allyl iodide (or the slower bromide) alkylates it.
// Plus the reagents' destruction by water and alcohols (BuLi, LDA, NaHMDS, pivaloyl chloride).

const AW: Record<string, number> = { C: 12.011, H: 1.008, N: 14.007, O: 15.999, Cl: 35.45, Br: 79.904, I: 126.904, Li: 6.94, Na: 22.99, Si: 28.086 };
const mmOf = (a: Record<string, number>) => +Object.entries(a).reduce((s, [e, n]) => s + AW[e] * n, 0).toFixed(2);

const mk = (id: string, name: string, formula: string, state: 's' | 'l', atoms: Record<string, number>, dHf: number, mp: number, bp: number, o: Partial<Substance> = {}): Substance => {
  const mm = mmOf(atoms);
  return {
    id, name, formula, state, mm, density: state === 's' ? 1.2 : 0.95, cp: Math.round(mm * 1.3), dHf, dHfGas: state === 'l' ? dHf + 60 : undefined, mp, bp, atoms,
    miscible: false, color: state === 's' ? '#f4f2ea' : '#f1f6f8', form: state === 's' ? 'powder' : undefined, classes: ['organic'], hazards: [], tier: 'B', category: 'Synthesis route', ...o,
  } as Substance;
};

export const SYNTH_PROC_IDS = [
  'pivcl', 'buli', 'allyl_iodide', 'allyl_bromide', 'nahmds', 'lda', 'diisopropylamine', 'tbme',
  'piv_mixed_anhydride', 'li_oxazolidinone', 'li_pivalate', 'pivalic_acid', 'bpaa_li_enolate', 'bpaa_na_enolate', 'bpaa_allyl_imide',
  'et3n_hcl', 'hmds', 'li_methoxide', 'li_ethoxide', 'methyl_pivalate',
];

export const X_SYNTH_PROC: ChemModule = {
  substances: [
    // ── stock reagents ──
    mk('pivcl', 'Pivaloyl chloride (trimethylacetyl chloride)', '(CH₃)₃CCOCl', 'l', { C: 5, H: 9, Cl: 1, O: 1 }, -320, 216, 378, { density: 0.98, hazards: ['flammable', 'corrosive', 'toxic', 'water-reactive'], classes: ['organic', 'solvent'], flammable: { lfl: 0.02, ufl: 0.1, ait: 640 }, notes: 'A pungent, tearing liquid. The bulky tert-butyl group shields its carbonyl, so with a carboxylic acid and a base it forms a mixed anhydride in which the pivaloyl side is too hindered to be attacked: the nucleophile goes to the other carbonyl. Water and alcohols destroy it (HCl is released). Heat of formation estimated.' }),
    mk('buli', 'n-Butyllithium (1.6 M in hexanes)', 'n-C₄H₉Li', 'l', { C: 4, H: 9, Li: 1 }, -110, 180, 340, { density: 0.68, hazards: ['flammable', 'water-reactive', 'corrosive'], classes: ['base', 'organic'], color: '#f3efd6', flammable: { lfl: 0.012, ufl: 0.07, ait: 0 }, notes: 'PYROPHORIC: the commercial 1.6 M solution in hexanes catches fire in air and reacts explosively with water or alcohols, giving butane. Modelled as the butyllithium itself (the hexane carrier is a separate solvent: add hexane to dilute it to a realistic strength). A very strong base (the conjugate acid, butane, has pKa about 50) used to deprotonate the N–H of the Evans auxiliary at −78 °C. Heat of formation estimated.' }),
    mk('allyl_iodide', 'Allyl iodide (3-iodopropene)', 'CH₂=CHCH₂I', 'l', { C: 3, H: 5, I: 1 }, 30, 211, 374, { density: 1.837, hazards: ['flammable', 'toxic', 'corrosive'], classes: ['organic'], flammable: { lfl: 0.03, ufl: 0.1, ait: 600 }, notes: 'A reactive alkylating agent, much faster than allyl bromide because iodide is the better leaving group. Lachrymatory and toxic; stored over copper to stop it going brown with iodine. Heat of formation estimated.' }),
    mk('allyl_bromide', 'Allyl bromide (3-bromopropene)', 'CH₂=CHCH₂Br', 'l', { C: 3, H: 5, Br: 1 }, 20, 172, 343, { density: 1.398, hazards: ['flammable', 'toxic', 'corrosive'], classes: ['organic'], flammable: { lfl: 0.027, ufl: 0.073, ait: 660 }, notes: 'A volatile, lachrymatory alkylating agent. A little slower than allyl iodide for enolate alkylations. Heat of formation estimated.' }),
    mk('nahmds', 'Sodium bis(trimethylsilyl)amide (NaHMDS)', 'NaN(Si(CH₃)₃)₂', 's', { C: 6, H: 18, N: 1, Na: 1, Si: 2 }, -480, 444, 600, { hazards: ['flammable', 'water-reactive', 'corrosive'], classes: ['base', 'organic'], notes: 'A bulky, non-nucleophilic strong base (the conjugate acid, HMDS, has pKa about 26) used to make sodium enolates cleanly. Water or alcohols give hexamethyldisilazane and sodium hydroxide or alkoxide. Usually used as a 1 M THF solution. Heat of formation estimated.' }),
    mk('lda', 'Lithium diisopropylamide (LDA)', 'LiN(i-Pr)₂', 's', { C: 6, H: 14, Li: 1, N: 1 }, -130, 368, 600, { hazards: ['flammable', 'water-reactive', 'corrosive'], classes: ['base', 'organic'], notes: 'The classic bulky strong base (diisopropylamine has pKa about 36): it takes an alpha proton from a carbonyl compound quickly at −78 °C without adding to the carbonyl, giving the lithium enolate. Made from diisopropylamine and butyllithium; destroyed by water and alcohols. Heat of formation estimated.' }),
    mk('diisopropylamine', 'Diisopropylamine', '(i-Pr)₂NH', 'l', { C: 6, H: 15, N: 1 }, -144, 176, 357, { density: 0.716, hazards: ['flammable', 'corrosive', 'toxic'], flammable: { lfl: 0.008, ufl: 0.07, ait: 590 }, notes: 'A hindered secondary amine, the parent of LDA, and what LDA turns into once it has taken a proton.' }),
    mk('tbme', 'tert-Butyl methyl ether (TBME, MTBE)', '(CH₃)₃COCH₃', 'l', { C: 5, H: 12, O: 1 }, -283.5, 164, 328, { density: 0.74, hazards: ['flammable', 'irritant'], classes: ['solvent', 'organic'], flammable: { lfl: 0.016, ufl: 0.084, ait: 733 }, notes: 'A low-boiling ether solvent that does not form peroxides readily, used to extract products from aqueous quenches. Sparingly soluble in water.' }),
    // ── hidden intermediates ──
    mk('piv_mixed_anhydride', '(2-Bromophenyl)acetic pivalic anhydride', 'ArCH₂C(O)OC(O)C(CH₃)₃', 'l', { C: 13, H: 15, Br: 1, O: 3 }, -560, 250, 600, { hidden: true, density: 1.3, hazards: ['irritant'], notes: 'The mixed anhydride: both carbonyls are activated, but the tert-butyl side is too hindered, so the lithium oxazolidinone attacks the arylacetyl carbonyl and pivalate leaves. Moisture hydrolyses it back to the acid and pivalic acid. Heat of formation estimated.' }),
    mk('li_oxazolidinone', 'Lithium (R)-4-benzyloxazolidin-2-onide', 'C₁₀H₁₀LiNO₂', 's', { C: 10, H: 10, Li: 1, N: 1, O: 2 }, -515, 500, 900, { hidden: true, hazards: ['water-reactive', 'corrosive'], classes: ['base', 'organic'], notes: 'The N-lithiated Evans auxiliary, made at −78 °C with n-BuLi. A hard nucleophile that attacks the mixed anhydride at nitrogen. Water or aqueous NH₄Cl re-protonates it to the free auxiliary. Heat of formation estimated.' }),
    mk('li_pivalate', 'Lithium pivalate', 'LiO₂CC(CH₃)₃', 's', { C: 5, H: 9, Li: 1, O: 2 }, -631, 600, 900, { hidden: true, classes: ['salt', 'organic'], notes: 'The leaving group of the mixed anhydride acylation: a bulky carboxylate salt that is washed out in the aqueous quench. Heat of formation estimated.' }),
    mk('pivalic_acid', 'Pivalic acid (trimethylacetic acid)', '(CH₃)₃CCOOH', 's', { C: 5, H: 10, O: 2 }, -564, 308, 437, { hidden: true, density: 0.905, hazards: ['corrosive', 'harmful'], classes: ['acid', 'organic'], form: 'crystals', notes: 'A waxy solid with a foul smell, melting at 35 °C. Forms when pivaloyl chloride or the mixed anhydride meets water.' }),
    mk('bpaa_li_enolate', 'Lithium Z-enolate of the N-acyl oxazolidinone', 'C₁₈H₁₅BrLiNO₃', 's', { C: 18, H: 15, Br: 1, Li: 1, N: 1, O: 3 }, -590, 400, 900, { hidden: true, hazards: ['water-reactive'], classes: ['base', 'organic'], notes: 'Made by LDA at −78 °C: the lithium chelates both carbonyl oxygens, locking the Z geometry, and the benzyl group shields one face so the electrophile arrives from the other. Not stable above about −40 °C. Heat of formation estimated.' }),
    mk('bpaa_na_enolate', 'Sodium Z-enolate of the N-acyl oxazolidinone', 'C₁₈H₁₅BrNNaO₃', 's', { C: 18, H: 15, Br: 1, N: 1, Na: 1, O: 3 }, -580, 400, 900, { hidden: true, hazards: ['water-reactive'], classes: ['base', 'organic'], notes: 'Made by NaHMDS at −78 °C: the sodium analogue of the lithium enolate, a little more reactive towards the alkyl halide. Heat of formation estimated.' }),
    mk('bpaa_allyl_imide', 'N-[2-(2-Bromophenyl)pent-4-enoyl] oxazolidinone', 'C₂₁H₂₀BrNO₃', 's', { C: 21, H: 20, Br: 1, N: 1, O: 3 }, -450, 360, 900, { hidden: true, notes: 'The allylated imide of the Evans alkylation: a new stereocentre at the alpha carbon, set by the benzyl group of the auxiliary. Heat of formation estimated.' }),
    mk('et3n_hcl', 'Triethylamine hydrochloride', '(C₂H₅)₃N·HCl', 's', { C: 6, H: 16, Cl: 1, N: 1 }, -350, 527, 700, { hidden: true, classes: ['salt', 'organic'], notes: 'The white precipitate that appears when triethylamine mops up the HCl from an acylation. Very soluble in water, so it washes out. Heat of formation estimated.' }),
    mk('hmds', 'Hexamethyldisilazane (HMDS)', '((CH₃)₃Si)₂NH', 'l', { C: 6, H: 19, N: 1, Si: 2 }, -520, 206, 399, { hidden: true, density: 0.77, hazards: ['flammable', 'corrosive'], notes: 'What NaHMDS becomes after it takes a proton.' }),
    mk('li_methoxide', 'Lithium methoxide', 'CH₃OLi', 's', { C: 1, H: 3, Li: 1, O: 1 }, -380, 600, 900, { hidden: true, hazards: ['water-reactive', 'flammable', 'corrosive'], classes: ['base', 'organic'], notes: 'What a lithium base leaves with methanol. Water turns it to methanol and lithium hydroxide.' }),
    mk('li_ethoxide', 'Lithium ethoxide', 'C₂H₅OLi', 's', { C: 2, H: 5, Li: 1, O: 1 }, -395, 600, 900, { hidden: true, hazards: ['water-reactive', 'flammable', 'corrosive'], classes: ['base', 'organic'], notes: 'What a lithium base leaves with ethanol. Water turns it to ethanol and lithium hydroxide.' }),
    mk('methyl_pivalate', 'Methyl pivalate', '(CH₃)₃CCO₂CH₃', 'l', { C: 6, H: 12, O: 2 }, -500, 200, 374, { hidden: true, density: 0.89, hazards: ['flammable'], classes: ['solvent', 'organic'], notes: 'The ester pivaloyl chloride gives with methanol.' }),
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
      out.push({ id: `xp_${id}`, name, equation: eq, reactants: r.map(([rf, nu, order]) => ({ ref: rf, nu, order })), products: p.map(([rf, nu]) => ({ ref: rf, nu })), k, T, Ea, kind: 'organic', ...extra } as ClassicSpec);

    // ── 1. mixed-anhydride formation ────────────────────────────────────────
    if (has('bpaa', 'pivcl', 'triethylamine', 'piv_mixed_anhydride', 'et3n_hcl')) {
      R('anhydride', 'Mixed anhydride from the acid, pivaloyl chloride and triethylamine', 'ArCH₂COOH + (CH₃)₃CCOCl + Et₃N → ArCH₂C(O)OC(O)C(CH₃)₃ + Et₃N·HCl', [['s:bpaa', 1, 1], [ref('pivcl'), 1, 1], [ref('triethylamine'), 1, 1]], [[ref('piv_mixed_anhydride'), 1], ['s:et3n_hcl', 1]], 0.3, 273.15, 30, { kmax: 3, explain: 'Step 1a: triethylamine takes the acid proton, the carboxylate attacks pivaloyl chloride and chloride leaves, giving the mixed anhydride and a white precipitate of triethylamine hydrochloride. Run at 0 °C in THF; the bulky pivaloyl group makes the next nucleophile attack the arylacetyl carbonyl instead.' });
    }

    // ── 2. N-lithiation of the Evans auxiliary ──────────────────────────────
    if (has('evans_aux', 'buli', 'li_oxazolidinone', 'butane')) {
      R('lithiate_aux', 'Evans auxiliary deprotonated by n-butyllithium', 'Aux–H + n-BuLi → Aux–Li + C₄H₁₀', [['s:evans_aux', 1, 1], [ref('buli'), 1, 1]], [['s:li_oxazolidinone', 1], ['g:butane', 1]], 1, 195, 15, { kmax: 10, hotspot: 0.1, explain: 'Step 1b: butyllithium takes the N–H proton of the oxazolidinone at −78 °C (195 K) in THF, giving the lithium salt and butane gas. Add the BuLi dropwise: the reaction is fast and exothermic, and the butane must be vented.' });
    }

    // ── 3. regioselective acylation by the mixed anhydride ──────────────────
    if (has('li_oxazolidinone', 'piv_mixed_anhydride', 'bpaa_acylox', 'li_pivalate')) {
      R('acylation', 'Lithium oxazolidinone acylated by the mixed anhydride', 'Aux–Li + ArCH₂C(O)OC(O)C(CH₃)₃ → Aux–C(O)CH₂Ar + LiO₂CC(CH₃)₃', [['s:li_oxazolidinone', 1, 1], [ref('piv_mixed_anhydride'), 1, 1]], [['s:bpaa_acylox', 1], ['s:li_pivalate', 1]], 0.4, 195, 30, { kmax: 5, explain: 'Step 1c: the nitrogen anion attacks the less hindered arylacetyl carbonyl of the mixed anhydride (the tert-butyl side is shielded), expelling pivalate: the N-acyl oxazolidinone forms regioselectively. Cold, then warm to 0 °C and quench with aqueous NH₄Cl.' });
    }
    // quenches / hydrolysis
    if (has('piv_mixed_anhydride', 'bpaa', 'pivalic_acid')) {
      R('anhydride_water', 'Mixed anhydride hydrolysed', 'ArCH₂C(O)OC(O)C(CH₃)₃ + H₂O → ArCH₂COOH + (CH₃)₃CCOOH', [[ref('piv_mixed_anhydride'), 1, 1], ['aq:H2O', 1]], [['s:bpaa', 1], ['s:pivalic_acid', 1]], 5e-4, 298.15, 55, { kmax: 0.05, explain: 'Any mixed anhydride left over is hydrolysed slowly by the aqueous quench, back to the starting acid and pivalic acid, which are washed out with base.' });
    }
    if (has('li_oxazolidinone', 'evans_aux')) {
      R('quench_aux_li', 'Lithium oxazolidinone quenched by ammonium chloride', 'Aux–Li + NH₄⁺ → Aux–H + Li⁺ + NH₃', [['s:li_oxazolidinone', 1, 1], ['aq:NH4+', 1, 1]], [['s:evans_aux', 1], ['aq:Li+', 1], ['aq:NH3(aq)', 1]], 2, 273.15, 15, { kmax: 20, explain: 'Aqueous NH₄Cl is a mild proton source: it re-protonates unreacted lithium salt to the free auxiliary without hydrolysing the product.' });
    }

    // ── 4. enolate formation ────────────────────────────────────────────────
    if (has('bpaa_acylox', 'lda', 'bpaa_li_enolate', 'diisopropylamine')) {
      R('enolate_lda', 'Lithium enolate with LDA', 'Aux–C(O)CH₂Ar + LiN(i-Pr)₂ → Aux–C(O)CH(Li)Ar (enolate) + (i-Pr)₂NH', [['s:bpaa_acylox', 1, 1], ['s:lda', 1, 1]], [['s:bpaa_li_enolate', 1], [ref('diisopropylamine'), 1]], 0.5, 195, 20, { kmax: 5, explain: 'Step 2a: LDA removes the acidic alpha proton of the N-acyl oxazolidinone at −78 °C. The lithium chelated between the two carbonyls fixes the Z-enolate. It must stay cold: warmed, the enolate decomposes.' });
    }
    if (has('bpaa_acylox', 'nahmds', 'bpaa_na_enolate', 'hmds')) {
      R('enolate_nahmds', 'Sodium enolate with NaHMDS', 'Aux–C(O)CH₂Ar + NaN(SiMe₃)₂ → Aux–C(O)CH(Na)Ar (enolate) + HN(SiMe₃)₂', [['s:bpaa_acylox', 1, 1], ['s:nahmds', 1, 1]], [['s:bpaa_na_enolate', 1], [ref('hmds'), 1]], 0.4, 195, 20, { kmax: 5, explain: 'Step 2a (alternative): NaHMDS gives the sodium Z-enolate at −78 °C; its bulk stops it adding to the carbonyl.' });
    }

    // ── 5. allylation (iodide faster than bromide) ──────────────────────────
    const allyl: [string, string, string, string, number, number, number][] = [
      // halide, enolate side, name, halide salt id suffix, k, Ea, kmax
      ['allyl_iodide', 'li', 'lii', 'I', 0.004, 30, 0.1],
      ['allyl_iodide', 'na', 'nai', 'I', 0.006, 30, 0.15],
      ['allyl_bromide', 'li', 'libr', 'Br', 0.001, 40, 0.02],
      ['allyl_bromide', 'na', 'nabr', 'Br', 0.0015, 40, 0.03],
    ];
    for (const [hal, m, salt, X, k, Ea, kmax] of allyl) {
      if (!has(hal, `bpaa_${m}_enolate`, 'bpaa_allyl_imide', salt)) continue;
      const M = m === 'li' ? 'Li' : 'Na';
      R(`allylate_${m}_${hal === 'allyl_iodide' ? 'i' : 'br'}`, `${M} enolate allylated by ${hal === 'allyl_iodide' ? 'allyl iodide' : 'allyl bromide'}`, `Aux–C(O)CH(${M})Ar + CH₂=CHCH₂${X} → Aux–C(O)CH(CH₂CH=CH₂)Ar + ${M}${X}`, [[`s:bpaa_${m}_enolate`, 1, 1], [ref(hal), 1, 1]], [['s:bpaa_allyl_imide', 1], [`s:${salt}`, 1]], k, 195, Ea, { kmax, explain: `Step 2b: the enolate carbon attacks allyl ${X === 'I' ? 'iodide' : 'bromide'} in an SN2 reaction on the face away from the benzyl group, creating the new stereocentre. ${X === 'I' ? 'Iodide is the better leaving group, so this is the faster, preferred electrophile.' : 'Bromide is a poorer leaving group than iodide, so this is slower and may need warming to about −45 °C.'}` });
    }
    // enolate quench
    for (const m of ['li', 'na'] as const) {
      if (!has(`bpaa_${m}_enolate`, 'bpaa_acylox')) continue;
      R(`quench_${m}_enolate`, `${m === 'li' ? 'Lithium' : 'Sodium'} enolate quenched by ammonium chloride`, `Aux–C(O)CH(${m === 'li' ? 'Li' : 'Na'})Ar + NH₄⁺ → Aux–C(O)CH₂Ar + ${m === 'li' ? 'Li' : 'Na'}⁺ + NH₃`, [[`s:bpaa_${m}_enolate`, 1, 1], ['aq:NH4+', 1, 1]], [['s:bpaa_acylox', 1], [m === 'li' ? 'aq:Li+' : 'aq:Na+', 1], ['aq:NH3(aq)', 1]], 2, 273.15, 15, { kmax: 20, explain: 'Saturated NH₄Cl protonates any enolate that did not react, returning the starting imide, and stops the reaction before warming can racemise the product.' });
    }

    // ── 6. water and alcohol destroy the organometallic reagents and the acid chloride ──
    if (has('buli', 'butane')) {
      R('buli_water', 'n-Butyllithium and water', 'n-C₄H₉Li + H₂O → Li⁺ + OH⁻ + C₄H₁₀', [[ref('buli'), 1, 1], ['aq:H2O', 1]], [['aq:Li+', 1], ['aq:OH-', 1], ['g:butane', 1]], 5, 298.15, 10, { kmax: 50, kind: 'water-metal', hotspot: 0.6, flame: '#ffb22e', explain: 'Butyllithium is a far stronger base than hydroxide: water is protonated instantly, giving butane and lithium hydroxide with so much heat that the flammable butane ignites. Destroy leftovers by slow addition of isopropanol in an inert solvent, never directly with water.' });
      for (const [alc, id, F, nm] of [['methanol', 'li_methoxide', 'CH₃OH', 'methanol'], ['ethanol', 'li_ethoxide', 'C₂H₅OH', 'ethanol']] as const) {
        if (!has(alc, id)) continue;
        R(`buli_${alc}`, `n-Butyllithium and ${nm}`, `n-C₄H₉Li + ${F} → lithium ${nm === 'methanol' ? 'methoxide' : 'ethoxide'} + C₄H₁₀`, [[ref('buli'), 1, 1], [ref(alc), 1, 1]], [[`s:${id}`, 1], ['g:butane', 1]], 3, 298.15, 10, { kmax: 30, kind: 'water-metal', hotspot: 0.4, explain: `The alcohol O–H protonates butyllithium at once, giving butane and the lithium alkoxide: the alcohol is the standard way to quench it, added slowly and cold.` });
      }
    }
    if (has('lda', 'diisopropylamine')) {
      R('lda_water', 'LDA and water', 'LiN(i-Pr)₂ + H₂O → (i-Pr)₂NH + Li⁺ + OH⁻', [['s:lda', 1, 1], ['aq:H2O', 1]], [[ref('diisopropylamine'), 1], ['aq:Li+', 1], ['aq:OH-', 1]], 2, 298.15, 12, { kmax: 20, kind: 'water-metal', hotspot: 0.2, explain: 'Water protonates the amide at once, giving diisopropylamine and lithium hydroxide with a burst of heat: LDA must be made and used dry.' });
      for (const [alc, id, F, sym] of [['methanol', 'li_methoxide', 'CH₃OH', 'CH₃OLi'], ['ethanol', 'li_ethoxide', 'C₂H₅OH', 'C₂H₅OLi']] as const) {
        if (!has(alc, id)) continue;
        R(`lda_${alc}`, `LDA and ${alc}`, `LiN(i-Pr)₂ + ${F} → ${sym} + (i-Pr)₂NH`, [['s:lda', 1, 1], [ref(alc), 1, 1]], [[`s:${id}`, 1], [ref('diisopropylamine'), 1]], 1, 298.15, 12, { kmax: 15, kind: 'water-metal', hotspot: 0.1, explain: 'An alcohol destroys LDA, giving the lithium alkoxide and diisopropylamine.' });
      }
    }
    if (has('nahmds', 'hmds')) {
      R('nahmds_water', 'NaHMDS and water', 'NaN(SiMe₃)₂ + H₂O → HN(SiMe₃)₂ + Na⁺ + OH⁻', [['s:nahmds', 1, 1], ['aq:H2O', 1]], [[ref('hmds'), 1], ['aq:Na+', 1], ['aq:OH-', 1]], 1, 298.15, 12, { kmax: 15, kind: 'water-metal', hotspot: 0.15, explain: 'Water protonates the silylamide, giving hexamethyldisilazane and sodium hydroxide.' });
      if (has('methanol', 'na_methoxide')) R('nahmds_methanol', 'NaHMDS and methanol', 'NaN(SiMe₃)₂ + CH₃OH → NaOCH₃ + HN(SiMe₃)₂', [['s:nahmds', 1, 1], [ref('methanol'), 1, 1]], [['s:na_methoxide', 1], [ref('hmds'), 1]], 1, 298.15, 12, { kmax: 15, kind: 'water-metal', hotspot: 0.1, explain: 'Methanol destroys NaHMDS, giving sodium methoxide and hexamethyldisilazane.' });
      if (has('ethanol', 'na_ethoxide')) R('nahmds_ethanol', 'NaHMDS and ethanol', 'NaN(SiMe₃)₂ + C₂H₅OH → NaOC₂H₅ + HN(SiMe₃)₂', [['s:nahmds', 1, 1], [ref('ethanol'), 1, 1]], [['s:na_ethoxide', 1], [ref('hmds'), 1]], 1, 298.15, 12, { kmax: 15, kind: 'water-metal', hotspot: 0.1, explain: 'Ethanol destroys NaHMDS, giving sodium ethoxide and hexamethyldisilazane.' });
    }
    if (has('pivcl', 'pivalic_acid')) {
      R('pivcl_water', 'Pivaloyl chloride and water', '(CH₃)₃CCOCl + H₂O → (CH₃)₃CCOOH + H⁺ + Cl⁻', [[ref('pivcl'), 1, 1], ['aq:H2O', 1]], [['s:pivalic_acid', 1], ['aq:H+', 1], ['aq:Cl-', 1]], 0.05, 298.15, 40, { kmax: 2, explain: 'Water hydrolyses the acid chloride to pivalic acid and hydrochloric acid (fuming in moist air). Hindered, so slower than acetyl chloride, but it must still be stored dry.' });
    }
    if (has('pivcl', 'methanol', 'methyl_pivalate', 'hcl')) {
      R('pivcl_methanol', 'Pivaloyl chloride and methanol', '(CH₃)₃CCOCl + CH₃OH → (CH₃)₃CCO₂CH₃ + HCl', [[ref('pivcl'), 1, 1], [ref('methanol'), 1, 1]], [[ref('methyl_pivalate'), 1], ['g:hcl', 1]], 0.05, 298.15, 40, { kmax: 2, explain: 'Methanol converts the acid chloride to methyl pivalate and HCl: the standard way to quench leftover pivaloyl chloride.' });
    }
    return out;
  },
};
