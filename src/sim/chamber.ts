import type { Contents } from './contents';
import { CHAMBER_MIN_T, chamberBox, chamberVolumeL, EQUIP, type DeviceDef } from './equipment';
import { addGasMix, cellIndex } from './gasgrid';
import { RL } from './physics';
import { T_AMB, type WObj, type World } from './world';

// Environmental chamber: a sealed box with its own temperature, pressure and gas. Vessels and blocks standing inside it feel
// the chamber instead of the room:
//   · open vessels breathe the chamber gas (and boil against its pressure, and lose heat to its temperature)
//   · sealed vessels are loaded by the pressure DIFFERENCE with the chamber
//   · metal blocks only burn when the chamber holds enough oxygen
// The controller (when on) pumps down, tops up with the fill gas and purges the atmosphere towards that gas. With it off the
// seal is switched off the chamber leaks and drifts back to room air; with it on (the default) it is sealed tight and holds
// gas and pressure indefinitely, controller or not. Two optional tubing ports (gas in on the left wall, gas out on the right)
// connect it to cylinders, pumps, balloons and vessels.

export const FILL_GASES: { id: string; name: string }[] = [
  { id: 'air', name: 'Air' },
  { id: 'N2', name: 'Nitrogen' },
  { id: 'Ar', name: 'Argon' },
  { id: 'He', name: 'Helium' },
  { id: 'O2', name: 'Oxygen' },
  { id: 'CO2', name: 'Carbon dioxide' },
  { id: 'H2', name: 'Hydrogen' },
  { id: 'Cl2', name: 'Chlorine' },
  { id: 'NH3', name: 'Ammonia' },
];

export const CHAMBER_MAX_T = 573.15;
export const CHAMBER_MIN_P = 0.001; // atm (about 1 mbar, a rough vacuum)
export const CHAMBER_MAX_P = 10;
const HEAT_W = 3000;
const COOL_W = 1500;
const PUMP_LPS = 5; // pump speed, L/s
const FLUSH_LPS = 4; // purge flow, L/s
const FILL_MOLS = 0.5; // gas supply, mol/s
const RELIEF_P = 12; // relief valve, atm
const LEAK_TAU = 30; // s, leak time constant when the seal is switched off
const WALL_G_PER_M2 = 4; // W/(m²·K), insulated wall
const WALL_CP_PER_M2 = 3000; // J/(m²·K)

/** What a vessel inside a chamber sees. */
export interface ChamberEnv {
  o: WObj;
  T: number;
  P: number;
  V: number;
  gas: Record<string, number>;
}

export const fillMix = (id: string | undefined): [string, number][] => (!id || id === 'air' ? [['N2', 0.79], ['O2', 0.21]] : [[id, 1]]);

const total = (g: Record<string, number>) => {
  let n = 0;
  for (const k in g) n += g[k];
  return n;
};

export function chamberPressure(o: WObj, def: DeviceDef): number {
  const V = chamberVolumeL(o, def);
  return (total(o.store ?? {}) * RL * (o.plateT ?? T_AMB)) / Math.max(V, 1e-3);
}

export function airMoles(V: number, T: number, P = 1): Record<string, number> {
  const n = (P * V) / (RL * T);
  return { N2: 0.79 * n, O2: 0.21 * n };
}

/** Sets up a freshly spawned chamber: room air at room conditions, controller off. */
export function initChamber(o: WObj, def: DeviceDef) {
  o.on = o.on ?? false;
  o.sealed = o.sealed ?? true;
  o.setpoint = o.setpoint ?? T_AMB;
  o.setP = o.setP ?? 1;
  o.fillGas = o.fillGas ?? 'air';
  o.plateT = o.plateT ?? T_AMB;
  o.store = o.store ?? airMoles(chamberVolumeL(o, def), T_AMB);
}

function stepOne(w: World, o: WObj, def: DeviceDef, dt: number) {
  const box = chamberBox(o, def);
  const V = chamberVolumeL(o, def);
  const gas = (o.store ??= airMoles(V, o.plateT ?? T_AMB));
  let T = o.plateT ?? T_AMB;
  const A = (2 * (box.w * box.h + box.w * 400 + box.h * 400)) / 1e6; // m² of wall
  const Cch = WALL_CP_PER_M2 * A + 20 * V;
  const set = Math.max(CHAMBER_MIN_T, Math.min(CHAMBER_MAX_T, o.setpoint ?? T_AMB));
  const Pel = o.on ? Math.max(-COOL_W, Math.min(HEAT_W, (set - T) * 80)) : 0;
  T += ((Pel - WALL_G_PER_M2 * A * (T - T_AMB)) * dt) / Cch;
  o.plateT = T;
  o.pw = Pel;

  const nTotal = total(gas);
  if (o.on) {
    // purge: swap a share of the mixture for fill gas, keeping the moles
    const fs = Math.min(1, (FLUSH_LPS * dt) / V);
    const mix = fillMix(o.fillGas);
    const moved = nTotal * fs;
    if (moved > 0) {
      for (const k in gas) gas[k] -= gas[k] * fs;
      for (const [k, x] of mix) gas[k] = (gas[k] ?? 0) + moved * x;
    }
    // hold the pressure: pump down, or top up with fill gas
    const target = Math.max(CHAMBER_MIN_P, Math.min(CHAMBER_MAX_P, o.setP ?? 1));
    const nT = (target * V) / (RL * T);
    const n = total(gas);
    if (n > nT) {
      const f = Math.min((n - nT) / n, Math.min(1, (PUMP_LPS * dt) / V));
      for (const k in gas) gas[k] -= gas[k] * f;
    } else if (n < nT) {
      const add = Math.min(nT - n, FILL_MOLS * dt);
      for (const [k, x] of mix) gas[k] = (gas[k] ?? 0) + add * x;
    }
  }
  const ventCell = cellIndex(w.grid, o.x, box.itop - 10);
  if (o.sealed === false) {
    // seal off: relax towards room air at the current temperature, venting displaced gas to the room
    const f = Math.min(1, dt / LEAK_TAU);
    const air = airMoles(V, T);
    const vented: Record<string, number> = {};
    for (const k of new Set([...Object.keys(gas), ...Object.keys(air)])) {
      const prev = gas[k] ?? 0;
      const next = prev + ((air[k] ?? 0) - prev) * f;
      if (prev > next) vented[k] = prev - next;
      gas[k] = next;
    }
    addGasMix(w.grid, ventCell, vented);
  }
  // relief valve
  const nMax = (RELIEF_P * V) / (RL * T);
  const n2 = total(gas);
  if (n2 > nMax) {
    const keep = nMax / n2;
    const vented: Record<string, number> = {};
    for (const k in gas) {
      vented[k] = gas[k] * (1 - keep);
      gas[k] *= keep;
    }
    addGasMix(w.grid, ventCell, vented);
  }
  for (const k in gas) if (!(gas[k] > 1e-15)) delete gas[k];
}

