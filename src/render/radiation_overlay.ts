import { EQUIP } from '../sim/equipment';
import { toLocal } from '../sim/geometry';
import { SHIELD_MATS } from '../sim/radiation';
import type { Snapshot } from '../sim/snapshot';

export type RadKind = 'alpha' | 'beta' | 'gamma' | 'neutron';

export interface RadRaySeg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  kind: RadKind;
  alpha: number;
}

export interface ShieldBox {
  x: number;
  y: number;
  angle: number;
  w: number;
  h: number;
  type: string;
}

const RAD_COLORS: Record<RadKind, string> = {
  alpha: '#ff9d3b',
  beta: '#49d8ff',
  gamma: '#d86bff',
  neutron: '#7dff6b',
};

const MAX_RANGE: Record<RadKind, number> = {
  alpha: 48,
  beta: 240,
  gamma: 520,
  neutron: 500,
};

function muMass(table: [number, number][], E: number): number {
  if (E <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (E <= table[i][0]) {
      const [e0, m0] = table[i - 1];
      const [e1, m1] = table[i];
      const t = Math.log(E / e0) / Math.log(e1 / e0);
      return Math.exp(Math.log(m0) + t * (Math.log(m1) - Math.log(m0)));
    }
  }
  return table[table.length - 1][1];
}

/** Parametric entry/exit and chord length (mm) of segment a -> b through shield box [-w/2..w/2] x [-h..0]. */
export function rayBoxChord(o: ShieldBox, a: [number, number], b: [number, number]): { tEnter: number; tExit: number; lenMM: number } | null {
  const p = toLocal(a, o.x, o.y, o.angle);
  const q = toLocal(b, o.x, o.y, o.angle);
  let t0 = 0;
  let t1 = 1;
  const box: [number, number, number, number] = [-o.w / 2, o.w / 2, -o.h, 0];
  for (let i = 0; i < 2; i++) {
    const d = q[i] - p[i];
    const lo = box[i * 2];
    const hi = box[i * 2 + 1];
    if (Math.abs(d) < 1e-9) {
      if (p[i] < lo || p[i] > hi) return null;
      continue;
    }
    let ta = (lo - p[i]) / d;
    let tb = (hi - p[i]) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 >= t1) return null;
  }
  return { tEnter: t0, tExit: t1, lenMM: (t1 - t0) * Math.hypot(q[0] - p[0], q[1] - p[1]) };
}

function shieldTransmission(kind: RadKind, E: number, type: string, lenMM: number): number {
  const mat = SHIELD_MATS[type];
  if (!mat) return 1;
  if (kind === 'alpha') return 0;
  const cm = (mat.thick ?? lenMM) / 10;
  if (kind === 'beta') {
    const range = E > 0.8 ? 0.542 * E - 0.133 : 0.407 * Math.pow(Math.max(0.05, E), 1.38);
    const mass = mat.rho * cm;
    if (mass >= range) return 0;
    return Math.exp(-(17 * Math.pow(Math.max(0.05, E), -1.14)) * mass);
  }
  if (kind === 'gamma') {
    return Math.exp(-muMass(mat.mu, Math.max(0.05, E)) * mat.rho * cm);
  }
  return Math.exp(-mat.sigmaN * cm);
}

