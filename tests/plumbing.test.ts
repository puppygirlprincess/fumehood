import { describe, expect, it } from 'vitest';
import { liquidVolumeML } from '../src/sim/contents';
import { containerDef } from '../src/sim/equipment';
import { headPressure } from '../src/sim/physics';
import { buildSnapshot } from '../src/sim/snapshot';
import { applyCommand, createWorld, headspaceL, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 1 / 30) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
function add(w: World, v: WObj, preset: string, amount: number) {
  applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
}
function tube(w: World, a: [WObj, string] | [number, number], b: [WObj, string] | [number, number]): WObj {
  const t = spawn(w, 'tubing', 0, -800);
  const set = (e: 0 | 1, s: [WObj, string] | [number, number]) => {
    if (typeof s[0] === 'number') {
      t.tube![e].x = s[0];
      t.tube![e].y = s[1] as number;
    } else t.tube![e].link = { id: s[0].id, port: s[1] as string };
  };
  set(0, a);
  set(1, b);
  return t;
}
function P(v: WObj) {
  return headPressure(v.contents!, v.T, headspaceL(v, containerDef(v.type)!));
}

/** Round-bottom flask on a mantle with a condenser on its neck; returns the flask, condenser and a receiver below the outlet. */
function still(w: World, preset: string, mL: number, setpoint: number) {
  spawn(w, 'mantle', 0, 200, { on: true, setpoint });
  const flask = spawn(w, 'rbf250', 0, 140);
  add(w, flask, preset, mL);
  flask.chips = true;
  applyCommand(w, { type: 'drop', id: flask.id });
  const cond = spawn(w, 'condenser', 0, 0);
  applyCommand(w, { type: 'move', id: cond.id, x: 0, y: 0, angle: 0.45 });
  applyCommand(w, { type: 'drop', id: cond.id });
  expect(cond.attach).toBe(flask.id);
  const recv = spawn(w, 'beaker250', Math.cos(0.45) * 300, Math.sin(0.45) * 300 + 120);
  return { flask, cond, recv };
}

describe('pinch clamp', () => {
  it('a clamped tube on the bung outlet lets the cylinder pressurise the flask until the bung pops', () => {
    const w = createWorld();
    const f = spawn(w, 'rbf250', 0, 0, { seal: 'bung2' });
    const cyl = spawn(w, 'gascyl', -200, 200, { gasSub: 'N2', level: 0.3, reg: 2 });
    tube(w, [cyl, 'out'], [f, 'in']);
    const vent = tube(w, [f, 'out'], [300, -300]);
    run(w, 10);
    expect(P(f)).toBeLessThan(1.1); // open outlet: the gas just flows through
    vent.pinched = true;
    let peak = 0;
    for (let i = 0; i < 30 * 30; i++) {
      stepWorld(w, 1 / 30);
      peak = Math.max(peak, f.seal === 'bung2' ? P(f) : peak);
    }
    expect(peak).toBeGreaterThan(1.4);
    expect(w.events.some((e) => e.kind === 'stopper')).toBe(true);
  });
});

describe('liquid in tubing', () => {
  it('a primed tube siphons from a high beaker into a low one, and nothing flows unprimed', () => {
    const w = createWorld();
    const hi = spawn(w, 'beaker250', 0, -300);
    const lo = spawn(w, 'beaker250', 300, 0);
    add(w, hi, 'water', 150);
    const t = tube(w, [0, -306], [300, -10]); // one end near the bottom of each beaker
    run(w, 10);
    expect(liquidVolumeML(lo.contents!)).toBeLessThan(0.5);
    t.primed = true;
    run(w, 30);
    expect(liquidVolumeML(lo.contents!)).toBeGreaterThan(40);
    expect(liquidVolumeML(hi.contents!)).toBeLessThan(110);
  });

  it('a siphon stops by itself once the levels are equal', () => {
    const w = createWorld();
    const a = spawn(w, 'beaker250', 0, 0);
    const b = spawn(w, 'beaker250', 300, 0);
    add(w, a, 'water', 200);
    const t = tube(w, [0, -6], [300, -6]);
    t.primed = true;
    run(w, 120);
    const va = liquidVolumeML(a.contents!);
    const vb = liquidVolumeML(b.contents!);
    expect(Math.abs(va - vb)).toBeLessThan(6);
  });
});

