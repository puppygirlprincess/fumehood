import { psat, SUB } from '../chem/registry';
import type { Substance } from '../chem/types';
import { chemStep } from './chemistry';
import { OXIDES, OXIDE_ID } from '../chem/elementchem';
import { AREA, addSolid, emptyContents, heatCapacity, isEmpty, mergeInto, orgVolumeML, polarVolumeML, takeLiquid, type Contents } from './contents';

/** Liquid lying on a block (the film), not counting the block's own molten metal. */
export const filmML = (c: Contents) => polarVolumeML(c) + orgVolumeML(c);
import { chamberAt } from './chamber';
import { EQUIP, containerDef } from './equipment';
import { addGas, cellIndex, type GasGrid, type Ignition } from './gasgrid';
import { pointInPoly } from './geometry';
import { addDrop, event, mergeMaterial, objName, rand, rimWorld, spawn, T_AMB, vesselPoly, type WObj, type World } from './world';

// Solids dropped on the bench are free-standing blocks, not jars. A block is a lump of one substance with a real
// temperature: it warms and cools in the room air by convection and radiation, takes heat from a hot plate under it, a
// flame, a furnace, an induction coil or an arc, melts at its melting point (absorbing the latent heat) and boils away
// at its boiling point. Radioactive elements warm themselves with their decay heat; magnesium burns once hot enough.
// Drop a block on a vessel to put it in. Simplifications: one dominant substance sets the phase behaviour, the block is
// a lump of uniform temperature, and nothing is vaporised into the room air as a hazard.

export const PX_PER_CM = 12;
const SIGMA = 5.67e-8;
const CHAMBER_CP = 1500;

/** Width and height in scene units for a block of this mass. */
export function blockShape(sub: Substance, grams: number): { bw: number; bh: number } {
  const vol = grams / (sub.density ?? 2); // cm³
  const a = sub.form === 'ribbon' ? 3.5 : sub.form === 'wire' ? 5 : sub.form === 'powder' || sub.form === 'crystals' ? 1.6 : 1.3;
  const L = Math.cbrt(vol / a); // cm
  const bh = Math.min(70, Math.max(sub.form === 'ribbon' || sub.form === 'wire' ? 5 : 13, L * PX_PER_CM));
  const bw = Math.min(120, Math.max(24, L * a * PX_PER_CM));
  return { bw, bh };
}

export interface BlockStats {
  mass: number;
  Cp: number;
  V: number;
  dom?: string;
  liq: number;
}

export function blockStats(o: WObj): BlockStats {
  const c = o.contents;
  const out: BlockStats = { mass: 0, Cp: 0, V: 0, liq: 0 };
  if (!c) return out;
  let domM = 0;
  for (const k in c.solids) {
    const s = SUB.get(k);
    const e = c.solids[k];
    const n = e.n + e.nl;
    if (!s || n <= 0) continue;
    const m = n * s.mm;
    out.mass += m;
    out.Cp += n * s.cp;
    out.V += m / (s.density ?? 2);
    if (m > domM) {
      domM = m;
      out.dom = k;
      out.liq = e.nl / n;
    }
  }
  out.Cp = Math.max(out.Cp, heatCapacity(c));
  return out;
}

/** What to call the block: "gold", "molten gold", "partly molten tin (40 % liquid)". */
export function blockName(o: WObj): string {
  const st = blockStats(o);
  const s = st.dom ? SUB.get(st.dom) : undefined;
  if (!s) return 'Empty block';
  const nm = s.name.replace(/^./, (ch) => ch.toLowerCase()).replace(/ \(.*\)$/, '');
  const wet = o.contents && filmML(o.contents) > 0.02 ? 'wet ' : '';
  if (st.liq >= 0.5) return `${wet}molten ${nm}`;
  if (st.liq >= 0.01) return `${wet}partly molten ${nm} (${(st.liq * 100).toFixed(0)} % liquid)`;
  return wet ? `wet ${nm}` : s.name;
}

const isConductive = (id: string | undefined) => {
  const s = id ? SUB.get(id) : undefined;
  return !!s && (s.classes.includes('metal') || id === 'graphite' || id === 'carbon_foam');
};

/** Puts a new block of a substance on the bench. */
export function spawnBlock(w: World, sub: string, grams: number, x: number, y: number): WObj {
  const s = SUB.get(sub)!;
  const g = Math.min(2000, Math.max(0.001, grams));
  const c = emptyContents();
  addSolid(c, sub, g / s.mm, AREA[s.form ?? 'powder'] ?? 1);
  const { bw, bh } = blockShape(s, g);
  const o = spawn(w, 'block', x, y, { contents: c, sub, bw, bh, label: s.name });
  o.T = sub === 'ice' ? 255 : sub === 'dry_ice' ? 195 : T_AMB;
  return o;
}

