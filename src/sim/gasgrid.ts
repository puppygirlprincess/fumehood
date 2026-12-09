import { dHfGas, psatWater, SUB } from '../chem/registry';

// Room air as a coarse 2D grid of cells. Only non-air species are stored (mol per cell); N₂/O₂ are implicit.

export interface GasGrid {
  nx: number;
  ny: number;
  x0: number;
  y0: number;
  cell: number; // mm
  sp: Record<string, Float32Array>;
  fire: Float32Array; // 0..1 flame intensity
  heat: Float32Array; // W released in the cell this step
  heatDirty?: boolean;
  /** Active region per species and for fire: [i0, i1, j0, j1] inclusive. */
  box: Record<string, [number, number, number, number]>;
}

export const CELL = 25;
export const DEPTH = 250; // mm of depth each cell represents
export const CELL_L = (CELL * CELL * DEPTH) / 1e6; // litres
export const AIR_PER_CELL = CELL_L / 24.465; // mol of air at 25 °C

export function createGrid(): GasGrid {
  const nx = 200;
  const ny = 112;
  return {
    nx,
    ny,
    x0: -2500,
    y0: -1900,
    cell: CELL,
    sp: {},
    fire: new Float32Array(nx * ny),
    heat: new Float32Array(nx * ny),
    box: {},
  };
}

export function cloneGrid(g: GasGrid): GasGrid {
  const sp: Record<string, Float32Array> = {};
  for (const k in g.sp) sp[k] = g.sp[k].slice();
  const box: GasGrid['box'] = {};
  for (const k in g.box) box[k] = [...g.box[k]] as [number, number, number, number];
  return { ...g, sp, fire: g.fire.slice(), heat: g.heat.slice(), box };
}

export function cellIndex(g: GasGrid, x: number, y: number): number {
  const i = Math.floor((x - g.x0) / g.cell);
  const j = Math.floor((y - g.y0) / g.cell);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.ny) return -1;
  return j * g.nx + i;
}

/**
 * Adds a non-air species to a cell. O₂ is always implicit. N₂ is implicit too: room air is the default, so only
 * nitrogen beyond what pairs with oxygen as air may be stored, and only through addGasMix or addInert.
 */
export function addGas(g: GasGrid, idx: number, id: string, n: number) {
  if (id === 'N2' || id === 'O2') return;
  addRaw(g, idx, id, n);
}

/** Adds pure inert gas from a cylinder (N₂ included): it displaces the room air in the cell. */
export function addInert(g: GasGrid, idx: number, id: string, n: number) {
  if (id === 'O2') return;
  addRaw(g, idx, id, n);
}

/** Releases a gas mixture into a cell. N₂ that pairs with the O₂ (79 : 21) is ordinary air; any surplus displaces air. */
export function addGasMix(g: GasGrid, idx: number, gas: Record<string, number>, scale = 1) {
  for (const k in gas) if (k !== 'N2' && k !== 'O2') addRaw(g, idx, k, gas[k] * scale);
  const surplus = (gas.N2 ?? 0) - ((gas.O2 ?? 0) * 0.79) / 0.21;
  if (surplus > 1e-12) addRaw(g, idx, 'N2', surplus * scale);
}

function addRaw(g: GasGrid, idx: number, id: string, n: number) {
  if (idx < 0 || !(n > 0)) return;
  let a = g.sp[id];
  if (!a) a = g.sp[id] = new Float32Array(g.nx * g.ny);
  a[idx] += n;
  growBox(g, id, idx);
}

function growBox(g: GasGrid, id: string, idx: number) {
  const i = idx % g.nx;
  const j = (idx / g.nx) | 0;
  const b = g.box[id];
  if (!b) g.box[id] = [i, i, j, j];
  else {
    if (i < b[0]) b[0] = i;
    if (i > b[1]) b[1] = i;
    if (j < b[2]) b[2] = j;
    if (j > b[3]) b[3] = j;
  }
}

/** Mole fraction of a species in a cell. */
export function setFire(g: GasGrid, idx: number, v: number) {
  if (idx < 0) return;
  g.fire[idx] = Math.max(g.fire[idx], v);
  growBox(g, '__fire', idx);
}

export function cellFraction(g: GasGrid, idx: number, id: string): number {
  if (idx < 0) return 0;
  const a = g.sp[id];
  return a ? a[idx] / AIR_PER_CELL : 0;
}

