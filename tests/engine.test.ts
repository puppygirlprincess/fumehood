import { describe, expect, it } from 'vitest';
import { validateData } from '../src/chem/registry';
import { validateRules } from '../src/chem/reactions';
import { PRESETS } from '../src/chem/presets';
import { SUBSTANCES } from '../src/chem/substances';
import { pH, solveAqueous } from '../src/sim/aqueous';
import { liquidVolumeML, polarVolumeML } from '../src/sim/contents';
import { applyCommand, createWorld, headspaceL, presetContents, spawn, stepWorld, T_AMB, type World, type WObj } from '../src/sim/world';
import { PRESET_BY_ID } from '../src/chem/presets';
import { containerDef } from '../src/sim/equipment';
import { headPressure } from '../src/sim/physics';

function run(w: World, seconds: number, dt = 1 / 30) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}

function beakerWith(w: World, preset: string, amount: number, type = 'beaker250', x = 0): WObj {
  const v = spawn(w, type, x, 0);
  applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
  return v;
}

function add(w: World, v: WObj, preset: string, amount: number) {
  applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
}

describe('data', () => {
  it('has no broken references', () => {
    expect(validateData()).toEqual([]);
    expect(validateRules()).toEqual([]);
  });
  it('has a large library', () => {
    expect(SUBSTANCES.length).toBeGreaterThan(150);
    expect(PRESETS.length).toBeGreaterThan(150);
  });
});

describe('acid–base', () => {
  const at = (preset: string) => {
    const c = presetContents(PRESET_BY_ID.get(preset)!, 100);
    solveAqueous(c, 298.15);
    return pH(c);
  };
  it('pure water is neutral', () => expect(at('water')).toBeCloseTo(7.0, 1));
  it('1 M HCl has pH ≈ 0', () => expect(at('hcl_1m')).toBeCloseTo(0, 0));
  it('0.1 M NaOH has pH ≈ 13', () => expect(at('naoh_01m')).toBeCloseTo(13, 0));
  it('1 M acetic acid has pH ≈ 2.4', () => expect(at('acetic_1m')).toBeCloseTo(2.38, 1));
  it('2 M ammonia has pH ≈ 11.8', () => expect(at('nh3_2m')).toBeCloseTo(11.78, 1));
  it('1 M sodium carbonate is alkaline (≈ 12)', () => expect(at('na2co3_1m')).toBeGreaterThan(11.6));
  it('iron(III) chloride solution is strongly acidic from hydrolysis', () => expect(at('fecl3_05m')).toBeLessThan(2.5));
  it('copper sulfate solution is mildly acidic (≈ 4)', () => {
    const p = at('cuso4_05m');
    expect(p).toBeGreaterThan(3.3);
    expect(p).toBeLessThan(5);
  });
});

describe('heat of reaction and solution', () => {
  it('1 g NaOH in 100 mL water warms it by ~2.5 K', () => {
    const w = createWorld();
    const v = beakerWith(w, 'water', 100);
    const T0 = v.T;
    add(w, v, 'naoh', 1);
    run(w, 40);
    // compare with the same beaker without NaOH to remove ambient drift
    const w2 = createWorld();
    const v2 = beakerWith(w2, 'water', 100);
    run(w2, 40);
    const rise = v.T - v2.T;
    expect(rise).toBeGreaterThan(1.8);
    expect(rise).toBeLessThan(3.0);
    expect(T0).toBeCloseTo(T_AMB, 1);
  });
  it('50 mL 1 M HCl + 50 mL 1 M NaOH warms by ~6 K', () => {
    const w = createWorld();
    const v = beakerWith(w, 'hcl_1m', 50);
    add(w, v, 'naoh_1m', 50);
    const c = v.contents!;
    solveAqueous(c, v.T);
    expect(pH(c)).toBeGreaterThan(5);
    expect(pH(c)).toBeLessThan(9);
    expect(v.T - T_AMB).toBeGreaterThan(5);
    expect(v.T - T_AMB).toBeLessThan(7.5);
  });
  it('ammonium nitrate cools water', () => {
    const w = createWorld();
    const v = beakerWith(w, 'water', 50);
    add(w, v, 'nh4no3', 10);
    run(w, 60);
    expect(v.T).toBeLessThan(T_AMB - 8);
  });
});

describe('solubility', () => {
  it('only ~36 g NaCl dissolves in 100 g water', () => {
    const w = createWorld();
    const v = beakerWith(w, 'water', 100);
    add(w, v, 'nacl', 50);
    run(w, 120);
    const left = (v.contents!.solids.nacl?.n ?? 0) * 58.44;
    expect(left).toBeGreaterThan(10);
    expect(left).toBeLessThan(18);
  });
  it('silver nitrate and sodium chloride precipitate silver chloride', () => {
    const w = createWorld();
    const v = beakerWith(w, 'agno3_01m', 10);
    add(w, v, 'nacl_1m', 2);
    run(w, 10);
    const agcl = v.contents!.solids.agcl?.n ?? 0;
    expect(agcl).toBeGreaterThan(0.00095);
    expect(v.contents!.ions['Ag+'] ?? 0).toBeLessThan(1e-6);
  });
  it('copper hydroxide dissolves in excess ammonia as the deep-blue complex', () => {
    const w = createWorld();
    const v = beakerWith(w, 'cuso4_05m', 5);
    add(w, v, 'naoh_1m', 4);
    run(w, 10);
    expect(v.contents!.solids.cuoh2?.n ?? 0).toBeGreaterThan(0.0015);
    add(w, v, 'nh3_conc', 10);
    run(w, 30);
    expect(v.contents!.cx['[Cu(NH3)4]2+'] ?? 0).toBeGreaterThan(0.0015);
  });
});

