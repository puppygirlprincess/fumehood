import { SUB } from '../chem/registry';
import { emptyContents, gasMoles, isEmpty, liquidVolumeML, mergeInto, solidVolumeML, takeLiquid, tidy, type Contents } from './contents';
import { containerDef } from './equipment';
import { addGasMix, AIR_PER_CELL, cellFraction, cellIndex, takeGas } from './gasgrid';
import { pointInPoly, toLocal, type Pt } from './geometry';
import { ARM_L, ARM_R, contact, injectInto, isDummy, regionAt, type Region } from './body';
import { RL } from './physics';
import { addDrop, event, liquidLevelY, mergeMaterial, T_AMB, vesselPoly, type World, type WObj } from './world';

// Liquid syringe with a needle (10 mL). Its needle tip is the local origin; the barrel points up from it.
// It draws liquid (tip under a liquid surface) or gas (tip in a headspace or the room), squirts it out again, and can
// inject into the exposure dummy, which stands for a needlestick or accidental injection: a real laboratory hazard.

export const INJ_CAP = 10; // mL
export const NEEDLE = 34; // mm from the tip to the barrel

export type TipTarget =
  | { kind: 'liquid'; v: WObj }
  | { kind: 'headspace'; v: WObj }
  | { kind: 'dummy'; d: WObj; region: Region; vein: boolean }
  | { kind: 'air' };

export function tipOf(o: WObj): Pt {
  return [o.x, o.y];
}

/** What the needle tip is in. An IV injection needs the needle in a vein: on the arm or the back of the hand. */
export function tipTarget(w: World, o: WObj): TipTarget {
  const tip = tipOf(o);
  for (const d of w.objects) {
    if (!isDummy(d)) continue;
    const r = regionAt(d, tip[0], tip[1]);
    if (r) return { kind: 'dummy', d, region: r, vein: r === 'hands' || onArm(d, tip) };
  }
  for (const v of w.objects) {
    const def = containerDef(v.type);
    if (!def || !v.contents) continue;
    if (!pointInPoly(tip, vesselPoly(v, def))) continue;
    const vol = liquidVolumeML(v.contents);
    if (vol > 0.05 && tip[1] > liquidLevelY(v, def)) return { kind: 'liquid', v };
    return { kind: 'headspace', v };
  }
  return { kind: 'air' };
}

function onArm(d: WObj, p: Pt): boolean {
  const l = toLocal(p, d.x, d.y, d.angle);
  return pointInPoly(l, ARM_L) || pointInPoly(l, ARM_R);
}

export function loadOf(o: WObj): Contents {
  return (o.load ??= emptyContents());
}
export function gasML(o: WObj): number {
  let n = 0;
  for (const k in o.gasLoad ?? {}) n += o.gasLoad![k];
  return n * RL * T_AMB * 1000;
}
export function heldML(o: WObj): number {
  const c = loadOf(o);
  return liquidVolumeML(c) + solidVolumeML(c) + gasML(o);
}

export function describeLoad(o: WObj): string {
  const c = loadOf(o);
  const parts: string[] = [];
  const liq = liquidVolumeML(c);
  if (liq > 0.005) parts.push(`${liq.toFixed(2)} mL ${mainLiquid(c)}`);
  const g = gasML(o);
  if (g > 0.005) parts.push(`${g.toFixed(2)} mL ${mainGas(o.gasLoad!)}`);
  return parts.length ? parts.join(' + ') : 'empty';
}

function mainLiquid(c: Contents): string {
  let best = '';
  let bestM = 0;
  for (const m of [c.mol, c.org]) for (const k in m) {
    const s = SUB.get(k);
    if (s && m[k] * s.mm > bestM) {
      bestM = m[k] * s.mm;
      best = s.name.toLowerCase();
    }
  }
  if (c.W > 0) return best && bestM > c.W * 18 ? best : Object.keys(c.ions).length || Object.keys(c.sys).length || best ? 'solution' : 'water';
  return best || 'liquid';
}

function mainGas(g: Record<string, number>): string {
  const n = Object.values(g).reduce((a, b) => a + b, 0);
  if ((g.N2 ?? 0) / n > 0.7 && (g.O2 ?? 0) / n > 0.15) return 'air';
  let best = '';
  let bestN = 0;
  for (const k in g) if (g[k] > bestN) {
    bestN = g[k];
    best = k;
  }
  return (SUB.get(best)?.name ?? best).toLowerCase();
}

