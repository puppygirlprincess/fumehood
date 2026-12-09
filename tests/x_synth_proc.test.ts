import { describe, expect, it } from 'vitest';
import { RULES } from '../src/chem/reactions';
import { SUBSTANCES } from '../src/chem/substances';
import { X_SYNTH_PROC, SYNTH_PROC_IDS } from '../src/chem/x_synth_proc';
import { chemStep } from '../src/sim/chemistry';
import { addSolid, emptyContents } from '../src/sim/contents';

const SUB = new Map(SUBSTANCES.map((s) => [s.id, s]));
const SMALL: Record<string, Record<string, number>> = {
  'aq:H2O': { H: 2, O: 1 }, 'aq:OH-': { O: 1, H: 1 }, 'aq:H+': { H: 1 }, 'aq:Cl-': { Cl: 1 }, 'aq:Li+': { Li: 1 }, 'aq:Na+': { Na: 1 },
  'aq:NH4+': { N: 1, H: 4 }, 'aq:NH3(aq)': { N: 1, H: 3 },
};
const atomsOf = (rf: string) => SMALL[rf] ?? SUB.get(rf.slice(rf.indexOf(':') + 1))!.atoms!;
const balance = (terms: { ref: string; nu: number }[]) => {
  const t: Record<string, number> = {};
  for (const { ref, nu } of terms) for (const [e, n] of Object.entries(atomsOf(ref))) t[e] = (t[e] ?? 0) + n * nu;
  return t;
};

type Add = [string, number];
const run = (reactants: Add[], T: number, steps = 80, W = 0) => {
  const c = emptyContents();
  for (const [rf, n] of reactants) {
    const id = rf.slice(2);
    if (rf[0] === 's') addSolid(c, id, n);
    else if (rf[0] === 'g') c.gas[id] = n;
    else if (rf[0] === 'o') c.org[id] = n;
    else if (rf[0] === 'm') c.mol[id] = n;
  }
  c.W = W;
  for (let i = 0; i < steps; i++) chemStep(c, { T, dt: 0.25, Vhead: 5, stir: 1, hotspotT: 0 });
  return c;
};
const sol = (c: ReturnType<typeof run>, id: string) => c.solids[id]?.n ?? 0;