/** O₂ mole fraction in a cell: room air diluted by everything else stored there. */
export function oxygenFraction(g: GasGrid, idx: number): number {
  if (idx < 0) return 0.21;
  let other = 0;
  for (const k in g.sp) other += g.sp[k][idx];
  return 0.21 * Math.max(0, 1 - other / AIR_PER_CELL);
}

export function takeGas(g: GasGrid, idx: number, id: string, n: number): number {
  const a = g.sp[id];
  if (!a || idx < 0) return 0;
  const t = Math.min(a[idx], n);
  a[idx] -= t;
  return t;
}

const MOLAR: Record<string, number> = {};
function molarMass(id: string) {
  let m = MOLAR[id];
  if (m === undefined) m = MOLAR[id] = SUB.get(id)?.mm ?? 29;
  return m;
}

export interface Ignition {
  idx: number;
  T: number;
}

export interface Hood {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

let scratch: Float32Array | null = null;
let igniteScratch: Uint8Array | null = null;

/** Advances diffusion, buoyancy, ventilation, extraction, gas-phase reactions and flames. */
export function stepGrid(g: GasGrid, dt: number, ignitions: Ignition[], hoods: Hood[]) {
  const { nx, ny } = g;
  const N = nx * ny;
  if (!scratch || scratch.length !== N) scratch = new Float32Array(N);
  const D = (1800 * dt) / (g.cell * g.cell);
  const dcoef = Math.min(0.24, D);
  const vent = Math.exp(-dt / 150);
  if (g.heatDirty) {
    g.heat.fill(0);
    g.heatDirty = false;
  }

  // Hood mask
  let hoodMask: Uint8Array | null = null;
  if (hoods.length) {
    hoodMask = new Uint8Array(N);
    for (const h of hoods) {
      const i0 = Math.max(0, Math.floor((h.x0 - g.x0) / g.cell));
      const i1 = Math.min(nx - 1, Math.floor((h.x1 - g.x0) / g.cell));
      const j0 = Math.max(0, Math.floor((h.y0 - g.y0) / g.cell));
      const j1 = Math.min(ny - 1, Math.floor((h.y1 - g.y0) / g.cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) hoodMask[j * nx + i] = 1;
    }
  }
  const hoodKeep = Math.exp(-dt / 0.7);

  for (const id of Object.keys(g.sp)) {
    const a = g.sp[id];
    let b = g.box[id];
    if (!b) b = g.box[id] = [0, nx - 1, 0, ny - 1];
    const i0 = Math.max(0, b[0] - 1);
    const i1 = Math.min(nx - 1, b[1] + 1);
    const j0 = Math.max(0, b[2] - 2);
    const j1 = Math.min(ny - 1, b[3] + 2);
    const s = scratch;
    // Diffusion (explicit 5-point stencil) within the active box
    for (let j = j0; j <= j1; j++) {
      const row = j * nx;
      for (let i = i0; i <= i1; i++) {
        const k = row + i;
        const c = a[k];
        const l = i > 0 ? a[k - 1] : 0;
        const r = i < nx - 1 ? a[k + 1] : 0;
        const u = j > 0 ? a[k - nx] : 0;
        const d = j < ny - 1 ? a[k + nx] : 0;
        s[k] = c + dcoef * (l + r + u + d - 4 * c);
      }
    }
    // Buoyancy: light gases rise, heavy ones sink. Steam is hot and rises too.
    const M = id === 'water' ? 12 : molarMass(id);
    const v = (60 * (M - 29)) / 29; // mm/s, + is downward
    const f = Math.min(0.45, (Math.abs(v) * dt) / g.cell);
    const smoke = id.startsWith('smoke') || id === 'soot';
    const decay = smoke ? Math.exp(-dt / 90) : vent;
    if (f > 0) {
      if (v > 0) {
        for (let j = j1; j >= j0; j--) {
          for (let i = i0; i <= i1; i++) {
            const k = j * nx + i;
            const move = s[k] * f;
            if (j < ny - 1) s[k + nx] += move;
            s[k] -= move;
          }
        }
      } else {
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            const k = j * nx + i;
            const move = s[k] * f;
            if (j > 0) s[k - nx] += move;
            s[k] -= move;
          }
        }
      }
    }
    let total = 0;
    let bi0 = nx, bi1 = -1, bj0 = ny, bj1 = -1;
    const sat = id === 'water' ? psatWater(298) * AIR_PER_CELL * 1.6 : Infinity;
    const satKeep = Math.exp(-dt / 2);
    for (let j = Math.max(0, j0 - 1); j <= Math.min(ny - 1, j1 + 1); j++) {
      for (let i = i0; i <= i1; i++) {
        const k = j * nx + i;
        let val = (j < j0 || j > j1 ? a[k] : s[k]) * decay;
        if (hoodMask && hoodMask[k]) val *= hoodKeep;
        if (val > sat) val = sat + (val - sat) * satKeep;
        if (val < 1e-9) val = 0;
        a[k] = val;
        if (val > 0) {
          total += val;
          if (i < bi0) bi0 = i;
          if (i > bi1) bi1 = i;
          if (j < bj0) bj0 = j;
          if (j > bj1) bj1 = j;
        }
      }
    }
    if (total < 1e-10) {
      delete g.sp[id];
      delete g.box[id];
    } else g.box[id] = [bi0, bi1, bj0, bj1];
  }

