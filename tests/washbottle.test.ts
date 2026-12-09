import { describe, expect, it } from 'vitest';
import { pH, solveAqueous } from '../src/sim/aqueous';
import { containerDef } from '../src/sim/equipment';
import { headPressure } from '../src/sim/physics';
import { applyCommand, createWorld, headspaceL, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 1 / 20) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
function add(w: World, v: WObj, preset: string, amount: number) {
  applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
}
function connect(w: World, a: [WObj, string], b: [WObj, string]): WObj {
  const t = spawn(w, 'tubing', 0, -500);
  t.tube![0].link = { id: a[0].id, port: a[1] };
  t.tube![1].link = { id: b[0].id, port: b[1] };
  return t;
}

/** Runs a gas from a cylinder through a wash bottle into a balloon. Returns the bottle and what came out. */
function scrub(gas: string, water: boolean, seconds = 60) {
  const w = createWorld();
  const wb = spawn(w, 'washbottle', 0, 0);
  if (water) add(w, wb, 'water', 100);
  const cyl = spawn(w, 'gascyl', -250, 200, { gasSub: gas, level: 0.3 });
  const bal = spawn(w, 'balloon', 250, -200);
  connect(w, [cyl, 'out'], [wb, 'in']);
  connect(w, [wb, 'out'], [bal, 'in']);
  run(w, seconds);
  return { w, wb, bal, cyl };
}

describe('gas wash bottle', () => {
  it('ammonia bubbled through water makes it basic and the gas that leaves is mostly clean', () => {
    const dry = scrub('NH3', false);
    const wet = scrub('NH3', true);
    expect(wet.wb.contents!.gas.NH3 ?? 0).toBeLessThan(dry.wb.contents!.gas.NH3 ?? 0);
    // what reached the balloon: the NH3 share of the gas that came out of the bottle
    const share = (b: WObj) => {
      const s = b.store ?? {};
      const tot = Object.values(s).reduce((a, n) => a + n, 0);
      return tot > 0 ? (s.NH3 ?? 0) / tot : 0;
    };
    expect(share(dry.bal)).toBeGreaterThan(0.5);
    expect(share(wet.bal)).toBeLessThan(0.2);
    const c = wet.wb.contents!;
    solveAqueous(c, wet.wb.T);
    expect(pH(c)).toBeGreaterThan(9);
  });

  it('hydrogen chloride bubbled through water makes it acidic', () => {
    const w = createWorld();
    const wb = spawn(w, 'washbottle', 0, 0);
    add(w, wb, 'water', 100);
    const cyl = spawn(w, 'gascyl', -250, 200, { gasSub: 'hcl', level: 0.3 });
    const bal = spawn(w, 'balloon', 250, -200);
    connect(w, [cyl, 'out'], [wb, 'in']);
    connect(w, [wb, 'out'], [bal, 'in']);
    run(w, 60);
    const c = wb.contents!;
    solveAqueous(c, wb.T);
    expect(pH(c)).toBeLessThan(4);
    const tot = Object.values(bal.store ?? {}).reduce((a, n) => a + n, 0);
    expect((bal.store?.hcl ?? 0) / Math.max(tot, 1e-12)).toBeLessThan(0.2);
  });

  it('a wash bottle with its outlet shut pressurises instead of venting', () => {
    const w = createWorld();
    const wb = spawn(w, 'washbottle', 0, 0);
    add(w, wb, 'water', 100);
    expect(wb.seal).toBe('gascap');
    const cyl = spawn(w, 'gascyl', -250, 200, { gasSub: 'N2', level: 0.3 });
    connect(w, [cyl, 'out'], [wb, 'in']);
    run(w, 20);
    expect(w.objects.includes(wb)).toBe(true);
    expect(headPressure(wb.contents!, wb.T, headspaceL(wb, containerDef(wb.type)!))).toBeGreaterThan(1.15);
  });
});