/**
 * Advances every chamber and returns, per vessel standing inside one, the conditions it now sits in.
 * (Chambers are matched by the vessel's base: a point just above its origin inside the chamber box.)
 */
export function stepChambers(w: World, dt: number, vessels: WObj[]): Map<number, ChamberEnv> {
  const out = new Map<number, ChamberEnv>();
  const chambers: { o: WObj; def: DeviceDef }[] = [];
  for (const o of w.objects) {
    const def = EQUIP.get(o.type);
    if (def?.kind === 'chamber') {
      chambers.push({ o, def: def as DeviceDef });
      stepOne(w, o, def as DeviceDef, dt);
    }
  }
  if (!chambers.length) return out;
  for (const v of vessels) {
    let best: ChamberEnv | null = null;
    let bestArea = Infinity;
    for (const { o, def } of chambers) {
      if (!inside(o, def, v.x, v.y - 8)) continue;
      const b = chamberBox(o, def);
      const area = b.w * b.h;
      if (area < bestArea) {
        bestArea = area;
        best = { o, T: o.plateT ?? T_AMB, P: chamberPressure(o, def), V: chamberVolumeL(o, def), gas: o.store! };
      }
    }
    if (best) out.set(v.id, best);
  }
  return out;
}

export function inside(o: WObj, def: { w: number; h: number }, x: number, y: number): boolean {
  const b = chamberBox(o, def);
  return x > b.ix0 && x < b.ix1 && y > b.itop && y < b.floor + 10;
}

/** The chamber (if any) holding a point, for things that are not vessels (metal blocks). */
export function chamberAt(w: World, x: number, y: number): { T: number; P: number; xO2: number } | null {
  let best: { o: WObj; def: DeviceDef } | null = null;
  let bestArea = Infinity;
  for (const o of w.objects) {
    const def = EQUIP.get(o.type);
    if (def?.kind !== 'chamber' || !inside(o, def, x, y)) continue;
    const b = chamberBox(o, def);
    if (b.w * b.h < bestArea) {
      bestArea = b.w * b.h;
      best = { o, def: def as DeviceDef };
    }
  }
  if (!best) return null;
  const n = total(best.o.store ?? {});
  return { T: best.o.plateT ?? T_AMB, P: chamberPressure(best.o, best.def), xO2: n > 0 ? (best.o.store!.O2 ?? 0) / n : 0 };
}

/**
 * An open (or leaky) vessel breathing the chamber gas: it vents its excess pressure into the chamber, draws gas in when
 * it is below it, and its species diffuse towards the chamber mixture over tau seconds.
 */
export function chamberExchange(env: ChamberEnv, c: Contents, Vhead: number, Tv: number, P: number, dt: number, tau: number) {
  const pool = env.gas;
  let nPool = total(pool);
  let n = total(c.gas);
  // pressure equalisation
  const dnP = ((P - env.P) * Vhead) / (RL * Tv);
  if (dnP > 0 && n > 0) {
    const f = Math.min(1, dnP / n);
    for (const k in c.gas) {
      const m = c.gas[k] * f;
      c.gas[k] -= m;
      pool[k] = (pool[k] ?? 0) + m;
    }
  } else if (dnP < 0 && nPool > 0) {
    const f = Math.min(1, -dnP / nPool);
    for (const k in pool) {
      const m = pool[k] * f;
      pool[k] -= m;
      c.gas[k] = (c.gas[k] ?? 0) + m;
    }
  }
  nPool = total(pool);
  n = total(c.gas);
  if (n <= 0 || nPool <= 0) return;
  // diffusive mixing towards the chamber composition (moles conserved)
  const f = Math.min(1, dt / tau);
  for (const k of new Set([...Object.keys(c.gas), ...Object.keys(pool)])) {
    const dn = ((pool[k] ?? 0) / nPool - (c.gas[k] ?? 0) / n) * n * f;
    const take = dn > 0 ? Math.min(dn, pool[k] ?? 0) : -Math.min(-dn, c.gas[k] ?? 0);
    c.gas[k] = (c.gas[k] ?? 0) + take;
    pool[k] = (pool[k] ?? 0) - take;
  }
}

/** A pressure cap blowing off into the chamber. */
export function chamberVent(env: ChamberEnv, c: Contents, nMoles: number) {
  const tot = total(c.gas);
  if (tot <= 0 || nMoles <= 0) return;
  const f = Math.min(1, nMoles / tot);
  for (const k in c.gas) {
    const m = c.gas[k] * f;
    c.gas[k] -= m;
    env.gas[k] = (env.gas[k] ?? 0) + m;
  }
}
