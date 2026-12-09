import { describe, expect, it } from 'vitest';
import { portsOf } from '../src/sim/tubing';
import { chamberAt, chamberPressure } from '../src/sim/chamber';
import { chamberVolumeL, EQUIP, type DeviceDef } from '../src/sim/equipment';
import { applyCommand, createWorld, spawn, stepWorld, type WObj, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const def = EQUIP.get('chamber') as DeviceDef;
const frac = (o: WObj, id: string) => { const n = Object.values(o.store!).reduce((a, x) => a + x, 0); return n > 0 ? (o.store![id] ?? 0) / n : 0; };

const setup = () => {
  const w = createWorld();
  const c = spawn(w, 'chamber', 0, 0);
  return { w, c };
};

describe('environmental chamber', () => {
  it('starts as a closed volume of room air', () => {
    const { c } = setup();
    expect(chamberPressure(c, def)).toBeCloseTo(1, 1);
    expect(frac(c, 'N2')).toBeCloseTo(0.79, 2);
  });

  it('can be resized, and the volume follows', () => {
    const { c } = setup();
    const v0 = chamberVolumeL(c, def);
    c.cw = 1000;
    c.ch = 600;
    expect(chamberVolumeL(c, def)).toBeGreaterThan(v0 * 2.5);
  });

  it('pumps down to the set pressure and purges to the chosen gas', () => {
    const { w, c } = setup();
    c.on = true;
    c.setP = 0.05;
    c.fillGas = 'Ar';
    run(w, 180);
    expect(chamberPressure(c, def)).toBeGreaterThan(0.045);
    expect(chamberPressure(c, def)).toBeLessThan(0.06);
    expect(frac(c, 'Ar')).toBeGreaterThan(0.97);
    // and back up to 3 atm of nitrogen
    c.setP = 3;
    c.fillGas = 'N2';
    run(w, 400);
    expect(chamberPressure(c, def)).toBeGreaterThan(2.8);
    expect(chamberPressure(c, def)).toBeLessThan(3.2);
    expect(frac(c, 'N2')).toBeGreaterThan(0.95);
  });

  it('heats and chills to the set temperature, and drifts back to room conditions when off', () => {
    const { w, c } = setup();
    c.on = true;
    c.setpoint = 373.15;
    run(w, 400);
    expect(c.plateT!).toBeGreaterThan(368);
    c.setpoint = 253.15;
    run(w, 800);
    expect(c.plateT!).toBeLessThan(258);
    c.on = false;
    c.sealed = false;
    run(w, 3000);
    expect(Math.abs(c.plateT! - 295.15)).toBeLessThan(4);
  });

  it('is sealed tight by default and holds gas and pressure with the controller off', () => {
    const { w, c } = setup();
    c.on = true;
    c.setP = 0.2;
    c.fillGas = 'Ar';
    run(w, 120);
    c.on = false;
    const P0 = chamberPressure(c, def);
    run(w, 600);
    expect(Math.abs(chamberPressure(c, def) - P0)).toBeLessThan(0.01);
    expect(frac(c, 'Ar')).toBeGreaterThan(0.95);
    // seal off: it leaks back to room air
    c.sealed = false;
    run(w, 300);
    expect(chamberPressure(c, def)).toBeGreaterThan(0.95);
    expect(frac(c, 'Ar')).toBeLessThan(0.05);
  });

  it('has optional gas in / out ports that move gas through tubing', () => {
    const { w, c } = setup();
    c.cw = 200;
    c.ch = 160; // a small chamber so the cylinder's trickle shows
    const ports = portsOf(c).map((p) => p.name);
    expect(ports).toEqual(['gin', 'gout']);
    // a nitrogen cylinder on the gas-in port pressurises the sealed chamber; a pump on gas-out evacuates it
    const cyl = spawn(w, 'gascyl', -700, 0, { gasSub: 'N2', level: 0.5, reg: 2 });
    const t = spawn(w, 'tubing', 0, -800);
    t.tube![0].link = { id: cyl.id, port: 'out' };
    t.tube![1].link = { id: c.id, port: 'gin' };
    run(w, 60);
    expect(chamberPressure(c, def)).toBeGreaterThan(1.15);
    applyCommand(w, { type: 'remove', id: t.id });
    const pump = spawn(w, 'vacpump', 900, 0, { on: true });
    const t2 = spawn(w, 'tubing', 0, -800);
    t2.tube![0].link = { id: c.id, port: 'gout' };
    t2.tube![1].link = { id: pump.id, port: 'in' };
    run(w, 400);
    expect(chamberPressure(c, def)).toBeLessThan(0.5);
  });

  it('an open vessel inside breathes the chamber gas', () => {
    const { w, c } = setup();
    const f = spawn(w, 'beaker100', 0, -34);
    c.on = true;
    c.fillGas = 'Ar';
    run(w, 240);
    const g = f.contents!.gas;
    const n = Object.values(g).reduce((a, x) => a + x, 0);
    expect((g.Ar ?? 0) / n).toBeGreaterThan(0.85);
    expect((g.O2 ?? 0) / n).toBeLessThan(0.05);
  });

  it('a vessel outside the chamber is unaffected', () => {
    const { w, c } = setup();
    const out = spawn(w, 'beaker100', 2000, 0);
    c.on = true;
    c.setP = 0.01;
    c.fillGas = 'Ar';
    run(w, 120);
    expect(out.contents!.gas.Ar ?? 0).toBe(0);
  });

  it('water boils well below 100 °C in a rough vacuum', () => {
    const { w, c } = setup();
    const f = spawn(w, 'beaker250', 0, -34);
    add(w, f.id, 'water', 100);
    f.chips = true;
    c.on = true;
    c.setP = 0.015; // ~15 mbar: water boils near 13 °C, so room-temperature water boils at once
    let boiled = false;
    for (let i = 0; i < 4 * 240; i++) {
      stepWorld(w, 0.25);
      if (f.boiling) boiled = true;
    }
    expect(boiled).toBe(true);
    expect(f.T).toBeLessThan(310);
  });

  it('a stoppered flask is pushed on by the pressure difference when the chamber is evacuated', () => {
    const { w, c } = setup();
    const f = spawn(w, 'erlenmeyer250', 0, -34, { seal: 'stopper' });
    c.on = true;
    c.setP = 0.01;
    run(w, 120);
    expect(f.seal === 'stopper' && w.objects.includes(f)).toBe(false);
  });

  it('metal sees the chamber atmosphere: oxygen only where the chamber holds some', () => {
    const { w, c } = setup();
    expect(chamberAt(w, 0, -60)!.xO2).toBeCloseTo(0.21, 2);
    c.on = true;
    c.fillGas = 'Ar';
    run(w, 200);
    expect(chamberAt(w, 0, -60)!.xO2).toBeLessThan(0.01);
    expect(chamberAt(w, 5000, -60)).toBeNull();
  });
});
