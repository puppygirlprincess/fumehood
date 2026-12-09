import { describe, expect, it, vi } from 'vitest';
vi.setConfig({ testTimeout: 30000 });
import { liquidVolumeML } from '../src/sim/contents';
import type { Contents } from '../src/sim/contents';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 1 / 30) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
const add = (w: World, v: WObj, preset: string, amount: number) =>
  applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
const solidN = (c: Contents, id: string) => (c.solids[id]?.n ?? 0) + (c.solids[id]?.nl ?? 0);

/** A conical flask with a funnel seated in its neck. */
function setup(funnelType = 'funnel') {
  const w = createWorld();
  const flask = spawn(w, 'erlenmeyer250', 0, 0);
  const f = spawn(w, funnelType, 0, -150);
  applyCommand(w, { type: 'drop', id: f.id });
  return { w, flask, f };
}

describe('filtration', () => {
  it('seats the stem in the flask neck when dropped above it, and moves with the flask', () => {
    const { w, flask, f } = setup();
    expect(f.attach).toBe(flask.id);
    expect(f.x).toBeCloseTo(0, 0);
    expect(f.y).toBeGreaterThan(-140); // stem tip below the rim, inside the flask
    flask.x += 100;
    applyCommand(w, { type: 'move', id: flask.id, x: flask.x, y: flask.y, angle: 0 });
    expect(f.x).toBeCloseTo(100, 0);
  });

  it('lets a salt solution through but keeps granular solid on the paper', () => {
    const { w, flask, f } = setup();
    add(w, f, 'nacl_1m', 30);
    add(w, f, 'sio2', 5);
    run(w, 40);
    expect(liquidVolumeML(flask.contents!)).toBeGreaterThan(24);
    expect(flask.contents!.ions['Na+'] ?? 0).toBeGreaterThan(0.02);
    expect(solidN(flask.contents!, 'sio2')).toBeLessThan(1e-6);
    expect(solidN(f.contents!, 'sio2')).toBeGreaterThan(0.07);
    // the wet residue holds a little liquid back
    expect(liquidVolumeML(f.contents!)).toBeGreaterThan(0.1);
    expect(liquidVolumeML(f.contents!)).toBeLessThan(2.5);
  });

  it('keeps a fine precipitate, and finer paper lets less of it slip through', () => {
    const slip = (grade: 'coarse' | 'fine') => {
      const { w, flask, f } = setup();
      f.grade = grade;
      add(w, f, 'agno3_01m', 30);
      add(w, f, 'nacl_1m', 5);
      run(w, 2);
      const total = solidN(f.contents!, 'agcl');
      expect(total).toBeGreaterThan(0.002);
      run(w, 300);
      return { passed: solidN(flask.contents!, 'agcl') / total, kept: solidN(f.contents!, 'agcl') / total };
    };
    const coarse = slip('coarse');
    const fine = slip('fine');
    expect(fine.passed).toBeLessThanOrEqual(coarse.passed);
    expect(fine.kept).toBeGreaterThan(0.95);
    expect(coarse.kept).toBeGreaterThan(0.5);
  });

  it('is slower with a clogging powder residue, and faster when the liquid is warm', () => {
    const rateOf = (setupFn: (w: World, f: WObj) => void) => {
      const { w, f } = setup();
      setupFn(w, f);
      run(w, 3);
      return f.fil!.rate;
    };
    const clean = rateOf((w, f) => add(w, f, 'water', 40));
    const cloggy = rateOf((w, f) => {
      add(w, f, 'water', 40);
      add(w, f, 'agcl', 5);
    });
    expect(cloggy).toBeLessThan(clean * 0.7);
    const warm = rateOf((w, f) => {
      add(w, f, 'water', 40);
      f.T = 350;
    });
    expect(warm).toBeGreaterThan(clean * 1.5);
  });

  it('flows faster through a Büchner funnel with suction on', () => {
    const rateOf = (suction: boolean) => {
      const { w, f } = setup('buchner');
      f.suction = suction;
      add(w, f, 'water', 80);
      run(w, 2);
      return f.fil!.rate;
    };
    expect(rateOf(true)).toBeGreaterThan(rateOf(false) * 3);
  });

  it('destroys paper with concentrated acid so the solid runs through, but not a sintered-glass funnel', () => {
    const paper = setup('funnel');
    add(paper.w, paper.f, 'sio2', 5);
    add(paper.w, paper.f, 'h2so4_conc', 10);
    run(paper.w, 20);
    expect(paper.f.torn).toBe(true);
    expect(paper.w.events.some((e) => e.kind === 'filter-torn')).toBe(true);
    expect(solidN(paper.flask.contents!, 'sio2')).toBeGreaterThan(0.02);
    const frit = setup('frit');
    add(frit.w, frit.f, 'sio2', 5);
    add(frit.w, frit.f, 'h2so4_conc', 10);
    run(frit.w, 60);
    expect(frit.f.torn).toBeFalsy();
    expect(solidN(frit.flask.contents!, 'sio2')).toBeLessThan(1e-6);
  });

  it('washing the residue carries the soluble salt into the filtrate', () => {
    const { w, flask, f } = setup();
    add(w, f, 'nacl_1m', 20);
    add(w, f, 'sio2', 5);
    run(w, 40);
    const before = f.contents!.ions['Na+'] ?? 0;
    const flaskBefore = flask.contents!.ions['Na+'] ?? 0;
    add(w, f, 'water', 30);
    run(w, 60);
    expect(f.contents!.ions['Na+'] ?? 0).toBeLessThan(before * 0.4 + 1e-9);
    expect(flask.contents!.ions['Na+'] ?? 0).toBeGreaterThan(flaskBefore);
  });

  it('does not drain a tipped funnel', () => {
    const { w, f } = setup();
    add(w, f, 'water', 40);
    f.attach = undefined;
    f.angle = 1.2;
    run(w, 5);
    expect(f.fil!.passed).toBe(0);
  });
});
