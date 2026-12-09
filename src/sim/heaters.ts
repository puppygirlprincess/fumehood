import { SUB } from '../chem/registry';
import { liquidVolumeML } from './contents';
import { MATERIALS, type ContainerDef, type DeviceDef } from './equipment';
import { cellIndex, type GasGrid, type Ignition } from './gasgrid';
import { toWorld } from './geometry';
import { headPressure } from './physics';
import { event, headspaceL, objName, T_AMB, type WObj, type World } from './world';

// High-temperature heaters, the ways real labs melt metals.
//   furnace    resistive elements heat an insulated chamber; vessels inside warm up by radiation and convection
//   induction  an alternating field makes eddy currents in conductive material (metal, graphite, steel) so it heats from
//              within, however weakly it couples to the glass around it; molten metal stirs itself
//   torch      an oxy-fuel flame (a Bunsen-style device with a hotter, stronger flame, see world.ts)
//   arcmelter  an arc strikes between a tungsten electrode and a metal charge on a water-cooled hearth

export interface Env {
  G: number;
  GT: number;
  P: number;
  stir: number;
  bathT?: number;
  inFurnace?: boolean;
}

const CONDUCTIVE_STRUCT: Record<string, number> = { steel: 30, graphite: 30 };

/** Mass of material in a vessel that couples to an induction field or an arc, g. */
export function conductiveMass(v: WObj, vd: ContainerDef): number {
  let m = CONDUCTIVE_STRUCT[vd.material] ?? 0;
  for (const k in v.contents!.solids) {
    const s = SUB.get(k);
    const e = v.contents!.solids[k];
    if (!s) continue;
    if (s.classes.includes('metal') || k === 'graphite' || k === 'carbon_foam') m += (e.n + e.nl) * s.mm;
  }
  return m;
}

function lowest(v: WObj, vd: ContainerDef): [number, number] {
  const p = toWorld(vd.interior, v.x, v.y, v.angle);
  let best = p[0];
  for (const q of p) if (q[1] > best[1]) best = q;
  return [best[0], best[1] + vd.wall];
}

const CHAMBER_CP = 1500; // J/K, light insulating firebrick
const ELEMENT_W = 3500;

