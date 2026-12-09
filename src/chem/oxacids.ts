import type { ClassicSpec } from './classics';
import { OXIDES, OXIDE_ID } from './elementchem';
import type { Substance } from './types';

// Metals and metalloids that ordinary acids leave alone but oxidising acids attack: concentrated nitric acid (and, for
// carbon and sulfur, hot sulfuric acid). The metal ends up as its oxide, which for the metalloids dissolves again.
// Also uranium (uranyl nitrate and the slow reaction with hot water), iodine to iodate, and beryllium in alkali.

/** element → [k at 25 °C, Ea in kJ/mol, note] for dissolving in concentrated nitric acid as the oxide */
const NITRIC: Record<string, [number, number, string?]> = {
  B: [2e-5, 70, 'Boron is attacked only by hot, concentrated nitric acid; the oxide that forms dissolves to boric acid.'],
  Ge: [1e-4, 60, 'Germanium is oxidised by concentrated nitric acid to the dioxide.'],
  Sb: [3e-4, 55, 'Concentrated nitric acid turns antimony into its white oxide.'],
  As: [3e-3, 50, 'Arsenic is oxidised by nitric acid to the oxide, which dissolves as arsenic acid.'],
  Se: [3e-4, 55, 'Selenium dissolves in nitric acid as selenious acid.'],
  Te: [3e-4, 55, 'Tellurium dissolves in nitric acid as the dioxide.'],
  Re: [3e-3, 50, 'Rhenium dissolves readily in nitric acid, forming the heptoxide (perrhenic acid).'],
  Tc: [1e-3, 50, 'Technetium dissolves in nitric acid to pertechnetic acid.'],
  Mo: [2e-5, 65, 'Molybdenum is passivated by cold nitric acid but the hot concentrated acid forms the trioxide.'],
  Po: [1e-2, 45, 'Polonium dissolves readily in nitric acid.'],
  Pu: [1e-3, 50, 'Plutonium dissolves in nitric acid (it is passivated by the concentrated acid).'],
  Np: [1e-3, 50, 'Neptunium dissolves in nitric acid.'],
};

const T = (ref: string, nu: number, order?: number) => ({ ref, nu, order });

