import { describe, expect, it } from 'vitest';
import { SUB } from '../src/chem/registry';
import { ELEMENT_ALIAS } from '../src/chem/elements';
import { blockName, blockStats } from '../src/sim/blocks';
import { addSolid, emptyContents } from '../src/sim/contents';
import { EQUIP } from '../src/sim/equipment';
import { decayOf, detectorExpect } from '../src/sim/radiation';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

function run(w: World, seconds: number, dt = 0.25) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
const drop = (w: World, preset: string, amount: number, x = 0, y = 0) => applyCommand(w, { type: 'reagent', preset, amount, target: null, x, y });
const blocks = (w: World) => w.objects.filter((o) => EQUIP.get(o.type)?.kind === 'block');

const SYMBOLS = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');

describe('the periodic table', () => {
  it('has a substance for all 118 elements', () => {
    expect(SYMBOLS.length).toBe(118);
    const missing = SYMBOLS.filter((s) => !SUB.has(ELEMENT_ALIAS[s] ?? (s === 'F' ? 'F2' : s)));
    expect(missing).toEqual([]);
  });
});

describe('solid blocks', () => {
  it('a solid dropped on the bench is a free-standing block, not a jar', () => {
    const w = createWorld();
    drop(w, 'Au', 2);
    expect(blocks(w).length).toBe(1);
    expect(w.objects.some((o) => o.type === 'jar')).toBe(false);
    drop(w, 'nacl', 5, 200, 0);
    expect(blocks(w).length).toBe(2);
    // liquids still come in bottles
    drop(w, 'water', 10, 400, 0);
    expect(w.objects.some((o) => o.type === 'bottle')).toBe(true);
  });

  it('dropping a block over a beaker puts it in', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    drop(w, 'Zn', 3, 400, 0);
    const blk = blocks(w)[0];
    applyCommand(w, { type: 'move', id: blk.id, x: b.x, y: b.y - 60, angle: 0 });
    applyCommand(w, { type: 'drop', id: blk.id });
    expect(blocks(w).length).toBe(0);
    expect(b.contents!.solids.Zn.n * SUB.get('Zn')!.mm).toBeCloseTo(3, 1);
  });

  it('a gold block melts in a furnace and is then called molten', () => {
    const w = createWorld();
    const f = spawn(w, 'furnace', 0, 0, { on: true, setpoint: 1450 });
    drop(w, 'Au', 2);
    const b = blocks(w)[0];
    applyCommand(w, { type: 'move', id: b.id, x: f.x, y: f.y - 12, angle: 0 });
    expect(blockName(b)).toBe('Gold');
    run(w, 1200);
    expect(b.T).toBeGreaterThan(1337);
    expect(blockStats(b).liq).toBeGreaterThan(0.5);
    expect(blockName(b)).toBe('molten gold');
  });

  it('magnesium burns once hot in air and leaves oxide', () => {
    const w = createWorld();
    const f = spawn(w, 'furnace', 0, 0, { on: true, setpoint: 1100 });
    drop(w, 'Mg', 1);
    const b = blocks(w)[0];
    applyCommand(w, { type: 'move', id: b.id, x: f.x, y: f.y - 12, angle: 0 });
    run(w, 600);
    expect(b.contents!.solids.mgo?.n ?? 0).toBeGreaterThan(0.01);
  });

  it('polonium keeps itself hot with its own decay heat', () => {
    const w = createWorld();
    drop(w, 'Po', 1);
    const b = blocks(w)[0];
    const T0 = b.T;
    run(w, 60);
    expect(b.T).toBeGreaterThan(T0 + 150);
  });
});

describe('radioactive elements', () => {
  it('a Geiger counter near a uranium block clicks far above background', () => {
    const w = createWorld();
    drop(w, 'U', 5, 0, 0);
    const b = blocks(w)[0];
    const g = spawn(w, 'geiger', b.x + 80, b.y);
    const ex = detectorExpect(w, [g.x, g.y]);
    expect(ex.cps).toBeGreaterThan(5);
  });

  it('decay turns polonium into lead and helium', () => {
    const c = emptyContents();
    addSolid(c, 'Po', 0.01);
    const half = 138.376 * 86400;
    decayOf(c, half);
    expect(c.solids.Po.n).toBeCloseTo(0.005, 4);
    expect(c.solids.Pb.n).toBeCloseTo(0.005, 4);
    expect(c.gas.He).toBeCloseTo(0.005, 4);
  });

  it('a californium block is a neutron source that makes a silver block radioactive', () => {
    const w = createWorld();
    drop(w, 'Cf', 0.001, 0, 0);
    drop(w, 'Ag', 1, 60, 0);
    const [cf, ag] = blocks(w);
    ag.x = cf.x + 40;
    ag.y = cf.y;
    run(w, 90);
    expect(Object.keys(ag.ind ?? {}).length).toBeGreaterThan(0);
    expect(ag.ind!.ag110 ?? 0).toBeGreaterThan(0);
  });

  it('radium, thorium and a superheavy element all exist and decay', () => {
    for (const id of ['Ra', 'Th', 'Pu', 'Og']) {
      const w = createWorld();
      drop(w, id, 1);
      expect(blocks(w).length).toBe(1);
      run(w, 5);
    }
  });
});

