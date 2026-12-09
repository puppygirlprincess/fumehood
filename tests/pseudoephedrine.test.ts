import { describe, expect, it } from 'vitest';
import { PRESET_BY_ID } from '../src/chem/presets';
import { pH, solveAqueous } from '../src/sim/aqueous';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 1 / 30) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}

function add(w: World, v: WObj, preset: string, amount: number) {
  applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
}

describe('pseudoephedrine', () => {
  it('the hydrochloride is a sidebar organic, the free base is not', () => {
    expect(PRESET_BY_ID.get('pseudoephedrine_hcl')?.category).toBe('Organics');
    expect(PRESET_BY_ID.get('pseudoephedrine')).toBeUndefined();
  });

  it('the hydrochloride dissolves fully to a slightly acidic solution', () => {
    const w = createWorld();
    const v = spawn(w, 'beaker250', 0, 0);
    add(w, v, 'water', 50);
    add(w, v, 'pseudoephedrine_hcl', 2);
    run(w, 120);
    const c = v.contents!;
    expect(c.solids.pseudoephedrine_hcl?.n ?? 0).toBeLessThan(1e-6);
    solveAqueous(c, v.T);
    expect(pH(c)).toBeGreaterThan(4.5);
    expect(pH(c)).toBeLessThan(6.5);
  });

  it('making the solution alkaline turns it into the sparingly soluble free base', () => {
    const w = createWorld();
    const v = spawn(w, 'beaker250', 0, 0);
    add(w, v, 'water', 20);
    add(w, v, 'pseudoephedrine_hcl', 2);
    run(w, 120);
    add(w, v, 'naoh_1m', 15);
    run(w, 60);
    const c = v.contents!;
    solveAqueous(c, v.T);
    expect(pH(c)).toBeGreaterThan(11);
    expect(c.solids.pseudoephedrine?.n ?? 0).toBeGreaterThan(0.004);
  });
});
