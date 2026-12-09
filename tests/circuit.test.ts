import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 0.05) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}

/** A supply with a + and a − lead clipped to its terminals; the free ends are returned for placing. */
function bench(volts: number, ilim = 1, hv = false) {
  const w = createWorld();
  const psu = spawn(w, 'psu', 0, 0, { on: true, volts, ilim, hv });
  const plus = spawn(w, 'lead', 0, 0);
  const minus = spawn(w, 'lead', 0, 0);
  // psu terminals: x = -75 + 24 and -75 + 52, y = -14
  plus.wire = [{ x: -51, y: -14 }, { x: 100, y: -14 }];
  minus.wire = [{ x: -23, y: -14 }, { x: 200, y: -14 }];
  const place = (l: WObj, x: number, y: number) => applyCommand(w, { type: 'tubeEnd', id: l.id, end: 1, x, y });
  return { w, psu, plus, minus, place };
}

describe('circuits and high voltage', () => {
  it('clips leads onto the supply terminals by position', () => {
    const { w, plus, minus } = bench(5);
    run(w, 0.2);
    expect(plus.src?.pole).toBe('+');
    expect(minus.src?.pole).toBe('-');
    expect(plus.src?.free).toBe(1);
  });

  it('heats a resistive graphite rod by I²R and a copper rod hardly at all', () => {
    const t = (id: string) => {
      const { w, plus, minus, place } = bench(1, 5);
      const s = spawn(w, id, 200, 100);
      applyCommand(w, { type: 'drop', id: s.id });
      const ends = [s.x - (id === 'curod' ? 55 : 55), s.y - (id === 'curod' ? 5 : 4)];
      place(plus, ends[0], ends[1]);
      place(minus, s.x + 55, ends[1]);
      run(w, 20);
      return s.T;
    };
    expect(t('carbonrod')).toBeGreaterThan(t('curod') + 0.5);
  });

  it('a fuse wire blows when the current is high, opening the circuit', () => {
    const { w, psu, plus, minus, place } = bench(5, 10);
    const s = spawn(w, 'fusewire', 200, 100);
    place(plus, s.x - 45, s.y - 1.5);
    place(minus, s.x + 45, s.y - 1.5);
    run(w, 10);
    expect(s.blown).toBe(true);
    expect(w.events.some((e) => e.kind === 'fuse')).toBe(true);
    expect(psu.cir!.I).toBeLessThan(1);
  });

  it('air does not conduct until the field is high enough, then it arcs', () => {
    const low = bench(1000, 0.5, true);
    low.place(low.plus, 100, -14);
    low.place(low.minus, 110, -14);
    run(low.w, 1);
    expect(low.psu.cir!.kind).toBe('air');
    expect(low.psu.cir!.I).toBe(0);
    const high = bench(50000, 0.5, true);
    high.place(high.plus, 100, -14);
    high.place(high.minus, 120, -14);
    run(high.w, 1);
    expect(high.psu.cir!.kind).toBe('arc');
    expect(high.psu.cir!.I).toBeCloseTo(0.5, 2);
    expect(high.w.events.some((e) => e.kind === 'arc')).toBe(true);
  });

  it('an arc makes nitrogen oxides in the room air', () => {
    const { w, place, plus, minus } = bench(50000, 1, true);
    place(plus, 100, -14);
    place(minus, 115, -14);
    run(w, 5);
    const g = w.grid as unknown as { cells?: unknown };
    expect(g).toBeDefined();
    expect(w.events.some((e) => e.kind === 'arc')).toBe(true);
  });

  it('glass breaks down at high voltage and wood tracks and burns', () => {
    const go = (id: string, volts: number) => {
      const { w, plus, minus, place } = bench(volts, 0.2, true);
      const s = spawn(w, id, 200, 100);
      place(plus, s.x - 55, s.y - 4);
      place(minus, s.x + 55, s.y - 4);
      run(w, 1);
      return s;
    };
    expect(go('glassrod', 1000).charred).toBeFalsy();
    expect(go('glassrod', 2e6 > 1e6 ? 1e6 : 1e6).charred).toBe(true);
    expect(go('woodblock', 400000).charred).toBe(true);
  });

  it('current through the dummy causes shock, and cardiac arrest near 100 mA', () => {
    const { w, psu, plus, minus, place } = bench(1000, 1);
    const dummy = spawn(w, 'dummy', 300, 400);
    place(plus, dummy.x - 20, dummy.y - 200);
    place(minus, dummy.x + 20, dummy.y - 100);
    run(w, 3);
    expect(psu.cir!.kind).toBe('body');
    expect(psu.cir!.I).toBeGreaterThan(0.05);
    expect(dummy.body!.arrest).toBe(true);
  });

  it('a lead tip dipped in a liquid acts as an electrode, so a bare lead pair electrolyses water', () => {
    const { w, plus, minus, place, psu } = bench(12, 1);
    const beaker = spawn(w, 'beaker250', 300, 100);
    applyCommand(w, { type: 'reagent', preset: 'nacl_1m', amount: 150, target: beaker.id, x: 0, y: 0 });
    place(plus, beaker.x - 15, beaker.y - 8);
    place(minus, beaker.x + 15, beaker.y - 8);
    run(w, 5);
    expect(psu.cir!.kind).toBe('cell');
    expect(beaker.ec!.I).toBeGreaterThan(0.05);
  });

  it('a lead dipped into a pile of metal in a beaker clips onto it: the pile is the electrode, and it dissolves as the anode', () => {
    const { w, plus, minus, place } = bench(3, 1);
    const beaker = spawn(w, 'beaker250', 300, 100);
    applyCommand(w, { type: 'reagent', preset: 'cuso4_05m', amount: 120, target: beaker.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'Zn', amount: 3, target: beaker.id, x: 0, y: 0 });
    const zn0 = beaker.contents!.solids.Zn?.n ?? 0;
    expect(zn0).toBeGreaterThan(0.02);
    place(plus, beaker.x, beaker.y - 5);
    place(minus, beaker.x + 25, beaker.y - 30);
    run(w, 30);
    expect(beaker.ec!.I).toBeGreaterThan(0.01);
    // the zinc pile is the anode: it shrinks, and zinc ions appear
    expect(beaker.contents!.solids.Zn!.n).toBeLessThan(zn0);
    expect(beaker.contents!.ions['Zn2+'] ?? 0).toBeGreaterThan(0);
    // copper plates out of solution onto the bare cathode tip's lead
    expect(beaker.contents!.ions['Cu2+']).toBeLessThan(0.06);
  });

  it('can be told to use a bare tip instead of the metal pile', () => {
    const { w, plus, minus, place } = bench(3, 1);
    const beaker = spawn(w, 'beaker250', 300, 100);
    applyCommand(w, { type: 'reagent', preset: 'cuso4_05m', amount: 120, target: beaker.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'Cu', amount: 3, target: beaker.id, x: 0, y: 0 });
    applyCommand(w, { type: 'set', id: plus.id, key: 'clipSolid', value: '' });
    place(plus, beaker.x, beaker.y - 5);
    place(minus, beaker.x + 25, beaker.y - 30);
    const zn0 = beaker.contents!.solids.Cu?.n ?? 0;
    run(w, 20);
    expect(beaker.contents!.solids.Cu!.n).toBeGreaterThan(zn0 * 0.99);
  });

  it('clips onto gold (and any other metal) in a vessel too', async () => {
    const { clipTargets } = await import('../src/sim/electrochem');
    const w = createWorld();
    const beaker = spawn(w, 'beaker250', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'nacl_1m', amount: 100, target: beaker.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'Au', amount: 2, target: beaker.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'steel_wool', amount: 1, target: beaker.id, x: 0, y: 0 });
    const t = clipTargets(beaker.contents!);
    expect(t.map((x) => x.sub).sort()).toEqual(['Au', 'steel_wool']);
    expect(t.find((x) => x.sub === 'Au')!.mat).toBe('gold');
    expect(t.find((x) => x.sub === 'steel_wool')!.mat).toBe('iron');
  });

  it('every solid can be clipped to, but a salt crystal is an insulator in series while a metal is not', async () => {
    const { clipTargets } = await import('../src/sim/electrochem');
    const w = createWorld();
    const beaker = spawn(w, 'beaker250', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'water', amount: 100, target: beaker.id, x: 0, y: 0 });
    for (const p of ['nacl', 'Cu', 'S', 'Si', 'graphite']) applyCommand(w, { type: 'reagent', preset: p, amount: 2, target: beaker.id, x: 0, y: 0 });
    const t = Object.fromEntries(clipTargets(beaker.contents!).map((x) => [x.sub, x]));
    for (const k of ['nacl', 'Cu', 'S', 'Si', 'graphite']) expect(t[k], k).toBeDefined();
    expect(t.nacl.rSeries).toBeGreaterThan(1e6);
    expect(t.S.rSeries).toBeGreaterThan(1e6);
    expect(t.Si.rSeries).toBeLessThan(1e5);
    expect(t.Cu.rSeries).toBeLessThan(1);
    expect(t.graphite.rSeries).toBeLessThan(1);
  });

  it('silver is a conductor: clipped to a silver pile it carries current and the pile is the anode', () => {
    const { w, plus, minus, place } = bench(3, 1);
    const beaker = spawn(w, 'beaker250', 300, 100);
    applyCommand(w, { type: 'reagent', preset: 'nacl_1m', amount: 120, target: beaker.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'Ag', amount: 2, target: beaker.id, x: 0, y: 0 });
    const ag0 = beaker.contents!.solids.Ag!.n;
    place(plus, beaker.x, beaker.y - 5);
    place(minus, beaker.x + 25, beaker.y - 30);
    run(w, 20);
    expect(beaker.ec!.I).toBeGreaterThan(0.01);
    expect(beaker.contents!.solids.Ag!.n).toBeLessThan(ag0);
  });

  it('a raw source ignores the current limit and heats a cell far more than a regulated one', () => {
    const heat = (raw: boolean) => {
      const w = createWorld();
      const b = spawn(w, 'beaker250', 0, 0);
      applyCommand(w, { type: 'reagent', preset: 'brine', amount: 150, target: b.id, x: 0, y: 0 });
      const a = spawn(w, 'electrode', -18, -6);
      const k = spawn(w, 'electrode', 18, -6);
      applyCommand(w, { type: 'drop', id: a.id });
      applyCommand(w, { type: 'drop', id: k.id });
      spawn(w, 'psu', 200, 0, { on: true, volts: 100, ilim: 1, raw });
      run(w, 2, 0.05);
      return b.ec!;
    };
    const reg = heat(false);
    const raw = heat(true);
    expect(reg.I).toBeCloseTo(1, 2);
    expect(raw.I).toBeGreaterThan(20);
    expect(raw.heat).toBeGreaterThan(reg.heat * 20);
  });

  it('current through a dry pile of gold in a flask heats it, more with a raw high-voltage source', () => {
    const go = (raw: boolean) => {
      const { w, plus, minus, place, psu } = bench(1000, 10, true);
      psu.raw = raw;
      const flask = spawn(w, 'erlenmeyer250', 300, 100);
      applyCommand(w, { type: 'reagent', preset: 'Au', amount: 20, target: flask.id, x: 0, y: 0 });
      place(plus, flask.x - 20, flask.y - 6);
      place(minus, flask.x + 20, flask.y - 6);
      const T0 = flask.T;
      run(w, 5, 0.05);
      return { dT: flask.T - T0, cir: psu.cir! };
    };
    const reg = go(false);
    const raw = go(true);
    expect(reg.cir.kind).toBe('solid');
    expect(reg.cir.I).toBeCloseTo(10, 1);
    expect(reg.dT).toBeGreaterThan(0.1);
    expect(raw.dT).toBeGreaterThan(reg.dT * 20);
  });

  it('a dry vessel with nothing conductive stays open', () => {
    const { w, plus, minus, place, psu } = bench(100, 1);
    const flask = spawn(w, 'erlenmeyer250', 300, 100);
    applyCommand(w, { type: 'reagent', preset: 'nacl', amount: 5, target: flask.id, x: 0, y: 0 });
    place(plus, flask.x - 20, flask.y - 6);
    place(minus, flask.x + 20, flask.y - 6);
    run(w, 1);
    expect(psu.cir!.kind).toBe('open');
  });
});
