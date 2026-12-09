import { AQ, SUB, SYS } from '../chem/registry';
import type { AqState } from './aqueous';
import { orgVolumeML, type Contents } from './contents';

export type RGBA = [number, number, number, number];

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const RGB_CACHE = new Map<string, [number, number, number]>();
export function rgb(hex: string) {
  let v = RGB_CACHE.get(hex);
  if (!v) RGB_CACHE.set(hex, (v = hexToRgb(hex)));
  return v;
}

/** Beer–Lambert: accumulate per-channel absorbance for a species of colour spec at concentration conc. */
function absorb(acc: [number, number, number], hex: string, ref: number, conc: number, path: number) {
  if (!(conc > 0)) return;
  const [r, g, b] = rgb(hex);
  const k = (conc / ref) * path;
  acc[0] += -Math.log10(Math.max(r / 255, 0.03)) * k;
  acc[1] += -Math.log10(Math.max(g / 255, 0.03)) * k;
  acc[2] += -Math.log10(Math.max(b / 255, 0.03)) * k;
}

const BASE_WATER: [number, number, number] = [214, 234, 248];

/** Colour of the polar liquid phase as seen through a vessel `widthMM` wide. */
export function polarColor(c: Contents, aq: AqState, widthMM: number): RGBA {
  const path = Math.max(0.4, Math.min(1.8, Math.sqrt(widthMM / 30)));
  const A: [number, number, number] = [0, 0, 0];
  const V = aq.V;
  for (const id in c.ions) {
    const s = AQ.get(id);
    if (s?.color) absorb(A, s.color.hex, s.color.ref, c.ions[id] / V, path);
  }
  for (const id in c.cx) {
    const s = AQ.get(id);
    if (s?.color) absorb(A, s.color.hex, s.color.ref, c.cx[id] / V, path);
  }
  for (const sid in c.sys) {
    const sy = SYS.get(sid)!;
    const al = aq.alpha[sid];
    if (!al) continue;
    sy.forms.forEach((f, k) => {
      const s = AQ.get(f)!;
      if (s.color) absorb(A, s.color.hex, s.color.ref, (c.sys[sid] * al[k]) / V, path);
    });
  }
  for (const id in c.mol) {
    const s = SUB.get(id);
    if (s?.aqColor) absorb(A, s.aqColor.hex, s.aqColor.ref, c.mol[id] / V, path);
  }
  // Starch–iodine complex: intense blue-black.
  const starch = (c.mol.starch ?? 0) / V;
  if (starch > 0) {
    const iod = ((c.mol.I2 ?? 0) + (c.cx['I3-'] ?? 0)) / V;
    absorb(A, '#151a56', 0.00012, Math.min(iod, starch * 0.5), path);
  }
  // Pure glycerol, detergent, etc. barely tint; strong acids/ethanol are clear.
  if ((c.mol.detergent ?? 0) > 0) absorb(A, '#9fd8a8', 0.2, (c.mol.detergent ?? 0) / V, path);
  const T = [Math.pow(10, -A[0]), Math.pow(10, -A[1]), Math.pow(10, -A[2])];
  const avgT = (T[0] + T[1] + T[2]) / 3;
  return [BASE_WATER[0] * T[0], BASE_WATER[1] * T[1], BASE_WATER[2] * T[2], Math.min(0.95, 0.24 + 0.72 * (1 - avgT))];
}

export function orgColor(c: Contents, widthMM: number): RGBA {
  const Vo = orgVolumeML(c) / 1000;
  if (Vo <= 0) return [240, 240, 228, 0.2];
  const path = Math.max(0.4, Math.min(2.5, widthMM / 30));
  const A: [number, number, number] = [0, 0, 0];
  let base: [number, number, number] = [244, 244, 232];
  let alpha = 0.2;
  for (const id in c.org) {
    const frac = c.org[id] / Vo;
    if (id === 'I2') absorb(A, '#9a2cc8', 0.002, frac, path);
    else if (id === 'bromine') absorb(A, '#8a2a0e', 0.3, frac, path);
    else {
      const s = SUB.get(id)!;
      if (s.color) {
        // pure coloured liquids (oil, molten wax)
        const share = (c.org[id] * s.mm) / (s.density ?? 1) / 1000 / Vo;
        base = mix(base, rgb(s.color), share);
        alpha = Math.max(alpha, 0.25 + 0.5 * share);
      }
    }
  }
  const T = [Math.pow(10, -A[0]), Math.pow(10, -A[1]), Math.pow(10, -A[2])];
  const avgT = (T[0] + T[1] + T[2]) / 3;
  return [base[0] * T[0], base[1] * T[1], base[2] * T[2], Math.min(0.95, alpha + 0.7 * (1 - avgT))];
}

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Approximate glow colour of a hot object (blackbody), with intensity 0..1. */
export function glow(T: number): RGBA | null {
  if (T < 780) return null;
  const t = Math.min(1, (T - 780) / 1400);
  const r = 255;
  const g = Math.round(40 + 200 * Math.pow(t, 0.9));
  const b = Math.round(10 + 180 * Math.pow(t, 2));
  return [r, g, b, Math.min(0.85, 0.15 + t * 0.8)];
}

export function solidColor(id: string, T: number): string {
  const s = SUB.get(id);
  return s?.color ?? '#dddddd';
}

/** A single representative colour for a small parcel of material (drops, grains). */
export function parcelColor(c: Contents, aq: AqState): string {
  const vp = aq.V;
  const vo = orgVolumeML(c) / 1000;
  let solid: string | null = null;
  let maxSolid = 0;
  for (const k in c.solids) {
    const n = c.solids[k].n + c.solids[k].nl;
    if (n > maxSolid) {
      maxSolid = n;
      solid = solidColor(k, 298);
    }
  }
  if (vp < 1e-7 && vo < 1e-7) return solid ?? '#cccccc';
  const col = vo > vp ? orgColor(c, 8) : polarColor(c, aq, 8);
  const a = Math.max(0.55, col[3]);
  return `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${a.toFixed(2)})`;
}

export function gasTint(gas: Record<string, number>, T: number, Vhead: number): RGBA | null {
  const RL = 0.082057;
  const p = (id: string) => ((gas[id] ?? 0) * RL * T) / Math.max(Vhead, 1e-6);
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  const layer = (rgbv: [number, number, number], op: number) => {
    op = Math.min(0.85, op);
    if (op < 0.01) return;
    r = r * (1 - op) + rgbv[0] * op;
    g = g * (1 - op) + rgbv[1] * op;
    b = b * (1 - op) + rgbv[2] * op;
    a = a + op * (1 - a);
  };
  layer([150, 62, 20], p('NO2') * 6);
  layer([196, 214, 70], p('Cl2') * 3);
  layer([130, 40, 150], p('I2') * 300);
  layer([150, 45, 20], p('bromine') * 5);
  layer([250, 250, 250], (p('smoke_nh4cl') + p('smoke_mgo') + p('smoke_p4o10')) * 200);
  layer([255, 255, 255], Math.max(0, p('water') - 0.12) * 1.2);
  if (a < 0.01) return null;
  return [r / a, g / a, b / a, a];
}
