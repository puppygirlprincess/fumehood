import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

function run(w: World, seconds: number, dt = 0.25) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const MP_GOLD = 1337;

describe('high-temperature heaters', () => {
  it('a muffle furnace brings a crucible of gold above its melting point, and gold turns molten', () => {
    const w = createWorld();
    const f = spawn(w, 'furnace', 0, 0, { on: true, setpoint: 1450 });
    const c = spawn(w, 'crucible_al', 0, -30);
    add(w, c.id, 'Au', 10);
    run(w, 1800);
    expect(f.plateT!).toBeGreaterThan(1350);
    expect(c.T).toBeGreaterThan(MP_GOLD);
    expect(c.contents!.solids.Au.nl).toBeGreaterThan(c.contents!.solids.Au.n);
    expect(c.cracked).toBeFalsy();
  });

  it('a furnace does not run when switched off', () => {
    const w = createWorld();
    const f = spawn(w, 'furnace', 0, 0, { on: false, setpoint: 1450 });
    run(w, 60);
    expect(f.plateT!).toBeLessThan(310);
  });

  it('an induction heater heats a graphite crucible holding metal fast, but hardly a beaker of water', () => {
    const go = (vessel: string, preset: string, amount: number) => {
      const w = createWorld();
      spawn(w, 'induction', 0, 0, { on: true, level: 1 });
      const v = spawn(w, vessel, 0, -20);
      add(w, v.id, preset, amount);
      const T0 = v.T;
      run(w, 40);
      return v.T - T0;
    };
    const metal = go('crucible_gr', 'Au', 15);
    const water = go('beaker100', 'water', 50);
    expect(metal).toBeGreaterThan(400);
    expect(water).toBeLessThan(5);
  });

  it('an oxy-acetylene torch heats a crucible far hotter than a Bunsen burner in the same time', () => {
    const go = (type: string) => {
      const w = createWorld();
      const b = spawn(w, type, 0, 0, { on: true, level: 1 });
      const c = spawn(w, 'crucible_al', 0, -150 - 20);
      add(w, c.id, 'Au', 5);
      run(w, 60);
      return { T: c.T, b };
    };
    const bunsen = go('burner');
    const torch = go('torch');
    expect(torch.T).toBeGreaterThan(bunsen.T + 200);
  });

  it('an arc melter melts a gold charge in seconds, and does nothing to an empty crucible', () => {
    const w = createWorld();
    const a = spawn(w, 'arcmelter', 0, 0, { on: true, ilim: 200 });
    const c = spawn(w, 'crucible_gr', 0, -160 * 0.38 - 2);
    add(w, c.id, 'Au', 10);
    run(w, 20);
    expect(a.arcing).toBe(true);
    expect(c.T).toBeGreaterThan(MP_GOLD);
    expect(c.contents!.solids.Au.nl).toBeGreaterThan(0);
    const w2 = createWorld();
    const a2 = spawn(w2, 'arcmelter', 0, 0, { on: true, ilim: 200 });
    const e = spawn(w2, 'crucible', 0, -160 * 0.38 - 2);
    run(w2, 20);
    expect(a2.arcing).toBe(false);
    expect(e.T).toBeLessThan(330);
  });
});
