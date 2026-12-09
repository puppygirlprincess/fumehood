import { describe, expect, it } from 'vitest';
import { liquidVolumeML } from '../src/sim/contents';
import { containerDef } from '../src/sim/equipment';
import { headPressure } from '../src/sim/physics';
import { storeVolume } from '../src/sim/tubing';
import { applyCommand, createWorld, headspaceL, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 1 / 30) {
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
function P(v: WObj) {
  return headPressure(v.contents!, v.T, headspaceL(v, containerDef(v.type)!));
}
function cylinder(w: World, gas: string, x: number): WObj {
  return spawn(w, 'gascyl', x, 200, { gasSub: gas, level: 0 });
}

describe('tubing', () => {
  it('CO₂ bubbled through limewater turns it milky', () => {
    const w = createWorld();
    const tt = spawn(w, 'testtube', 0, 0, { seal: 'bung2' });
    add(w, tt, 'limewater', 15);
    const cyl = cylinder(w, 'CO2', 200);
    connect(w, [cyl, 'out'], [tt, 'in']);
    cyl.level = 0.2;
    run(w, 20);
    expect(tt.contents!.solids.caco3?.n ?? 0).toBeGreaterThan(1e-4);
  });

  it('a vacuum pump boils water at room temperature and cools it', () => {
    const w = createWorld();
    const f = spawn(w, 'rbf250', 0, 0, { seal: 'bung2' });
    add(w, f, 'water', 50);
    const pump = spawn(w, 'vacpump', 300, 200, { on: true });
    const t = connect(w, [f, 'out'], [pump, 'in']);
    void t;
    // a shut cylinder valve plugs the dip tube
    const cyl = cylinder(w, 'N2', -200);
    connect(w, [cyl, 'out'], [f, 'in']);
    const T0 = f.T;
    run(w, 60);
    expect(P(f)).toBeLessThan(0.06);
    expect(f.T).toBeLessThan(T0 - 1); // evaporative cooling, limited by how fast the pump removes vapour
    expect(liquidVolumeML(f.contents!)).toBeLessThan(50);
  });

  it('a reaction inflates a balloon', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'bung2' });
    add(w, f, 'hcl_1m', 80);
    add(w, f, 'Mg', 0.3); // ≈ 12 mmol → ≈ 300 mL H₂
    const b = spawn(w, 'balloon', 0, -300);
    const cyl = cylinder(w, 'N2', -200); // valve shut: plugs the dip tube
    connect(w, [cyl, 'out'], [f, 'in']);
    connect(w, [f, 'out'], [b, 'in']);
    run(w, 120, 1 / 20);
    expect(storeVolume(b)).toBeGreaterThan(0.2);
    expect(b.store!.H2 ?? 0).toBeGreaterThan(0.004);
  });

  it('a hydrogen balloon floats once disconnected; a CO₂ one does not', () => {
    const w = createWorld();
    const res: number[] = [];
    for (const gas of ['H2', 'CO2']) {
      const b = spawn(w, 'balloon', gas === 'H2' ? 0 : 400, -300);
      const cyl = cylinder(w, gas, gas === 'H2' ? 0 : 400);
      const t = connect(w, [cyl, 'out'], [b, 'in']);
      cyl.level = 1;
      run(w, 60);
      cyl.level = 0;
      expect(storeVolume(b)).toBeGreaterThan(2);
      t.tube![1].link = undefined;
      t.tube![1].x += 100;
      const y0 = b.y;
      run(w, 3);
      res.push(y0 - b.y);
    }
    expect(res[0]).toBeGreaterThan(50);
    expect(res[1]).toBe(0);
  });

  it('a balloon held over a flame pops', () => {
    const w = createWorld();
    spawn(w, 'burner', 0, 200);
    const b = spawn(w, 'balloon', 0, 0, { store: { H2: 0.02 } });
    run(w, 1);
    expect(w.objects.includes(b)).toBe(false);
    expect(w.events.some((e) => e.title === 'Balloon popped')).toBe(true);
  });

  it('a gas syringe collects the gas a reaction makes', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'bung2' });
    add(w, f, 'hcl_1m', 50);
    const s = spawn(w, 'gassyringe', 300, -100);
    const cyl = cylinder(w, 'N2', -200);
    connect(w, [cyl, 'out'], [f, 'in']);
    connect(w, [f, 'out'], [s, 'in']);
    run(w, 3); // the added acid pushed some air across; start from an empty syringe
    s.store = {};
    add(w, f, 'Mg', 0.05); // ≈ 2 mmol → ≈ 50 mL H₂
    run(w, 90, 1 / 20);
    expect(storeVolume(s) * 1000).toBeGreaterThan(35);
    expect(storeVolume(s) * 1000).toBeLessThan(70);
  });

  it('ammonia fountain: water squirted into a flask of ammonia sucks the beaker up', () => {
    const w = createWorld();
    // round-bottomed, as in the real demonstration: the vacuum would implode a flat-bottomed flask
    const f = spawn(w, 'rbf250', 0, 0, { seal: 'bung2' });
    const cyl = cylinder(w, 'NH3', -200);
    connect(w, [cyl, 'out'], [f, 'in']);
    const beaker = spawn(w, 'beaker250', 300, 0);
    add(w, beaker, 'water', 150);
    const t = spawn(w, 'tubing', 0, -400);
    t.tube![0].link = { id: f.id, port: 'out' };
    t.tube![1].x = 300;
    t.tube![1].y = -10; // under the water in the beaker
    cyl.level = 1;
    run(w, 40); // flush the air out through the beaker
    cyl.level = 0;
    add(w, f, 'water', 3);
    const before = liquidVolumeML(f.contents!);
    run(w, 20);
    expect(liquidVolumeML(f.contents!)).toBeGreaterThan(before + 5);
    expect(w.events.some((e) => e.kind === 'suckback')).toBe(true);
  });

  it('pressurising a clamped flask from a cylinder bursts it', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'bung2' });
    const cyl = cylinder(w, 'N2', -200);
    cyl.reg = 4;
    cyl.level = 1;
    const cyl2 = cylinder(w, 'N2', 200); // closed: plugs the outlet
    connect(w, [cyl, 'out'], [f, 'in']);
    connect(w, [cyl2, 'out'], [f, 'out']);
    run(w, 30);
    expect(w.events.some((e) => e.kind === 'stopper' || e.kind === 'explosion')).toBe(true);
  });

  it('vacuum distillation: a pump on the condenser outlet lowers the boiling point', () => {
    const w = createWorld();
    const f = spawn(w, 'rbf250', 0, 0);
    add(w, f, 'water', 80);
    f.chips = true;
    spawn(w, 'mantle', 0, 60, { on: true, setpoint: 343.15 });
    applyCommand(w, { type: 'drop', id: f.id });
    const cond = spawn(w, 'condenser', 0, 0, { angle: 0.45 });
    const rim = f.y - 140;
    cond.x = f.x;
    cond.y = rim;
    applyCommand(w, { type: 'drop', id: cond.id });
    expect(cond.attach).toBe(f.id);
    const recv = spawn(w, 'beaker250', 0, 0);
    void recv;
    const pump = spawn(w, 'vacpump', 600, 300, { on: true });
    connect(w, [cond, 'out'], [pump, 'in']);
    let boiled = 0;
    for (let i = 0; i < 240 * 20; i++) {
      stepWorld(w, 1 / 20);
      if (f.boiling) boiled++;
    }
    expect(P(f)).toBeLessThan(0.3);
    expect(f.T).toBeLessThan(273.15 + 50); // the mantle is at 70 °C but the water boils far below 100 °C
    expect(liquidVolumeML(f.contents!)).toBeLessThan(77);
    expect(boiled).toBeGreaterThan(100);
  });
});

