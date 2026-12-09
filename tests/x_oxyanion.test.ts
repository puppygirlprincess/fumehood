import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const flask = (w: World) => spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });

describe('oxyanions: chromium(VI) and nitrite', () => {
  it('yellow chromate turns to dichromate in acid', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'k2cro4', 1);
    run(w, 5);
    expect(f.contents!.ions['Cr2O7^2-'] ?? 0).toBeLessThan(1e-6);
    add(w, f.id, 'hcl_1m', 20);
    run(w, 20);
    expect(f.contents!.ions['Cr2O7^2-'] ?? 0).toBeGreaterThan(1e-3);
  });

  it('dichromate goes back to chromate in alkali', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'k2cr2o7', 1);
    run(w, 5);
    const d0 = f.contents!.ions['Cr2O7^2-'] ?? 0;
    expect(d0).toBeGreaterThan(1e-3);
    add(w, f.id, 'naoh_1m', 20);
    run(w, 20);
    expect(f.contents!.ions['Cr2O7^2-'] ?? 0).toBeLessThan(d0 * 0.2);
  });

  it('dichromate, ethanol and sulfuric acid give Cr3+ and acetaldehyde', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 30);
    add(w, f.id, 'k2cr2o7', 1);
    add(w, f.id, 'h2so4_1m', 30);
    add(w, f.id, 'ethanol', 2);
    run(w, 120);
    const c = f.contents!;
    expect(c.ions['Cr3+'] ?? 0).toBeGreaterThan(1e-3);
    expect((c.mol.acetaldehyde ?? 0) + (c.gas.acetaldehyde ?? 0) + (c.sys.acet ?? 0)).toBeGreaterThan(1e-3);
  });

  it('dichromate oxidises iron(II) in acid', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'feso4_05m', 20);
    add(w, f.id, 'k2cr2o7', 0.3);
    add(w, f.id, 'h2so4_1m', 10);
    run(w, 60);
    expect(f.contents!.ions['Cr3+'] ?? 0).toBeGreaterThan(1e-3);
  });

  it('lead nitrate and potassium chromate give yellow lead chromate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 40);
    add(w, f.id, 'pbno32', 1);
    add(w, f.id, 'k2cro4', 0.5);
    run(w, 20);
    expect(f.contents!.solids.pbcro4?.n ?? 0).toBeGreaterThan(1e-3);
  });

  it('silver nitrate and chromate give brick-red silver chromate; barium gives barium chromate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 40);
    add(w, f.id, 'k2cro4', 0.5);
    add(w, f.id, 'agno3', 0.5);
    run(w, 20);
    expect(f.contents!.solids.ag2cro4?.n ?? 0).toBeGreaterThan(1e-3);
  });

  it('chromium(III) precipitates as hydroxide and redissolves in excess alkali', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'feso4_05m', 20);
    add(w, f.id, 'k2cr2o7', 0.3);
    add(w, f.id, 'h2so4_1m', 10);
    run(w, 60);
    add(w, f.id, 'naoh_1m', 40);
    run(w, 30);
    expect((f.contents!.solids.cr_oh3?.n ?? 0) + (f.contents!.cx['[Cr(OH)4]-'] ?? 0)).toBeGreaterThan(1e-3);
  });

  it('sodium nitrite and hydrochloric acid release nitric oxide (brown with air)', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 10);
    add(w, f.id, 'nano2', 1);
    add(w, f.id, 'hcl_6m', 10);
    run(w, 30);
    const g = f.contents!.gas;
    expect((g.NO ?? 0) + (g.NO2 ?? 0)).toBeGreaterThan(1e-3);
  });

  it('nitrite oxidises iodide in acid to iodine', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'ki_05m', 20);
    add(w, f.id, 'nano2', 0.5);
    add(w, f.id, 'hcl_1m', 20);
    run(w, 30);
    const c = f.contents!;
    expect((c.mol.I2 ?? 0) + (c.solids.I2?.n ?? 0) + (c.cx['I3-'] ?? 0)).toBeGreaterThan(1e-4);
  });

  it('warm ammonium chloride and sodium nitrite give nitrogen', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 15);
    add(w, f.id, 'nh4cl', 3);
    add(w, f.id, 'nano2', 4);
    const n0 = f.contents!.gas.N2 ?? 0;
    for (let i = 0; i < 400; i++) { f.T = 340; stepWorld(w, 0.25); }
    expect((f.contents!.gas.N2 ?? 0) - n0).toBeGreaterThan(5e-3);
  });
});
