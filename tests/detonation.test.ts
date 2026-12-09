import { describe, expect, it } from 'vitest';
import { blastOverpressure, applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const tntIn = (v: WObj) => { const s = v.contents!.solids.tnt; return s ? s.n + s.nl : 0; };

/** Holds the vessel at temperature T for s seconds (or until it is gone). */
const hold = (w: World, v: WObj, T: number, s: number) => {
  for (let i = 0; i < s / 0.25 && w.objects.includes(v); i++) { v.T = T; stepWorld(w, 0.25); }
};

describe('detonation', () => {
  it('blast overpressure falls off with scaled distance', () => {
    // 1 g TNT: a few hundred kPa at 20 cm, tens of kPa at 50 cm, around 10 kPa at 1 m
    expect(blastOverpressure(0.2, 0.001)).toBeGreaterThan(150);
    expect(blastOverpressure(0.5, 0.001)).toBeGreaterThan(20);
    expect(blastOverpressure(0.5, 0.001)).toBeLessThan(60);
    expect(blastOverpressure(1, 0.001)).toBeLessThan(20);
    // cube-root scaling: 8× the charge at 2× the distance gives the same pressure
    expect(blastOverpressure(1, 0.008)).toBeCloseTo(blastOverpressure(0.5, 0.001), 6);
  });

  it('molten TNT is stable', () => {
    const w = createWorld();
    const f = spawn(w, 'beaker100', 0, 0);
    add(w, f.id, 'tnt', 2);
    hold(w, f, 373, 60);
    expect(w.objects.includes(f)).toBe(true);
    expect(w.events.some((e) => e.kind === 'detonation')).toBe(false);
  });

  it('a gram of TNT heated into runaway detonates, shatters nearby glass and hurts the dummy', () => {
    const w = createWorld();
    const f = spawn(w, 'beaker100', 0, 0);
    const near = spawn(w, 'beaker250', 150, 0);
    const far = spawn(w, 'beaker250', 4000, 0);
    const dummy = spawn(w, 'dummy', 350, 300);
    add(w, f.id, 'tnt', 1);
    add(w, near.id, 'water', 50);
    hold(w, f, 600, 20);
    expect(w.events.some((e) => e.kind === 'detonation')).toBe(true);
    expect(w.objects.includes(f)).toBe(false);
    expect(w.objects.includes(near)).toBe(false);
    expect(w.objects.includes(far)).toBe(true);
    expect(dummy.body?.blast ?? 0).toBeGreaterThan(0.1);
  });

  it('a small amount only decomposes', () => {
    const w = createWorld();
    const f = spawn(w, 'beaker100', 0, 0);
    add(w, f.id, 'tnt', 0.1);
    hold(w, f, 620, 60);
    expect(w.events.some((e) => e.kind === 'detonation')).toBe(false);
    expect(tntIn(f)).toBeLessThan(1e-4);
  });
});