describe('pressure cap with gas ports', () => {
  it('a locked cap takes gas from a cylinder through tubing, holds it past the stopper limit, and dissolves acetylene in DMF', () => {
    const w = createWorld();
    const v = spawn(w, 'glasspressure', 0, 0);
    expect(v.seal).toBe('gascap');
    add(w, v, 'dmf', 60);
    const cyl = cylinder(w, 'C2H2', 250);
    connect(w, [cyl, 'out'], [v, 'in']);
    cyl.level = 0.3;
    run(w, 30);
    expect(w.objects.includes(v)).toBe(true);
    expect(v.contents!.mol.C2H2 ?? 0).toBeGreaterThan(0.005);
    // unconnected ports stay shut: a closed cap does not vent
    const u = spawn(w, 'glasspressure', 600, 0);
    add(w, u, 'water', 40);
    u.T = 380;
    run(w, 5);
    expect(P(u)).toBeGreaterThan(1.05);
    expect(w.objects.includes(u)).toBe(true);
  });
});

describe('cylinder regulator bypass', () => {
  it('with the regulator bypassed the glass vessel is driven past its rating and shatters', () => {
    const w = createWorld();
    const v = spawn(w, 'glasspressure', 0, 0);
    const cyl = cylinder(w, 'N2', 250);
    connect(w, [cyl, 'out'], [v, 'in']);
    cyl.level = 0.6;
    run(w, 20);
    expect(P(v)).toBeLessThan(2.5);
    expect(w.objects.includes(v)).toBe(true);
    const w2 = createWorld();
    const v2 = spawn(w2, 'glasspressure', 0, 0);
    const cyl2 = cylinder(w2, 'N2', 250);
    cyl2.bypass = true;
    connect(w2, [cyl2, 'out'], [v2, 'in']);
    cyl2.level = 1;
    run(w2, 240);
    expect(w2.objects.includes(v2)).toBe(false);
  });
  it('a bypassed cylinder fills the 200 atm sapphire cell far past regulator pressure', () => {
    const w = createWorld();
    const v = spawn(w, 'viewcell', 0, 0);
    const cyl = cylinder(w, 'N2', 250);
    cyl.bypass = true;
    connect(w, [cyl, 'out'], [v, 'in']);
    cyl.level = 1;
    run(w, 60);
    expect(P(v)).toBeGreaterThan(10);
  });
});

