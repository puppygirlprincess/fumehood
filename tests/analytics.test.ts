import { describe, expect, it } from 'vitest';
import { massSpec, nmr, sampleOf } from '../src/sim/analytics';
import { buildSnapshot } from '../src/sim/snapshot';
import { applyCommand, createWorld, spawn, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) =>
  applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });

describe('analytical instruments', () => {
  it('pick the nearest vessel and ignore far ones', () => {
    const w = createWorld();
    const near = spawn(w, 'beaker100', 100, 0);
    spawn(w, 'beaker100', 2000, 0);
    const n = spawn(w, 'nmr', 0, 0);
    expect(sampleOf(w, n)).toBe(near);
    expect(sampleOf(w, spawn(w, 'ms', 5000, 3000))).toBeUndefined();
  });
  it('NMR integrates moles times hydrogens', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker100', 100, 0);
    add(w, b.id, 'ethanol', 10);
    add(w, b.id, 'water', 10);
    const rows = nmr(b.contents!);
    const eth = rows.find((r) => r.name === 'Ethanol')!;
    const wat = rows.find((r) => r.name === 'Water')!;
    expect(eth).toBeTruthy();
    expect(wat).toBeTruthy();
    expect(rows.reduce((a, r) => a + r.share, 0)).toBeGreaterThan(0.99);
    // 10 mL water = 0.555 mol x 2 H; 10 mL ethanol = 0.171 mol x 6 H
    expect(wat.share / eth.share).toBeCloseTo((0.555 * 2) / (0.171 * 6), 0);
  });
  it('mass spec reports molecular ions and leaves out solids', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker100', 100, 0);
    add(w, b.id, 'ethanol', 10);
    add(w, b.id, 'caco3', 2);
    const rows = massSpec(b.contents!);
    expect(rows.find((r) => r.name === 'Ethanol')!.mz).toBe(46);
    expect(rows.some((r) => r.name.toLowerCase().includes('carbonate'))).toBe(false);
  });
  it('are read-only and show up in the inspector detail', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker100', 100, 0);
    add(w, b.id, 'ethanol', 10);
    const before = JSON.stringify(b.contents);
    const m = spawn(w, 'ms', 0, 0);
    const snap = buildSnapshot(w, m.id, 1, false, { count: 0, index: null });
    expect(JSON.stringify(b.contents)).toBe(before);
    expect(snap.detail!.readouts.some(([k]) => k === 'm/z 46')).toBe(true);
  });
});