describe('cooling water', () => {
  it('a tap run through a loose tube fills a beaker', () => {
    const w = createWorld();
    const tap = spawn(w, 'tap', 0, 0, { level: 0.5 });
    const b = spawn(w, 'beaker600', 300, 0);
    tube(w, [tap, 'out'], [300, -20]);
    run(w, 10);
    expect(liquidVolumeML(b.contents!)).toBeGreaterThan(80); // 10 mL/s for 10 s
  });

  it('hosed condenser: distillate with the tap on, vapour escapes with it off', () => {
    const go = (tapOn: boolean) => {
      const w = createWorld();
      const { cond, recv } = still(w, 'water', 120, 470);
      const tap = spawn(w, 'tap', -300, 300, { level: tapOn ? 0.5 : 0 });
      const sink = spawn(w, 'sink', 600, 400);
      tube(w, [tap, 'out'], [cond, 'win']);
      tube(w, [cond, 'wout'], [sink, 'in']);
      for (let i = 0; i < 6 * 60 * 15; i++) stepWorld(w, 1 / 15);
      return { w, cond, got: liquidVolumeML(recv.contents!) };
    };
    const on = go(true);
    const off = go(false);
    expect(on.cond.plumbed).toBe(true);
    expect(on.got).toBeGreaterThan(5);
    expect(on.cond.condEff ?? 0).toBeGreaterThan(0.8);
    expect(off.got).toBeLessThan(on.got * 0.5);
    expect(off.w.events.some((e) => e.kind === 'escape')).toBe(true);
  });

  it('a clamped drain hose stops the cooling water', () => {
    const w = createWorld();
    const cond = spawn(w, 'condenser', 0, 0);
    const tap = spawn(w, 'tap', -300, 300, { level: 1 });
    tube(w, [tap, 'out'], [cond, 'win']);
    const drain = tube(w, [cond, 'wout'], [400, 300]);
    run(w, 2);
    expect(cond.coolFlow ?? 0).toBeGreaterThan(10);
    drain.pinched = true;
    run(w, 1);
    expect(cond.coolFlow).toBe(0);
    expect(cond.coolBlocked).toBe(true);
  });
});

describe('still head and vacuum', () => {
  it('a thermometer at the still head reads the vapour temperature, near 100 °C for water', () => {
    const w = createWorld();
    const { cond } = still(w, 'water', 120, 470);
    const th = spawn(w, 'thermometer', cond.x, cond.y);
    applyCommand(w, { type: 'drop', id: th.id });
    expect(th.attach).toBe(cond.id);
    for (let i = 0; i < 5 * 60 * 15; i++) stepWorld(w, 1 / 15);
    const r = buildSnapshot(w, null, 1, false, { count: 0, index: null }).objects.find((o) => o.id === th.id)!.reading!;
    const T = parseFloat(r);
    expect(T).toBeGreaterThan(95);
    expect(T).toBeLessThan(103);
    expect(cond.distilled ?? 0).toBeGreaterThan(1);
  });

  it('a trap flask between condenser and pump still pulls a vacuum and catches what gets past', () => {
    const w = createWorld();
    const { flask, cond } = still(w, 'water', 80, 343.15);
    const trap = spawn(w, 'rbf250', 500, 300, { seal: 'bung2' });
    const pump = spawn(w, 'vacpump', 800, 300, { on: true });
    tube(w, [cond, 'out'], [trap, 'in']);
    tube(w, [trap, 'out'], [pump, 'in']);
    for (let i = 0; i < 240 * 20; i++) stepWorld(w, 1 / 20);
    expect(P(flask)).toBeLessThan(0.3);
    expect(P(trap)).toBeLessThan(0.3);
    expect(flask.T).toBeLessThan(273.15 + 55);
  });
});
