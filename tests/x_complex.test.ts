import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const flask = (w: World) => spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });

describe('classic coordination complexes', () => {
  it('ammonia dissolves the zinc hydroxide and forms the tetraammine complex', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 20);
    add(w, f.id, 'zncl2', 2);
    add(w, f.id, 'nh3_2m', 40);
    run(w, 60);
    expect(f.contents!.cx['[Zn(NH3)4]2+'] ?? 0).toBeGreaterThan(1e-4);
  });

  it('ammonia turns nickel(II) sulfate solution blue-violet as the hexaammine forms', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'niso4_05m', 10);
    add(w, f.id, 'nh3_2m', 30);
    run(w, 60);
    expect(f.contents!.cx['[Ni(NH3)6]2+'] ?? 0).toBeGreaterThan(1e-4);
  });

  it('ammonia forms the hexaammine cobalt(II) complex in cobalt(II) chloride', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'cocl2_05m', 10);
    add(w, f.id, 'nh3_2m', 30);
    run(w, 60);
    expect(f.contents!.cx['[Co(NH3)6]2+'] ?? 0).toBeGreaterThan(1e-5);
  });

  it('ammonia forms the tetraammine cadmium complex in cadmium sulfate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'cdso4_05m', 10);
    add(w, f.id, 'nh3_2m', 30);
    run(w, 60);
    expect(f.contents!.cx['[Cd(NH3)4]2+'] ?? 0).toBeGreaterThan(1e-4);
  });

  it('silver chloride dissolves in sodium thiosulfate as the bis(thiosulfato)argentate complex', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'agno3_01m', 10);
    add(w, f.id, 'nacl_1m', 10);
    run(w, 30);
    expect(f.contents!.solids.agcl?.n ?? 0).toBeGreaterThan(1e-4);
    add(w, f.id, 'na2s2o3_01m', 60);
    run(w, 120);
    expect(f.contents!.cx['[Ag(S2O3)2]3-'] ?? 0).toBeGreaterThan(1e-5);
  });


  it('lead(II) nitrate redissolves in excess sodium hydroxide as the hydroxoplumbate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'pbno32_05m', 10);
    add(w, f.id, 'naoh_1m', 40);
    run(w, 60);
    expect(f.contents!.cx['[Pb(OH)3]-'] ?? 0).toBeGreaterThan(1e-5);
  });

  it('iron(III) chloride and phenol give the violet phenoxide complex', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'water', 30);
    add(w, f.id, 'phenol', 1);
    add(w, f.id, 'fecl3_05m', 5);
    run(w, 60);
    expect(f.contents!.cx['[Fe(OC6H5)]2+'] ?? 0).toBeGreaterThan(1e-6);
  });

  it('iron(III) chloride and oxalic acid give the green trisoxalatoferrate complex', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'fecl3_05m', 10);
    add(w, f.id, 'oxalic', 2);
    run(w, 60);
    expect(f.contents!.cx['[Fe(C2O4)3]3-'] ?? 0).toBeGreaterThan(1e-5);
  });

  it('iron(III) chloride with excess thiocyanate forms the blood-red bis(thiocyanato) complex', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'fecl3_05m', 5);
    add(w, f.id, 'kscn_05m', 20);
    run(w, 60);
    expect(f.contents!.cx['[Fe(SCN)2]+'] ?? 0).toBeGreaterThan(1e-6);
  });

  it('copper(II) in concentrated hydrochloric acid forms the yellow-green tetrachlorocuprate', () => {
    const w = createWorld();
    const f = flask(w);
    add(w, f.id, 'hcl_conc', 20);
    add(w, f.id, 'cuso4_05m', 5);
    run(w, 60);
    expect(f.contents!.cx['[CuCl4]2-'] ?? 0).toBeGreaterThan(1e-6);
  });
});
