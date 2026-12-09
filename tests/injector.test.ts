import { describe, expect, it } from 'vitest';
import { bodyView, NOSE, type BodyState } from '../src/sim/body';
import { toWorld } from '../src/sim/geometry';
import { liquidVolumeML } from '../src/sim/contents';
import { gasML, heldML, tipTarget } from '../src/sim/injector';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 1 / 30) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
const B = (o: WObj) => o.body as BodyState;
const ARM: [number, number] = [-152, -240]; // inside the dummy's left arm
const CHEST: [number, number] = [0, -200];

function beakerOf(w: World, preset: string, mL: number, x = -600) {
  const v = spawn(w, 'beaker100', x, 0);
  applyCommand(w, { type: 'reagent', preset, amount: mL, target: v.id, x: 0, y: 0 });
  return v;
}
/** Puts the needle tip at a point. */
function at(o: WObj, p: [number, number]) {
  o.x = p[0];
  o.y = p[1];
}
const cmd = (w: World, s: WObj, action: 'draw' | 'expel' | 'inject', extra: { amount?: number; route?: 'im' | 'iv' } = {}) =>
  applyCommand(w, { type: 'syringe', id: s.id, action, ...extra });

/** Fills a syringe from a fresh beaker of `preset` and moves the tip to `to`. */
function loaded(w: World, preset: string, mL: number, to: [number, number], x = -600) {
  const v = beakerOf(w, preset, 50, x);
  const s = spawn(w, 'injector', v.x, -5);
  cmd(w, s, 'draw', { amount: mL });
  at(s, to);
  return s;
}

describe('liquid syringe', () => {
  it('draws liquid from under the surface, gas above it, and squirts it into another vessel', () => {
    const w = createWorld();
    const src = beakerOf(w, 'water', 50);
    const s = spawn(w, 'injector', src.x, -5);
    expect(tipTarget(w, s).kind).toBe('liquid');
    cmd(w, s, 'draw', { amount: 2 });
    expect(liquidVolumeML(s.load!)).toBeCloseTo(2, 1);
    expect(liquidVolumeML(src.contents!)).toBeCloseTo(48, 0);
    // tip in the headspace: gas
    at(s, [src.x, -65]);
    expect(tipTarget(w, s).kind).toBe('headspace');
    cmd(w, s, 'draw', { amount: 3 });
    expect(gasML(s)).toBeCloseTo(3, 1);
    // capacity is 10 mL
    at(s, [src.x, -400]);
    cmd(w, s, 'draw', { amount: 20 });
    expect(heldML(s)).toBeCloseTo(10, 1);
    const dst = beakerOf(w, 'water', 10, 300);
    at(s, [dst.x, -5]);
    cmd(w, s, 'expel');
    expect(liquidVolumeML(dst.contents!)).toBeCloseTo(12, 0);
    expect(heldML(s)).toBe(0);
  });

  it('squirting onto the dummy counts as a splash on the skin', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const s = loaded(w, 'hcl_6m', 2, CHEST);
    cmd(w, s, 'expel');
    expect(B(d).contam.skin?.corr).toBeGreaterThanOrEqual(2);
  });
});

