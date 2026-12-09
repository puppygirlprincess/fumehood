import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const flask = (w: World) => spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });

describe('insoluble salts precipitate from the ions in solution', () => {
  it('lead(II) nitrate and dilute sulfuric acid give white lead(II) sulfate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'pbno32_05m', 5);
    add(w, f.id, 'h2so4_1m', 5);
    run(w, 30);
    expect(f.contents!.solids.pbso4?.n ?? 0).toBeGreaterThan(1e-4);
  });

  it('lead(II) nitrate and sodium hydroxide give lead(II) hydroxide', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'pbno32_05m', 5);
    add(w, f.id, 'naoh_1m', 10);
    run(w, 30);
    expect(f.contents!.solids.pboh2?.n ?? 0).toBeGreaterThan(1e-4);
  });

  it('silver nitrate and potassium thiocyanate give white silver thiocyanate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'agno3_01m', 5);
    add(w, f.id, 'kscn_05m', 5);
    run(w, 30);
    expect(f.contents!.solids.agscn?.n ?? 0).toBeGreaterThan(1e-4);
  });

  it('calcium chloride and oxalic acid give calcium oxalate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 20);
    add(w, f.id, 'cacl2_1m', 5);
    add(w, f.id, 'oxalic', 0.5);
    run(w, 30);
    expect(f.contents!.solids.cac2o4?.n ?? 0).toBeGreaterThan(1e-4);
  });

  it('magnesium sulfate, ammonia and trisodium phosphate give struvite', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'mgso4_1m', 5);
    add(w, f.id, 'nh3_2m', 10);
    add(w, f.id, 'na3po4', 1);
    run(w, 30);
    expect(f.contents!.solids.mgnh4po4?.n ?? 0).toBeGreaterThan(1e-4);
  });

  it('iron(II) sulfate and sodium carbonate give iron(II) carbonate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'feso4_05m', 5);
    add(w, f.id, 'na2co3_1m', 10);
    run(w, 30);
    expect(f.contents!.solids.feco3?.n ?? 0).toBeGreaterThan(1e-4);
  });
});
