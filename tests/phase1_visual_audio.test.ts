import { describe, expect, it } from 'vitest';
import { createLiquidSurface, stepLiquidSurface, surfaceOffsetAt, SURF_N } from '../src/render/liquids';
import { collectLights, ironbowColor } from '../src/render/postfx';
import { castRadiationRays } from '../src/render/radiation_overlay';
import { buildSnapshot, type ObjView, type Snapshot } from '../src/sim/snapshot';
import { applyCommand, createWorld, spawn, stepWorld } from '../src/sim/world';
import { audioTelemetry } from '../src/ui/audio';

function emptySnap(objects: ObjView[] = [], paused = false): Snapshot {
  return {
    time: 1,
    objects,
    particles: [],
    grid: { nx: 4, ny: 4, x0: -50, y0: -50, cell: 25, img: new Uint8ClampedArray(64), fire: new Uint8Array(16) },
    events: [],
    detail: null,
    speed: 1,
    paused,
    history: { count: 0, index: null },
  };
}

describe('Phase 1 — liquid surface physics', () => {
  it('sloshes opposite acceleration, conserves mean height, and damps cleanly', () => {
    const s = createLiquidSurface(0, 0, 0);
    stepLiquidSurface(s, { x: 0, y: 0, angle: 0, width: 60, depth: 50, stirring: false, boiling: false, bubbles: 0, dt: 1 / 60 });
    // First move starts velocity v = +600 mm/s, then accelerate harder (+1200 mm/s)
    stepLiquidSurface(s, { x: 10, y: 0, angle: 0, width: 60, depth: 50, stirring: false, boiling: false, bubbles: 0, dt: 1 / 60 });
    stepLiquidSurface(s, { x: 30, y: 0, angle: 0, width: 60, depth: 50, stirring: false, boiling: false, bubbles: 0, dt: 1 / 60 });
    // Accelerating to the right drives left wall up (-Y) and right wall down (+Y)
    expect(s.h[0]).toBeLessThan(s.h[SURF_N - 1]);
    let mean = 0;
    for (let i = 0; i < SURF_N; i++) {
      expect(Number.isFinite(s.h[i])).toBe(true);
      mean += s.h[i];
    }
    expect(Math.abs(mean / SURF_N)).toBeLessThan(1e-6);

    const peak = Math.max(...Array.from(s.h, Math.abs));
    for (let k = 0; k < 180; k++) {
      stepLiquidSurface(s, { x: 30, y: 0, angle: 0, width: 60, depth: 50, stirring: false, boiling: false, bubbles: 0, dt: 1 / 60 });
    }
    const calm = Math.max(...Array.from(s.h, Math.abs));
    expect(calm).toBeLessThan(peak * 0.25);
  });

  it('forms a concave stirrer vortex and distinguishes aqueous vs mercury meniscus', () => {
    const s = createLiquidSurface(0, 0, 0);
    stepLiquidSurface(s, { x: 0, y: 0, angle: 0, width: 60, depth: 60, stirring: true, boiling: false, bubbles: 0, dt: 0.016 });
    for (let k = 0; k < 40; k++) {
      stepLiquidSurface(s, { x: 0, y: 0, angle: 0, width: 60, depth: 60, stirring: true, boiling: false, bubbles: 0, dt: 0.025 });
    }
    const center = surfaceOffsetAt(s, 0, 60, false);
    const mid = surfaceOffsetAt(s, 0.7, 60, false);
    // Larger +Y means lower surface (dipped vortex center)
    expect(center).toBeGreaterThan(mid);

    const calm = createLiquidSurface(0, 0, 0);
    // Aqueous meniscus curves upward (-Y) at the glass walls; mercury meniscus curves downward (+Y)
    expect(surfaceOffsetAt(calm, -1, 40, false)).toBeLessThan(surfaceOffsetAt(calm, 0, 40, false));
    expect(surfaceOffsetAt(calm, -1, 40, true)).toBeGreaterThan(surfaceOffsetAt(calm, 0, 40, true));
  });
});