describe('x_synth_proc', () => {
  it('registers its substances', () => {
    for (const id of SYNTH_PROC_IDS) expect(SUB.has(id), id).toBe(true);
    for (const id of ['pivcl', 'buli', 'allyl_iodide', 'allyl_bromide', 'nahmds', 'lda', 'diisopropylamine', 'tbme']) expect(SUB.get(id)!.hidden, id).toBeFalsy();
    for (const id of ['piv_mixed_anhydride', 'li_oxazolidinone', 'li_pivalate', 'bpaa_allyl_imide']) expect(SUB.get(id)!.hidden, id).toBe(true);
    expect(SUB.get('buli')!.hazards).toContain('water-reactive');
  });

  it('every rule is atom-balanced and registered', () => {
    const specs = X_SYNTH_PROC.rules(SUB);
    expect(specs.length).toBeGreaterThanOrEqual(18);
    for (const s of specs) expect(balance(s.products as any), s.id).toEqual(balance(s.reactants as any));
    const ids = new Set(RULES.map((r) => r.id));
    for (const s of specs) expect(ids.has(s.id), s.id).toBe(true);
  });

  it('step 1a: acid + PivCl + Et3N gives the mixed anhydride', () => {
    const c = run([['s:bpaa', 0.02], ['o:pivcl', 0.02], ['o:triethylamine', 0.02]], 273.15, 80);
    expect(c.org.piv_mixed_anhydride ?? 0).toBeGreaterThan(0.01);
    expect(sol(c, 'et3n_hcl')).toBeGreaterThan(0.01);
  });

  it('step 1b: BuLi lithiates the auxiliary and releases butane', () => {
    const c = run([['s:evans_aux', 0.02], ['o:buli', 0.02]], 195, 80);
    expect(sol(c, 'li_oxazolidinone')).toBeGreaterThan(0.01);
    expect(c.gas.butane ?? 0).toBeGreaterThan(0.005);
  });

  it('step 1c: lithium salt + mixed anhydride gives the N-acyl oxazolidinone and lithium pivalate', () => {
    const c = run([['s:li_oxazolidinone', 0.02], ['o:piv_mixed_anhydride', 0.02]], 195, 80);
    expect(sol(c, 'bpaa_acylox')).toBeGreaterThan(0.01);
    expect(sol(c, 'li_pivalate')).toBeGreaterThan(0.01);
  });

  it('step 2a: LDA and NaHMDS make the enolate', () => {
    const l = run([['s:bpaa_acylox', 0.02], ['s:lda', 0.02]], 195, 80);
    expect(sol(l, 'bpaa_li_enolate')).toBeGreaterThan(0.01);
    const n = run([['s:bpaa_acylox', 0.02], ['s:nahmds', 0.02]], 195, 80);
    expect(sol(n, 'bpaa_na_enolate')).toBeGreaterThan(0.01);
  });

  it('step 2b: allyl iodide alkylates the enolate faster than allyl bromide', () => {
    const i = run([['s:bpaa_li_enolate', 0.02], ['o:allyl_iodide', 0.02]], 195, 2);
    const b = run([['s:bpaa_li_enolate', 0.02], ['o:allyl_bromide', 0.02]], 195, 2);
    expect(sol(i, 'bpaa_allyl_imide')).toBeGreaterThan(0.0005);
    expect(sol(i, 'lii')).toBeGreaterThan(0.0005);
    expect(sol(i, 'bpaa_allyl_imide')).toBeGreaterThan(sol(b, 'bpaa_allyl_imide'));
  });

  it('NH4Cl quench re-protonates enolate', () => {
    const c = run([['s:bpaa_li_enolate', 0.02], ['s:nh4cl', 0.05]], 273.15, 60, 5);
    expect(sol(c, 'bpaa_acylox')).toBeGreaterThan(0.005);
  });

  it('water destroys BuLi, LDA, NaHMDS and PivCl', () => {
    const b = run([['o:buli', 0.02]], 298.15, 40, 3);
    expect(b.org.buli ?? 0).toBeLessThan(0.002);
    expect(b.gas.butane ?? 0).toBeGreaterThan(0.01);
    expect(sol(run([['s:lda', 0.02]], 298.15, 40, 3), 'lda')).toBeLessThan(0.002);
    expect(sol(run([['s:nahmds', 0.02]], 298.15, 40, 3), 'nahmds')).toBeLessThan(0.002);
    expect(sol(run([['o:pivcl', 0.02]], 298.15, 80, 3), 'pivalic_acid')).toBeGreaterThan(0.002);
  });

  it('chained: step 1 then step 2 gives the allylated imide', () => {
    // acid activation
    let c = run([['s:bpaa', 0.02], ['o:pivcl', 0.02], ['o:triethylamine', 0.02]], 273.15, 80);
    const anh = c.org.piv_mixed_anhydride ?? 0;
    expect(anh).toBeGreaterThan(0.01);
    // auxiliary lithiation in a second flask
    const f2 = run([['s:evans_aux', 0.02], ['o:buli', 0.02]], 195, 80);
    const li = sol(f2, 'li_oxazolidinone');
    expect(li).toBeGreaterThan(0.01);
    // combine, cold
    const f3 = run([['s:li_oxazolidinone', li], ['o:piv_mixed_anhydride', anh]], 195, 120);
    const imide = sol(f3, 'bpaa_acylox');
    expect(imide).toBeGreaterThan(0.01);
    // enolate and allylation
    const f4 = run([['s:bpaa_acylox', imide], ['s:lda', imide]], 195, 80);
    const enol = sol(f4, 'bpaa_li_enolate');
    expect(enol).toBeGreaterThan(0.005);
    const f5 = run([['s:bpaa_li_enolate', enol], ['o:allyl_iodide', enol]], 195, 80);
    expect(sol(f5, 'bpaa_allyl_imide')).toBeGreaterThan(0.005);
    void c;
  });
});
