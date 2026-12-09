import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const flask = (w: World) => spawn(w, 'glasspressure', 0, 0, { seal: 'clamp' });
const total = (f: any, id: string) => (f.contents!.solids[id]?.n ?? 0) + (f.contents!.org[id] ?? 0) + (f.contents!.mol[id] ?? 0);

describe('x_organic', () => {
  it('aspirin from salicylic acid and acetic anhydride with sulfuric acid', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'salicylic', 2);
    add(w, f.id, 'acetic_anhydride', 4);
    add(w, f.id, 'h2so4_conc', 0.3);
    f.T = 335;
    run(w, 60);
    expect(f.contents!.solids.aspirin?.n ?? 0).toBeGreaterThan(1e-3);
  });

  it('aniline and acetic anhydride give acetanilide', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'aniline', 3);
    add(w, f.id, 'acetic_anhydride', 3);
    run(w, 30);
    expect(f.contents!.solids.acetanilide?.n ?? 0).toBeGreaterThan(1e-3);
  });

  it('acetyl chloride and methanol give methyl acetate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'methanol', 3);
    add(w, f.id, 'acetyl_chloride', 3);
    run(w, 30);
    expect(total(f, 'methyl_acetate') + (f.contents!.gas.methyl_acetate ?? 0)).toBeGreaterThan(1e-4);
  });

  it('benzaldehyde and acetone in alkali give yellow dibenzalacetone', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'naoh_1m', 20);
    add(w, f.id, 'acetone', 2);
    add(w, f.id, 'benzaldehyde', 4);
    run(w, 120);
    expect(f.contents!.solids.dibenzalacetone?.n ?? 0).toBeGreaterThan(1e-4);
  });

  it('aspirin hydrolyses in alkali to salicylate and acetate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'naoh_1m', 20);
    add(w, f.id, 'aspirin', 1);
    run(w, 120);
    expect(f.contents!.sys.salicylic ?? 0).toBeGreaterThan(1e-5);
  });

  it('formaldehyde does the Cannizzaro reaction in strong alkali', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'naoh_1m', 20);
    add(w, f.id, 'formaldehyde', 3);
    run(w, 200);
    expect((f.contents!.mol.methanol ?? 0) + (f.contents!.org.methanol ?? 0)).toBeGreaterThan(1e-6);
  });

  it('phenol and formaldehyde set to bakelite when warm in acid', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'hcl_1m', 20);
    add(w, f.id, 'phenol', 1);
    add(w, f.id, 'formaldehyde', 3);
    f.T = 350;
    run(w, 200);
    expect(f.contents!.solids.bakelite?.n ?? 0).toBeGreaterThan(1e-5);
  });

  it('sodium ethoxide and bromoethane give diethyl ether', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'bromoethane', 3);
    add(w, f.id, 'na_ethoxide', 1);
    f.T = 335;
    run(w, 60);
    expect(total(f, 'ether') + (f.contents!.gas.ether ?? 0)).toBeGreaterThan(1e-4);
  });
});
