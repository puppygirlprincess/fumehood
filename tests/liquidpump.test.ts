import { describe, expect, it } from 'vitest';
import { liquidVolumeML } from '../src/sim/contents';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';
import { PERI_MAX_ML_S } from '../src/sim/tubing';

function run(w: World, seconds: number, dt = 1 / 30) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
function add(w: World, v: WObj, preset: string, amount: number) {
  applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
}

/** Two beakers, a peristaltic pump between them: the inlet tube end sits under the water in the first beaker,
 *  the outlet tube end in the second. */
function setup(on: boolean, level: number) {
  const w = createWorld();
  const a = spawn(w, 'beaker250', -300, 0);
  const b = spawn(w, 'beaker250', 300, 0);
  add(w, a, 'water', 100);
  const pump = spawn(w, 'peristaltic', 0, -200, { on, level });
  // a loose end lying in the beaker, under the liquid, joined to the pump's inlet
  const tin = spawn(w, 'tubing', -300, -3);
  tin.tube = [{ x: -300, y: -3 }, { x: 0, y: -280 }];
  tin.tube[1].link = { id: pump.id, port: 'in' };
  // the outlet tube: from the pump to a loose end in the second beaker
  const tout = spawn(w, 'tubing', 300, -30);
  tout.tube = [{ x: 0, y: -280 }, { x: 300, y: -30 }];
  tout.tube[0].link = { id: pump.id, port: 'out' };
  return { w, a, b, pump };
}

describe('peristaltic liquid pump', () => {
  it('moves a measured volume of water from one beaker to the other at the set rate', () => {
    const { w, a, b } = setup(true, 0.5);
    const seconds = 10;
    run(w, seconds);
    const expected = 0.5 * PERI_MAX_ML_S * seconds; // 20 mL
    const moved = liquidVolumeML(b.contents!);
    expect(moved).toBeGreaterThan(expected * 0.9);
    expect(moved).toBeLessThan(expected * 1.1);
    expect(liquidVolumeML(a.contents!) + moved).toBeCloseTo(100, 0);
  });

  it('a faster setting moves proportionally more liquid', () => {
    const slow = setup(true, 0.25);
    run(slow.w, 10);
    const fast = setup(true, 1);
    run(fast.w, 10);
    const ratio = liquidVolumeML(fast.b.contents!) / liquidVolumeML(slow.b.contents!);
    expect(ratio).toBeGreaterThan(3.5);
    expect(ratio).toBeLessThan(4.5);
  });

  it('does nothing while switched off', () => {
    const { w, a, b } = setup(false, 0.5);
    run(w, 10);
    expect(liquidVolumeML(b.contents!)).toBe(0);
    expect(liquidVolumeML(a.contents!)).toBeCloseTo(100, 0);
  });
});
