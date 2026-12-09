import { describe, expect, it } from 'vitest';
import { PRESET_BY_ID } from '../src/chem/presets';
import { bodyView, NOSE, type BodyState } from '../src/sim/body';
import { cellIndex, oxygenFraction } from '../src/sim/gasgrid';
import { toWorld } from '../src/sim/geometry';
import { buildSnapshot } from '../src/sim/snapshot';
import { addDrop, applyCommand, createWorld, presetContents, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 1 / 30) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
const B = (o: WObj) => o.body as BodyState;
const kinds = (w: World) => w.events.map((e) => e.kind);

/** A gas cylinder whose nozzle blows straight at the dummy's face. */
function cylinderAtFace(w: World, d: WObj, gas: string, level: number) {
  const nose = toWorld([NOSE], d.x, d.y, d.angle)[0];
  return spawn(w, 'gascyl', nose[0] - 50, nose[1] + 178, { gasSub: gas, level });
}
/** Throws `mL` of a preset at a point as a splash, in a few drops. */
function splash(w: World, preset: string, mL: number, x: number, y: number, n = 4) {
  for (let i = 0; i < n; i++) addDrop(w, presetContents(PRESET_BY_ID.get(preset)!, mL / n), 295, x, y - 2, 0, 50, undefined, true);
}

