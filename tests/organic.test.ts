import { describe, expect, it } from 'vitest';
import { SUB } from '../src/chem/registry';
import { organicRules } from '../src/chem/organic';
import { RULES } from '../src/chem/reactions';
import { chemStep } from '../src/sim/chemistry';
import { addSolid, emptyContents } from '../src/sim/contents';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };

describe('organic chemistry', () => {
  it('has about a hundred compounds and well over a hundred rules', () => {
    const rules = organicRules(SUB);
    expect(rules.length).toBeGreaterThan(150);
    expect([...SUB.values()].filter((s) => s.category === 'Organic chemicals').length).toBeGreaterThan(90);
  });

  it('every organic rule starts when its reactants are present', () => {
    const silent: string[] = [];
    for (const spec of organicRules(SUB)) {
      const rule = RULES.find((r) => r.id === spec.id);
      if (!rule) { silent.push(spec.id + ' (missing)'); continue; }
      const c = emptyContents();
      c.W = rule.dry ? 0 : 5;
      c.gas.O2 = 0.01;
      c.gas.N2 = 0.04;
      for (const t of [...rule.r, ...rule.c]) {
        if (t.kind === 's') addSolid(c, t.id, 0.05);
        else if (t.kind === 'g') c.gas[t.id] = 0.05;
        else if (t.kind === 'org') c.org[t.id] = 0.05;
        else if (t.kind === 'mol') c.mol[t.id] = 0.05;
        else if (t.kind === 'ion') c.ions[t.id] = 0.05;
        else if (t.kind === 'form') c.sys[t.sys] = 0.05;
        else if (t.kind === 'cx') c.cx[t.id] = 0.05;
      }
      if (spec.reactants.some((r) => r.ref === 'aq:H+') || spec.catalysts?.some((r) => r.ref === 'aq:H+')) c.TOTH = 0.05;
      if (spec.reactants.some((r) => r.ref === 'aq:OH-')) c.TOTH = -0.05;
      let fired = false;
      const T = Math.max(spec.T * 1.3, 330);
      for (let i = 0; i < 60 && !fired; i++) {
        const res = chemStep(c, { T, dt: 0.25, Vhead: 0.5, stir: 2, hotspotT: T });
        if ((res.rates[spec.id] ?? 0) > 0) fired = true;
      }
      if (!fired) silent.push(spec.id);
    }
    expect(silent).toEqual([]);
  });

  it('ethene decolourises bromine, and benzene does not without a catalyst', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
    add(w, f.id, 'ethene', 100);
    add(w, f.id, 'bromine', 0.5);
    run(w, 30);
    expect((f.contents!.org.dibromo2 ?? 0)).toBeGreaterThan(1e-3);
    const w2 = createWorld();
    const g = spawn(w2, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
    add(w2, g.id, 'benzene', 5);
    add(w2, g.id, 'bromine', 0.5);
    run(w2, 30);
    expect((g.contents!.org.bromobenzene ?? 0)).toBeLessThan(1e-5);
  });

  it('ethanol is oxidised by acidified permanganate', () => {
    const w = createWorld();
    const f = spawn(w, 'beaker250', 0, 0);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'h2so4_1m', 10);
    add(w, f.id, 'ethanol', 3);
    add(w, f.id, 'kmno4_002m', 20);
    const n0 = f.contents!.mol.ethanol;
    run(w, 600);
    expect(f.contents!.mol.ethanol ?? 0).toBeLessThan(n0);
  });

  it('acetyl chloride reacts violently with water', () => {
    const w = createWorld();
    const f = spawn(w, 'beaker250', 0, 0);
    add(w, f.id, 'water', 20);
    add(w, f.id, 'acetyl_chloride', 3);
    const T0 = f.T;
    let mx = T0;
    for (let i = 0; i < 80; i++) { stepWorld(w, 0.25); mx = Math.max(mx, f.T); }
    expect(mx).toBeGreaterThan(T0 + 5);
  });
});

import { solveAqueous } from '../src/sim/aqueous';
describe('organic acids and amino acids', () => {
  it('citric acid gives an acid solution and glycine one near its isoelectric point', () => {
    const ph = (preset: string, g: number) => {
      const w = createWorld();
      const f = spawn(w, 'beaker250', 0, 0);
      add(w, f.id, 'water', 100);
      add(w, f.id, preset, g);
      run(w, 60);
      return -Math.log10(solveAqueous(f.contents!, f.T).h);
    };
    const citric = ph('citric', 2);
    const glycine = ph('glycine', 2);
    expect(citric).toBeGreaterThan(1.8);
    expect(citric).toBeLessThan(3);
    expect(glycine).toBeGreaterThan(5);
    expect(glycine).toBeLessThan(7);
  });
});
