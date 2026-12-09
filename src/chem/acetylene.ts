import type { ClassicSpec } from './classics';
import type { Substance } from './types';

// Acetylene (ethyne) chemistry: addition across the triple bond, hydration, oxidation, the acidic C–H, trimerisation and
// polymerisation, decomposition, and the ways it is made. Deliberately left out: the heavy-metal acetylides (copper, silver),
// which are shock-sensitive explosives.

const liquid = (id: string, name: string, formula: string, mm: number, density: number, cp: number, dHf: number, dHfGas: number, mp: number, bp: number, hazards: Substance['hazards'], notes: string, atoms: Record<string, number>): Substance => ({
  id, name, formula, state: 'l', mm, density, cp, dHf, dHfGas, mp, bp, miscible: false, color: '#e8eadf', classes: ['solvent'], hazards, tier: 'B', notes, atoms,
});

export const ACETYLENE_SUBSTANCES: Substance[] = [
  { id: 'vinyl_chloride', name: 'Vinyl chloride', formula: 'C₂H₃Cl', state: 'g', mm: 62.5, cp: 53.7, dHf: 35.6, dHfGas: 35.6, atoms: { C: 2, H: 3, Cl: 1 }, classes: ['gas'], hazards: ['flammable', 'toxic', 'health'], tier: 'B', bp: 259.2, mp: 119.4, notes: 'The monomer of PVC, made from acetylene and hydrogen chloride over mercury(II) chloride. A known human carcinogen.' },
  liquid('dichloroethene', '1,2-Dichloroethene', 'C₂H₂Cl₂', 96.94, 1.28, 115, -23.0, 2.0, 223, 333, ['flammable', 'harmful'], 'Acetylene with one equivalent of chlorine.', { C: 2, H: 2, Cl: 2 }),
  liquid('dibromoethene', '1,2-Dibromoethene', 'C₂H₂Br₂', 185.84, 2.23, 130, 35.0, 79.0, 267, 383, ['harmful', 'irritant'], 'Acetylene with one equivalent of bromine. Heat of formation estimated.', { C: 2, H: 2, Br: 2 }),
  liquid('tetrabromoethane', '1,1,2,2-Tetrabromoethane', 'C₂H₂Br₄', 345.65, 2.97, 165, -60.0, 10.0, 273, 516, ['toxic', 'irritant'], 'Dense oily liquid made by adding two bromines across the triple bond. Heat of formation estimated.', { C: 2, H: 2, Br: 4 }),
  { id: 'cuprene', name: 'Cuprene', formula: '(C₂H₂)ₙ', state: 's', mm: 26.04, density: 1.0, cp: 40, dHf: -50, color: '#6b4a2e', form: 'powder', classes: ['product'], hazards: [], tier: 'B', notes: 'Brown, cross-linked acetylene polymer that forms when acetylene is heated over copper.' },
  { id: 'na_acetylide', name: 'Sodium acetylide', formula: 'NaC₂H', state: 's', mm: 48.0, density: 1.3, cp: 60, dHf: 80.0, color: '#e8e4da', form: 'powder', classes: ['salt'], hazards: ['flammable', 'water-reactive', 'corrosive'], tier: 'B', notes: 'Made by passing acetylene over hot sodium. Gives acetylene back with water. Heat of formation estimated.' },
];

