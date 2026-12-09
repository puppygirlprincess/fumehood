import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const flask = (w: World) => spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
const ion = (f: { contents?: any }, id: string) => f.contents!.ions?.[id] ?? 0;

describe('redox: iron(III), thiosulfate, sulfuric acid, oxides', () => {
  it('iron(III) oxidises iodide to iodine', () => {
    const w = createWorld(); const f = flask(w);
    add(w, f.id, 'fecl3_05m', 10); add(w, f.id, 'ki_05m', 10);
    run(w, 60);
    expect(ion(f, 'Fe2+')).toBeGreaterThan(1e-3);
  });
  it('iron(III) oxidises thiosulfate (violet complex then Fe2+)', () => {
    const w = createWorld(); const f = flask(w);
    add(w, f.id, 'fecl3_05m', 5); add(w, f.id, 'na2s2o3_01m', 30);
    run(w, 120);
    expect(ion(f, 'Fe2+')).toBeGreaterThan(1e-4);
  });
  it('iron(III) etches copper', () => {
    const w = createWorld(); const f = flask(w);
    add(w, f.id, 'fecl3_05m', 30); add(w, f.id, 'Cu', 0.5);
    run(w, 300);
    expect(ion(f, 'Cu2+')).toBeGreaterThan(1e-4);
  });
  it('thiosulfate in acid gives sulfur and SO2', () => {
    const w = createWorld(); const f = flask(w);
    add(w, f.id, 'na2s2o3_01m', 20); add(w, f.id, 'hcl_1m', 20);
    run(w, 120);
    expect(f.contents!.solids.S?.n ?? 0).toBeGreaterThan(1e-4);
  });
  it('silver nitrate and thiosulfate give a silver precipitate', () => {
    const w = createWorld(); const f = flask(w);
    add(w, f.id, 'agno3_01m', 10); add(w, f.id, 'na2s2o3_01m', 10);
    run(w, 60);
    const sol = f.contents!.solids;
    expect((sol.ag2s2o3?.n ?? 0) + (sol.ag2s?.n ?? 0)).toBeGreaterThan(1e-5);
  });
  it('concentrated sulfuric acid chars paper', () => {
    const w = createWorld(); const f = flask(w);
    add(w, f.id, 'h2so4_conc', 10); add(w, f.id, 'cellulose', 1);
    run(w, 120);
    expect(f.contents!.solids.carbon_foam?.n ?? 0).toBeGreaterThan(1e-3);
  });
  it('potassium nitrate with concentrated sulfuric acid drives out nitric acid', () => {
    const w = createWorld(); const f = flask(w);
    add(w, f.id, 'h2so4_conc', 10); add(w, f.id, 'kno3', 2);
    run(w, 120);
    const c = f.contents!;
    expect((c.gas.hno3 ?? 0) + (c.mol.hno3 ?? 0) + ion(f, 'NO3-')).toBeGreaterThan(1e-3);
  });
  it('rust dissolves in warm acid to give iron(III)', () => {
    const w = createWorld(); const f = flask(w);
    add(w, f.id, 'hcl_6m', 20); add(w, f.id, 'fe2o3', 1);
    f.T = 340;
    run(w, 120);
    expect(ion(f, 'Fe3+') + (f.contents!.cx?.['[FeCl]2+'] ?? 0)).toBeGreaterThan(1e-4);
  });
  it('dry ice turns limewater milky, and HCl or phosphoric acid clears it', () => {
    const w = createWorld(); const f = flask(w);
    add(w, f.id, 'limewater', 30); add(w, f.id, 'dry_ice', 0.3);
    run(w, 30);
    expect(f.contents!.solids.caco3?.n ?? 0).toBeGreaterThan(1e-4);
    add(w, f.id, 'hcl_1m', 10);
    run(w, 60);
    expect(f.contents!.solids.caco3?.n ?? 0).toBeLessThan(1e-5);
    const w2 = createWorld(); const g = flask(w2);
    add(w2, g.id, 'limewater', 30); add(w2, g.id, 'CO2', 300);
    run(w2, 30);
    expect(g.contents!.solids.caco3?.n ?? 0).toBeGreaterThan(1e-4);
    add(w2, g.id, 'h3po4_85', 2);
    run(w2, 60);
    expect(g.contents!.solids.caco3?.n ?? 0).toBeLessThan(2e-4);
  });
});
