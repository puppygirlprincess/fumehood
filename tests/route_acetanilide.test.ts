import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';

// Four-step telescoped route:  benzene → nitrobenzene → anilinium → aniline → acetanilide
const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };

describe('multi-step: benzene to acetanilide', () => {
  it('runs', () => {
    const w = createWorld();
    const f = spawn(w, 'beaker250', 0, 0);
    const c = () => f.contents!;
    const n = (id: string) => (c().org[id] ?? 0) + (c().solids[id]?.n ?? 0) + (c().solids[id]?.nl ?? 0) + (c().mol?.[id] ?? 0);

    // 1 nitration (mixed acid)
    add(w, f.id, 'h2so4_conc', 10); add(w, f.id, 'hno3_conc', 10); add(w, f.id, 'benzene', 3);
    run(w, 300);
    // 2 Béchamp reduction: iron + HCl, warm
    add(w, f.id, 'Fe', 8); add(w, f.id, 'hcl_6m', 30); f.T = 340;
    run(w, 600);
    // 3 basify to free the aniline
    add(w, f.id, 'naoh_1m', 250);
    run(w, 120);
    // 4 acetylate
    add(w, f.id, 'acetic_anhydride', 6);
    run(w, 300);
    expect(n('acetanilide')).toBeGreaterThan(1e-3);
  });
});