describe('injection into the dummy', () => {
  it('needs the tip on the dummy, and a vein (arm or hand) for IV', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const s = loaded(w, 'water', 1, [400, -200]);
    cmd(w, s, 'inject', { route: 'im' });
    expect(heldML(s)).toBeGreaterThan(0.9);
    at(s, CHEST);
    cmd(w, s, 'inject', { route: 'iv' });
    expect(heldML(s)).toBeGreaterThan(0.9);
    expect(w.events.filter((e) => e.kind === 'inject-miss')).toHaveLength(2);
    // a little water into a muscle does nothing
    cmd(w, s, 'inject', { route: 'im' });
    expect(heldML(s)).toBe(0);
    run(w, 30);
    expect(Object.values(B(d).stages).every((x) => !x)).toBe(true);
    expect(w.events.find((e) => e.kind === 'body-inject')!.text).toMatch(/needlestick/);
  });

  it('air into a vein: air embolism, SpO₂ falls and the heart races; it clears again', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const s = spawn(w, 'injector', 600, -300);
    cmd(w, s, 'draw', { amount: 10 });
    at(s, ARM);
    cmd(w, s, 'inject', { route: 'iv' });
    run(w, 20);
    const b = B(d);
    expect(b.stages.embolism).toBeGreaterThanOrEqual(2);
    expect(b.spo2).toBeLessThan(92);
    expect(b.hr).toBeGreaterThan(90);
    expect(w.events.find((e) => e.kind === 'body-embolism' && e.major)!.text).toMatch(/left side/);
    run(w, 400, 1 / 10);
    expect(b.embol).toBeLessThan(0.12);
    expect(b.spo2).toBeGreaterThan(96);
  });

  it('the same air into a muscle only makes a sore spot', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const s = spawn(w, 'injector', 600, -300);
    cmd(w, s, 'draw', { amount: 10 });
    at(s, ARM);
    cmd(w, s, 'inject', { route: 'im' });
    run(w, 30);
    expect(B(d).stages.embolism ?? 0).toBe(0);
    expect(B(d).stages.site ?? 0).toBeLessThanOrEqual(1);
  });

  it('a toxic liquid acts sooner through a vein than from a muscle', () => {
    const w = createWorld();
    const iv = spawn(w, 'dummy', 0, 0);
    const im = spawn(w, 'dummy', 900, 0);
    const a = loaded(w, 'methanol', 4, [iv.x + ARM[0], ARM[1]]);
    const b = loaded(w, 'methanol', 4, [im.x + ARM[0], ARM[1]], -1500);
    cmd(w, a, 'inject', { route: 'iv' });
    cmd(w, b, 'inject', { route: 'im' });
    run(w, 6);
    expect(B(iv).tox).toBeGreaterThan(B(im).tox * 1.5);
    run(w, 60);
    expect(B(im).stages.toxic).toBeGreaterThanOrEqual(2);
    expect(B(iv).stages.toxic).toBeGreaterThanOrEqual(2);
    expect(w.events.find((e) => e.kind === 'body-toxic')!.text).toMatch(/generic/);
  });

  it('acid into a vein damages the vein and acidifies the blood', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const s = loaded(w, 'hcl_6m', 0.5, ARM);
    cmd(w, s, 'inject', { route: 'iv' });
    run(w, 40);
    const b = B(d);
    expect(b.stages.site).toBeGreaterThanOrEqual(2);
    expect(b.stages.blood).toBeGreaterThanOrEqual(2);
    expect(b.ph).toBeLessThan(7.3);
    expect(b.mark).not.toBeNull();
  });

  it('a large volume of even a weak acid injures the blood more than a small one', () => {
    const w = createWorld();
    const small = spawn(w, 'dummy', 0, 0);
    const big = spawn(w, 'dummy', 900, 0);
    const a = loaded(w, 'vinegar', 1, [small.x + ARM[0], ARM[1]]);
    const b = loaded(w, 'vinegar', 8, [big.x + ARM[0], ARM[1]], -1500);
    cmd(w, a, 'inject', { route: 'iv' });
    cmd(w, b, 'inject', { route: 'iv' });
    run(w, 60);
    expect(B(big).blood).toBeGreaterThan(B(small).blood);
  });

  it('strong acid and the same amount of vinegar differ; vinegar heals, strong acid leaves lasting damage', () => {
    const w = createWorld();
    const mild = spawn(w, 'dummy', 0, 0);
    const bad = spawn(w, 'dummy', 900, 0);
    const a = loaded(w, 'vinegar', 2, [mild.x + ARM[0], ARM[1]]);
    const b = loaded(w, 'hcl_1m', 2, [bad.x + ARM[0], ARM[1]], -1500);
    cmd(w, a, 'inject', { route: 'iv' });
    cmd(w, b, 'inject', { route: 'iv' });
    run(w, 1200, 1 / 2);
    expect(B(mild).site).toBeLessThan(0.12);
    expect(B(mild).blood).toBeLessThan(0.12);
    expect(B(bad).site).toBeGreaterThan(0.5);
    expect(B(bad).blood).toBeGreaterThan(0.5);
    expect(B(bad).arrest).toBe(false); // a small volume wrecks the vein, but does not stop the heart
  }, 60000);

  it('a strong alkali is described differently from a strong acid', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const s = loaded(w, 'naoh_1m', 1, ARM);
    cmd(w, s, 'inject', { route: 'iv' });
    run(w, 30);
    expect(B(d).bloodKind).toBe('alkali');
    expect(B(d).ph).toBeGreaterThan(7.4);
    const t = w.events.find((e) => e.kind === 'body-site')!.text;
    expect(t).toMatch(/liquefactive/);
  });

  it('methanol: looks fine at first, then acidosis and vision damage appear (delayed)', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const s = loaded(w, 'methanol', 2, ARM);
    cmd(w, s, 'inject', { route: 'iv' });
    run(w, 40);
    expect(B(d).stages.acidosis ?? 0).toBe(0);
    expect(B(d).stages.vision ?? 0).toBe(0);
    expect(w.events.find((e) => e.kind === 'body-inject')!.text).toMatch(/delay/);
    run(w, 200);
    expect(B(d).stages.acidosis).toBeGreaterThanOrEqual(2);
    expect(B(d).stages.vision).toBeGreaterThanOrEqual(1);
    expect(B(d).ph).toBeLessThan(7.3);
    expect(B(d).rr).toBeGreaterThan(20); // deep fast breathing
    // vision damage does not heal
    run(w, 1200, 1 / 2);
    expect(B(d).vision).toBeGreaterThan(0.2);
  }, 60000);

  it('ethanol only intoxicates; hydrogen peroxide makes gas bubbles; bleach destroys blood cells; metals hit the organs later', () => {
    const w = createWorld();
    const mk = (i: number, preset: string, mL: number) => {
      const d = spawn(w, 'dummy', i * 900, 0);
      const s = loaded(w, preset, mL, [d.x + ARM[0], ARM[1]], -600 - i * 400);
      cmd(w, s, 'inject', { route: 'iv' });
      return d;
    };
    const eth = mk(0, 'vodka', 3);
    const per = mk(1, 'h2o2_30', 3);
    const ble = mk(2, 'bleach', 3);
    const pb = mk(3, 'pbno32_05m', 3);
    run(w, 40);
    expect(B(eth).stages.narcotic).toBeGreaterThanOrEqual(1);
    expect(B(eth).stages.acidosis ?? 0).toBe(0);
    expect(B(eth).stages.embolism ?? 0).toBe(0);
    expect(B(per).stages.embolism).toBeGreaterThanOrEqual(1);
    expect(B(ble).bloodKind).toBe('oxidant');
    expect(B(ble).stages.blood).toBeGreaterThanOrEqual(2);
    expect(B(pb).stages.organ ?? 0).toBe(0);
    run(w, 200);
    expect(B(pb).stages.organ).toBeGreaterThanOrEqual(1);
    expect(B(eth).stages.organ ?? 0).toBe(0);
  }, 60000);
});