describe('exposure dummy', () => {
  it('starts with normal vital signs and keeps them in clean air', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    run(w, 30);
    const b = B(d);
    expect(b.hr).toBeCloseTo(72, 0);
    expect(b.rr).toBeCloseTo(14, 0);
    expect(b.spo2).toBeGreaterThan(97);
    expect(b.ph).toBeCloseTo(7.4, 2);
    expect(w.events.filter((e) => e.kind.startsWith('body'))).toHaveLength(0);
  });

  it('chlorine cloud: airway and lung injury, faster breathing, explained; recovers in fresh air', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const cyl = cylinderAtFace(w, d, 'Cl2', 0.05);
    run(w, 40);
    const b = B(d);
    expect(b.inhaled.Cl2).toBeGreaterThan(10); // above IDLH in the breathing zone
    expect(b.stages.airway).toBeGreaterThanOrEqual(2);
    expect(b.stages.lungs).toBeGreaterThanOrEqual(2);
    expect(b.rr).toBeGreaterThan(20);
    expect(b.hr).toBeGreaterThan(85);
    expect(kinds(w)).toContain('body-airway');
    const ev = w.events.find((e) => e.kind === 'body-airway' && e.major)!;
    expect(ev.text).toMatch(/fresh air/i);
    // lung damage lags behind the dose: the injury itself is still behind
    expect(b.lungs).toBeLessThan(b.lungDose);
    // shut the valve and carry the dummy out of the cloud
    cyl.level = 0;
    applyCommand(w, { type: 'move', id: d.id, x: 1800, y: 0, angle: 0 });
    run(w, 400, 1 / 10);
    expect(b.inhaled.Cl2 ?? 0).toBeLessThan(0.1);
    // a severe airway injury does not heal: breathing settles but the damage stays
    expect(b.airway).toBeGreaterThan(0.5);
    // severe lung injury left alone keeps getting worse: the circulation declines (and in time the heart stops)
    expect(b.decomp).toBeGreaterThan(0.3);
    expect(b.stages.decomp).toBeGreaterThanOrEqual(1);
  });

  it('a mild chlorine exposure above the limit heals completely once the air is clean', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const cyl = cylinderAtFace(w, d, 'Cl2', 0.0008);
    run(w, 40);
    console.log('cl2 ppm', B(d).inhaled.Cl2);
    const b = B(d);
    expect(b.stages.airway).toBe(1);
    cyl.level = 0;
    applyCommand(w, { type: 'move', id: d.id, x: 1800, y: 0, angle: 0 });
    run(w, 400, 1 / 10);
    expect(b.airway).toBeLessThan(0.12);
    expect(kinds(w)).not.toContain('body-airway-ok'); // mild effects clear without a fuss
    expect(b.lasting.airway ?? 0).toBe(0);
  });

  it('acid splash in the eyes: chemical eye injury unless goggles are worn; rinsing stops it', () => {
    const w = createWorld();
    const bare = spawn(w, 'dummy', 0, 0);
    const safe = spawn(w, 'dummy', 600, 0, { goggles: true });
    for (const d of [bare, safe]) {
      const eye = toWorld([[-21, -456]], d.x, d.y, d.angle)[0];
      splash(w, 'hcl_6m', 0.4, eye[0], eye[1]);
    }
    run(w, 2);
    expect(B(bare).contam.eyes?.corr).toBeGreaterThanOrEqual(2);
    expect(B(safe).contam.eyes).toBeNull();
    run(w, 20);
    expect(B(bare).stages.eyes).toBeGreaterThanOrEqual(2);
    expect(B(safe).eyes).toBe(0);
    expect(kinds(w)).toContain('body-goggles');
    const ev = w.events.find((e) => e.kind === 'body-eyes' && e.major)!;
    expect(ev.text).toMatch(/15 minutes/);
    // first aid: rinse at the eyewash
    bare.rinse = true;
    run(w, 5);
    expect(B(bare).contam.eyes).toBeNull();
    const after = B(bare).eyes;
    run(w, 60);
    expect(B(bare).eyes).toBeLessThan(after);
  });

  it('acid poured onto the head burns the skin; a lab coat keeps most of a splash off the body', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    // a beaker of 6 M HCl held over the head and tipped
    const bk = spawn(w, 'beaker100', 0, -620);
    applyCommand(w, { type: 'reagent', preset: 'hcl_6m', amount: 40, target: bk.id, x: 0, y: 0 });
    bk.angle = 2.2;
    run(w, 6);
    expect(B(d).contam.skin).not.toBeNull();
    run(w, 20);
    expect(B(d).stages.skin).toBeGreaterThanOrEqual(2);
    expect(kinds(w)).toContain('body-skin');

    const w2 = createWorld();
    const coat = spawn(w2, 'dummy', 0, 0, { coat: true });
    const none = spawn(w2, 'dummy', 600, 0);
    for (const o of [coat, none]) splash(w2, 'hcl_6m', 1, o.x, o.y - 250);
    run(w2, 20);
    expect(B(coat).contam.skin!.vol).toBeLessThan(B(none).contam.skin!.vol * 0.2);
    expect(B(coat).skin).toBeLessThan(B(none).skin);
  });

  it('carbon monoxide: COHb rises and the heart races while the oximeter still reads normal', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    const cyl = cylinderAtFace(w, d, 'CO', 0.1);
    run(w, 60);
    const b = B(d);
    expect(b.cohb).toBeGreaterThan(0.2);
    expect(b.stages.co).toBeGreaterThanOrEqual(2);
    expect(b.spo2).toBeGreaterThan(94); // the pulse oximeter's blind spot
    expect(b.hr).toBeGreaterThan(90);
    expect(b.ph).toBeLessThan(7.38);
    expect(w.events.find((e) => e.kind === 'body-co')!.text).toMatch(/oximeter/);
    // fresh air with oxygen clears CO faster than fresh air alone
    cyl.level = 0;
    applyCommand(w, { type: 'move', id: d.id, x: 1800, y: 0, angle: 0 });
    const d2 = spawn(w, 'dummy', 1800, -800);
    d2.body = structuredClone(b);
    d2.oxygen = true;
    run(w, 30, 1 / 10);
    expect(B(d2).cohb).toBeLessThan(B(d).cohb);
    expect(B(d).cohb).toBeLessThan(0.25);
  });

  it('nitrogen displacing the air: oxygen falls and SpO₂ with it, with hardly any breathlessness', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    // leaning over an open beaker of liquid nitrogen: it boils off into the breathing zone
    const nose = toWorld([NOSE], d.x, d.y, d.angle)[0];
    const bk = spawn(w, 'beaker600', nose[0], nose[1] + 140);
    applyCommand(w, { type: 'reagent', preset: 'ln2', amount: 100, target: bk.id, x: 0, y: 0 });
    run(w, 15);
    const b = B(d);
    expect(oxygenFraction(w.grid, cellIndex(w.grid, nose[0], nose[1]))).toBeLessThan(0.16);
    expect(b.fio2).toBeLessThan(0.1);
    expect(b.stages.oxygen).toBeGreaterThanOrEqual(2);
    expect(b.spo2).toBeLessThan(85);
    expect(b.rr).toBeLessThan(20); // no warning: CO₂, not O₂ shortage, drives breathing
    expect(w.events.find((e) => e.kind === 'body-oxygen')!.text).toMatch(/no warning/);
    expect(bodyView(d).consc).toBeLessThan(0.5);
    // the cloud spreads out and the dummy recovers
    run(w, 300, 1 / 10);
    expect(b.fio2).toBeGreaterThan(0.195);
    expect(b.spo2).toBeGreaterThan(96);
    expect(bodyView(d).consc).toBe(1);
  });

  it('nitrogen from a cylinder is stored in the room air and displaces oxygen', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    cylinderAtFace(w, d, 'N2', 1);
    run(w, 20);
    expect(w.grid.sp.N2).toBeDefined();
    expect(B(d).fio2).toBeLessThan(0.209);
  });

  it('ordinary air vented from a heated flask does not count as surplus nitrogen', () => {
    const w = createWorld();
    spawn(w, 'hotplate', 0, 100, { on: true, setpoint: 473 });
    const f = spawn(w, 'erlenmeyer250', 0, 50);
    applyCommand(w, { type: 'drop', id: f.id });
    run(w, 60);
    expect(w.grid.sp.N2).toBeUndefined();
  });

  it('a burner flame against the hand causes a burn', () => {
    const w = createWorld();
    const d = spawn(w, 'dummy', 0, 0);
    // the right hand is at about (168, −98); put the flame just below it
    spawn(w, 'burner', 168, 40, { on: true, level: 0.7 });
    run(w, 10);
    expect(B(d).stages.burn).toBeGreaterThanOrEqual(2);
    expect(w.events.find((e) => e.kind === 'body-burn')!.text).toMatch(/20 minutes/);
  });

  it('is deterministic and shows in the snapshot', () => {
    const go = () => {
      const w = createWorld();
      const d = spawn(w, 'dummy', 0, 0);
      cylinderAtFace(w, d, 'Cl2', 0.05);
      run(w, 20);
      return { w, d };
    };
    const a = go();
    const b = go();
    expect(B(a.d)).toEqual(B(b.d));
    const snap = buildSnapshot(a.w, a.d.id, 1, false, { count: 0, index: null });
    const v = snap.objects.find((o) => o.id === a.d.id)!;
    expect(v.body!.organs.airway).toBeGreaterThan(0.3);
    expect(snap.detail!.readouts.find(([k]) => k === 'Heart rate')).toBeTruthy();
    expect(snap.detail!.exposure!.some((e) => e.name === 'Chlorine')).toBe(true);
  });
});
