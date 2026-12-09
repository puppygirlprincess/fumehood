import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';
import { chemStep } from '../src/sim/chemistry';
import { addSolid, emptyContents } from '../src/sim/contents';
import { pH, solveAqueous } from '../src/sim/aqueous';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const flask = (w: World) => spawn(w, 'rbf250', 0, 0, { seal: 'clamp' });

describe('common salts and ferro/ferricyanide pigments', () => {
  it('iron(III) chloride and potassium ferrocyanide give Prussian blue', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'k4fecn6', 2);
    add(w, f.id, 'fecl3_05m', 20);
    run(w, 60);
    expect(f.contents!.solids.prussian_blue?.n ?? 0).toBeGreaterThan(1e-5);
  });

  it('iron(II) sulfate and potassium ferricyanide give Turnbull\'s blue', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'k3fecn6', 2);
    add(w, f.id, 'feso4_05m', 20);
    run(w, 60);
    expect(f.contents!.solids.turnbull_blue?.n ?? 0).toBeGreaterThan(1e-5);
  });

  it('iron(III) and ferricyanide stay in solution (no blue precipitate)', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'k3fecn6', 2);
    add(w, f.id, 'fecl3_05m', 20);
    run(w, 60);
    expect(f.contents!.solids.prussian_blue?.n ?? 0).toBe(0);
    expect(f.contents!.solids.turnbull_blue?.n ?? 0).toBe(0);
  });

  it('alum dissolves to an acidic solution', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 100);
    add(w, f.id, 'alum', 5);
    run(w, 30);
    const c = f.contents!;
    solveAqueous(c, 298.15);
    expect(pH(c)).toBeLessThan(5);
  });

  it('borax dissolves to a pH 9 buffer', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 100);
    add(w, f.id, 'borax', 2);
    run(w, 30);
    const c = f.contents!;
    solveAqueous(c, 298.15);
    expect(pH(c)).toBeGreaterThan(8.8);
    expect(pH(c)).toBeLessThan(9.6);
  });

  it('barium hydroxide and sulfuric acid give barium sulfate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'baoh2_8h2o', 2);
    run(w, 20);
    add(w, f.id, 'h2so4_1m', 20);
    run(w, 60);
    expect(f.contents!.solids.baso4?.n ?? 0).toBeGreaterThan(1e-4);
  });

  it('sodium hydrogen sulfate and sodium bicarbonate release carbon dioxide', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'nahso4', 3);
    add(w, f.id, 'nahco3', 3);
    run(w, 60);
    const c = f.contents!;
    expect(c.gas.CO2 ?? 0).toBeGreaterThan(1e-4);
  });

  it('warm ammonium carbonate gives off ammonia', () => {
    const c = emptyContents();
    addSolid(c, 'nh4_2co3', 0.02);
    let nh3 = 0;
    for (let i = 0; i < 200; i++) {
      chemStep(c, { T: 360, dt: 0.5, Vhead: 0.25, stir: 1, hotspotT: 0 });
      nh3 = Math.max(nh3, c.gas.NH3 ?? 0);
    }
    expect(nh3).toBeGreaterThan(1e-4);
  });
});