export function oxAcidRules(subs: Map<string, Substance>): ClassicSpec[] {
  const out: ClassicSpec[] = [];
  const has = (...ids: string[]) => ids.every((i) => subs.has(i));
  const nm = (id: string) => subs.get(id)!.name.split(' ')[0];

  // ── metals and metalloids as their oxides: m X + 2n NO₃⁻ + 2n H⁺ → XmOn + 2n NO₂ + n H₂O ──
  for (const [el, [k, Ea, why]] of Object.entries(NITRIC)) {
    const oid = OXIDE_ID[el];
    const row = OXIDES.find((o) => o.el === el && oid && o.nM !== undefined);
    if (!row || !oid || !has(el, oid, 'NO2')) continue;
    const m = row.nM;
    const n = row.nO;
    const f = subs.get(oid)!.formula;
    out.push({
      id: `ox_hno3_${el}`, name: `${nm(el)} in nitric acid`,
      equation: `${m > 1 ? m : ''}${el} + ${2 * n}NO₃⁻ + ${2 * n}H⁺ → ${f} + ${2 * n}NO₂ + ${n}H₂O`,
      reactants: [T(`s:${el}`, m), T('aq:NO3-', 2 * n, 1), T('aq:H+', 2 * n, 1)], products: [T(`s:${oid}`, 1), T('g:NO2', 2 * n), T('aq:H2O', n)],
      k, T: 298.15, Ea, kind: 'acid-metal', maxPH: 0.5, explain: why,
    } as ClassicSpec);
  }

  // ── nonmetals ──
  const nonmetal = (id: string, el: string, why: string, r: [string, number, number?][], p: [string, number][], k: number, Ea: number, eq: string) => {
    if (!has(el)) return;
    out.push({ id, name: `${nm(el)} in nitric acid`, equation: eq, reactants: r.map(([a, b, c]) => T(a, b, c)), products: p.map(([a, b]) => T(a, b)), k, T: 298.15, Ea, kind: 'redox', maxPH: 0.5, explain: why } as ClassicSpec);
  };
  nonmetal('ox_hno3_S', 'S', 'Hot concentrated nitric acid oxidises sulfur all the way to sulfate.', [['s:S', 1], ['aq:H+', 4, 1], ['aq:NO3-', 6, 1]], [['aq:SO4^2-', 1], ['g:NO2', 6], ['aq:H2O', 2]], 2e-5, 70, 'S + 6NO₃⁻ + 4H⁺ → SO₄²⁻ + 6NO₂ + 2H₂O');
  nonmetal('ox_hno3_Pred', 'P_red', 'Nitric acid oxidises phosphorus to phosphoric acid.', [['s:P_red', 1], ['aq:H+', 5, 1], ['aq:NO3-', 5, 1]], [['aq:H3PO4', 1], ['g:NO2', 5], ['aq:H2O', 1]], 1e-3, 55, 'P + 5NO₃⁻ + 5H⁺ → H₃PO₄ + 5NO₂ + H₂O');
  nonmetal('ox_hno3_Pwhite', 'P_white', 'White phosphorus is oxidised by nitric acid far faster than the red form.', [['s:P_white', 1], ['aq:H+', 5, 1], ['aq:NO3-', 5, 1]], [['aq:H3PO4', 1], ['g:NO2', 5], ['aq:H2O', 1]], 0.05, 40, 'P + 5NO₃⁻ + 5H⁺ → H₃PO₄ + 5NO₂ + H₂O');
  nonmetal('ox_hno3_C', 'C', 'Hot concentrated nitric acid slowly burns carbon to carbon dioxide.', [['s:C', 1], ['aq:H+', 4, 1], ['aq:NO3-', 4, 1]], [['g:CO2', 1], ['g:NO2', 4], ['aq:H2O', 2]], 1e-6, 90, 'C + 4NO₃⁻ + 4H⁺ → CO₂ + 4NO₂ + 2H₂O');
  nonmetal('ox_hno3_I2', 'I2', 'Concentrated nitric acid oxidises iodine to iodate.', [['s:I2', 1], ['aq:H+', 8, 1], ['aq:NO3-', 10, 1]], [['aq:IO3-', 2], ['g:NO2', 10], ['aq:H2O', 4]], 1e-5, 70, 'I₂ + 10NO₃⁻ + 8H⁺ → 2IO₃⁻ + 10NO₂ + 4H₂O');
  if (has('C', 'h2so4', 'SO2', 'CO2')) {
    out.push({ id: 'ox_h2so4_C', name: 'Carbon in hot sulfuric acid', equation: 'C + 2H₂SO₄ → CO₂ + 2SO₂ + 2H₂O', reactants: [T('s:C', 1), T('mol:h2so4', 2, 1)], products: [T('g:CO2', 1), T('g:SO2', 2), T('aq:H2O', 2)], k: 1e-5, T: 298.15, Ea: 100, kind: 'redox', explain: 'Hot concentrated sulfuric acid is an oxidising agent: it burns carbon to carbon dioxide and is itself reduced to sulfur dioxide.' } as ClassicSpec);
    out.push({ id: 'ox_h2so4_S', name: 'Sulfur in hot sulfuric acid', equation: 'S + 2H₂SO₄ → 3SO₂ + 2H₂O', reactants: [T('s:S', 1), T('mol:h2so4', 2, 1)], products: [T('g:SO2', 3), T('aq:H2O', 2)], k: 1e-5, T: 298.15, Ea: 100, kind: 'redox', explain: 'Hot concentrated sulfuric acid oxidises sulfur to sulfur dioxide.' } as ClassicSpec);
  }

  // ── uranium: uranyl nitrate, and the slow reaction with hot water ──
  if (has('U', 'NO2')) {
    out.push({ id: 'ox_hno3_U', name: 'Uranium in nitric acid', equation: 'U + 6NO₃⁻ + 8H⁺ → UO₂²⁺ + 6NO₂ + 4H₂O', reactants: [T('s:U', 1), T('aq:NO3-', 6, 1), T('aq:H+', 8, 1)], products: [T('aq:UO2 2+', 1), T('g:NO2', 6), T('aq:H2O', 4)], k: 5e-3, T: 298.15, Ea: 45, kind: 'acid-metal', maxPH: 0.5, explain: 'Uranium dissolves in nitric acid as the yellow-green uranyl ion; uranyl nitrate is the form it is handled in.' } as ClassicSpec);
    if (has('u3o8')) out.push({ id: 'ox_water_U', name: 'Uranium and hot water', equation: '3U + 8H₂O → U₃O₈ + 8H₂', reactants: [T('s:U', 3), T('aq:H2O', 8)], products: [T('s:u3o8', 1), T('g:H2', 8)], k: 1e-6, T: 373.15, Ea: 70, kind: 'redox', explain: 'Uranium corrodes in hot water, giving the oxide and hydrogen.' } as ClassicSpec);
  }
  // ── beryllium is amphoteric: it dissolves in alkali like aluminium and zinc ──
  if (has('Be')) out.push({ id: 'ox_be_oh', name: 'Beryllium in alkali', equation: 'Be + 2OH⁻ + 2H₂O → [Be(OH)₄]²⁻ + H₂', reactants: [T('s:Be', 1), T('aq:OH-', 2, 1), T('aq:H2O', 2)], products: [T('aq:Be(OH)4 2-', 1), T('g:H2', 1)], k: 1e-4, T: 298.15, Ea: 60, kind: 'acid-metal', explain: 'Beryllium, like aluminium and zinc, dissolves in strong alkali to give hydrogen and a hydroxo complex.' } as ClassicSpec);
  return out;
}
