import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld } from '../src/sim/world';

const add = (w: any, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const hold = (w: any, v: any, T: number, s: number) => { for (let i = 0; i < s * 4; i++) { v.T = T; stepWorld(w, 0.25); } };

function trial(mix: boolean) {
  const w = createWorld();
  const v = spawn(w, 'crucible', 0, 0);
  add(w, v.id, 'sio2', 4);
  add(w, v.id, 'Mg', 1);
  hold(w, v, 900, 2);
  const layered = v.contents!.mix ?? 1;
  if (mix) { applyCommand(w, { type: 'mix', id: v.id }); hold(w, v, 900, 4); }
  hold(w, v, 900, 8);
  const mgo = v.contents!.solids.Si;
  return { layered, mixed: v.contents!.mix ?? 1, mgo: mgo ? mgo.n + mgo.nl : 0 };
}

describe('mixing solid powders', () => {
  it('powders poured in turn sit in layers until they are mixed', () => {
    const r = trial(true);
    expect(r.layered).toBeLessThan(0.1);
    expect(r.mixed).toBeGreaterThan(0.9);
  });
  it('a mixed powder reacts much faster than layered powders', () => {
    const a = trial(false);
    const b = trial(true);
    expect(b.mgo).toBeGreaterThan(Math.max(a.mgo * 2.5, 1e-4));
  });
  it('shaking the vessel mixes too, and liquid makes a slurry', () => {
    const w = createWorld();
    const v = spawn(w, 'crucible', 0, 0);
    add(w, v.id, 'cuo', 2);
    add(w, v.id, 'Mg', 1);
    for (let i = 0; i < 8; i++) stepWorld(w, 0.25);
    expect(v.contents!.mix ?? 1).toBeLessThan(0.2);
    for (let i = 0; i < 40; i++) { v.x += i % 2 ? 80 : -80; stepWorld(w, 0.05); }
    expect(v.contents!.mix ?? 1).toBeGreaterThan(0.3);
    const b = spawn(w, 'beaker250', 400, 0);
    add(w, b.id, 'cuo', 2);
    add(w, b.id, 'Mg', 1);
    add(w, b.id, 'water', 50);
    for (let i = 0; i < 8; i++) stepWorld(w, 0.25);
    expect(b.contents!.mix ?? 1).toBe(1);
  });
});