/** Casts attenuated alpha, beta, gamma, and neutron rays from active radioactive objects against shields. */
export function castRadiationRays(snap: Snapshot, raysPerEmitter = 48): RadRaySeg[] {
  const shields: ShieldBox[] = [];
  for (const o of snap.objects) {
    const d = EQUIP.get(o.type);
    if (d?.kind === 'shield') shields.push({ x: o.x, y: o.y, angle: o.angle, w: d.w, h: d.h, type: o.type });
  }

  const segs: RadRaySeg[] = [];
  for (const o of snap.objects) {
    if (!o.rad || o.rad.act <= 1) continue;
    const d = EQUIP.get(o.type);
    if (!d) continue;
    const ox = o.x;
    const oy = d.kind === 'source' ? o.y - d.h / 2 : d.kind === 'block' ? o.y - (o.bh ?? 20) / 2 : o.y - 25;
    const inten = Math.max(0.25, Math.min(1, Math.log10(o.rad.act) / 6));

    const kinds: [RadKind, number, number][] = [];
    if (o.rad.alpha) kinds.push(['alpha', o.rad.alpha, 0]);
    if (o.rad.beta) kinds.push(['beta', o.rad.beta, 0.2]);
    if (o.rad.gamma) kinds.push(['gamma', o.rad.gamma, 0.45]);
    if (o.rad.neutron) kinds.push(['neutron', o.rad.neutron, 0.7]);

    for (const [kind, energy, phaseOff] of kinds) {
      const count = kind === 'alpha' ? Math.max(16, Math.round(raysPerEmitter * 0.5)) : raysPerEmitter;
      const range = kind === 'beta' ? Math.min(260, 120 + 60 * energy) : MAX_RANGE[kind];
      for (let i = 0; i < count; i++) {
        const theta = ((i + phaseOff) / count) * Math.PI * 2;
        const dx = Math.cos(theta) * range;
        const dy = Math.sin(theta) * range;
        const hits: { tEnter: number; tExit: number; tr: number }[] = [];
        for (const s of shields) {
          const hit = rayBoxChord(s, [ox, oy], [ox + dx, oy + dy]);
          if (!hit) continue;
          const tr = shieldTransmission(kind, energy, s.type, hit.lenMM);
          hits.push({ tEnter: hit.tEnter, tExit: hit.tExit, tr });
        }
        hits.sort((a, b) => a.tEnter - b.tEnter);

        let curT = 0;
        let curAlpha = inten * (kind === 'gamma' ? 0.55 : kind === 'neutron' ? 0.65 : 0.75);
        for (const h of hits) {
          if (h.tEnter > curT) {
            segs.push({
              x0: ox + dx * curT,
              y0: oy + dy * curT,
              x1: ox + dx * h.tEnter,
              y1: oy + dy * h.tEnter,
              kind,
              alpha: curAlpha,
            });
          }
          curAlpha *= h.tr;
          curT = Math.max(curT, h.tExit);
          if (curAlpha < 0.02) break;
        }
        if (curAlpha >= 0.02 && curT < 1) {
          segs.push({
            x0: ox + dx * curT,
            y0: oy + dy * curT,
            x1: ox + dx,
            y1: oy + dy,
            kind,
            alpha: curAlpha,
          });
        }
      }
    }
  }
  return segs;
}

export function drawRadiationOverlay(
  ctx: CanvasRenderingContext2D,
  snap: Snapshot,
  time: number,
  W: number,
  H: number,
  dpr: number,
): void {
  const segs = castRadiationRays(snap);
  if (segs.length) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const speeds: Record<RadKind, number> = { alpha: 0.7, beta: 1.5, gamma: 2.6, neutron: 1.1 };
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const col = RAD_COLORS[s.kind];
      ctx.strokeStyle = col;
      ctx.globalAlpha = s.alpha * 0.34;
      ctx.lineWidth = s.kind === 'alpha' ? 2.2 : s.kind === 'gamma' ? 1.1 : 1.5;
      ctx.beginPath();
      ctx.moveTo(s.x0, s.y0);
      ctx.lineTo(s.x1, s.y1);
      ctx.stroke();

      // Animated particle pulse travelling outward along the surviving ray segment.
      const pulse = (time * speeds[s.kind] + (i * 0.6180339887) % 1) % 1;
      const px = s.x0 + (s.x1 - s.x0) * pulse;
      const py = s.y0 + (s.y1 - s.y0) * pulse;
      ctx.fillStyle = col;
      ctx.globalAlpha = s.alpha * 0.85;
      ctx.beginPath();
      ctx.arc(px, py, s.kind === 'alpha' ? 1.8 : 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Screen-space legend pill in the bottom-left of the stage.
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const sh = H / dpr;
  void W;
  const text = segs.length
    ? 'α Alpha · β Beta · γ Gamma · n⁰ Neutron'
    : 'Radiation rays active — drop a source & shields from the Radiation tab';
  ctx.font = '600 11px system-ui';
  const tw = ctx.measureText(text).width + 20;
  const bx = 12;
  const by = sh - 38;
  ctx.fillStyle = 'rgba(10, 14, 18, 0.84)';
  ctx.strokeStyle = 'rgba(120, 160, 190, 0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, tw, 24, 6);
  ctx.fill();
  ctx.stroke();

  if (segs.length) {
    const items: [string, string][] = [
      ['α Alpha', RAD_COLORS.alpha],
      ['β Beta', RAD_COLORS.beta],
      ['γ Gamma', RAD_COLORS.gamma],
      ['n⁰ Neutron', RAD_COLORS.neutron],
    ];
    let cx = bx + 10;
    for (const [label, color] of items) {
      ctx.fillStyle = color;
      ctx.fillText(label, cx, by + 16);
      cx += ctx.measureText(label).width + 11;
    }
  } else {
    ctx.fillStyle = '#9db1c4';
    ctx.fillText(text, bx + 10, by + 16);
  }
  ctx.restore();
}
