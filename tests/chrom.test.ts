import { describe, expect, it, vi } from 'vitest';
vi.setConfig({ testTimeout: 60000 });
import { SUB } from '../src/chem/registry';
import { eluentPolarity, polarityOf, retention } from '../src/sim/chrom';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

const run = (w: World, s: number, dt = 1 / 30) => { for (let i = 0; i < Math.round(s / dt); i++) stepWorld(w, dt); };
const add = (w: World, v: WObj, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
const grams = (v: WObj, id: string) => ((v.contents!.mol[id] ?? 0) + (v.contents!.org[id] ?? 0)) * (SUB.get(id)?.mm ?? 0);

describe('silica gel', () => {
  it('is a stock solid', () => {
    expect(SUB.get('silica_gel')?.state).toBe('s');
  });
});

describe('polarity model', () => {
  it('orders solvents and makes polar compounds stick to a non-polar eluent', () => {
    expect(polarityOf('hexane')).toBeLessThan(polarityOf('ethyl_acetate'));
    expect(polarityOf('ethyl_acetate')).toBeLessThan(polarityOf('methanol'));
    expect(retention(polarityOf('dmso'), polarityOf('hexane'))).toBeGreaterThan(retention(polarityOf('dmso'), polarityOf('methanol')) * 10);
  });
});

describe('chromatography column', () => {
  // A column packed with silica over a catch flask; toluene (non-polar) and DMSO (polar) loaded in hexane.
  function setup() {
    const w = createWorld();
    const flask = spawn(w, 'erlenmeyer250', 0, 0);
    const col = spawn(w, 'chromcol', 0, -150);
    applyCommand(w, { type: 'drop', id: col.id });
    add(w, col, 'silica_gel', 3);
    add(w, col, 'hexane', 8);
    add(w, col, 'toluene', 0.6);
    add(w, col, 'dmso', 0.6);
    return { w, flask, col };
  }
  it('seats on a flask and holds the silica back', () => {
    const { w, flask, col } = setup();
    expect(col.attach).toBe(flask.id);
    run(w, 5);
    expect(col.contents!.solids.silica_gel.n).toBeGreaterThan(0.045);
    expect(flask.contents!.solids.silica_gel?.n ?? 0).toBeLessThan(1e-4);
  });
  it('lets the non-polar compound run ahead of the polar one', () => {
    const { w, flask, col } = setup();
    run(w, 6);
    for (let i = 0; i < 5; i++) { add(w, col, 'hexane', 4); run(w, 15); }
    const tol = grams(flask, 'toluene');
    const pol = grams(flask, 'dmso');
    expect(tol).toBeGreaterThan(0.3);
    expect(pol).toBeLessThan(tol * 0.3);
    expect(grams(col, 'dmso')).toBeGreaterThan(0.2);
  });
  it('a polar eluent then washes the polar compound off', () => {
    const { w, flask, col } = setup();
    for (let i = 0; i < 3; i++) { add(w, col, 'hexane', 4); run(w, 15); }
    const before = grams(flask, 'dmso');
    for (let i = 0; i < 10; i++) { add(w, col, 'methanol', 6); run(w, 10); }
    expect(grams(flask, 'dmso')).toBeGreaterThan(before + 0.3);
    expect(eluentPolarity(col.contents!)).toBeGreaterThan(0.1);
  });
});
