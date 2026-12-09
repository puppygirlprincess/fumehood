import { describe, expect, it, vi } from 'vitest';
vi.setConfig({ testTimeout: 60000 });
import { SUB } from '../src/chem/registry';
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
const grams = (rc: Record<string, number> | undefined, id: string) => (rc?.[id] ?? 0) * (SUB.get(id)?.mm ?? 18.015);

function evaporate(pumped: boolean, on: boolean) {
  const w = createWorld();
  const rv = spawn(w, 'rotavap', 0, 0, { on, setpoint: 323.15 });
  add(w, rv, 'ethanol', 40);
  add(w, rv, 'caco3', 2);
  if (pumped) {
    const pump = spawn(w, 'vacpump', 600, 0, { on: true });
    tube(w, [rv, 'out'], [pump, 'in']);
  }
  run(w, 900);
  return { w, rv };
}

describe('rotary evaporator', () => {
  it('starts sealed with a gas-ported lid and a bath heater', () => {
    const rv = spawn(createWorld(), 'rotavap', 0, 0);
    expect(rv.seal).toBe('gascap');
    expect(rv.on).toBe(false);
  });
  it('under vacuum and a warm bath the solvent goes into the receiver and the solid stays in the flask', () => {
    const { rv } = evaporate(true, true);
    expect(P(rv)).toBeLessThan(0.3);
    expect(grams(rv.recv, 'ethanol')).toBeGreaterThan(20);
    const left = (rv.contents!.mol.ethanol ?? 0) * 46.07;
    expect(left).toBeLessThan(10);
    expect(left + grams(rv.recv, 'ethanol')).toBeGreaterThan(25);
    expect(left + grams(rv.recv, 'ethanol')).toBeLessThan(33);
    expect(rv.contents!.solids.caco3.n).toBeGreaterThan(0.0195);
  });
  it('with the bath off nothing is collected', () => {
    const { rv } = evaporate(true, false);
    expect(grams(rv.recv, 'ethanol')).toBeLessThan(5);
  });
  it('the receiver can be emptied', () => {
    const { w, rv } = evaporate(true, true);
    expect(grams(rv.recv, 'ethanol')).toBeGreaterThan(0);
    applyCommand(w, { type: 'set', id: rv.id, key: 'emptyRecv', value: true });
    expect(grams(rv.recv, 'ethanol')).toBe(0);
  });
});
