import { describe, expect, it } from 'vitest';
import { solveAqueous } from '../src/sim/aqueous';
import { applyCommand, createWorld, spawn, stepWorld } from '../src/sim/world';

describe('halogens in water', () => {
  it('bromine water is acidic and contains bromide and hypobromous acid', () => {
    const w = createWorld();
    const b = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
    applyCommand(w, { type: 'reagent', preset: 'water', amount: 100, target: b.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'bromine', amount: 2, target: b.id, x: 0, y: 0 });
    for (let i = 0; i < 960; i++) stepWorld(w, 0.25);
    const pH = -Math.log10(solveAqueous(b.contents!, b.T).h);
    expect(pH).toBeLessThan(4.5);
    expect(pH).toBeGreaterThan(2);
    expect(b.contents!.ions['Br-']).toBeGreaterThan(1e-5);
    expect(b.contents!.sys.hobr).toBeGreaterThan(1e-5);
  });
});