  // NH₃ + HCl → NH₄Cl smoke
  const nh3 = g.sp.NH3;
  const hcl = g.sp.hcl;
  if (nh3 && hcl) {
    for (let k = 0; k < N; k++) {
      if (nh3[k] === 0 || hcl[k] === 0) continue;
      const n = Math.min(nh3[k], hcl[k]) * Math.min(1, dt * 5);
      if (n > 0) {
        nh3[k] -= n;
        hcl[k] -= n;
        addGas(g, k, 'smoke_nh4cl', n);
      }
    }
  }

  // ── Flames ──
  const fuels = Object.keys(g.sp).filter((id) => (SUB.get(id)?.flammable?.lfl ?? 0) > 0);
  const fb = g.box.__fire;
  if (!fb && (!fuels.length || !ignitions.length)) return;
  // region covering fuels and burning cells
  let ri0 = nx, ri1 = -1, rj0 = ny, rj1 = -1;
  for (const id of [...fuels, '__fire']) {
    const b = g.box[id];
    if (!b) continue;
    ri0 = Math.min(ri0, b[0] - 1);
    ri1 = Math.max(ri1, b[1] + 1);
    rj0 = Math.min(rj0, b[2] - 1);
    rj1 = Math.max(rj1, b[3] + 1);
  }
  ri0 = Math.max(0, ri0);
  rj0 = Math.max(0, rj0);
  ri1 = Math.min(nx - 1, ri1);
  rj1 = Math.min(ny - 1, rj1);
  const flam = scratch;
  for (let j = rj0; j <= rj1; j++) for (let i = ri0; i <= ri1; i++) flam[j * nx + i] = 0;
  for (const id of fuels) {
    const lfl = SUB.get(id)!.flammable!.lfl;
    const a = g.sp[id];
    for (let j = rj0; j <= rj1; j++)
      for (let i = ri0; i <= ri1; i++) {
        const k = j * nx + i;
        if (a[k] > 0) flam[k] += a[k] / AIR_PER_CELL / lfl;
      }
  }
  const minAit = (k: number) => {
    let m = Infinity;
    for (const id of fuels) if (g.sp[id][k] > 0) m = Math.min(m, SUB.get(id)!.flammable!.ait);
    return m;
  };
  const fire = g.fire;
  if (!igniteScratch || igniteScratch.length !== N) igniteScratch = new Uint8Array(N);
  const ignite = igniteScratch;
  for (let j = rj0; j <= rj1; j++) for (let i = ri0; i <= ri1; i++) ignite[j * nx + i] = 0;
  const inRegion = (k: number) => {
    const i = k % nx;
    const j = (k / nx) | 0;
    return i >= ri0 && i <= ri1 && j >= rj0 && j <= rj1;
  };
  for (const ig of ignitions) {
    if (ig.idx < 0 || !inRegion(ig.idx)) continue;
    if (flam[ig.idx] >= 1 && ig.T >= minAit(ig.idx)) ignite[ig.idx] = 1;
  }
  for (let j = rj0; j <= rj1; j++) {
    for (let i = ri0; i <= ri1; i++) {
      const k = j * nx + i;
      if (fire[k] > 0.25 && flam[k] >= 0.3) continue;
      if (flam[k] < 1) continue;
      // spread from burning neighbours (flame front ~ 1.5–3 m/s)
      if (
        (i > 0 && fire[k - 1] > 0.3) ||
        (i < nx - 1 && fire[k + 1] > 0.3) ||
        (j > 0 && fire[k - nx] > 0.3) ||
        (j < ny - 1 && fire[k + nx] > 0.3)
      )
        ignite[k] = 1;
    }
  }
  let fi0 = nx, fi1 = -1, fj0 = ny, fj1 = -1;
  for (let j = rj0; j <= rj1; j++) for (let i = ri0; i <= ri1; i++) {
    const k = j * nx + i;
    const burning = ignite[k] || (fire[k] > 0.05 && flam[k] > 0.15);
    if (burning) {
      let power = 0;
      for (const id of fuels) {
        const a = g.sp[id];
        const n = a[k] * Math.min(1, dt / 0.08);
        if (n <= 0) continue;
        a[k] -= n;
        const comb = combustionOf(id);
        if (!comb) continue;
        let dH = -dHfGas(id);
        for (const [p, nu] of comb.products) {
          addGas(g, k, p, nu * n);
          dH += nu * dHfGas(p);
        }
        power += (-dH * 1000 * n) / dt;
      }
      g.heat[k] += power;
      if (power > 0) g.heatDirty = true;
      fire[k] = Math.min(1, Math.max(fire[k], 0.4 + power / 400));
    } else if (fire[k] > 0) {
      fire[k] *= Math.exp(-dt / 0.12);
      if (fire[k] < 0.01) fire[k] = 0;
    }
    if (fire[k] > 0) {
      if (i < fi0) fi0 = i;
      if (i > fi1) fi1 = i;
      if (j < fj0) fj0 = j;
      if (j > fj1) fj1 = j;
    }
  }
  if (fi1 >= 0) g.box.__fire = [fi0, fi1, fj0, fj1];
  else delete g.box.__fire;
}