describe('cardiac arrest', () => {
  it('prolonged lack of oxygen ends in cardiac arrest; CPR with oxygen then an AED brings the heart back', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const nose = toWorld([NOSE], d.x, d.y, d.angle)[0];
    const bk = spawn(w, 'beaker600', nose[0], nose[1] + 140);
    applyCommand(w, { type: 'reagent', preset: 'ln2', amount: 500, target: bk.id, x: 0, y: 0 });
    run(w, 120);
    const b = B(d);
    expect(b.arrest).toBe(true);
    expect(b.hr).toBeLessThan(5);
    expect(b.sys).toBeLessThan(5);
    expect(b.rr).toBeLessThan(2);
    expect(bodyView(d).consc).toBe(0);
    expect(w.events.find((e) => e.kind === 'body-arrest')!.text).toMatch(/CPR/);
    // an AED without CPR, with the cause still there, does nothing
    d.aed = true;
    run(w, 1);
    expect(b.arrest).toBe(true);
    // rescue: out of the nitrogen, oxygen mask, CPR, then the shock
    applyCommand(w, { type: 'move', id: d.id, x: 1800, y: 0, angle: 0 });
    d.oxygen = true;
    d.cpr = true;
    run(w, 30);
    d.aed = true;
    run(w, 1);
    expect(b.arrest).toBe(false);
    expect(w.events.some((e) => e.kind === 'body-rosc')).toBe(true);
    run(w, 60);
    expect(b.hr).toBeGreaterThan(50);
    expect(b.sys).toBeGreaterThan(80);
  }, 60000);

  it('an AED on a working heart does nothing', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    d.aed = true;
    run(w, 1);
    expect(w.events.find((e) => e.kind === 'body-aed')!.title).toMatch(/No shock/);
  });

  it('a large volume of strong acid in a vein collapses the circulation and stops the heart', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const s = loaded(w, 'hcl_1m', 10, ARM);
    cmd(w, s, 'inject', { route: 'iv' });
    run(w, 300);
    expect(B(d).arrest).toBe(true);
  }, 60000);

  it('hyperkalaemia: concentrated potassium salt into a vein stops the heart; dilute does nothing; into a muscle it is slow and mild', () => {
    const w = createWorld();
    const strong = spawn(w, 'dummy', 0, 0);
    const weak = spawn(w, 'dummy', 900, 0);
    const im = spawn(w, 'dummy', 1800, 0);
    const a = loaded(w, 'kcl_2m', 10, [strong.x + ARM[0], ARM[1]]);
    const b = loaded(w, 'water', 10, [weak.x + ARM[0], ARM[1]], -1500);
    const c = loaded(w, 'kcl_2m', 10, [im.x + ARM[0], ARM[1]], -2400);
    cmd(w, a, 'inject', { route: 'iv' });
    cmd(w, b, 'inject', { route: 'iv' });
    cmd(w, c, 'inject', { route: 'im' });
    run(w, 30);
    expect(B(strong).arrest).toBe(true);
    expect(B(strong).stages.hyperk).toBeGreaterThanOrEqual(2);
    expect(w.events.find((e) => e.kind === 'body-hyperk')!.text).toMatch(/potassium/);
    expect(B(weak).stages.hyperk ?? 0).toBe(0);
    expect(B(im).arrest).toBe(false);
  }, 60000);
});
