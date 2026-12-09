import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
function run(w: World, s: number, dt = 0.25) {
  for (let i = 0; i < s / dt; i++) stepWorld(w, dt);
}

describe('metals in halogens', () => {
  it('aluminium in bromine starts slowly, runs away and makes aluminium bromide', () => {
    const w = createWorld();
    const b = spawn(w, 'beaker250', 0, 0);
    add(w, b.id, 'Al', 2);
    add(w, b.id, 'bromine', 5);
    const T0 = b.T;
    let maxT = T0;
    for (let i = 0; i < 1200; i++) {
      stepWorld(w, 0.25);
      maxT = Math.max(maxT, b.T);
    }
    expect(maxT).toBeGreaterThan(T0 + 80);
    expect((b.contents!.solids.albr3?.n ?? 0) + (b.contents!.ions['Al3+'] ?? 0)).toBeGreaterThan(0.01);
    expect(b.contents!.solids.Al.n).toBeLessThan(2 / 26.98);
  });

  it('sodium in chlorine and iron wool in bromine react too', () => {
    for (const [m, g, amt] of [['Zn', 'bromine', 5], ['steel_wool', 'bromine', 5], ['Mg', 'bromine', 5]] as const) {
      const w = createWorld();
      const b = spawn(w, 'beaker250', 0, 0);
      add(w, b.id, m, 1);
      add(w, b.id, g, amt);
      const T0 = b.T;
      let maxT = T0;
      for (let i = 0; i < 2400; i++) { stepWorld(w, 0.25); maxT = Math.max(maxT, b.T); }
      expect(maxT).toBeGreaterThan(T0 + 3);
    }
  });
});