import { combustion } from '../chem/registry';
const COMB = new Map<string, ReturnType<typeof combustion>>();
function combustionOf(id: string) {
  if (!COMB.has(id)) COMB.set(id, combustion(id));
  return COMB.get(id)!;
}

/** Colour image of the visible gases (RGBA per cell). */
export function gridImage(g: GasGrid, out: Uint8ClampedArray) {
  const N = g.nx * g.ny;
  out.fill(0);
  const layers: { a: Float32Array; rgb: [number, number, number]; scale: number }[] = [];
  const add = (id: string, rgb: [number, number, number], scale: number) => {
    const a = g.sp[id];
    if (a) layers.push({ a, rgb, scale });
  };
  add('NO2', [150, 62, 20], 900);
  add('Cl2', [196, 214, 70], 700);
  add('I2', [130, 40, 150], 4000);
  add('bromine', [150, 45, 20], 1500);
  add('smoke_nh4cl', [250, 250, 250], 2500);
  add('smoke_mgo', [250, 250, 250], 2500);
  add('smoke_p4o10', [252, 252, 250], 1800);
  add('soot', [30, 30, 30], 2000);
  add('water', [255, 255, 255], 9);
  const toxic = ['NH3', 'SO2', 'CO', 'hcl', 'Cl2', 'NO2', 'bromine'];
  for (let k = 0; k < N; k++) {
    let r = 0;
    let gg = 0;
    let b = 0;
    let al = 0;
    for (const L of layers) {
      let x = L.a[k] / AIR_PER_CELL;
      if (L.a === g.sp.water) x = Math.max(0, x - 0.035);
      const op = Math.min(0.85, x * L.scale);
      if (op <= 0.003) continue;
      r = r * (1 - op) + L.rgb[0] * op;
      gg = gg * (1 - op) + L.rgb[1] * op;
      b = b * (1 - op) + L.rgb[2] * op;
      al = al + op * (1 - al);
    }
    let tox = 0;
    for (const id of toxic) {
      const a = g.sp[id];
      if (a) tox += a[k] / AIR_PER_CELL;
    }
    out[k * 4] = al > 0 ? r / al : 0;
    out[k * 4 + 1] = al > 0 ? gg / al : 0;
    out[k * 4 + 2] = al > 0 ? b / al : 0;
    out[k * 4 + 3] = Math.min(255, al * 255);
    // toxic hint in a spare channel: encode as alpha bump in a separate pass by the renderer
    if (tox > 5e-5 && out[k * 4 + 3] < 30) {
      // Toxic but invisible gas: a faint warning tint (stronger above ~100 ppm).
      out[k * 4] = 230;
      out[k * 4 + 1] = 70;
      out[k * 4 + 2] = 80;
      out[k * 4 + 3] = Math.min(26, 4 + tox * 40000);
    }
  }
}