/** Changes the mass of a block, keeping its temperature. */
export function setBlockMass(o: WObj, grams: number) {
  const c = o.contents;
  const st = blockStats(o);
  if (!c || !st.dom || !(grams > 0) || st.mass <= 0) return;
  const f = Math.min(2000, grams) / st.mass;
  for (const k in c.solids) {
    c.solids[k].n *= f;
    c.solids[k].nl *= f;
  }
  const s = SUB.get(st.dom)!;
  const sh = blockShape(s, st.mass * f);
  o.bw = sh.bw;
  o.bh = sh.bh;
}

/** Drops a block into a vessel if it is over one. Returns true when it went in. */
export function pourBlock(w: World, o: WObj): boolean {
  if (!o.contents) return false;
  const cx = o.x;
  const cy = o.y - (o.bh ?? 20) / 2;
  for (const v of w.objects) {
    const vd = containerDef(v.type);
    if (!vd || !v.contents || vd.filter) continue;
    const poly = vesselPoly(v, vd);
    const [r1, r2] = rimWorld(v, vd);
    const mid: [number, number] = [(r1[0] + r2[0]) / 2, (r1[1] + r2[1]) / 2];
    const half = Math.hypot(r1[0] - r2[0], r1[1] - r2[1]) / 2;
    const over = Math.abs(cx - mid[0]) < half + 6 && cy < mid[1] + 6 && cy > mid[1] - 120;
    if (!pointInPoly([cx, cy], poly) && !over) continue;
    if (v.seal && v.seal !== 'open') continue;
    mergeMaterial(w, v, vd, o.contents, o.T);
    if (o.ind) {
      v.ind ??= {};
      for (const k in o.ind) v.ind[k] = (v.ind[k] ?? 0) + o.ind[k];
    }
    w.objects.splice(w.objects.indexOf(o), 1);
    for (const q of w.objects) if (q.attach === o.id) q.attach = undefined;
    return true;
  }
  return false;
}

/** A liquid poured or dripped onto a block: it keeps a film, the rest runs off the sides. */
export function wetBlock(w: World, o: WObj, add: Contents, Tadd: number) {
  const c = o.contents;
  if (!c || isEmpty(add)) return;
  const footprint = ((o.bw ?? 30) / PX_PER_CM) * ((o.bh ?? 20) / PX_PER_CM);
  const room = Math.max(0, 0.4 * footprint - filmML(c));
  let kept = add;
  if (filmML(add) > room) {
    kept = room > 0.01 ? takeLiquid(add, room, true) : emptyContents();
    if (!isEmpty(add)) {
      const side = rand(w) < 0.5 ? -1 : 1;
      addDrop(w, add, Tadd, o.x + side * ((o.bw ?? 30) / 2 + 4), o.y - (o.bh ?? 20), side * 150, 60, o.id);
    }
  }
  const Cp1 = blockStats(o).Cp;
  const Cp2 = heatCapacity(kept);
  if (Cp1 + Cp2 > 0) o.T = (Cp1 * o.T + Cp2 * Tadd) / (Cp1 + Cp2);
  mergeInto(c, kept);
}

/** Elements that burn in air when a block gets hot enough: oxide, heat per mol of element (J), ignition temperature, speed. */
const BURN: Record<string, { ox: string; nM: number; dH: number; ait: number; rate: number }> = {};
for (const r of OXIDES) BURN[r.el] = { ox: OXIDE_ID[r.el], nM: r.nM, dH: (-r.dHf * 1000) / r.nM, ait: r.ait, rate: 0.02 * (r.speed ?? 1) };

/** Applies heat to a block, handling melting and freezing at the dominant substance's melting point. */
function applyEnergy(o: WObj, st: BlockStats, E: number) {
  const c = o.contents!;
  const s = SUB.get(st.dom!)!;
  const e = c.solids[st.dom!];
  const mp = s.mp ?? Infinity;
  const hf = (s.dHfus ?? (9.6 * mp) / 1000) * 1000; // J/mol, Richard's rule when not tabulated
  const Cp = st.Cp;
  let T = o.T;
  if (E > 0) {
    if (T < mp) {
      const need = Cp * (mp - T);
      if (E <= need) {
        o.T = T + E / Cp;
        return;
      }
      T = mp;
      E -= need;
    }
    if (e.n > 1e-15 && isFinite(mp)) {
      const dn = Math.min(e.n, E / hf);
      e.n -= dn;
      e.nl += dn;
      E -= dn * hf;
      if (e.n > 1e-15) {
        o.T = mp;
        return;
      }
    }
    o.T = T + E / Cp;
  } else {
    if (T > mp) {
      const room = Cp * (T - mp);
      if (-E <= room) {
        o.T = T + E / Cp;
        return;
      }
      T = mp;
      E += room;
    }
    if (e.nl > 1e-15 && isFinite(mp)) {
      const dn = Math.min(e.nl, -E / hf);
      e.nl -= dn;
      e.n += dn;
      E += dn * hf;
      if (e.nl > 1e-15) {
        o.T = mp;
        return;
      }
    }
    o.T = T + E / Cp;
  }
}

