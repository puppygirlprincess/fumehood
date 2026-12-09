import { describe, expect, it } from 'vitest';
import { detectorExpect, NUCLIDES } from '../src/sim/radiation';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';

function run(w: World, seconds: number, dt = 0.25) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) stepWorld(w, dt);
}
const rate = (w: World, g: WObj) => detectorExpect(w, [g.x, g.y]).cps;

/** A source at the origin with a counter straight above it. */
function bench(nuclide: string, gap = 100) {
  const w = createWorld();
  const src = spawn(w, 'source', 0, 0, { nuclide });
  const g = spawn(w, 'geiger', 0, -gap - 7);
  return { w, src, g };
}

describe('radioactivity', () => {
  it('decays by half every half-life', () => {
    const w = createWorld();
    const s = spawn(w, 'source', 0, 0, { nuclide: 'ba137m', act: 4000 });
    run(w, NUCLIDES.ba137m.half);
    expect(s.act!).toBeGreaterThan(1950);
    expect(s.act!).toBeLessThan(2050);
  });

  it('gets weaker with distance roughly as the inverse square for gamma', () => {
    const near = bench('ba137m', 100);
    near.src.act = 20000;
    const far = bench('ba137m', 300);
    far.src.act = 20000;
    const bg = detectorExpect(near.w, [0, 1e6]).cps;
    const ratio = (rate(near.w, near.g) - bg) / (rate(far.w, far.g) - bg);
    expect(ratio).toBeGreaterThan(7);
    expect(ratio).toBeLessThan(11);
  });

  it('is cut by lead for gamma but barely by thin aluminium', () => {
    const { w, g } = bench('ba137m', 100);
    const open = rate(w, g);
    spawn(w, 'alplate', 0, -50, { angle: 0 });
    const withAl = rate(w, g);
    expect(withAl).toBeGreaterThan(open * 0.9);
    spawn(w, 'leadbrick', 0, -52);
    const withLead = rate(w, g);
    expect(withLead).toBeLessThan(open * 0.5);
  });

  it('stops beta with aluminium and alpha with paper', () => {
    const sr = bench('sr90', 60);
    const srOpen = rate(sr.w, sr.g);
    expect(srOpen).toBeGreaterThan(50);
    spawn(sr.w, 'alplate', 0, -30);
    expect(rate(sr.w, sr.g)).toBeLessThan(srOpen * 0.1);
    const am = bench('am241', 30);
    const amOpen = rate(am.w, am.g);
    expect(amOpen).toBeGreaterThan(50);
    spawn(am.w, 'paper', 0, -15);
    expect(rate(am.w, am.g)).toBeLessThan(amOpen * 0.1);
  });

  it('counts at random, close to the expected rate', () => {
    const { w, g } = bench('cs137', 60);
    const expected = rate(w, g);
    run(w, 60, 0.1);
    const mean = (g.counts ?? 0) / 60;
    expect(mean).toBeGreaterThan(expected * 0.85);
    expect(mean).toBeLessThan(expected * 1.15);
  });

  it('eluting the generator makes a short-lived Ba-137m sample, and a second elution straight away gives much less', () => {
    const w = createWorld();
    const gen = spawn(w, 'bagen', 0, 0);
    applyCommand(w, { type: 'set', id: gen.id, key: 'elute', value: true });
    run(w, 1);
    const first = w.objects.filter((o) => o.nuclide === 'ba137m');
    expect(first.length).toBe(1);
    expect(first[0].act!).toBeGreaterThan(5000);
    applyCommand(w, { type: 'set', id: gen.id, key: 'elute', value: true });
    run(w, 1);
    const second = w.objects.filter((o) => o.nuclide === 'ba137m')[1];
    expect(second.act!).toBeLessThan(first[0].act! * 0.1);
  });

  it('sees the natural potassium-40 in a potassium chloride solution, a little', () => {
    const w = createWorld();
    const beaker = spawn(w, 'beaker250', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'kcl_2m', amount: 200, target: beaker.id, x: 0, y: 0 });
    const g = spawn(w, 'geiger', 0, -130);
    const bg = detectorExpect(w, [1e6, 0]).cps;
    expect(rate(w, g)).toBeGreaterThan(bg);
  });

  it('accumulates dose on the exposure dummy near a strong gamma source', () => {
    const w = createWorld();
    const dummy = spawn(w, 'dummy', 0, 0);
    spawn(w, 'source', 300, 0, { nuclide: 'co60', act: 3.7e9 });
    run(w, 10);
    expect(dummy.dose ?? 0).toBeGreaterThan(0);
    expect(dummy.usv!).toBeGreaterThan(100);
  });

  it('a strong source splits water into hydrogen and peroxide, warms it and delivers dose, a weak one barely does', () => {
    const run1 = (act: number) => {
      const w = createWorld();
      const beaker = spawn(w, 'beaker250', 0, 0);
      applyCommand(w, { type: 'reagent', preset: 'nacl_1m', amount: 100, target: beaker.id, x: 0, y: 0 });
      spawn(w, 'source', 120, 0, { nuclide: 'co60', act });
      const H0 = beaker.contents!.gas.H2 ?? 0;
      const T0 = beaker.T;
      run(w, 120, 0.5);
      return { beaker, dH: (beaker.contents!.gas.H2 ?? 0) - H0, dT: beaker.T - T0 };
    };
    const weak = run1(3.7e4);
    const strong = run1(3.7e14);
    expect(strong.beaker.rad!).toBeGreaterThan(1);
    expect(strong.beaker.rad!).toBeGreaterThan(weak.beaker.rad! * 1e6);
    expect(strong.dH).toBeGreaterThan(weak.dH * 1e5);
    expect(strong.beaker.contents!.mol.h2o2 ?? 0).toBeGreaterThan(0);
    expect(strong.dT).toBeGreaterThan(weak.dT + 0.01);
  });

  it('darkens silver chloride under heavy irradiation, and lead shielding prevents it', () => {
    const go = (shield: boolean) => {
      const w = createWorld();
      const beaker = spawn(w, 'beaker250', 0, 0);
      applyCommand(w, { type: 'reagent', preset: 'agno3_01m', amount: 50, target: beaker.id, x: 0, y: 0 });
      applyCommand(w, { type: 'reagent', preset: 'nacl_1m', amount: 5, target: beaker.id, x: 0, y: 0 });
      spawn(w, 'source', 100, 0, { nuclide: 'co60', act: 1e16 });
      if (shield) spawn(w, 'leadbrick', 55, -20, { angle: Math.PI / 2 });
      for (let i = 0; i < 40; i++) stepWorld(w, 0.5);
      return beaker.contents!.solids.Ag?.n ?? 0;
    };
    expect(go(false)).toBeGreaterThan(go(true) * 5 + 1e-9);
  });

  it('makes the exposure dummy ill at about a sievert', () => {
    const w = createWorld();
    const dummy = spawn(w, 'dummy', 0, 0);
    dummy.dose = 2e6;
    spawn(w, 'source', 300, 0, { nuclide: 'co60', act: 3.7e9 });
    run(w, 2);
    expect(dummy.body!.organ).toBeGreaterThan(0.1);
    expect(w.events.some((e) => e.kind === 'radiation')).toBe(true);
  });

  describe('neutron activation', () => {
    const setup = (nuclide: string, shield?: string) => {
      const w = createWorld();
      const beaker = spawn(w, 'beaker250', 0, 0);
      applyCommand(w, { type: 'reagent', preset: 'agno3_01m', amount: 100, target: beaker.id, x: 0, y: 0 });
      spawn(w, 'source', 100, 0, { nuclide, act: 1e12 });
      if (shield) spawn(w, shield, 55, 0);
      return { w, beaker };
    };
    it('makes silver in solution radioactive near a neutron source, and the induced activity decays away', () => {
      const { w, beaker } = setup('ambe');
      run(w, 120, 0.5);
      const A110 = (beaker.ind?.ag110 ?? 0) * 6.022e23 * Math.LN2 / 24.6;
      expect(A110).toBeGreaterThan(1);
      const g = spawn(w, 'geiger', 0, -140);
      const bg = detectorExpect(w, [1e6, 0]).cps;
      expect(rate(w, g)).toBeGreaterThan(bg);
      // pull the source away: the activity dies with the 24.6 s half-life
      w.objects.find((o) => o.nuclide === 'ambe')!.act = 0;
      const before = beaker.ind!.ag110;
      run(w, 24.6, 0.5);
      expect(beaker.ind!.ag110).toBeLessThan(before * 0.6);
      expect(beaker.ind!.ag110).toBeGreaterThan(before * 0.4);
    });
    it('does not activate anything with gamma, beta or alpha sources', () => {
      for (const nu of ['co60', 'cs137', 'sr90', 'am241']) {
        const { w, beaker } = setup(nu);
        run(w, 60, 0.5);
        expect(Object.keys(beaker.ind ?? {}).length).toBe(0);
      }
    });
    it('is stopped by paraffin but not by lead', () => {
      const bare = setup('ambe');
      run(bare.w, 60, 0.5);
      const wax = setup('ambe', 'waxblock');
      run(wax.w, 60, 0.5);
      const lead = setup('ambe', 'leadbrick');
      run(lead.w, 60, 0.5);
      expect(wax.beaker.ind?.ag110 ?? 0).toBeLessThan((bare.beaker.ind?.ag110 ?? 0) * 0.5);
      expect(lead.beaker.ind?.ag110 ?? 0).toBeGreaterThan((bare.beaker.ind?.ag110 ?? 0) * 0.5);
    });
    it('clears the induced activity when the vessel is emptied', () => {
      const { w, beaker } = setup('ambe');
      run(w, 30, 0.5);
      expect(Object.keys(beaker.ind ?? {}).length).toBeGreaterThan(0);
      applyCommand(w, { type: 'empty', id: beaker.id });
      expect(beaker.ind).toBeUndefined();
    });
  });
});
