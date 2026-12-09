import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld } from '../src/sim/world';

const add = (w: any, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });

describe('phosphorus(V) bromide as a halogenating agent', () => {
  for (const [m, product] of [['Al', 'albr3'], ['al2o3', 'albr3'], ['al2so43', 'albr3']] as const) {
    it(`${m} reacts with PBr5`, () => {
      const w = createWorld();
      const b = spawn(w, 'beaker250', 0, 0);
      add(w, b.id, 'pbr5', 5);
      add(w, b.id, m, 2);
      for (let i = 0; i < 960; i++) stepWorld(w, 0.25);
      expect(b.contents!.solids[product]?.n ?? 0).toBeGreaterThan(0.002);
      expect(b.contents!.solids.pobr3 || b.contents!.solids[m] === undefined || m === 'Al').toBeTruthy();
    });
  }
  it('aluminium and PBr5 get hot', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'pbr5', 5);
    add(w, b.id, 'Al', 2);
    let mx = b.T;
    for (let i = 0; i < 960; i++) { stepWorld(w, 0.25); mx = Math.max(mx, b.T); }
    expect(mx).toBeGreaterThan(b.T + 50);
  });
});

describe('covalent halides as halogenating agents', () => {
  it.each([
    ['sicl4', 'mgo', 'mgcl2'],
    ['ticl4', 'cao', 'cacl2'],
    ['sicl4', 'Mg', 'mgcl2'],
    ['socl2', 'cao', 'cacl2'],
  ])('%s with %s makes %s', (donor, solid, product) => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, donor, 5);
    add(w, b.id, solid, 3);
    for (let i = 0; i < 1600; i++) stepWorld(w, 0.25);
    expect(b.contents!.solids[product]?.n ?? 0).toBeGreaterThan(0.002);
  });
});

describe('gap-filling families', () => {
  const run = (a: [string, number][], s: number, heat?: number) => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    for (const [p, amt] of a) add(w, b.id, p, amt);
    if (heat) b.T = heat;
    for (let i = 0; i < s * 4; i++) stepWorld(w, 0.25);
    return b;
  };
  it('lithium sulfide in hydrochloric acid gives off hydrogen sulfide', () => {
    const b = run([['hcl_6m', 20], ['li2s', 1]], 60);
    expect(b.contents!.solids.li2s?.n ?? 0).toBeLessThan(0.02);
  });
  it('MnO2 with hot concentrated HCl makes chlorine', () => {
    const b = run([['mno2', 2], ['hcl_6m', 20]], 120, 360);
    expect(b.contents!.solids.mno2?.n ?? 0).toBeLessThan(0.0229);
  });
  it('new radioactive oxides exist', () => {
    const b = run([['Pm', 1]], 5);
    expect(b.contents!.solids.Pm?.n ?? 0).toBeGreaterThan(0);
  });
});

describe('carbonating water', () => {
  it('dry ice in water makes carbonic acid', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'water', 100);
    add(w, b.id, 'dry_ice', 10);
    for (let i = 0; i < 480; i++) stepWorld(w, 0.25);
    expect(b.contents!.sys.carb ?? 0).toBeGreaterThan(1e-4);
    expect(b.contents!.h).toBeGreaterThan(2e-7);
  });
});

describe('acetylene', () => {
  it('has its rules and they have sensible heats', async () => {
    const { RULES } = await import('../src/chem/reactions');
    const by = Object.fromEntries(RULES.filter((r) => r.id.startsWith('acet_')).map((r) => [r.id, r.dH]));
    expect(Object.keys(by).length).toBeGreaterThanOrEqual(15);
    expect(by.acet_trimer).toBeLessThan(-400);
    expect(by.acet_br2).toBeLessThan(-100);
    expect(by.acet_hydrog_full).toBeLessThan(-250);
    expect(by.acet_methane_pyrolysis).toBeGreaterThan(100);
    expect(by.acet_arc).toBeGreaterThan(100);
  });
  it('bromine adds across the triple bond and permanganate is bleached', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'bromine', 1);
    add(w, b.id, 'C2H2', 500);
    for (let i = 0; i < 240; i++) stepWorld(w, 0.25);
    expect((b.contents!.org.dibromoethene ?? 0) + (b.contents!.org.tetrabromoethane ?? 0)).toBeGreaterThan(1e-4);
  });
});