export function stepBlocks(w: World, dt: number, ignitions: Ignition[], g: GasGrid) {
  for (const o of [...w.objects]) {
    const def = EQUIP.get(o.type);
    if (!def || def.kind !== 'block' || !o.contents) continue;
    const st = blockStats(o);
    if (!st.dom || st.mass < 1e-7) {
      w.objects.splice(w.objects.indexOf(o), 1);
      continue;
    }
    const s = SUB.get(st.dom)!;
    const L = Math.cbrt(Math.max(st.V, 1e-4));
    const A = 6 * L * L * 1e-4; // m²
    const conductive = isConductive(st.dom);
    const eps = conductive ? 0.35 : 0.85;
    const bw = o.bw ?? 30;
    let T = o.T;
    let P = o.decayW ?? 0;
    let linked = false;
    // heat links to hot things: [conductance W/K, source temperature K, what to cool afterwards]
    const links: { G: number; Ts: number; chamber?: WObj }[] = [];
    for (const d of w.objects) {
      const dd = EQUIP.get(d.type);
      if (!dd) continue;
      if (dd.kind === 'furnace') {
        if (Math.abs(o.x - d.x) < dd.w / 2 - 22 && o.y > d.y - dd.h + 30 && o.y < d.y - 8) {
          const Tw = d.plateT ?? T_AMB;
          const Gr = 4 * 0.7 * SIGMA * A * Math.pow((Tw + T) / 2, 3);
          links.push({ G: 5 * A + Gr, Ts: Tw, chamber: d });
          linked = true;
        }
      } else if (dd.kind === 'hotplate' || dd.kind === 'mantle') {
        const top = d.y - dd.h;
        if (dd.kind === 'hotplate' && Math.abs(o.x - d.x) < dd.w / 2 - 2 && Math.abs(o.y - top) < 9) links.push({ G: 3.5 * Math.min(1, bw / 60 + 0.2), Ts: d.plateT ?? T_AMB });
      } else if (dd.kind === 'burner' && d.on && (d.level ?? 0) > 0) {
        const baseY = d.y - dd.h;
        const Lf = 40 + 90 * (d.level ?? 0);
        if (Math.abs(o.x - d.x) < 18 + bw / 2 && o.y < baseY + 6 && o.y > baseY - Lf - 10) {
          const t = Math.min(1, Math.max(0, (baseY - o.y) / Lf));
          const coupling = 0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.1));
          links.push({ G: (dd.power ?? 0.9) * (d.level ?? 0) * coupling * Math.min(1, bw / 40 + 0.3), Ts: dd.flameT ?? 1750 });
        }
      } else if (dd.kind === 'induction' && d.on && conductive) {
        if (Math.abs(o.x - d.x) < dd.w / 2 - 8 && o.y > d.y - dd.h && o.y < d.y + 6) {
          const pw = (d.level ?? 0.5) * 15000 * (1 - Math.exp(-st.mass / 8));
          P += pw;
          d.pw = (d.pw ?? 0) + pw;
        }
      } else if (dd.kind === 'arcmelter' && d.on) {
        const hearth = d.y - dd.h * 0.38;
        if (Math.abs(o.x - d.x) < dd.w / 2 - 20 && o.y > hearth - 10 && o.y < hearth + 14) {
          // the hearth is water-cooled copper
          links.push({ G: 0.6, Ts: 300 });
          if (conductive && st.mass >= 0.3) {
            const I = Math.max(10, d.ilim ?? 100);
            P += I * 32;
            d.pw = (d.pw ?? 0) + I * 32;
            d.arcing = true;
            d.note = `arc ${I.toFixed(0)} A, ${((I * 32) / 1000).toFixed(1)} kW into ${objName(o)}`;
            ignitions.push({ idx: cellIndex(g, d.x, hearth - 30), T: 5000 });
            if (!o.arcSeen) {
              o.arcSeen = true;
              event(w, 'arc', d.x, hearth - 30, 'Arc struck', 'The arc between the tungsten electrode and the charge is thousands of degrees hot. Real arc melters run in argon under a viewing filter, because the light blinds and burns.', false);
            }
          } else if (!d.arcing) d.note = 'the arc needs a metal or graphite charge to strike';
        }
      }
    }
    // losses to the room, unless the block sits inside a furnace chamber
    // (inside an environmental chamber the surroundings are the chamber: its temperature, and convection that fades in a vacuum)
    const chEnv = chamberAt(w, o.x, o.y - (o.bh ?? 20) / 2);
    const Tenv = chEnv ? chEnv.T : T_AMB;
    const conv = chEnv ? Math.max(0.02, Math.min(3, Math.sqrt(chEnv.P))) : 1;
    if (!linked) P -= conv * 10 * A * (T - Tenv) + eps * SIGMA * A * (Math.pow(T, 4) - Math.pow(Tenv, 4));
    // metals that burn in air: they need oxygen, so an inert or evacuated chamber stops them
    const b = BURN[st.dom];
    const pO2 = chEnv ? chEnv.P * chEnv.xO2 : 0.21;
    if (b && T > b.ait && pO2 >= 0.02 && SUB.get(b.ox)) {
      const e = o.contents.solids[st.dom];
      const dn = (e.n + e.nl) * (1 - Math.exp(-b.rate * Math.min(5, pO2 / 0.21) * dt));
      const frac = e.n + e.nl > 0 ? dn / (e.n + e.nl) : 0;
      e.n -= e.n * frac;
      e.nl -= e.nl * frac;
      addSolid(o.contents, b.ox, dn / b.nM, 2);
      P += (dn * b.dH) / dt;
      o.burning = true;
      if (!chEnv) ignitions.push({ idx: cellIndex(g, o.x, o.y - (o.bh ?? 20) - 10), T: 2500 });
      if (!o.burnWarned) {
        o.burnWarned = true;
        event(w, 'fire', o.x, o.y - (o.bh ?? 20), `${s.name} is burning`, `${s.name} reached its ignition temperature in air and burns with a blinding white light, leaving its oxide.`, true);
      }
    } else o.burning = false;
    // links relax the block towards the source temperature without overshooting
    let E = P * dt;
    for (const lk of links) {
      const raw = lk.G * (lk.Ts - T) * dt;
      const cap = st.Cp * Math.abs(lk.Ts - T);
      const q = Math.max(-cap, Math.min(cap, raw));
      E += q;
      if (lk.chamber) lk.chamber.plateT = (lk.chamber.plateT ?? T_AMB) - q / CHAMBER_CP;
    }
    applyEnergy(o, st, E);
    T = o.T;
    // boiling away
    if (s.bp && T > s.bp) {
      const exc = st.Cp * (T - s.bp);
      const dn = Math.min(st.mass / s.mm, exc / (88 * s.bp));
      const e = o.contents.solids[st.dom];
      const tot = e.n + e.nl;
      if (tot > 0) {
        const f = Math.min(1, dn / tot);
        e.n -= e.n * f;
        e.nl -= e.nl * f;
      }
      o.T = s.bp;
      if (!o.boilWarned) {
        o.boilWarned = true;
        event(w, 'boil', o.x, o.y - (o.bh ?? 20), `${s.name} is boiling away`, `${s.name} reached its boiling point (${(s.bp - 273.15).toFixed(0)} °C) and is turning to vapour. Metal vapour is toxic and condenses to a fine fume.`, false);
      }
    }
    // a liquid film on the block: it evaporates, reacts with the solid and vents its gases
    const c = o.contents;
    if (filmML(c) > 1e-4) {
      if (c.W > 1e-9) {
        const ratio = psat('water', o.T) / psat('water', 298.15);
        const fr = Math.min(1, 0.002 * ratio * dt * (1 + 6 * L * L));
        const d = c.W * fr;
        c.W -= d;
        o.T -= (d * 44000) / Math.max(1, blockStats(o).Cp);
      }
      const res = chemStep(c, { T: o.T, dt, Vhead: 0.5, stir: 1, hotspotT: 0 });
      o.T += res.heat / Math.max(0.5, blockStats(o).Cp);
      o.fizz = res.bubbles ?? 0;
      for (const k of Object.keys(c.gas)) {
        if (k !== 'N2' && k !== 'O2' && c.gas[k] > 0) addGas(g, cellIndex(g, o.x, o.y - (o.bh ?? 20) - 6), k, c.gas[k]);
        delete c.gas[k];
      }
    } else o.fizz = 0;
    if (o.T > 700 && !chEnv) ignitions.push({ idx: cellIndex(g, o.x, o.y - (o.bh ?? 20) - 4), T: o.T });
    // keep the picture in step with the mass
    const sh = blockShape(s, Math.max(1e-3, blockStats(o).mass));
    o.bw = sh.bw;
    o.bh = sh.bh;
  }
}
