import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const mix = (items: [string, number][], secs = 60) => {
  const w = createWorld();
  const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
  add(w, f.id, 'bleach', 10);
  for (const [p, a] of items) add(w, f.id, p, a);
  run(w, secs);
  return f.contents!;
};
const ion = (c: any, id: string) => c.ions[id] ?? 0;

describe('household bleach', () => {
  it('bleach and ammonia make chloramine', () => {
    const c = mix([['nh3_2m', 10]]);
    expect((c.gas.nh2cl ?? 0) + ion(c, 'NH2Cl(aq)')).toBeGreaterThan(0.003);
  });
  it('bleach and acetone make chloroform', () => {
    const c = mix([['acetone', 2]], 120);
    expect((c.org.chloroform ?? 0) + (c.gas.chloroform ?? 0)).toBeGreaterThan(1e-4);
  });
  it('bleach and isopropanol give acetone/chloroform route (acetone appears or is consumed)', () => {
    const c = mix([['isopropanol', 2]], 120);
    expect((c.mol.acetone ?? 0) + (c.org.chloroform ?? 0)).toBeGreaterThan(1e-5);
  });
  it('bleach and iodide give iodine', () => {
    const c = mix([['ki_05m', 2]]);
    expect((c.mol.I2 ?? 0) + (c.solids.I2?.n ?? 0) + (c.cx['I3-'] ?? 0)).toBeGreaterThan(1e-4);
  });
  it('bleach and thiosulfate: the chlorine is removed and sulfate forms', () => {
    const c = mix([['na2s2o3_01m', 50]]);
    expect(c.sys.sulf ?? 0).toBeGreaterThan(1e-3);
  });
  it('bleach and iron(II) give rust-coloured iron(III) hydroxide', () => {
    const c = mix([['feso4_05m', 5]]);
    expect(c.solids.feoh3?.n ?? 0).toBeGreaterThan(1e-3);
  });
  it('bleach and hydrogen peroxide bubble oxygen', () => {
    const c = mix([['h2o2_3', 20]]);
    expect(c.gas.O2 ?? 0).toBeGreaterThan(0.002);
  });
  it('bleach and urea give nitrogen', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
    add(w, f.id, 'bleach', 10);
    add(w, f.id, 'urea', 0.3);
    f.T = 330;
    run(w, 120);
    expect(f.contents!.sys.carb ?? 0).toBeGreaterThan(1e-4);
    expect(f.contents!.mol.urea ?? 0).toBeLessThan(0.0049);
  });
  it('bleach destroys litmus', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
    add(w, f.id, 'water', 20);
    add(w, f.id, 'litmus_sol', 1);
    stepWorld(w, 0.25);
    const before = f.contents!.sys.lit ?? 0;
    add(w, f.id, 'bleach', 5);
    run(w, 150);
    const after = f.contents!.sys.lit ?? 0;
    expect(before).toBeGreaterThan(1e-6);
    expect(after).toBeLessThan(before * 0.1);
  });
});