export function acetyleneRules(subs: Map<string, Substance>): ClassicSpec[] {
  const out: ClassicSpec[] = [];
  const has = (...ids: string[]) => ids.every((i) => subs.has(i));
  const R = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, T: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
    out.push({ id, name, equation: eq, reactants: r.map(([ref, nu, order]) => ({ ref, nu, order })), products: p.map(([ref, nu]) => ({ ref, nu })), k, T, Ea, kind: 'redox', ...extra } as ClassicSpec);
  if (!has('C2H2')) return out;

  // ── addition across the triple bond ───────────────────────────────────────
  if (has('ethane', 'Ni')) R('acet_hydrog_full', 'Acetylene fully hydrogenated', 'C₂H₂ + 2 H₂ → C₂H₆', [['g:C2H2', 1, 1], ['g:H2', 2, 1]], [['g:ethane', 1]], 0.02, 400, 60, { catalysts: [{ ref: 's:Ni', nu: 0, order: 1 }], kmax: 0.5, explain: 'Over nickel acetylene takes up two molecules of hydrogen and becomes ethane. Poisoned palladium (Lindlar) stops at ethene.' });
  if (has('dibromoethene')) R('acet_br2', 'Acetylene and bromine', 'C₂H₂ + Br₂ → BrCH=CHBr', [['g:C2H2', 1, 1], ['org:bromine', 1, 1]], [['org:dibromoethene', 1]], 0.2, 298.15, 30, { kmax: 3, explain: 'Bromine adds across the triple bond: its colour fades. A second bromine gives tetrabromoethane.' });
  if (has('dibromoethene', 'tetrabromoethane')) R('acet_br2_2', 'Dibromoethene and bromine', 'BrCH=CHBr + Br₂ → Br₂CHCHBr₂', [['org:dibromoethene', 1, 1], ['org:bromine', 1, 1]], [['org:tetrabromoethane', 1]], 0.05, 298.15, 35, { kmax: 2 });
  if (has('dichloroethene', 'Cl2')) R('acet_cl2', 'Acetylene and chlorine', 'C₂H₂ + Cl₂ → ClCH=CHCl', [['g:C2H2', 1, 1], ['g:Cl2', 1, 1]], [['org:dichloroethene', 1]], 0.05, 298.15, 40, { kmax: 2, explain: 'Chlorine adds across the triple bond. Mixed in the gas phase and lit, it goes much further (see the next rule).' });
  if (has('Cl2', 'hcl', 'C')) R('acet_cl2_burst', 'Acetylene burning in chlorine', 'C₂H₂ + Cl₂ → 2 C + 2 HCl', [['g:C2H2', 1, 1], ['g:Cl2', 1, 1]], [['s:C', 2], ['g:hcl', 2]], 0.5, 500, 70, { kmax: 5, kind: 'combustion', ignitable: true, flame: '#ffe9b0', hotspot: 0.5, explain: 'Acetylene and chlorine react violently when warmed or lit, leaving soot and hydrogen chloride. This is why acetylene cylinders are kept apart from chlorine.' });
  if (has('vinyl_chloride', 'hcl', 'hgcl2')) R('acet_hcl', 'Acetylene and hydrogen chloride', 'C₂H₂ + HCl → CH₂=CHCl', [['g:C2H2', 1, 1], ['g:hcl', 1, 1]], [['g:vinyl_chloride', 1]], 0.01, 420, 70, { catalysts: [{ ref: 's:hgcl2', nu: 0, order: 1 }], kmax: 0.3, explain: 'The old route to vinyl chloride, the monomer of PVC: hydrogen chloride adds to acetylene over mercury(II) chloride.' });
  if (has('acetaldehyde', 'hgcl2')) R('acet_hydration', 'Acetylene hydrated to acetaldehyde', 'C₂H₂ + H₂O → CH₃CHO', [['g:C2H2', 1, 1], ['aq:H2O', 1]], [['g:acetaldehyde', 1]], 5e-4, 360, 70, { catalysts: [{ ref: 's:hgcl2', nu: 0, order: 1 }, { ref: 'aq:H+', nu: 0, order: 1 }], kmax: 0.1, explain: 'With mercury(II) salts in dilute acid water adds to the triple bond to make the enol, which turns into acetaldehyde at once.' });
  // ── oxidation ─────────────────────────────────────────────────────────────
  if (has('C2H2')) R('acet_permanganate', 'Acetylene and permanganate', '3 C₂H₂ + 8 MnO₄⁻ → 3 C₂O₄²⁻ + 8 MnO₂ + 2 OH⁻ + 2 H₂O', [['g:C2H2', 3, 1], ['aq:MnO4-', 8, 1]], [['aq:C2O4^2-', 3], ['s:mno2', 8], ['aq:OH-', 2], ['aq:H2O', 2]], 5e-3, 298.15, 45, { explain: 'Permanganate cleaves the triple bond to oxalate; the purple fades and brown manganese dioxide settles out.' });
  // ── C–H acidity ───────────────────────────────────────────────────────────
  if (has('Na', 'na_acetylide')) {
    R('acet_sodium', 'Acetylene over hot sodium', 'C₂H₂ + Na → NaC₂H + ½ H₂', [['g:C2H2', 1, 1], ['s:Na', 1]], [['s:na_acetylide', 1], ['g:H2', 0.5]], 0.02, 450, 60, { dry: true, kmax: 0.3, explain: 'Acetylene is a very weak acid (pKa ≈ 25), but sodium takes the hydrogen anyway when it is warm.' });
    R('acet_acetylide_water', 'Sodium acetylide and water', 'NaC₂H + H₂O → Na⁺ + OH⁻ + C₂H₂', [['s:na_acetylide', 1], ['aq:H2O', 1]], [['aq:Na+', 1], ['aq:OH-', 1], ['g:C2H2', 1]], 0.5, 298.15, 25, { kmax: 5, kind: 'water-metal', hotspot: 0.3, explain: 'The acetylide ion is a stronger base than hydroxide, so water gives acetylene straight back.' });
  }
  // ── trimerisation, polymerisation and decomposition ──────────────────────
  if (has('benzene', 'Ni')) R('acet_trimer', 'Acetylene trimerising to benzene', '3 C₂H₂ → C₆H₆', [['g:C2H2', 3, 1]], [['org:benzene', 1]], 1e-4, 700, 110, { catalysts: [{ ref: 's:Ni', nu: 0, order: 1 }], kmax: 0.1, explain: 'Passed through a hot tube (or over a nickel catalyst) three acetylenes join into a benzene ring. Very exothermic.' });
  if (has('cuprene', 'Cu')) R('acet_cuprene', 'Acetylene polymerising over copper', 'n C₂H₂ → cuprene', [['g:C2H2', 1, 1]], [['s:cuprene', 1]], 1e-4, 520, 90, { catalysts: [{ ref: 's:Cu', nu: 0, order: 1 }], kmax: 0.02, explain: 'Hot copper turns acetylene into a brown, brittle cross-linked polymer called cuprene.' });
  // ── making acetylene ──────────────────────────────────────────────────────
  if (has('cac2', 'cao', 'C', 'CO')) R('acet_carbide_furnace', 'Calcium carbide from lime and coke', 'CaO + 3 C → CaC₂ + CO', [['s:cao', 1], ['s:C', 3]], [['s:cac2', 1], ['g:CO', 1]], 0.02, 2300, 300, { dry: true, kmax: 0.1, explain: 'The industrial route to calcium carbide: lime and coke in an electric arc furnace at about 2000 °C.' });
  if (has('CH4', 'H2')) R('acet_methane_pyrolysis', 'Methane pyrolysis', '2 CH₄ → C₂H₂ + 3 H₂', [['g:CH4', 2, 1]], [['g:C2H2', 1], ['g:H2', 3]], 1e-3, 1800, 330, { kind: 'decomposition', dry: true, explain: 'Heated above about 1500 °C and quenched at once, methane gives acetylene. The reaction takes in a great deal of heat.' });
  if (has('C', 'H2')) R('acet_arc', 'Carbon arc in hydrogen', '2 C + H₂ → C₂H₂', [['s:C', 2], ['g:H2', 1, 1]], [['g:C2H2', 1]], 1e-3, 3000, 350, { dry: true, kmax: 0.05, explain: 'Berthelot made acetylene in 1860 by striking an arc between carbon electrodes in hydrogen.' });
  return out;
}
