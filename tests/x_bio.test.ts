import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25, T = 0, f?: { T: number }) => { for (let i = 0; i < s / dt; i++) { if (f) f.T = T; stepWorld(w, dt); } };
const flask = (w: World) => spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
// Gas-producing or hot tests use an open beaker so the vessel does not burst.
const beaker = (w: World) => spawn(w, 'beaker250', 0, 0);

describe('biochemistry and soap', () => {
  it('yeast ferments warm sugar water to ethanol and carbon dioxide', () => {
    const w = createWorld();
    const f = beaker(w);
    add(w, f.id, 'water', 80);
    add(w, f.id, 'glucose', 5);
    add(w, f.id, 'yeast', 1);
    run(w, 600, 0.25, 308, f);
    expect(f.contents!.mol.ethanol ?? 0).toBeGreaterThan(1e-3);
  });

  it('table sugar with yeast also ferments', () => {
    const w = createWorld();
    const f = beaker(w);
    add(w, f.id, 'water', 80);
    add(w, f.id, 'sucrose', 5);
    add(w, f.id, 'yeast', 1);
    run(w, 600, 0.25, 308, f);
    expect(f.contents!.mol.ethanol ?? 0).toBeGreaterThan(1e-3);
  });

  it('sucrose with hot hydrochloric acid gives glucose and fructose', () => {
    const w = createWorld();
    const f = beaker(w);
    add(w, f.id, 'water', 40);
    add(w, f.id, 'sucrose', 5);
    add(w, f.id, 'hcl_1m', 10);
    run(w, 300, 0.25, 370, f);
    expect(f.contents!.mol.fructose ?? 0).toBeGreaterThan(1e-4);
    expect((f.contents!.mol.glucose ?? 0) + (f.contents!.solids.glucose?.n ?? 0)).toBeGreaterThan(1e-4);
  });

  it('urea with urease releases ammonia', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'urea', 0.5);
    add(w, f.id, 'urease', 0.5);
    run(w, 120, 0.25, 310, f);
    const nh3 = (f.contents!.gas.NH3 ?? 0) + (f.contents!.sys.amm ?? 0);
    expect(nh3).toBeGreaterThan(1e-3);
  });

  it('soap and calcium chloride give soap scum', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'sodium_oleate', 1);
    run(w, 30);
    add(w, f.id, 'cacl2_1m', 10);
    run(w, 30);
    expect(f.contents!.solids.calcium_oleate?.n ?? 0).toBeGreaterThan(1e-3);
  });

  it('soap and hydrochloric acid free the fatty acid', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'sodium_oleate', 1);
    run(w, 30);
    add(w, f.id, 'hcl_1m', 10);
    run(w, 30);
    expect(f.contents!.org.oleic ?? 0).toBeGreaterThan(1e-3);
  });
});