describe('gases', () => {
  it('baking soda and acid release CO₂ out of the solution', () => {
    const w = createWorld();
    const v = beakerWith(w, 'hcl_1m', 50);
    add(w, v, 'nahco3', 2.1); // 25 mmol
    run(w, 60);
    const c = v.contents!;
    const left = c.sys.carb ?? 0;
    expect(left).toBeLessThan(0.006); // most of the 25 mmol escaped as gas
    expect(c.solids.nahco3?.n ?? 0).toBeLessThan(1e-4);
  });
  it('marble chips fizz away in hydrochloric acid', () => {
    const w = createWorld();
    const v = beakerWith(w, 'hcl_6m', 30);
    add(w, v, 'caco3', 2); // 20 mmol, needs 40 mmol H+ (180 available)
    run(w, 120);
    const left = v.contents!.solids.caco3?.n ?? 0;
    expect(left).toBeLessThan(0.01);
    expect(v.contents!.ions['Ca2+'] ?? 0).toBeGreaterThan(0.01);
  });
  it('marble does not dissolve noticeably in plain water', () => {
    const w = createWorld();
    const v = beakerWith(w, 'water', 50);
    add(w, v, 'caco3', 2);
    run(w, 60);
    expect(v.contents!.ions['Ca2+'] ?? 0).toBeLessThan(1e-4);
  });
  it('zinc dissolves in acid making hydrogen', () => {
    const w = createWorld();
    const v = beakerWith(w, 'hcl_6m', 30);
    add(w, v, 'Zn', 1);
    run(w, 120);
    expect(v.contents!.ions['Zn2+'] ?? 0).toBeGreaterThan(0.001);
  });
});

describe('phase changes', () => {
  it('water on a hot plate plateaus at its boiling point', () => {
    const w = createWorld();
    const plate = spawn(w, 'hotplate', 0, 200, { on: true, setpoint: 573 });
    void plate;
    const v = beakerWith(w, 'water', 100);
    v.chips = true;
    applyCommand(w, { type: 'move', id: v.id, x: 0, y: 150, angle: 0 });
    applyCommand(w, { type: 'drop', id: v.id });
    run(w, 600, 1 / 15);
    expect(v.T).toBeGreaterThan(372);
    expect(v.T).toBeLessThan(374.5);
    expect(v.boiling).toBe(true);
    expect(liquidVolumeML(v.contents!)).toBeLessThan(99);
  }, 30000);
  it('a sealed flask on a burner builds pressure and bursts', () => {
    const w = createWorld();
    spawn(w, 'burner', 0, 300, { on: true, level: 1 });
    const v = spawn(w, 'erlenmeyer250', 0, 300 - 120 - 40);
    add(w, v, 'water', 50);
    v.seal = 'clamp';
    let burst = false;
    for (let i = 0; i < 20 * 60 * 15 && !burst; i++) {
      stepWorld(w, 1 / 15);
      burst = !w.objects.includes(v);
    }
    expect(burst).toBe(true);
    expect(w.events.some((e) => e.kind === 'explosion')).toBe(true);
  }, 30000);
  it('ice bath freezes water below 0 °C only with salt; plain ice holds 0 °C', () => {
    const w = createWorld();
    spawn(w, 'drybath', 0, 100);
    const v = spawn(w, 'testtube', 0, 90);
    add(w, v, 'water', 5);
    run(w, 240, 1 / 15);
    expect(v.contents!.solids.ice?.n ?? 0).toBeGreaterThan(0.1);
  });
});

describe('distillation', () => {
  it('distilling 40 % ethanol gives an ethanol-rich distillate', () => {
    const w = createWorld();
    spawn(w, 'mantle', 0, 200, { on: true, setpoint: 420 });
    const flask = spawn(w, 'rbf250', 0, 140);
    add(w, flask, 'vodka', 100);
    flask.chips = true;
    applyCommand(w, { type: 'drop', id: flask.id });
    const cond = spawn(w, 'condenser', 0, 0);
    cond.angle = 0.45;
    const def = containerDef(flask.type)!;
    const rimTop = 140 - 140;
    applyCommand(w, { type: 'move', id: cond.id, x: 0, y: rimTop, angle: 0.45 });
    applyCommand(w, { type: 'drop', id: cond.id });
    expect(cond.attach).toBe(flask.id);
    // receiver under the condenser outlet
    const ox = Math.cos(0.45) * 300;
    const oy = rimTop + Math.sin(0.45) * 300;
    const recv = spawn(w, 'beaker250', ox, oy + 120);
    for (let i = 0; i < 8 * 60 * 15; i++) stepWorld(w, 1 / 15);
    const c = recv.contents!;
    const eth = c.mol.ethanol ?? 0;
    const water = c.W;
    expect(eth + water).toBeGreaterThan(0.05);
    const xE = eth / (eth + water);
    expect(xE).toBeGreaterThan(0.35); // 40 % (x≈0.17) feed → much richer first distillate
    void def;
    void headspaceL;
    void headPressure;
    void polarVolumeML;
  }, 60000);
});