describe('Phase 1 — FLIR Ironbow palette & 2D lighting', () => {
  it('ironbowColor produces bounded RGB with monotonic luminance', () => {
    const luma = (c: [number, number, number]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const cold = ironbowColor(200);
    const amb = ironbowColor(295);
    const warm = ironbowColor(500);
    const hot = ironbowColor(1100);
    for (const c of [cold, amb, warm, hot]) {
      for (const ch of c) {
        expect(ch).toBeGreaterThanOrEqual(0);
        expect(ch).toBeLessThanOrEqual(255);
      }
    }
    expect(luma(cold)).toBeLessThan(luma(amb));
    expect(luma(amb)).toBeLessThan(luma(warm));
    expect(luma(warm)).toBeLessThan(luma(hot));
  });

  it('collectLights extracts burners, flame tests, incandescent glow, HV arcs, and flashes', () => {
    const objs: ObjView[] = [
      { id: 1, type: 'burner', name: 'Burner', x: 0, y: 0, angle: 0, T: 295, on: true, level: 0.8 },
      { id: 2, type: 'beaker250', name: 'Beaker', x: 100, y: 0, angle: 0, T: 1200, flames: ['#2ecc71'], glow: [255, 160, 40, 0.7] },
      { id: 3, type: 'psu', name: 'HV PSU', x: 200, y: 0, angle: 0, T: 295, arcing: true, arc: [180, -40, 220, -40] },
    ];
    const snap = emptySnap(objs);
    const lights = collectLights(snap, [{ x: -50, y: -50, t0: 0.9, size: 120, color: '#fff4d6' }], 1.0);
    // 1 burner + 1 flame + 1 glow + 1 arc + 1 flash = 5 lights
    expect(lights.length).toBe(5);
    expect(lights.some((l) => l.g > 0.7 && l.r < 0.3)).toBe(true); // green copper flame
    expect(lights.some((l) => l.r > 0.9 && l.intensity > 1)).toBe(true); // flash / glow
  });
});

describe('Phase 1 — radiation metadata & shielding overlay', () => {
  it('buildSnapshot populates rad metadata for sources and K-40 vessels', () => {
    const w = createWorld();
    spawn(w, 'source', 0, 0, { nuclide: 'am241' });
    spawn(w, 'source', 80, 0, { nuclide: 'sr90' });
    spawn(w, 'source', 160, 0, { nuclide: 'co60' });
    spawn(w, 'source', 240, 0, { nuclide: 'ambe' });
    const bk = spawn(w, 'beaker250', 320, 0);
    applyCommand(w, { type: 'reagent', preset: 'water', amount: 50, target: bk.id, x: 0, y: 0 });
    applyCommand(w, { type: 'reagent', preset: 'kcl', amount: 15, target: bk.id, x: 0, y: 0 });
    stepWorld(w, 0.25);

    const snap = buildSnapshot(w, null, 1, false, { count: 0, index: null });
    const byNuc = new Map(snap.objects.filter((o) => o.nuclide).map((o) => [o.nuclide!, o]));
    expect(byNuc.get('am241')?.rad?.alpha).toBeGreaterThan(4);
    expect(byNuc.get('sr90')?.rad?.beta).toBeGreaterThan(2);
    expect(byNuc.get('co60')?.rad?.gamma).toBeGreaterThan(1);
    expect(byNuc.get('ambe')?.rad?.neutron).toBeGreaterThan(1e5);
    const bkView = snap.objects.find((o) => o.id === bk.id)!;
    expect(bkView.rad?.act).toBeGreaterThan(1);
  });

  it('castRadiationRays attenuates alpha at paper, beta at aluminium, gamma at lead, and neutrons at wax', () => {
    const maxUpwardTravel = (nuclide: string, shieldType?: string) => {
      const w = createWorld();
      spawn(w, 'source', 0, 0, { nuclide });
      if (shieldType) spawn(w, shieldType, 0, -25);
      const snap = buildSnapshot(w, null, 1, false, { count: 0, index: null });
      const segs = castRadiationRays(snap, 32);
      // Upward rays (-Y direction, source center at y = -7)
      const upRays = segs.filter((s) => s.kind === 'alpha' && s.y1 < s.y0 && Math.abs(s.x1 - s.x0) < Math.abs(s.y1 - s.y0) * 0.25 && s.alpha >= 0.05);
      return upRays.reduce((mx, s) => Math.max(mx, -7 - s.y1), 0);
    };

    const sumUpwardAlpha = (nuclide: string, shieldType: string) => {
      const w = createWorld();
      spawn(w, 'source', 0, 0, { nuclide });
      spawn(w, shieldType, 0, -35);
      const snap = buildSnapshot(w, null, 1, false, { count: 0, index: null });
      const segs = castRadiationRays(snap, 48);
      return segs
        .filter((s) => s.y1 < -90 && Math.abs(s.x1 - s.x0) < Math.abs(s.y1 - s.y0) * 0.25)
        .reduce((acc, s) => acc + s.alpha, 0);
    };

    // Paper blocks alpha from Am-241 (stops at y = -25, ~18 mm above source) vs unshielded ~48 mm
    expect(maxUpwardTravel('am241')).toBeGreaterThan(40);
    expect(maxUpwardTravel('am241', 'paper')).toBeLessThan(22);

    // Aluminium stops Sr-90 beta rays while paper lets them pass
    expect(sumUpwardAlpha('sr90', 'paper')).toBeGreaterThan(1.0);
    expect(sumUpwardAlpha('sr90', 'alplate')).toBeLessThan(0.05);

    // Lead shields Co-60 gamma far better than paraffin wax
    expect(sumUpwardAlpha('co60', 'leadbrick')).toBeLessThan(sumUpwardAlpha('co60', 'waxblock') * 0.5);

    // Paraffin wax shields Am-Be neutrons far better than lead
    expect(sumUpwardAlpha('ambe', 'waxblock')).toBeLessThan(sumUpwardAlpha('ambe', 'leadbrick'));
  });
});

describe('Phase 1 — continuous WebAudio telemetry', () => {
  it('maps boiling, bubbling, burners, pumps, vacuum pitch, and arcs into [0, 1], zeroed when paused', () => {
    const active = emptySnap([
      { id: 1, type: 'beaker250', name: 'B', x: 0, y: 0, angle: 0, T: 373, bubbles: 0.02, boiling: true, vapour: 0.01 },
      { id: 2, type: 'burner', name: 'Burner', x: 0, y: 0, angle: 0, T: 295, on: true, level: 0.7 },
      { id: 3, type: 'vacpump', name: 'Pump', x: 0, y: 0, angle: 0, T: 295, on: true },
      { id: 4, type: 'vacoven', name: 'Oven', x: 0, y: 0, angle: 0, T: 320, P: 0.05 },
      { id: 5, type: 'psu', name: 'PSU', x: 0, y: 0, angle: 0, T: 295, arcing: true },
    ]);
    const t = audioTelemetry(active);
    expect(t.fizz).toBeGreaterThan(0.2);
    expect(t.boil).toBeGreaterThan(0.4);
    expect(t.burner).toBeGreaterThan(0.5);
    expect(t.pump).toBeGreaterThan(0.5);
    expect(t.pumpPitch).toBeCloseTo(0.95, 2);
    expect(t.arc).toBe(1);

    const atmPump = audioTelemetry(emptySnap([{ id: 3, type: 'vacpump', name: 'Pump', x: 0, y: 0, angle: 0, T: 295, on: true }, { id: 4, type: 'vacoven', name: 'Oven', x: 0, y: 0, angle: 0, T: 295, P: 1.0 }]));
    expect(t.pumpPitch).toBeGreaterThan(atmPump.pumpPitch);

    const paused = audioTelemetry({ ...active, paused: true });
    expect(paused).toEqual({ fizz: 0, boil: 0, burner: 0, pump: 0, pumpPitch: 0, arc: 0 });
  });
});
