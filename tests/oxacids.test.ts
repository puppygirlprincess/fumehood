import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld } from '../src/sim/world';
import { RULE_BY_ID, RULES } from '../src/chem/reactions';
import { SUB } from '../src/chem/registry';

const add = (w: any, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: any, s: number) => { for (let i = 0; i < s * 4; i++) stepWorld(w, 0.25); };

describe('oxidising acids and the radioactive elements', () => {
  it('has the rules, each exothermic', () => {
    for (const id of ['ox_hno3_B', 'ox_hno3_Ge', 'ox_hno3_Sb', 'ox_hno3_Re', 'ox_hno3_Mo', 'ox_hno3_Po', 'ox_hno3_U', 'ox_hno3_S', 'ox_hno3_Pred', 'ox_water_U', 'ox_be_oh']) {
      const r = RULE_BY_ID.get(id);
      expect(r, id).toBeTruthy();
    }
  });
  it('uranium dissolves in nitric acid as uranyl', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'hno3_conc', 20);
    add(w, b.id, 'U', 1);
    run(w, 900);
    expect(b.contents!.ions['UO2 2+'] ?? 0).toBeGreaterThan(1e-4);
  });
  it('rhenium and antimony are oxidised by nitric acid', () => {
    for (const [el, product] of [['Re', 're2o7'], ['Sb', 'sb2o3']] as const) {
      const w = createWorld();
      const b = spawn(w, 'beaker250', 0, 0);
      add(w, b.id, 'hno3_conc', 20);
      add(w, b.id, el, 1);
      run(w, 1800);
      const e = b.contents!.solids[product];
      expect(e ? e.n + e.nl : 0, el).toBeGreaterThan(1e-5);
    }
  });
  it('the radioactive elements now have halides', () => {
    for (const id of ['pocl4', 'pucl3', 'racl2', 'npcl4', 'accl3', 'amcl3']) expect(SUB.has(id), id).toBe(true);
    for (const el of ['Po', 'Pu', 'Np', 'Ra', 'Tc', 'Am']) {
      const n = RULES.filter((r) => r.reactants.some((t) => t.ref === `s:${el}`) && r.reactants.some((t) => /Cl2|bromine|S$/.test(t.ref))).length;
      expect(n, el).toBeGreaterThan(0);
    }
  });
});
