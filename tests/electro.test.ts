import { describe, expect, it } from 'vitest';
import { electrodeMassChange, ELECTRODES } from '../src/sim/electrochem';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 1 / 30) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
const add = (w: World, v: WObj, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });

/** A beaker with two electrodes of the given materials hanging in it and a supply beside it. */
function cell(preset: string, mats: [string, string], volts = 6, amount = 150, sealed = false) {
  const w = createWorld();
  const beaker = spawn(w, sealed ? 'erlenmeyer250' : 'beaker250', 0, 0, sealed ? { seal: 'clamp' } : {});
  add(w, beaker, preset, amount);
  const a = spawn(w, 'electrode', -18, -6, { mat: mats[0] });
  const b = spawn(w, 'electrode', 18, -6, { mat: mats[1] });
  applyCommand(w, { type: 'drop', id: a.id });
  applyCommand(w, { type: 'drop', id: b.id });
  const psu = spawn(w, 'psu', 200, 0, { on: true, volts, ilim: 1 });
  return { w, beaker, a, b, psu };
}

describe('electrolysis', () => {
  it('seats electrodes in the vessel and gives them opposite terminals', () => {
    const { w, beaker, a, b } = cell('nacl_1m', ['graphite', 'graphite']);
    run(w, 0.2);
    expect(a.attach).toBe(beaker.id);
    expect(b.attach).toBe(beaker.id);
    expect(a.pole).toBe('+');
    expect(b.pole).toBe('-');
  });

  it('plates copper on the cathode and dissolves the anode, with the mass Faraday predicts', () => {
    const { w, beaker, a, b } = cell('cuso4_05m', ['copper', 'copper'], 3);
    run(w, 60);
    const Q = beaker.ec!.Q;
    expect(Q).toBeGreaterThan(20);
    const expected = (Q * 63.55) / (2 * 96485);
    expect(electrodeMassChange(b)).toBeCloseTo(expected, 2);
    expect(electrodeMassChange(a)).toBeCloseTo(-expected, 2);
    // copper(II) in solution stays put: what leaves the solution at one electrode enters at the other
    expect(beaker.contents!.ions['Cu2+']).toBeCloseTo(0.075, 3);
  });

  it('makes chlorine and hydrogen from concentrated brine, and the liquid turns alkaline', () => {
    const { w, beaker } = cell('brine', ['graphite', 'graphite'], 12, 150, true);
    run(w, 120);
    expect(beaker.ec!.I).toBeGreaterThan(0.1);
    expect(beaker.contents!.gas.H2 ?? 0).toBeGreaterThan(1e-4);
    expect((beaker.contents!.gas.Cl2 ?? 0) + (beaker.contents!.mol.Cl2 ?? 0) + (beaker.contents!.ions['ClO-'] ?? 0)).toBeGreaterThan(1e-5);
    expect(beaker.contents!.h).toBeLessThan(1e-8);
  });

  it('passes no current through pure water, and none below the decomposition voltage', () => {
    const pure = cell('nacl_1m', ['graphite', 'graphite'], 12);
    pure.beaker.contents!.ions = {};
    run(pure.w, 5);
    expect(pure.beaker.ec!.I).toBeLessThan(1e-4);
    const low = cell('h2so4_1m', ['graphite', 'graphite'], 1);
    run(low.w, 5);
    expect(low.beaker.ec!.I).toBe(0);
  });

  it('evolves oxygen at the anode in dilute sulfuric acid, hydrogen at the cathode, twice as much hydrogen', () => {
    const { w, beaker } = cell('h2so4_1m', ['platinum', 'platinum'], 8, 150, true);
    const o2Air = beaker.contents!.gas.O2 ?? 0;
    run(w, 120);
    const g = beaker.contents!.gas;
    const o2 = (g.O2 ?? 0) - o2Air;
    expect(o2).toBeGreaterThan(1e-4);
    expect((g.H2 ?? 0) / o2).toBeGreaterThan(1.8);
    expect((g.H2 ?? 0) / o2).toBeLessThan(2.2);
  });

  it('limits the current to the supply setting and heats the liquid', () => {
    const { w, beaker } = cell('nacl_1m', ['graphite', 'graphite'], 30, 150);
    const T0 = beaker.T;
    run(w, 30);
    expect(beaker.ec!.limited).toBe(true);
    expect(beaker.ec!.I).toBeCloseTo(1, 2);
    expect(beaker.T).toBeGreaterThan(T0 + 0.1);
  });

  it('wired zinc and copper in copper sulfate make a cell without any supply', () => {
    const w = createWorld();
    const beaker = spawn(w, 'beaker250', 0, 0);
    add(w, beaker, 'cuso4_05m', 150);
    const zn = spawn(w, 'electrode', -18, -6, { mat: 'zinc', wired: true });
    const cu = spawn(w, 'electrode', 18, -6, { mat: 'copper', wired: true });
    applyCommand(w, { type: 'drop', id: zn.id });
    applyCommand(w, { type: 'drop', id: cu.id });
    run(w, 60);
    expect(beaker.ec!.mode).toBe('cell');
    expect(beaker.ec!.Emin).toBeGreaterThan(1);
    expect(electrodeMassChange(zn)).toBeLessThan(0);
    expect(electrodeMassChange(cu)).toBeGreaterThan(0);
    expect(beaker.contents!.ions['Zn2+'] ?? 0).toBeGreaterThan(0);
  });

  it('knows its electrode materials', () => {
    expect(Object.keys(ELECTRODES)).toContain('platinum');
  });
});
