import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/chem/presets';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';
import { buildSnapshot } from '../src/sim/snapshot';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function finiteContents(w: World): string[] {
  const bad: string[] = [];
  for (const o of w.objects) {
    if (!Number.isFinite(o.T) || o.T <= 0 || o.T > 6000) bad.push(`${o.type} T=${o.T}`);
    const c = o.contents;
    if (!c) continue;
    const check = (m: Record<string, number>, name: string) => {
      for (const k in m) if (!Number.isFinite(m[k]) || m[k] < -1e-9) bad.push(`${o.type} ${name}.${k}=${m[k]}`);
    };
    check(c.ions, 'ions');
    check(c.sys, 'sys');
    check(c.mol, 'mol');
    check(c.org, 'org');
    check(c.gas, 'gas');
    check(c.cx, 'cx');
    if (!Number.isFinite(c.W) || c.W < -1e-9) bad.push(`${o.type} W=${c.W}`);
    if (!Number.isFinite(c.TOTH)) bad.push(`${o.type} TOTH`);
    for (const k in c.solids) if (!Number.isFinite(c.solids[k].n) || c.solids[k].n < -1e-9) bad.push(`${o.type} solid ${k}`);
  }
  return bad;
}

describe('robustness', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    it(`random mixtures stay finite (seed ${seed})`, () => {
      const r = rng(seed);
      const w = createWorld();
      // an exposure dummy standing behind the bench takes whatever spatters or bursts
      const dummy = spawn(w, 'dummy', 375, 420);
      const vessels = ['beaker250', 'testtube', 'erlenmeyer250', 'crucible', 'rbf250'];
      const heaters = ['burner', 'icebath', 'hotplate', 'drybath'];
      for (let i = 0; i < 4; i++) {
        const x = i * 250;
        const h = heaters[Math.floor(r() * heaters.length)];
        const dev = spawn(w, h, x, 200, { on: true, level: 1, setpoint: 600 });
        void dev;
        const v = spawn(w, vessels[Math.floor(r() * vessels.length)], x, h === 'burner' ? 40 : 150);
        if (r() < 0.3) v.seal = 'clamp';
        for (let k = 0; k < 3; k++) {
          const p = PRESETS[Math.floor(r() * PRESETS.length)];
          applyCommand(w, { type: 'reagent', preset: p.id, amount: p.defaultAmount * (0.5 + r() * 2), target: v.id, x: 0, y: 0 });
        }
      }
      for (let i = 0; i < 600; i++) {
        stepWorld(w, 1 / 15);
        if (i % 100 === 0) buildSnapshot(w, (i / 100) % 2 ? dummy.id : w.objects[1]?.id ?? null, 1, false, { count: 0, index: null });
      }
      expect(finiteContents(w)).toEqual([]);
      const b = dummy.body!;
      for (const k of ['hr', 'sys', 'dia', 'rr', 'spo2', 'temp', 'ph', 'cohb', 'airway', 'lungs', 'eyes', 'skin', 'burn', 'tox'] as const) expect(Number.isFinite(b[k]), k).toBe(true);
    }, 60000);
  }
});

describe('classic demonstrations', () => {
  const run = (w: World, s: number) => {
    for (let i = 0; i < s * 15; i++) stepWorld(w, 1 / 15);
  };
  it('sugar and concentrated sulfuric acid make a hot carbon column', () => {
    const w = createWorld();
    const v = spawn(w, 'beaker250', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'sucrose', amount: 20, target: v.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'h2so4_conc', amount: 15, target: v.id, x: 0, y: 0 });
    run(w, 60);
    expect(v.contents!.solids.carbon_foam?.n ?? 0).toBeGreaterThan(0.2);
    expect(v.T).toBeGreaterThan(330);
  }, 30000);
  it('a burning magnesium fuse sets off thermite', () => {
    const w = createWorld();
    spawn(w, 'burner', 0, 120, { on: true, level: 1 });
    const v = spawn(w, 'crucible', 0, -45); // in the hottest part of the flame
    applyCommand(w, { type: 'reagent', preset: 'fe2o3', amount: 8, target: v.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'Al', amount: 2.7, target: v.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'Mg', amount: 0.3, target: v.id, x: 0, y: 0 });
    run(w, 240);
    expect(v.contents!.solids.al2o3?.n ?? 0).toBeGreaterThan(0.01);
  }, 60000);
  it('potassium on water ignites its hydrogen', () => {
    const w = createWorld();
    const v = spawn(w, 'beaker600', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'water', amount: 300, target: v.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'K', amount: 1, target: v.id, x: 0, y: 0 });
    run(w, 20);
    expect(w.events.some((e) => ['pop', 'whoomp'].includes(e.kind)) || w.grid.box.__fire !== undefined).toBe(true);
    expect(v.contents!.ions['K+'] ?? 0).toBeGreaterThan(0.02);
  }, 30000);
  it('limewater turns milky with carbon dioxide', () => {
    const w = createWorld();
    const v = spawn(w, 'testtube', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'limewater', amount: 10, target: v.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'CO2', amount: 4, target: v.id, x: 0, y: 0 });
    run(w, 20);
    expect(v.contents!.solids.caco3?.n ?? 0).toBeGreaterThan(5e-5);
  }, 30000);
});
