import { describe, expect, it } from 'vitest';
import { RULES } from '../src/chem/reactions';
import { SUBSTANCES } from '../src/chem/substances';
import { X_SYNTH_ROUTE, SYNTH_ROUTE_IDS } from '../src/chem/x_synth_route';
import { chemStep } from '../src/sim/chemistry';
import { addSolid, emptyContents } from '../src/sim/contents';

const SUB = new Map(SUBSTANCES.map((s) => [s.id, s]));
const SMALL: Record<string, Record<string, number>> = { 'aq:H2O': { H: 2, O: 1 }, 'aq:OH-': { O: 1, H: 1 }, 'aq:Br-': { Br: 1 }, 'g:N2': { N: 2 }, 'g:CO2': { C: 1, O: 2 } };
const atomsOf = (rf: string) => SMALL[rf] ?? SUB.get(rf.slice(rf.indexOf(':') + 1))!.atoms!;
const balance = (terms: { ref: string; nu: number }[]) => {
  const t: Record<string, number> = {};
  for (const { ref, nu } of terms) for (const [e, n] of Object.entries(atomsOf(ref))) t[e] = (t[e] ?? 0) + n * nu;
  return t;
};

const mine = () => RULES.filter((r) => r.id.startsWith('xr_') && X_SYNTH_ROUTE.rules(SUB).some((s) => s.id === r.id));

describe('x_synth_route', () => {
  it('registers its substances', () => {
    for (const id of SYNTH_ROUTE_IDS) expect(SUB.has(id), id).toBe(true);
    for (const id of ['bpaa', 'evans_aux', 'boc_tsnh', 'ald13']) expect(SUB.get(id)!.hidden).toBeFalsy();
  });

  it('every rule is atom-balanced', () => {
    const specs = X_SYNTH_ROUTE.rules(SUB);
    expect(specs.length).toBeGreaterThanOrEqual(8);
    for (const s of specs) {
      const l = balance(s.reactants as any);
      const r = balance(s.products as any);
      expect(r, s.id).toEqual(l);
    }
    expect(mine().length).toBe(specs.length);
  });

  const run = (reactants: [string, number][], T: number, steps = 40) => {
    const c = emptyContents();
    for (const [rf, n] of reactants) {
      const id = rf.slice(2);
      if (rf[0] === 's') addSolid(c, id, n);
      else if (rf[0] === 'g') c.gas[id] = n;
      else if (rf[0] === 'o') c.org[id] = n;
      else if (rf[0] === 'm') c.mol[id] = n;
    }
    c.W = 5;
    for (let i = 0; i < steps; i++) chemStep(c, { T, dt: 0.25, Vhead: 0.25, stir: 1, hotspotT: 0 });
    return c;
  };

  it('acyl azide loses nitrogen on heating', () => {
    const c = run([['o:aldol_acyl_azide', 0.02]], 353, 200);
    expect((c.gas.N2 ?? 0)).toBeGreaterThan(1e-4);
    // with water present the isocyanate goes on to the amine
    expect((c.solids.aldol_amine?.n ?? 0) + (c.org.aldol_isocyanate ?? 0)).toBeGreaterThan(1e-4);
  });

  it('the aldol runs cold with titanium tetrachloride', () => {
    if (!SUB.has('triethylamine') && !SUB.has('dipea')) return;
    const b = SUB.has('dipea') ? 'dipea' : 'triethylamine';
    const bs = SUB.get(b)!.state === 's' ? 's' : SUB.get(b)!.miscible ? 'm' : 'o';
    const c = run([['s:bpaa_acylox', 0.02], ['o:ald13', 0.02], ['o:ticl4', 0.02], [`${bs}:${b}`, 0.02]], 195, 80);
    expect(c.solids.evans_syn_aldol?.n ?? 0).toBeGreaterThan(1e-5);
  });

  it('LiOH/H2O2 cleaves the auxiliary off', () => {
    const c = emptyContents();
    c.W = 5;
    c.TOTH = -0.05;
    addSolid(c, 'evans_syn_aldol', 0.02);
    c.mol.h2o2 = 0.02;
    for (let i = 0; i < 80; i++) chemStep(c, { T: 273.15, dt: 0.25, Vhead: 0.25, stir: 1, hotspotT: 0 });
    expect((c.solids.aldol_acid?.n ?? 0)).toBeGreaterThan(1e-4);
    expect((c.solids.evans_aux?.n ?? 0)).toBeGreaterThan(1e-4);
  });
});
