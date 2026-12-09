import { describe, expect, it } from 'vitest';
import { liquidVolumeML } from '../src/sim/contents';
import { applyCommand, createWorld, stepWorld, type World } from '../src/sim/world';

const run = (w: World, s: number, dt = 1 / 20) => { for (let i = 0; i < Math.round(s / dt); i++) stepWorld(w, dt); };

describe('ready-built setups', () => {
  it('the nitric acid plant builds, heats, runs, and makes nitrate without bursting or backing liquid into the hot side', () => {
    const w = createWorld();
    applyCommand(w, { type: 'build', model: 'ostwald', x: 0, y: 0 });
    const by = (t: string) => w.objects.filter((o) => o.type === t);
    expect(by('balloon').length).toBe(1);
    expect(by('tubereactor').length).toBe(1);
    expect(by('washbottle').length).toBe(3);
    expect(by('absorber').length).toBe(1);
    expect(by('tubing').length).toBe(9);
    const rx = by('tubereactor')[0];
    const feed = by('tubing')[0];
    expect(feed.pinched).toBe(true);
    run(w, 500);
    expect(rx.T).toBeGreaterThan(1000);
    feed.pinched = false;
    run(w, 60);
    by('tap')[0].level = 0.02;
    run(w, 1100);
    const kinds = new Set(w.events.map((e) => e.kind));
    expect(kinds.has('explosion')).toBe(false);
    expect(kinds.has('stopper')).toBe(false);
    // nothing was sucked back into the reactor or the cooled flask
    expect(liquidVolumeML(rx.contents!)).toBe(0);
    const nitrate = (t: string) => by(t).reduce((s, v) => s + (v.contents!.ions['NO3-'] ?? 0), 0);
    expect(nitrate('rbf250')).toBeGreaterThan(3e-3); // strong acid condensing in the cooled flask
    expect(nitrate('absorber') + nitrate('beaker600')).toBeGreaterThan(1e-4); // weak acid from the column
  });

  it('the reactivity showcase is armed and each station goes off when triggered', () => {
    const w = createWorld();
    applyCommand(w, { type: 'build', model: 'showcase', x: 0, y: 0 });
    const by = (ty: string) => w.objects.filter((o) => o.type === ty);
    const crucible = by('crucible')[0];
    const dish = by('beaker600')[0];
    const cyl = by('cylinder100')[0];
    const solid = (v: typeof crucible, id: string) => v.contents!.solids[id]?.n ?? 0;
    run(w, 20);
    // armed, nothing has happened yet
    expect(by('balloon').length).toBe(1);
    expect(solid(crucible, 'al2o3')).toBe(0);
    expect(dish.contents!.ions['K+'] ?? 0).toBeLessThan(1e-4);
    // trigger everything
    for (const p of by('peristaltic')) p.on = true;
    by('tubing').find((t) => t.pinched)!.pinched = false;
    for (const b of by('burner')) b.on = false;
    by('burner')[0].on = true;
    let cylMax = 0;
    for (let i = 0; i < 400 * 20; i++) { stepWorld(w, 1 / 20); cylMax = Math.max(cylMax, cyl.T); if (i === 380 * 20) by('burner')[1].on = true; }
    expect(solid(crucible, 'al2o3')).toBeGreaterThan(0.02); // thermite went off
    expect(dish.contents!.ions['K+'] ?? 0).toBeGreaterThan(0.02); // potassium reacted with the water
    expect(cylMax).toBeGreaterThan(340); // peroxide decomposed violently
    expect(w.events.some((e) => e.kind === 'pop')).toBe(true); // hydrogen balloon met the flame
  });
});