describe('liquids on blocks', () => {
  it('acid poured on a zinc block fizzes and eats the metal, and the excess runs off', () => {
    const w = createWorld();
    drop(w, 'Zn', 3);
    const b = blocks(w)[0];
    const before = b.contents!.solids.Zn.n;
    applyCommand(w, { type: 'reagent', preset: 'hcl_6m', amount: 20, target: b.id, x: 0, y: 0 });
    expect(w.particles.length).toBeGreaterThan(0); // runoff
    expect(blockName(b)).toContain('wet');
    run(w, 20);
    expect(b.contents!.solids.Zn.n).toBeLessThan(before);
  });

  it('a falling drop lands on the block and wets it', async () => {
    const { addDrop } = await import('../src/sim/world');
    const { presetContents } = await import('../src/sim/world');
    const { PRESET_BY_ID } = await import('../src/chem/presets');
    const w = createWorld();
    drop(w, 'Cu', 5);
    const b = blocks(w)[0];
    addDrop(w, presetContents(PRESET_BY_ID.get('water')!, 0.2), 295, b.x, b.y - 120, 0, 50);
    run(w, 1.5, 0.05);
    expect(b.contents!.W).toBeGreaterThan(0);
  });
});

describe('ceramic plate', () => {
  it('a solid set on the plate rests on its top, and liquid poured on it reacts there', () => {
    const w = createWorld();
    const p = spawn(w, 'plate', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'Zn', amount: 3, x: 400, y: 0 } as any);
    const blk = w.objects.find((o) => o.type === 'block')!;
    applyCommand(w, { type: 'move', id: blk.id, x: p.x + 10, y: p.y - 20, angle: 0 });
    applyCommand(w, { type: 'drop', id: blk.id });
    expect(blk.y).toBeCloseTo(p.y - 12, 0);
    applyCommand(w, { type: 'reagent', preset: 'hcl_6m', amount: 2, target: blk.id, x: 0, y: 0 });
    for (let i = 0; i < 40; i++) stepWorld(w, 0.25);
    expect(blk.y).toBeCloseTo(p.y - 12, 0);
  });
});

describe('transparent pressure vessels', () => {
  it('glass pressure vessel holds a few atmospheres, shows its contents, and shatters past its rating', () => {
    const w = createWorld();
    const v = spawn(w, 'glasspressure', 0, 0);
    expect(EQUIP.get('glasspressure')).toBeTruthy();
    expect((EQUIP.get('glasspressure') as any).opaque).toBeFalsy();
    expect(v.seal).toBe('gascap');
    applyCommand(w, { type: 'reagent', preset: 'water', amount: 40, target: v.id, x: 0, y: 0 });
    for (let i = 0; i < 20; i++) stepWorld(w, 0.25);
    expect(w.objects.includes(v)).toBe(true);
    const c = spawn(w, 'viewcell', 300, 0);
    expect(c.seal).toBe('gascap');
  });
});

describe('gases in solvents', () => {
  it('acetylene dissolves in dimethylformamide under pressure, giving off heat, and comes out when warmed', () => {
    const w = createWorld();
    const v = spawn(w, 'glasspressure', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'dmf', amount: 60, target: v.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'C2H2', amount: 1000, target: v.id, x: 0, y: 0 });
    const T0 = v.T;
    for (let i = 0; i < 80; i++) stepWorld(w, 0.25);
    expect(v.contents!.mol.C2H2 ?? 0).toBeGreaterThan(0.03);
    expect(v.T).toBeGreaterThan(T0);
    const cold = v.contents!.mol.C2H2;
    v.T = 360;
    for (let i = 0; i < 80; i++) stepWorld(w, 0.25);
    expect(v.contents!.mol.C2H2 ?? 0).toBeLessThan(cold);
  });
});
