import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const gas = (v: WObj, id: string) => v.contents!.gas[id] ?? 0;
const run = (w: World, f: WObj, s: number, T?: number) => { for (let i = 0; i < s / 0.25; i++) { if (T) f.T = T; stepWorld(w, 0.25); } };
/** Runs and returns the highest amount of a gas seen on the way (hot gas leaves an open vessel, so the end state understates it). */
const peak = (w: World, f: WObj, id: string, s: number, T?: number) => { let m = 0; for (let i = 0; i < s / 0.25; i++) { if (T) f.T = T; stepWorld(w, 0.25); m = Math.max(m, gas(f, id)); } return m; };
const flask = (T = 298.15) => { const w = createWorld(); const f = spawn(w, 'rbf250', 0, 0); f.T = T; return { w, f }; };

describe('Ostwald process', () => {
  it('ammonia and oxygen over platinum at 1100 K give NO and water', () => {
    const { w, f } = flask(1100);
    add(w, f.id, 'Pt', 2);
    add(w, f.id, 'NH3', 100);
    add(w, f.id, 'O2', 150);
    const no = peak(w, f, 'NO', 20, 1100);
    expect(no).toBeGreaterThan(5e-5);
    expect(gas(f, 'NH3')).toBeLessThan(1e-4);
  });

  it('without a catalyst the ammonia burns mostly to nitrogen', () => {
    const { w, f } = flask(1100);
    add(w, f.id, 'NH3', 100);
    add(w, f.id, 'O2', 150);
    const no = peak(w, f, 'NO', 20, 1100);
    expect(no).toBeLessThan(1e-6);
    expect(gas(f, 'NH3')).toBeLessThan(1e-4); // the ammonia still burns, to N2 and water
    expect(gas(f, 'N2')).toBeGreaterThan(1e-3);
  });

  it('NO and oxygen make NO2 at room temperature', () => {
    const { w, f } = flask();
    add(w, f.id, 'NO', 100);
    add(w, f.id, 'O2', 100);
    run(w, f, 30);
    expect(gas(f, 'NO2')).toBeGreaterThan(1e-4);
  });

  it('NO2 over water gives nitrate, acid and NO', () => {
    const { w, f } = flask();
    add(w, f.id, 'water', 20);
    add(w, f.id, 'NO2', 200);
    const no = peak(w, f, 'NO', 60);
    expect(f.contents!.ions['NO3-'] ?? 0).toBeGreaterThan(1e-4);
    expect(no).toBeGreaterThan(1e-6);
    expect(-Math.log10(f.contents!.h)).toBeLessThan(3);
  });
});
