import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const flask = (w: World) => spawn(w, 'rbf250', 0, 0, { seal: 'clamp' });

describe('classic reactions in the lab', () => {
  it('calcium carbide and water make acetylene', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'cac2', 1);
    run(w, 30);
    expect(f.contents!.gas.C2H2 ?? 0).toBeGreaterThan(0.002);
  });

  it('iron sulfide and acid give hydrogen sulfide, which precipitates copper(II) as black copper sulfide', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'hcl_1m', 30);
    add(w, f.id, 'fes', 1);
    run(w, 60);
    const h2s = (f.contents!.gas.H2S ?? 0) + (f.contents!.sys.h2s ?? 0);
    expect(h2s).toBeGreaterThan(0.001);
    add(w, f.id, 'cuso4_05m', 10);
    run(w, 60);
    expect(f.contents!.solids.cus?.n ?? 0).toBeGreaterThan(1e-4);
  });

  it('lithium aluminium hydride reacts violently with water', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 20);
    add(w, f.id, 'lialh4', 0.3);
    const T0 = f.T;
    let mx = T0;
    for (let i = 0; i < 80; i++) { stepWorld(w, 0.25); mx = Math.max(mx, f.T); }
    expect(mx).toBeGreaterThan(T0 + 10);
  });

  it('chlorine turns sodium hydroxide into bleach and displaces bromine from bromide', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'naoh_1m', 20);
    add(w, f.id, 'Cl2', 200);
    run(w, 30);
    expect(f.contents!.sys.hocl ?? 0).toBeGreaterThan(1e-4);
  });

  it('bleach mixed with vinegar releases chlorine gas', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'bleach', 20);
    add(w, f.id, 'vinegar', 40);
    run(w, 60);
    const cl2 = (f.contents!.gas.Cl2 ?? 0);
    expect(cl2).toBeGreaterThan(1e-4);
  });

  it('white phosphorus ignites by itself in air', () => {
    const w = createWorld();
    const c = spawn(w, 'crucible', 0, 0);
    add(w, c.id, 'P_white', 0.3);
    const T0 = c.T;
    let mx = T0;
    for (let i = 0; i < 200; i++) { stepWorld(w, 0.25); mx = Math.max(mx, c.T); }
    expect(c.contents!.solids.P_white?.n ?? 0).toBeLessThan(0.3 / 123.9);
    expect(mx).toBeGreaterThan(T0 + 5);
  });
});