/** Pulls the plunger back by `mL`: liquid if the tip is under a liquid, otherwise gas from wherever it is. */
export function draw(w: World, o: WObj, mL: number) {
  const room = Math.max(0, INJ_CAP - heldML(o));
  const want = Math.min(mL, room);
  if (want <= 1e-4) return;
  const t = tipTarget(w, o);
  const gas = (o.gasLoad ??= {});
  if (t.kind === 'liquid') {
    const c = t.v.contents!;
    const got = takeLiquid(c, Math.min(want, liquidVolumeML(c)), false);
    mergeInto(loadOf(o), got);
    o.T = t.v.T;
    return;
  }
  const n = want / 1000 / (RL * T_AMB);
  if (t.kind === 'headspace') {
    const c = t.v.contents!;
    const tot = gasMoles(c);
    const f = Math.min(1, n / Math.max(1e-12, tot));
    for (const k in c.gas) {
      const x = c.gas[k] * f;
      c.gas[k] -= x;
      gas[k] = (gas[k] ?? 0) + x;
    }
    return;
  }
  if (t.kind === 'dummy') return; // the plunger only draws a little blood back; nothing is modelled
  // room air, with whatever else is in the cell
  const g = w.grid;
  const idx = cellIndex(g, o.x, o.y);
  let other = 0;
  if (idx >= 0) for (const k in g.sp) {
    const x = cellFraction(g, idx, k);
    if (x <= 0) continue;
    const got = takeGas(g, idx, k, n * x);
    gas[k] = (gas[k] ?? 0) + got;
    other += got;
  }
  const air = Math.max(0, n - other);
  gas.N2 = (gas.N2 ?? 0) + 0.79 * air;
  gas.O2 = (gas.O2 ?? 0) + 0.21 * air;
  void AIR_PER_CELL;
}

/** Pushes the whole content out at the tip: into a vessel, onto the dummy's skin, or into the room. */
export function expel(w: World, o: WObj) {
  const c = loadOf(o);
  const gas = o.gasLoad ?? {};
  const t = tipTarget(w, o);
  const [x, y] = tipOf(o);
  if (t.kind === 'liquid' || t.kind === 'headspace') {
    const def = containerDef(t.v.type)!;
    if (!isEmpty(c)) mergeMaterial(w, t.v, def, c, o.T);
    for (const k in gas) t.v.contents!.gas[k] = (t.v.contents!.gas[k] ?? 0) + gas[k];
  } else if (t.kind === 'dummy') {
    if (!isEmpty(c)) contact(w, t.d, t.region, c, o.T);
    addGasMix(w.grid, cellIndex(w.grid, x, y), gas);
  } else {
    if (!isEmpty(c)) addDrop(w, c, o.T, x, y + 3, 0, 120, o.id);
    addGasMix(w.grid, cellIndex(w.grid, x, y), gas);
  }
  o.load = emptyContents();
  o.gasLoad = {};
}

/** Injects everything in the syringe into the dummy, intramuscularly or into a vein. */
export function inject(w: World, o: WObj, route: 'im' | 'iv') {
  const t = tipTarget(w, o);
  const [x, y] = tipOf(o);
  if (t.kind !== 'dummy') {
    event(w, 'inject-miss', x, y, 'Nothing to inject into', `Move the needle tip onto the exposure dummy first (an arm or the back of a hand for a vein).`, true, o.id);
    return;
  }
  if (route === 'iv' && !t.vein) {
    event(w, 'inject-miss', x, y, 'No vein here', 'An intravenous injection needs the needle in a vein: put the tip on an arm or the back of a hand.', true, o.id);
    return;
  }
  if (heldML(o) < 0.005) {
    event(w, 'inject-miss', x, y, 'The syringe is empty', 'Draw some liquid or gas first: dip the needle into a vessel and pull the plunger.', true, o.id);
    return;
  }
  const c = loadOf(o);
  tidy(c);
  injectInto(w, t.d, route, c, o.gasLoad ?? {}, o.T, tipOf(o));
  o.load = emptyContents();
  o.gasLoad = {};
}