export function stepHeaters(
  w: World, dt: number, env: Map<number, Env>, containers: [WObj, ContainerDef][], devices: [WObj, DeviceDef][], ignitions: Ignition[], g: GasGrid,
) {
  // built-in heaters (the vacuum oven): resistive elements warm the chamber towards the set temperature
  for (const [v, vd] of containers) {
    if (!vd.heater) continue;
    const set = Math.min(v.setpoint ?? 323.15, vd.heater.maxT);
    const Pel = v.on ? Math.max(-(vd.heater.cool ?? 0), Math.min(vd.heater.power, (Math.max(set, vd.heater.minT ?? 0) - v.T) * 60)) : 0;
    env.get(v.id)!.P += Pel;
    v.pw = Pel;
    // cold trap: a coil at about −50 °C freezes water vapour out of the chamber before it reaches the pump
    if (vd.heater.trap && v.on && v.contents) {
      const gw = v.contents.gas.water ?? 0;
      if (gw > 0) {
        // the coil only works well once the chamber is evacuated: at atmospheric pressure vapour reaches it by slow diffusion
        const Pc = headPressure(v.contents, v.T, headspaceL(v, vd));
        const n = gw * (1 - Math.exp((-dt / 1.5) * (Pc < 0.2 ? 1 : 0.03)));
        v.contents.gas.water = gw - n;
        v.trap = (v.trap ?? 0) + n;
      }
    }
  }
  // rotary evaporator: the flask turns (no bumping, a fresh film every turn) and the vapour condenses on the cold finger into the receiver
  for (const [v, vd] of containers) {
    if (!vd.rota || !v.on || !v.contents) continue;
    const e = env.get(v.id)!;
    e.stir = Math.max(e.stir, 4);
    const rc = (v.recv ??= {});
    const cap = vd.rota.receiver;
    let held = 0;
    for (const k in rc) held += (rc[k] * (SUB.get(k)?.mm ?? 18.015)) / (SUB.get(k)?.density ?? 1);
    const Pc = headPressure(v.contents, v.T, headspaceL(v, vd));
    // the vapour needs a pressure gradient to get to the coil: slow at atmospheric pressure, fast under vacuum
    const f = 1 - Math.exp((-dt / 0.3) * (Pc < 0.4 ? 1 : 0.1));
    for (const k of Object.keys(v.contents.gas)) {
      const s = SUB.get(k);
      const cond = k === 'water' || (s && s.state === 'l');
      const n = v.contents.gas[k] ?? 0;
      if (!cond || n <= 0) continue;
      const take = n * f;
      const vol = (take * (s?.mm ?? 18.015)) / (s?.density ?? 1);
      if (held + vol > cap) continue; // receiver full: the vapour is left to the pump
      held += vol;
      v.contents.gas[k] = n - take;
      rc[k] = (rc[k] ?? 0) + take;
    }
  }
  for (const [d, dd] of devices) {
    if (dd.kind === 'furnace') {
      const set = Math.min(d.setpoint ?? 1273, dd.maxT ?? 1873);
      const T = d.plateT ?? 295;
      const Pel = d.on ? Math.max(0, Math.min(ELEMENT_W, (set - T) * 40)) : 0;
      let load = 0;
      for (const [v, vd] of containers) {
        const low = lowest(v, vd);
        if (Math.abs(low[0] - d.x) < dd.w / 2 - 22 && low[1] > d.y - dd.h + 30 && low[1] < d.y - 8) {
          const G = 1.4;
          const e = env.get(v.id)!;
          // inside the chamber the vessel sees hot walls, not the cold room or surrounding chamber
          e.G += G;
          e.GT += G * T;
          e.inFurnace = true;
          load += G * (T - v.T);
        }
      }
      const loss = (T - 295) * (1.0 + 4e-9 * (T * T * T - 295 ** 3) / Math.max(1, T - 295) * 0.0);
      d.plateT = T + ((Pel - loss - load) * dt) / CHAMBER_CP;
      d.pw = Pel;
      if (d.plateT > 700) for (let s = -dd.w / 2 + 25; s <= dd.w / 2 - 25; s += 25) ignitions.push({ idx: cellIndex(g, d.x + s, d.y - dd.h * 0.4), T: d.plateT });
    } else if (dd.kind === 'induction') {
      d.pw = 0;
      if (!d.on) continue;
      const level = d.level ?? 0.5;
      for (const [v, vd] of containers) {
        const low = lowest(v, vd);
        if (Math.abs(low[0] - d.x) > dd.w / 2 - 8 || low[1] < d.y - dd.h || low[1] > d.y + 6) continue;
        const m = conductiveMass(v, vd);
        const coupling = 1 - Math.exp(-m / 8);
        const P = level * 15000 * coupling;
        const e = env.get(v.id)!;
        e.P += P;
        d.pw = (d.pw ?? 0) + P;
        // molten metal stirs itself in the alternating field
        if (P > 100 && Object.values(v.contents!.solids).some((s) => s.nl > 0)) e.stir = Math.max(e.stir, 4);
      }
    } else if (dd.kind === 'arcmelter') {
      d.pw = 0;
      d.arcing = false;
      if (!d.on) continue;
      const hearth = d.y - dd.h * 0.38;
      for (const [v, vd] of containers) {
        const low = lowest(v, vd);
        if (Math.abs(low[0] - d.x) > dd.w / 2 - 20 || low[1] < hearth - 10 || low[1] > hearth + 14) continue;
        const e = env.get(v.id)!;
        // the hearth is water-cooled copper: it pulls some heat out of whatever sits on it
        e.G += 0.6;
        e.GT += 0.6 * 300;
        const m = conductiveMass(v, vd);
        if (m < 0.3) {
          d.note = 'the arc needs a metal or graphite charge to strike';
          continue;
        }
        const I = Math.max(10, d.ilim ?? 100);
        const P = I * 32;
        e.P += P;
        d.pw = (d.pw ?? 0) + P;
        d.arcing = true;
        d.note = `arc ${I.toFixed(0)} A, ${(P / 1000).toFixed(1)} kW into ${objName(v)}`;
        ignitions.push({ idx: cellIndex(g, d.x, hearth - 30), T: 5000 });
        if (!d.arcWarned) {
          d.arcWarned = true;
          event(w, 'arc', d.x, hearth - 30, 'Arc struck', 'The arc between the tungsten electrode and the charge is thousands of degrees hot. Real arc melters run in argon under a viewing filter, because the light blinds and burns.', false);
        }
      }
      if (!d.arcing) d.arcWarned = false;
    }
  }
  void liquidVolumeML;
  void MATERIALS;
}
