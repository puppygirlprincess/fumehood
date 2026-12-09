import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld } from '../src/sim/world';

const run = (w: ReturnType<typeof createWorld>, s: number, dt = 1 / 20) => { for (let i = 0; i < Math.round(s / dt); i++) stepWorld(w, dt); };

function synth(warm: boolean) {
  const w = createWorld();
  const fl = spawn(w, 'erlenmeyer250', 0, 0);
  const add = (p: string, a: number) => applyCommand(w, { type: 'reagent', preset: p, amount: a, target: fl.id, x: 0, y: 0 });
  add('aminophenol', 5);
  add('water', 15);
  add('acetic_anhydride', 6);
  if (warm) fl.T = 340;
  run(w, 600);
  return fl;
}
const sol = (fl: ReturnType<typeof synth>, id: string) => fl.contents!.solids[id]?.n ?? 0;

describe('4-aminophenol and acetic anhydride', () => {
  it('exist as reagents', async () => {
    const { PRESETS } = await import('../src/chem/presets');
    expect(PRESETS.some((p) => p.id === 'aminophenol')).toBe(true);
    expect(PRESETS.some((p) => p.id === 'acetic_anhydride')).toBe(true);
    expect(PRESETS.some((p) => p.id === 'paracetamol')).toBe(true);
  });
  it('make paracetamol and acetic acid, using up the aminophenol', () => {
    const fl = synth(true);
    const c = fl.contents!;
    const made = sol(fl, 'paracetamol') + (c.mol?.paracetamol ?? 0);
    expect(made).toBeGreaterThan(0.025);
    expect(sol(fl, 'aminophenol')).toBeLessThan(0.01);
  });
});
