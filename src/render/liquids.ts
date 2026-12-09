/** 1D shallow-water liquid surface simulation per vessel: inertial sloshing, stirrer vortex, and meniscus curvature. */
export const SURF_N = 20;

export interface LiquidSurface {
  h: Float32Array;
  v: Float32Array;
  prevX: number;
  prevY: number;
  prevAngle: number;
  vx: number;
  vy: number;
  vortex: number;
  phase: number;
  initialized: boolean;
}

export interface LiquidSurfaceInput {
  x: number;
  y: number;
  angle: number;
  width: number;
  depth: number;
  stirring: boolean;
  boiling: boolean;
  bubbles: number;
  dt: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

export function createLiquidSurface(x = 0, y = 0, angle = 0): LiquidSurface {
  return {
    h: new Float32Array(SURF_N),
    v: new Float32Array(SURF_N),
    prevX: x,
    prevY: y,
    prevAngle: angle,
    vx: 0,
    vy: 0,
    vortex: 0,
    phase: 0,
    initialized: false,
  };
}

export function stepLiquidSurface(s: LiquidSurface, input: LiquidSurfaceInput): void {
  const dt = clamp(input.dt, 0.001, 0.04);
  if (!s.initialized) {
    s.prevX = input.x;
    s.prevY = input.y;
    s.prevAngle = input.angle;
    s.initialized = true;
    return;
  }

  const width = Math.max(4, input.width);
  const depth = Math.max(1, input.depth);
  const nvx = clamp((input.x - s.prevX) / dt, -2500, 2500);
  const nvy = clamp((input.y - s.prevY) / dt, -2500, 2500);
  const ax = clamp((nvx - s.vx) / dt, -4000, 4000);
  const dAngle = Math.atan2(Math.sin(input.angle - s.prevAngle), Math.cos(input.angle - s.prevAngle));
  const omega = clamp(dAngle / dt, -12, 12);

  s.vx = nvx;
  s.vy = nvy;
  s.prevX = input.x;
  s.prevY = input.y;
  s.prevAngle = input.angle;

  s.phase += dt * (input.stirring ? 14 : 7);
  const maxAmp = Math.min(18, Math.max(2, depth * 0.45));
  const rippleAmp = (input.boiling ? 16 : 0) + Math.min(14, Math.sqrt(Math.max(0, input.bubbles)) * 22);

  for (let i = 0; i < SURF_N; i++) {
    const u = (i / (SURF_N - 1)) * 2 - 1;
    // Accelerating right tilts the liquid level upward (-Y) on the left wall (u < 0).
    s.v[i] += (ax * u + omega * width * 0.25 * u) * dt * 0.015;
    if (rippleAmp > 0) {
      s.v[i] += Math.sin(s.phase * 1.7 + i * 2.13) * Math.cos(s.phase * 0.9 - i * 1.1) * rippleAmp * dt;
    }
  }

  const subDt = dt / 2;
  const damp = Math.exp(-3.2 * subDt);
  const c2 = 160;
  for (let step = 0; step < 2; step++) {
    for (let i = 0; i < SURF_N; i++) {
      const hm = i > 0 ? s.h[i - 1] : s.h[0];
      const hp = i < SURF_N - 1 ? s.h[i + 1] : s.h[SURF_N - 1];
      const lap = hm + hp - 2 * s.h[i];
      s.v[i] = (s.v[i] + (c2 * lap - 18 * s.h[i]) * subDt) * damp;
    }
    let sum = 0;
    for (let i = 0; i < SURF_N; i++) {
      s.h[i] = clamp(s.h[i] + s.v[i] * subDt, -maxAmp, maxAmp);
      sum += s.h[i];
    }
    const mean = sum / SURF_N;
    for (let i = 0; i < SURF_N; i++) s.h[i] -= mean;
  }

  const targetVortex = input.stirring ? 1 : 0;
  s.vortex += (targetVortex - s.vortex) * Math.min(1, dt * 4);
}

/** Vertical offset (+downward, mm) at normalized coordinate u in [-1, 1]. */
export function surfaceOffsetAt(s: LiquidSurface, u: number, depth: number, convexMeniscus: boolean): number {
  const uc = clamp(u, -1, 1);
  const f = ((uc + 1) * 0.5) * (SURF_N - 1);
  const i0 = Math.min(SURF_N - 1, Math.max(0, Math.floor(f)));
  const i1 = Math.min(SURF_N - 1, i0 + 1);
  const t = f - i0;
  let off = s.h[i0] * (1 - t) + s.h[i1] * t;

  if (s.vortex > 0.001) {
    const vortexDepth = s.vortex * Math.min(15, Math.max(1, depth) * 0.38);
    // Integral of (1/3 - u^2) over [-1, 1] is 0, keeping apparent volume constant.
    off += vortexDepth * (1 / 3 - uc * uc) * 1.5;
  }

  const edge = Math.pow(Math.abs(uc), 6);
  off += (convexMeniscus ? 2.6 : -2.6) * edge;

  const limit = Math.max(3, Math.min(20, depth * 0.6));
  return Number.isFinite(off) ? clamp(off, -limit, limit) : 0;
}
