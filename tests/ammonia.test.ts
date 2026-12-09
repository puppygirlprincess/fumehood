import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const solid = (v: WObj, id: string) => { const s = v.contents!.solids[id]; return s ? s.n + s.nl : 0; };
const coldNH3 = () => {
  const w = createWorld();
  const f = spawn(w, 'beaker100', 0, 0);
  f.contents!.org.NH3 = 1.0; // about 25 mL of liquid ammonia
  f.T = 225;
  return { w, f, hold: (s: number) => { for (let i = 0; i < s / 0.25; i++) { f.T = 225; stepWorld(w, 0.25); } } };
};

describe('lithium, ammonia and iodine', () => {
  it('lithium and iodine combine to lithium iodide', () => {
    const w = createWorld();
    const f = spawn(w, 'beaker100', 0, 0);
    add(w, f.id, 'Li', 0.5);
    add(w, f.id, 'I2', 3);
    for (let i = 0; i < 400; i++) stepWorld(w, 0.25);
    expect(solid(f, 'lii')).toBeGreaterThan(0.01);
  });

  it('lithium dissolves in liquid ammonia as the blue solution', () => {
    const { w, f, hold } = coldNH3();
    add(w, f.id, 'Li', 0.2);
    hold(10);
    expect(f.contents!.org.li_nh3 ?? 0).toBeGreaterThan(0.02);
    expect(solid(f, 'Li')).toBeLessThan(1e-3);
  });

  it('iodine discharges the lithium–ammonia solution to lithium iodide', () => {
    const { w, f, hold } = coldNH3();
    add(w, f.id, 'Li', 0.2);
    hold(10);
    add(w, f.id, 'I2', 2);
    hold(10);
    expect(solid(f, 'lii')).toBeGreaterThan(0.015);
  });

  it('iron turns the solution into lithium amide and hydrogen', () => {
    const { w, f, hold } = coldNH3();
    add(w, f.id, 'Li', 0.2);
    add(w, f.id, 'Fe', 1);
    hold(300);
    expect(solid(f, 'linh2')).toBeGreaterThan(0.01);
  });

  it('iodine in concentrated ammonia gives nitrogen triiodide, which goes off when dry and moved', () => {
    const w = createWorld();
    const g = spawn(w, 'beaker100', 0, 0);
    add(w, g.id, 'nh3_conc', 20);
    add(w, g.id, 'I2', 2);
    for (let i = 0; i < 240; i++) stepWorld(w, 0.25);
    expect(solid(g, 'ni3')).toBeGreaterThan(0.002);
    // still wet: moving it does nothing
    g.x += 60; stepWorld(w, 0.05); g.x += 60; stepWorld(w, 0.05);
    expect(solid(g, 'ni3')).toBeGreaterThan(0.002);
    for (let i = 0; i < 80; i++) stepWorld(w, 0.25); // let the beaker settle
    // dried out (as if filtered off and left to dry), it sits there until touched
    const c = g.contents!;
    c.W = 0; c.ions = {}; c.mol = {}; c.org = {}; c.TOTH = 0; c.sys = {};
    for (let i = 0; i < 20; i++) stepWorld(w, 0.25);
    expect(solid(g, 'ni3')).toBeGreaterThan(0.002);
    g.x += 60; stepWorld(w, 0.05); g.x += 60; stepWorld(w, 0.05);
    expect(solid(g, 'ni3')).toBe(0);
    expect(w.events.some((e) => e.kind === 'detonation')).toBe(true);
    expect(w.objects.includes(g)).toBe(true); // a gram only cracks, it does not break the beaker
  });
});
