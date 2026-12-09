import { describe, expect, it } from 'vitest';
import { SUB } from '../src/chem/registry';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };

describe('nitration and toluene', () => {
  it('has the nitroarenes and toluene products', () => {
    for (const id of ['nitrobenzene', 'nitrotoluene_o', 'nitrotoluene_p', 'bromotoluene_p', 'chlorotoluene_p', 'methylcyclohexane']) expect(SUB.has(id)).toBe(true);
    expect(SUB.get('nitrotoluene_p')!.state).toBe('s');
  });

  it('mixed acid nitrates benzene, nitric acid alone barely does', () => {
    const nitrate = (h2so4: boolean) => {
      const w = createWorld();
      const f = spawn(w, 'beaker250', 0, 0);
      if (h2so4) add(w, f.id, 'h2so4_conc', 10);
      add(w, f.id, 'hno3_conc', 10);
      add(w, f.id, 'benzene', 3);
      run(w, 300);
      return f.contents!.org.nitrobenzene ?? 0;
    };
    const mixed = nitrate(true);
    expect(mixed).toBeGreaterThan(1e-3);
    expect(nitrate(false)).toBeLessThan(mixed / 20);
  });

  it('water-free acids (pure HNO₃ and H₂SO₄) nitrate toluene too', () => {
    for (const [hno3, h2so4] of [['hno3', 'h2so4'], ['hno3', 'h2so4_conc'], ['hno3_conc', 'h2so4']]) {
      const w = createWorld();
      const f = spawn(w, 'testtube', 0, 0);
      add(w, f.id, hno3, 5);
      add(w, f.id, h2so4, 5);
      add(w, f.id, 'toluene', 3);
      run(w, 30);
      const s = (id: string) => { const e = f.contents!.solids[id]; return e ? e.n + e.nl : 0; };
      const mono = (f.contents!.org.nitrotoluene_o ?? 0) + s('nitrotoluene_p');
      expect(mono).toBeGreaterThan(0.01);
      expect(s('tnt')).toBeLessThan(mono / 20);
    }
  });

  it('toluene nitrates faster than benzene, mostly to 2-nitrotoluene', () => {
    const w = createWorld();
    const f = spawn(w, 'beaker250', 0, 0);
    add(w, f.id, 'h2so4_conc', 10);
    add(w, f.id, 'hno3_conc', 10);
    add(w, f.id, 'toluene', 3);
    const w2 = createWorld();
    const g = spawn(w2, 'beaker250', 0, 0);
    add(w2, g.id, 'h2so4_conc', 10);
    add(w2, g.id, 'hno3_conc', 10);
    add(w2, g.id, 'benzene', 3);
    run(w, 60);
    run(w2, 60);
    const o = f.contents!.org.nitrotoluene_o ?? 0;
    const p = f.contents!.solids.nitrotoluene_p?.n ?? 0;
    expect(o).toBeGreaterThan(p);
    expect(o + p).toBeGreaterThan(3 * (g.contents!.org.nitrobenzene ?? 0));
  });

  it('nitrates toluene step by step: cold gives nitrotoluene, warm dinitrotoluene, hot TNT', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
    add(w, f.id, 'h2so4_conc', 20);
    add(w, f.id, 'hno3_conc', 15);
    add(w, f.id, 'toluene', 2);
    const sol = (id: string) => { const s = f.contents!.solids[id]; return s ? s.n + s.nl : 0; };
    const hold = (T: number, s: number) => { for (let i = 0; i < s / 0.25; i++) { if (T) f.T = T; stepWorld(w, 0.25); } };
    hold(0, 120);
    const mono = (f.contents!.org.nitrotoluene_o ?? 0) + sol('nitrotoluene_p');
    expect(sol('dinitrotoluene')).toBeLessThan(mono / 20);
    expect(sol('tnt')).toBeLessThan(1e-5);
    hold(343, 300);
    expect(sol('dinitrotoluene')).toBeGreaterThan(mono / 10);
    expect(sol('tnt')).toBeLessThan(sol('dinitrotoluene') / 10);
    hold(373, 300);
    expect(sol('tnt')).toBeGreaterThan(1e-3);
  });

  it('nitrobenzene takes a second nitro group only slowly, a third hardly at all', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
    add(w, f.id, 'h2so4_conc', 20);
    add(w, f.id, 'hno3_conc', 15);
    add(w, f.id, 'nitrobenzene', 2);
    for (let i = 0; i < 1200; i++) { f.T = 363; stepWorld(w, 0.25); }
    const s = (id: string) => { const e = f.contents!.solids[id]; return e ? e.n + e.nl : 0; };
    expect(s('dinitrobenzene')).toBeGreaterThan(1e-3);
    expect(s('trinitrobenzene')).toBeLessThan(s('dinitrobenzene') / 100);
  });

  it('tin and hydrochloric acid reduce nitrobenzene to anilinium', () => {
    const w = createWorld();
    const f = spawn(w, 'beaker250', 0, 0);
    add(w, f.id, 'hcl_conc', 30);
    add(w, f.id, 'Sn', 5);
    add(w, f.id, 'nitrobenzene', 1);
    f.T = 340;
    run(w, 600);
    expect(f.contents!.ions['C6H5NH3+'] ?? 0).toBeGreaterThan(1e-3);
  });
});
