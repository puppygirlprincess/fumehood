import { describe, expect, it } from 'vitest';
import { containerDef } from '../src/sim/equipment';
import { headPressure } from '../src/sim/physics';
import { applyCommand, createWorld, headspaceL, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

const run = (w: World, s: number, dt = 1 / 20) => { for (let i = 0; i < Math.round(s / dt); i++) stepWorld(w, dt); };
const add = (w: World, v: WObj, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
function tube(w: World, a: [WObj, string], b: [WObj, string]) {
  const t = spawn(w, 'tubing', 0, -800);
  t.tube![0].link = { id: a[0].id, port: a[1] };
  t.tube![1].link = { id: b[0].id, port: b[1] };
  return t;
}
const P = (v: WObj) => headPressure(v.contents!, v.T, headspaceL(v, containerDef(v.type)!));
const water = (v: WObj) => v.contents!.W * 18.015;

function damp(pumped: boolean, heated: boolean) {
  const w = createWorld();
  const oven = spawn(w, 'vacoven', 0, 0, { on: heated, setpoint: 323.15 });
  add(w, oven, 'caco3', 20);
  add(w, oven, 'water', 8);
  if (pumped) {
    const pump = spawn(w, 'vacpump', 600, 0, { on: true });
    tube(w, [oven, 'out'], [pump, 'in']);
  }
  run(w, 600);
  return oven;
}

describe('vacuum drying oven', () => {
  it('starts sealed with a gas-ported lid and a heater', () => {
    const w = createWorld();
    const o = spawn(w, 'vacoven', 0, 0);
    expect(o.seal).toBe('gascap');
    expect(o.on).toBe(false);
    expect(o.setpoint).toBeGreaterThan(300);
  });
  it('the element warms the chamber to the set temperature', () => {
    const o = damp(false, true);
    expect(o.T).toBeGreaterThan(273.15 + 40);
    expect(o.T).toBeLessThan(273.15 + 60);
  });
  it('pumped down, the chamber drops well below atmospheric pressure', () => {
    const o = damp(true, true);
    expect(P(o)).toBeLessThan(0.3);
  });
  it('under vacuum and warmth the damp solid dries; sealed or cold, it stays damp', () => {
    const dried = damp(true, true);
    const sealedHot = damp(false, true);
    const coldPumped = damp(true, false);
    expect(water(dried)).toBeLessThan(0.5);
    expect(dried.contents!.solids.caco3?.n ?? 0).toBeGreaterThan(0.19);
    expect(water(sealedHot)).toBeGreaterThan(water(dried) + 3);
    expect(water(coldPumped)).toBeGreaterThan(water(dried) + 3);
  });
});

describe('freeze dryer', () => {
  const sample = (pumped: boolean) => {
    const w = createWorld();
    const fd = spawn(w, 'freezedryer', 0, 0, { on: true, setpoint: 233.15 });
    add(w, fd, 'water', 10);
    add(w, fd, 'caco3', 2);
    run(w, 300);
    const frozen = { T: fd.T, ice: (fd.contents!.solids.ice?.n ?? 0) * 18.015 };
    if (pumped) {
      const pump = spawn(w, 'vacpump', 600, 0, { on: true });
      tube(w, [fd, 'out'], [pump, 'in']);
    }
    fd.setpoint = 263.15;
    run(w, 1200);
    return { fd, frozen, ice: (fd.contents!.solids.ice?.n ?? 0) * 18.015, trap: (fd.trap ?? 0) * 18.015 };
  };
  it('the chilled shelf freezes the sample solid', () => {
    const { frozen } = sample(false);
    expect(frozen.T).toBeLessThan(273.15 - 25);
    expect(frozen.ice).toBeGreaterThan(9);
  });
  it('under vacuum the ice sublimes away into the cold trap, conserving the water', () => {
    const { fd, ice, trap } = sample(true);
    expect(P(fd)).toBeLessThan(0.05);
    expect(ice).toBeLessThan(7);
    expect(trap).toBeGreaterThan(3);
    expect(ice + trap).toBeGreaterThan(9.3);
    expect(ice + trap).toBeLessThan(10.3);
    expect(fd.contents!.solids.caco3.n).toBeGreaterThan(0.019);
    expect(fd.contents!.W).toBeLessThan(0.01);
  });
  it('without the pump the ice stays put', () => {
    const { ice } = sample(false);
    expect(ice).toBeGreaterThan(9);
  });
});

describe('freeze drying a solution', () => {
  it('leaves the solute behind as a dry solid powder that does not melt away', () => {
    const w = createWorld();
    const fd = spawn(w, 'freezedryer', 0, 0, { on: true, setpoint: 233.15 });
    add(w, fd, 'nacl_1m', 10);
    run(w, 300);
    const pump = spawn(w, 'vacpump', 600, 0, { on: true });
    tube(w, [fd, 'out'], [pump, 'in']);
    fd.setpoint = 263.15;
    run(w, 3600);
    fd.setpoint = 293.15;
    run(w, 600);
    const c = fd.contents!;
    expect(c.W).toBeLessThan(0.01);
    expect(c.solids.ice?.n ?? 0).toBeLessThan(0.01);
    expect(c.solids.nacl.n).toBeGreaterThan(0.0095);
  });
});

describe('sublime now', () => {
  it('moves all the ice to the trap at once and leaves the solute as dry powder', () => {
    const w = createWorld();
    const fd = spawn(w, 'freezedryer', 0, 0, { on: true, setpoint: 233.15 });
    add(w, fd, 'nacl_1m', 10);
    run(w, 300);
    applyCommand(w, { type: 'set', id: fd.id, key: 'sublimeNow', value: true });
    const c = fd.contents!;
    expect(c.solids.ice?.n ?? 0).toBe(0);
    expect((fd.trap ?? 0) * 18.015).toBeGreaterThan(9);
    expect(c.solids.nacl.n).toBeGreaterThan(0.0095);
    fd.setpoint = 293.15;
    run(w, 300);
    expect(c.W).toBeLessThan(0.01);
    expect(c.solids.nacl.n).toBeGreaterThan(0.0095);
  });
});