describe('gas phase changes', () => {
  it('CO2 squeezed in a bypassed cylinder line liquefies in the sapphire cell near 60 atm', () => {
    const w = createWorld();
    const v = spawn(w, 'viewcell', 0, 0);
    const cyl = cylinder(w, 'CO2', 250);
    cyl.bypass = true;
    connect(w, [cyl, 'out'], [v, 'in']);
    cyl.level = 1;
    run(w, 240);
    expect(w.objects.includes(v)).toBe(true);
    expect(v.contents!.org.CO2 ?? 0).toBeGreaterThan(0.01);
    expect(P(v)).toBeGreaterThan(40);
    expect(P(v)).toBeLessThan(80);
  });
  it('propane in a bath of dry ice and acetone condenses to a liquid and boils again when warmed', () => {
    const w = createWorld();
    spawn(w, 'drybath', 0, 200);
    const v = spawn(w, 'glasspressure', 0, 190);
    const gas = (preset: string, mL: number) => applyCommand(w, { type: 'reagent', preset, amount: mL, target: v.id, x: 0, y: 0 });
    gas('propane', 500);
    run(w, 400, 0.25);
    expect(v.contents!.org.propane ?? 0).toBeGreaterThan(0.005);
    applyCommand(w, { type: 'move', id: v.id, x: 900, y: 190, angle: 0 });
    v.T = 295;
    run(w, 200, 0.25);
    expect(v.contents!.org.propane ?? 0).toBeLessThan(0.002);
  });
});
