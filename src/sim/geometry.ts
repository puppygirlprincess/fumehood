// 2D geometry helpers shared by the simulation and the renderer. World units are millimetres, y points down.

export type Pt = [number, number];

export function rot(p: Pt, a: number): Pt {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
}

export function toWorld(local: Pt[], x: number, y: number, a: number): Pt[] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return local.map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]);
}

export function toLocal(p: Pt, x: number, y: number, a: number): Pt {
  return rot([p[0] - x, p[1] - y], -a);
}

export function polyArea(p: Pt[]): number {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]);
  return Math.abs(a / 2);
}

/** Part of polygon with y ≥ yCut (below the horizontal line, since y points down). Sutherland–Hodgman. */
export function clipBelow(p: Pt[], yCut: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const ina = a[1] >= yCut;
    const inb = b[1] >= yCut;
    if (ina) out.push(a);
    if (ina !== inb) {
      const t = (yCut - a[1]) / (b[1] - a[1]);
      out.push([a[0] + t * (b[0] - a[0]), yCut]);
    }
  }
  return out;
}

/** Part of polygon with y ≤ yCut. */
export function clipAbove(p: Pt[], yCut: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const ina = a[1] <= yCut;
    const inb = b[1] <= yCut;
    if (ina) out.push(a);
    if (ina !== inb) {
      const t = (yCut - a[1]) / (b[1] - a[1]);
      out.push([a[0] + t * (b[0] - a[0]), yCut]);
    }
  }
  return out;
}

export function bounds(p: Pt[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of p) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

/** Height y of a horizontal surface such that the area of the polygon below it equals `area`. */
export function levelForArea(p: Pt[], area: number): number {
  const b = bounds(p);
  if (area <= 0) return b.maxY;
  let lo = b.minY; // high surface (more area)
  let hi = b.maxY;
  for (let i = 0; i < 40; i++) {
    const mid = 0.5 * (lo + hi);
    if (polyArea(clipBelow(p, mid)) > area) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

export function pointInPoly(pt: Pt, p: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function segIntersect(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export function dist(a: Pt, b: Pt) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function circleArc(cx: number, cy: number, r: number, a0: number, a1: number, n: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}
