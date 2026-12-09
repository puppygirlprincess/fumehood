import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';
import { pH, solveAqueous } from '../src/sim/aqueous';
import { SUBSTANCES } from '../src/chem/substances';
import { RULES } from '../src/chem/reactions';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
// open flasks: hydrogen from the hydrides would burst a sealed one
const flask = (w: World) => spawn(w, 'erlenmeyer250', 0, 0);
const total = (f: any, id: string) => (f.contents!.solids[id]?.n ?? 0) + (f.contents!.solids[id]?.nl ?? 0) + (f.contents!.org[id] ?? 0) + (f.contents!.mol[id] ?? 0) + (f.contents!.gas[id] ?? 0);

describe('x_synth_reagents', () => {
  it('the new stock reagents exist with notes, and the rules are registered', () => {
    for (const id of ['tfa', 'hmpa', 'tbn', 'bh3_thf', 'methylbutene', 'nosyl_cl', 'dipea', 'triethylamine', 'naclo2']) {
      const s = SUBSTANCES.find((x) => x.id === id)!;
      expect(s, id).toBeTruthy();
      expect(s.hidden).toBeFalsy();
      expect(s.notes?.length ?? 0).toBeGreaterThan(20);
    }
    for (const id of ['xs_jones_ipa', 'xs_bh3_water', 'xs_lialh4_ethyl_acetate', 'xs_pinnick_benzaldehyde']) expect(RULES.some((r) => r.id === id), id).toBe(true);
  });

  it('trifluoroacetic acid is a strong acid in water', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 50);
    add(w, f.id, 'tfa', 1);
    run(w, 10);
    const c = f.contents!;
    solveAqueous(c, 298.15);
    expect(pH(c)).toBeLessThan(1.5);
  });

  it('Jones reagent turns isopropanol to acetone and the orange goes green', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 30);
    add(w, f.id, 'h2so4_conc', 1);
    add(w, f.id, 'cro3', 1);
    add(w, f.id, 'isopropanol', 3);
    run(w, 120);
    const c = f.contents!;
    expect(c.ions['Cr3+'] ?? 0).toBeGreaterThan(1e-4);
    expect(total(f, 'acetone')).toBeGreaterThan(1e-3);
  });

  it('borane–THF is quenched by water with hydrogen', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'bh3_thf', 5);
    const n0 = f.contents!.mol.bh3_thf ?? 0;
    add(w, f.id, 'water', 5);
    run(w, 30);
    expect(f.contents!.mol.bh3_thf ?? 0).toBeLessThan(n0 * 0.5);
    expect(f.contents!.sys.boric ?? 0).toBeGreaterThan(1e-3);
  });

  it('lithium aluminium hydride is quenched by ethanol, leaving an alkoxyaluminate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'thf', 20);
    add(w, f.id, 'lialh4', 0.5);
    add(w, f.id, 'ethanol', 2);
    run(w, 60);
    expect(total(f, 'lial_oet4')).toBeGreaterThan(1e-5);
  });

  it('lithium aluminium hydride reduces ethyl acetate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'thf', 20);
    add(w, f.id, 'lialh4', 0.5);
    add(w, f.id, 'ethyl_acetate', 1);
    run(w, 120);
    expect(total(f, 'lial_oet4')).toBeGreaterThan(1e-4);
  });

  it('2-methyl-2-butene and borane make disiamylborane', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'bh3_thf', 5);
    add(w, f.id, 'methylbutene', 2);
    f.T = 280;
    run(w, 60);
    expect(total(f, 'disiamylborane')).toBeGreaterThan(1e-4);
  });

  it('triethylamine neutralises acid', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'hcl_1m', 20);
    add(w, f.id, 'triethylamine', 1);
    run(w, 60);
    expect(f.contents!.ions['Et3NH+'] ?? 0).toBeGreaterThan(1e-4);
  });

  it('chlorite oxidises benzaldehyde to benzoic acid in mild acid', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 30);
    add(w, f.id, 'naclo2', 1);
    add(w, f.id, 'benzaldehyde', 1);
    add(w, f.id, 'acetic_1m', 10);
    run(w, 120);
    expect((f.contents!.solids.benzoic?.n ?? 0) + (f.contents!.sys.benz ?? 0)).toBeGreaterThan(1e-4);
  });

  it('LiOH hydrolyses ethyl acetate to ethanol', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 30);
    add(w, f.id, 'lioh', 2);
    add(w, f.id, 'ethyl_acetate', 2);
    f.T = 330;
    run(w, 120);
    expect((f.contents!.mol.ethanol ?? 0)).toBeGreaterThan(1e-3);
  });
});
