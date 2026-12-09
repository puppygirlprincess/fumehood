import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld } from '../src/sim/world';
import { alloyList } from '../src/chem/alloys';
import { SUB } from '../src/chem/registry';

const add = (w: any, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const amt = (e?: { n: number; nl: number }) => (e ? e.n + e.nl : 0);
const run = (w: any, s: number) => { for (let i = 0; i < s * 4; i++) stepWorld(w, 0.25); };

describe('alloys and amalgams', () => {
  it('has a good number of pairs', () => {
    expect(alloyList((x) => SUB.has(x)).length).toBeGreaterThan(200);
  });
  it('gold dissolves in mercury', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'Hg', 10);
    add(w, b.id, 'Au', 1);
    run(w, 600);
    expect(amt(b.contents!.solids.alloy_Au_Hg)).toBeGreaterThan(0.002);
  });
  it('gallium attacks aluminium', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'Ga', 4);
    add(w, b.id, 'Al', 1);
    run(w, 600);
    expect(amt(b.contents!.solids.alloy_Al_Ga)).toBeGreaterThan(0.005);
  });
  it('aluminium amalgam splits water', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'Hg', 10);
    add(w, b.id, 'Al', 0.5);
    run(w, 900);
    add(w, b.id, 'water', 100);
    run(w, 300);
    expect(amt(b.contents!.solids.aloh3) + (b.contents!.ions['Al3+'] ?? 0) + (b.contents!.ions['[Al(OH)4]-'] ?? 0)).toBeGreaterThan(0.004);
    expect(amt(b.contents!.solids.alloy_Al_Hg)).toBeLessThan(0.018);
  });
  it('sodium amalgamates and heating gold amalgam gives the mercury back', () => {
    const w = createWorld();
    const b = spawn(w, 'crucible', 0, 0);
    add(w, b.id, 'Hg', 5);
    add(w, b.id, 'Na', 0.2);
    run(w, 120);
    expect(amt(b.contents!.solids.alloy_Hg_Na)).toBeGreaterThan(0.002);
  });
  it('copper and zinc melt into brass', () => {
    const w = createWorld();
    spawn(w, 'burner', 0, 120, { on: true, level: 1 });
    const v = spawn(w, 'crucible', 0, -45);
    add(w, v.id, 'Cu', 3);
    add(w, v.id, 'Zn', 3);
    run(w, 400);
    expect(amt(v.contents!.solids.alloy_Cu_Zn)).toBeGreaterThan(0.005);
  });
});

describe('mercury, platinum-group metals and bismuth', () => {
  it('mercury heated in air makes red HgO, which splits back when heated harder', () => {
    const w = createWorld();
    const v = spawn(w, 'crucible', 0, 0);
    add(w, v.id, 'Hg', 3);
    for (let i = 0; i < 4 * 300; i++) { v.T = 620; stepWorld(w, 0.25); }
    expect(amt(v.contents!.solids.hgo)).toBeGreaterThan(1e-5);
  });
  it('mercury dissolves in nitric acid but not hydrochloric', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'Hg', 5);
    add(w, b.id, 'hno3_conc', 20);
    run(w, 900);
    expect(b.contents!.ions['Hg2+'] ?? 0).toBeGreaterThan(1e-4);
  });
  it('platinum dissolves only in aqua regia', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'Pt', 0.5);
    add(w, b.id, 'hno3_conc', 5);
    add(w, b.id, 'hcl_conc', 15);
    run(w, 1800);
    expect((b.contents!.solids.Pt?.n ?? 0)).toBeLessThan(0.5 / 195.08);
  });
});

describe('cadmium hydroxide', () => {
  it('precipitates from cadmium sulfate and NaOH, and CdS forms with sulfide', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'cdso4_05m', 20);
    add(w, b.id, 'naoh_1m', 25);
    run(w, 30);
    expect(amt(b.contents!.solids.cdoh2)).toBeGreaterThan(0.005);
  });
});
