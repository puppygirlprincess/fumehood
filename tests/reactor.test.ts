import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

const run = (w: World, s: number, dt = 1 / 20) => { for (let i = 0; i < Math.round(s / dt); i++) stepWorld(w, dt); };
const add = (w: World, v: WObj, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
function tube(w: World, a: [WObj, string], b: [WObj, string]) {
  const t = spawn(w, 'tubing', 0, -800);
  t.tube![0].link = { id: a[0].id, port: a[1] };
  t.tube![1].link = { id: b[0].id, port: b[1] };
  return t;
}
const gas = (v: WObj, k: string) => v.contents!.gas[k] ?? 0;

// feed vessel (H2 + C2H2, above atmospheric pressure) -> tube reactor -> collector
function line(opts: { on: boolean; bed: string | null; setpoint?: number }) {
  const w = createWorld();
  const feed = spawn(w, 'pressure', -400, 0);
  add(w, feed, 'H2', 2000);
  add(w, feed, 'C2H2', 1000);
  const rx = spawn(w, 'tubereactor', 0, 0, { on: opts.on, setpoint: opts.setpoint ?? 700 });
  if (opts.bed) add(w, rx, opts.bed, 3);
  const out = spawn(w, 'pressure', 400, 0);
  // a real tube is purged with nitrogen before hydrogen and a flammable go in; here the air is simply taken out
  for (const v of [rx, out]) delete v.contents!.gas.O2;
  run(w, 200); // warm the tube up before the feed is switched on
  tube(w, [feed, 'out'], [rx, 'in']);
  tube(w, [rx, 'out'], [out, 'in']);
  run(w, 120);
  return { w, feed, rx, out };
}

describe('catalytic tube reactor', () => {
  it('is a sealed, gas-ported, heated tube with a small volume', () => {
    const w = createWorld();
    const rx = spawn(w, 'tubereactor', 0, 0);
    expect(rx.seal).toBe('gascap');
    expect(rx.on).toBe(false);
  });

  it('heats to the set temperature and no higher than its limit', () => {
    const w = createWorld();
    const rx = spawn(w, 'tubereactor', 0, 0, { on: true, setpoint: 5000 });
    run(w, 600);
    expect(rx.T).toBeGreaterThan(1150);
    expect(rx.T).toBeLessThan(1320);
  });

  it('gas flows continuously through it from feed to collector', () => {
    const { feed, rx, out } = line({ on: false, bed: null });
    expect(gas(out, 'H2')).toBeGreaterThan(0.02);
    expect(gas(feed, 'H2')).toBeLessThan(gas(out, 'H2') + 0.5);
    expect(rx.T).toBeLessThan(310);
  });

  it('hot with a nickel bed, hydrogen adds to acetylene on the way through (ethane/ethene collected)', () => {
    const { out, rx } = line({ on: true, bed: 'Ni' });
    expect(rx.T).toBeGreaterThan(650);
    const sat = gas(out, 'ethane') + gas(out, 'ethene');
    expect(sat).toBeGreaterThan(0.005);
  });

  it('without heat, or without the bed, the same gas passes unchanged', () => {
    const hot = line({ on: true, bed: 'Ni' });
    const cold = line({ on: false, bed: 'Ni' });
    const bare = line({ on: true, bed: null });
    const prod = (r: { out: WObj }) => gas(r.out, 'ethane') + gas(r.out, 'ethene');
    expect(prod(hot)).toBeGreaterThan(prod(cold) * 20 + 0.003);
    expect(prod(hot)).toBeGreaterThan(prod(bare) * 20 + 0.003);
    expect(gas(cold.out, 'C2H2')).toBeGreaterThan(gas(hot.out, 'C2H2'));
  });
});
