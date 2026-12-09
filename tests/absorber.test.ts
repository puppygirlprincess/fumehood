import { describe, expect, it } from 'vitest';
import { pH } from '../src/sim/aqueous';
import { liquidVolumeML } from '../src/sim/contents';
import { containerDef } from '../src/sim/equipment';
import { linkAt, portsOf } from '../src/sim/tubing';
import { createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 1 / 30) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
function connect(w: World, a: [WObj, string], b: [WObj, string]): WObj {
  const t = spawn(w, 'tubing', 0, -500);
  t.tube![0].link = { id: a[0].id, port: a[1] };
  t.tube![1].link = { id: b[0].id, port: b[1] };
  return t;
}

/** Gas `gas` into the bottom of the column, treated gas into a balloon; optionally water from a tap at the top. */
function rig(gas: string, water: boolean) {
  const w = createWorld();
  const col = spawn(w, 'absorber', 0, 0);
  const cyl = spawn(w, 'gascyl', -300, 200, { gasSub: gas, level: 0 });
  const bal = spawn(w, 'balloon', 300, -100);
  const catchBeaker = spawn(w, 'beaker250', 300, 400);
  connect(w, [cyl, 'out'], [col, 'in']);
  connect(w, [col, 'out'], [bal, 'in']);
  const dr = spawn(w, 'tubing', 0, -500);
  dr.tube![0].link = { id: col.id, port: 'drain' };
  dr.tube![1].x = 300; // loose end hanging in the beaker
  dr.tube![1].y = 380;
  if (water) {
    const tap = spawn(w, 'tap', -300, 600, { level: 0.5 });
    connect(w, [tap, 'out'], [col, 'lin']);
  }
  cyl.level = 0.5;
  return { w, col, cyl, bal, catchBeaker };
}

describe('packed absorption column', () => {
  it('has gas in/out, a liquid inlet at the top and a drain', () => {
    const w = createWorld();
    const col = spawn(w, 'absorber', 0, 0);
    expect(containerDef('absorber')!.absorber).toBeTruthy();
    expect(col.seal).toBe('gascap');
    const names = portsOf(col).map((p) => p.name);
    expect(names).toEqual(['in', 'out', 'lin', 'drain']);
    const lin = portsOf(col).find((p) => p.name === 'lin')!;
    const gin = portsOf(col).find((p) => p.name === 'in')!;
    expect(lin.pos[1]).toBeLessThan(gin.inner![1] - 100); // top vs bottom
    void linkAt;
  });

  it('HCl with water fed at the top ends up in the sump, and far less leaves than through a dry column', () => {
    const wet = rig('hcl', true);
    const dry = rig('hcl', false);
    run(wet.w, 60, 1 / 20);
    run(dry.w, 60, 1 / 20);
    const out = (r: typeof wet) => r.bal.store?.hcl ?? 0;
    // sump holds the acid: sump or the catch beaker (the weir passes the excess on)
    const acidic = (r: typeof wet) => liquidVolumeML(r.col.contents!) + liquidVolumeML(r.catchBeaker.contents!);
    expect(acidic(wet)).toBeGreaterThan(50);
    expect(out(dry)).toBeGreaterThan(0.005);
    expect(out(wet)).toBeLessThan(out(dry) * 0.1);
    // the water that ran through carries the HCl as hydrochloric acid
    const h = (r: typeof wet) => (r.col.contents!.mol.hcl ?? 0) + (r.catchBeaker.contents!.mol.hcl ?? 0);
    void h;
    const sump = wet.col.contents!;
    expect(pH(sump)).toBeLessThan(4); // hydrochloric acid
    expect(sump.gas.hcl ?? 0).toBeLessThan(1e-3);
  });

  it('ammonia is scrubbed: the sump turns alkaline and the weir drains the excess to a beaker', () => {
    const wet = rig('NH3', true);
    run(wet.w, 60, 1 / 20);
    expect(wet.bal.store?.NH3 ?? 0).toBeLessThan(2e-3);
    expect(liquidVolumeML(wet.catchBeaker.contents!)).toBeGreaterThan(30);
    expect(liquidVolumeML(wet.col.contents!)).toBeLessThan(260); // held at the weir
    expect(pH(wet.col.contents!)).toBeGreaterThan(10); // ammonia solution
    const nh3Total = (c: WObj) => (c.contents!.mol.NH3 ?? 0) + (c.contents!.mol.nh3 ?? 0) + (c.contents!.mol.NH4OH ?? 0);
    void nh3Total;
  });

  it('without liquid at the top the column passes the gas through', () => {
    const dry = rig('NH3', false);
    run(dry.w, 30, 1 / 20);
    expect(dry.bal.store?.NH3 ?? 0).toBeGreaterThan(0.002);
    expect(liquidVolumeML(dry.col.contents!)).toBeLessThan(1);
  });
});
