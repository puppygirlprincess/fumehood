import { combustion, dHfGas, isFlammable, MM_WATER, psat, SUB } from '../chem/registry';
import { PRESET_BY_ID, type Preset } from '../chem/presets';
import { DISS_BY_SUB } from '../chem/registry';
import type { BodyState } from './body';
import { applyTerm, chemEnthalpy, pH as phOf, solveAqueous } from './aqueous';
import { chemStep } from './chemistry';
import {
  addSolid,
  emptyContents,
  gasMoles,
  heatCapacity,
  isEmpty,
  liquidVolumeML,
  mergeInto,
  mixStep,
  orgVolumeML,
  polarMassG,
  polarVolumeML,
  solidVolumeML,
  takeFraction,
  takeLiquid,
  takeSolids,
  tidy,
  totalMassG,
  AREA,
  type Contents,
} from './contents';
import { MODEL_BY_ID } from './models';
import { chamberBox, containerDef, EQUIP, hasGascap, MATERIALS, rim, type ContainerDef, type DeviceDef } from './equipment';
import { addGas, addGasMix, addInert, AIR_PER_CELL, cellFraction, cellIndex, cloneGrid, createGrid, setFire, stepGrid, takeGas, type GasGrid, type Hood, type Ignition } from './gasgrid';
import { bounds, clipBelow, levelForArea, pointInPoly, polyArea, segIntersect, toLocal, toWorld, type Pt } from './geometry';
import { blastHit, dummyHit, newBody, stepBodies } from './body';
import { stepFilter, type FilterState } from './filter';
import { stepElectro, type ElectroState } from './electrochem';
import { stepRadiation } from './radiation';
import { stepCircuit, type CircuitState } from './circuit';
import { stepHeaters } from './heaters';
import { chamberAt, chamberExchange, chamberVent, initChamber, stepChambers, type ChamberEnv } from './chamber';
import { pourBlock, setBlockMass, spawnBlock, stepBlocks, wetBlock } from './blocks';
import { draw as drawSyringe, expel as expelSyringe, inject as injectSyringe } from './injector';
import { condenseInto, headPressure, no2Equilibrium, phaseStep, RL, volatiles } from './physics';
import { bungState, resolveEnds, snapEnd, stepTubing, T_TAP, trainExhaust, trainFlow, type Endpoint, type TubeEnd } from './tubing';

export const T_AMB = 295.15;
/** Absorber packing: contact-area (agitation) factor while irrigated, and how long (s) the packing stays wet after liquid last arrived. */
const ABSORBER_STIR = 40;
const ABSORBER_WET_S = 6;

export type Seal = 'open' | 'stopper' | 'clamp' | 'cap' | 'bung2' | 'gascap';

export interface WObj {
  id: number;
  type: string;
  x: number;
  y: number;
  angle: number;
  T: number;
  contents?: Contents;
  seal?: Seal;
  cracked?: boolean;
  /** Set when the object has been destroyed (burst, blown apart) and removed from the world this step. */
  gone?: boolean;
  chips?: boolean;
  boiling?: boolean;
  inBath?: boolean;
  label?: string;
  attach?: number;
  offset?: [number, number, number];
  on?: boolean;
  level?: number;
  setpoint?: number;
  stir?: boolean;
  plateT?: number;
  gasSub?: string;
  drip?: Contents;
  vaporT?: number;
  hotspotT?: number;
  shake?: number;
  /** Seconds of deliberate stirring or grinding of loose powders left. */
  mixing?: number;
  lastX?: number;
  lastY?: number;
  held?: boolean;
  /** Environmental chamber: outer size (mm), target pressure (atm) and fill gas. Its gas is `store`, its temperature `plateT`. */
  cw?: number;
  ch?: number;
  setP?: number;
  fillGas?: string;
  /** Environmental chamber: door seal engaged (default). Unsealed, the chamber leaks to the room. */
  sealed?: boolean;
  foam?: number;
  /** Packed absorption column: time (s) liquid last reached the packing, and the sump drain flow (mL/s). */
  irrigT?: number;
  drainFlow?: number;
  /** Tubing: its two ends. */
  tube?: [TubeEnd, TubeEnd];
  /** Gas held by a syringe or balloon, mol. */
  store?: Record<string, number>;
  /** Cylinder regulator outlet pressure, atm. */
  reg?: number;
  /** Cylinder: regulator bypassed, the outlet sits at full cylinder pressure. */
  bypass?: boolean;
  /** Syringe plunger being pushed in. */
  expel?: boolean;
  suckT?: number;
  /** Tubing: gas flow from end 0 to end 1, mol/s. */
  flow?: number;
  trainFlow?: number;
  color?: string;
  /** Tubing: shut by a pinch clamp. */
  pinched?: boolean;
  /** Tubing: full of liquid, so it carries liquid (siphons) instead of gas. */
  primed?: boolean;
  /** Tubing: liquid flow from end 0 to end 1, mL/s. */
  liq?: number;
  /** Condenser: cooling water arriving this step (mL/s), and whether it enters at the upper nipple. */
  coolIn?: number;
  coolRev?: boolean;
  /** Condenser: water flowing through the jacket (mL/s); outlet hose clamped; hoses attached. */
  coolFlow?: number;
  coolBlocked?: boolean;
  plumbed?: boolean;
  /** Condenser: jacket water temperature (K) and how full the jacket is (0..1). */
  jacketT?: number;
  jacketFill?: number;
  /** Condenser: fraction of the vapour it manages to condense (smoothed). */
  condEff?: number;
  /** Condenser: distillate collected since the counter was reset (mL) and its rate (mL/s, smoothed). */
  distilled?: number;
  distRate?: number;
  prevDist?: number;
  escT?: number;
  /** Exposure dummy: body state, personal protective equipment, view and first-aid requests. */
  body?: BodyState;
  goggles?: boolean;
  coat?: boolean;
  xray?: boolean;
  oxygen?: boolean;
  cpr?: boolean;
  aed?: boolean;
  rinse?: boolean;
  resetBody?: boolean;
  /** Liquid syringe: the liquid and the gas it holds. */
  load?: Contents;
  gasLoad?: Record<string, number>;
  /** Filter funnel: paper grade, paper destroyed, suction on, and the flow state. */
  grade?: 'coarse' | 'medium' | 'fine';
  torn?: boolean;
  suction?: boolean;
  fil?: FilterState;
  /** Electrode: material, terminal, wired to the other electrode, plated and dissolved amounts (mol). Supply: volts and current limit. */
  mat?: string;
  pole?: '+' | '-';
  wired?: boolean;
  dep?: Record<string, number>;
  eroded?: Record<string, number>;
  volts?: number;
  ilim?: number;
  /** Vessel with electrodes: the circuit state. */
  ec?: ElectroState;
  /** Radioactive source: nuclide and activity (Bq); generator elution request and time. */
  nuclide?: string;
  act?: number;
  elute?: boolean;
  lastElute?: number;
  /** Geiger counter: total counts, counts not yet clicked, smoothed rate (counts/s), dose rate (µSv/h). Dummy: accumulated dose (µSv). */
  counts?: number;
  newCounts?: number;
  cps?: number;
  usv?: number;
  dose?: number;
  radWarned?: boolean;
  /** Vessel: absorbed radiation dose (Gy) and its rate (Gy/s). */
  rad?: number;
  radRate?: number;
  /** Test lead: its two ends, the supply terminal it is clipped to and which end is free, and which ends touch something. */
  wire?: [{ x: number; y: number }, { x: number; y: number }];
  src?: { psu: number; pole: '+' | '-'; free: 0 | 1 };
  conn?: [boolean, boolean];
  /** Supply: extreme high-voltage range; what its load is; whether an arc is burning. Solid: failed, burnt through. Dummy: shock time. */
  hv?: boolean;
  /** Block of solid: substance, size in scene units, decay heat (W), burning, warnings given. */
  sub?: string;
  bw?: number;
  bh?: number;
  decayW?: number;
  burning?: boolean;
  fizz?: number;
  burnWarned?: boolean;
  boilWarned?: boolean;
  arcSeen?: boolean;
  /** Furnace, induction heater, arc melter: power delivered (W), arc burning, note. */
  pw?: number;
  /** Freeze dryer: water collected on the cold trap, mol. */
  trap?: number;
  /** Rotary evaporator: solvent collected in the receiving flask, mol per substance id ('water' for water). */
  recv?: Record<string, number>;
  arcing?: boolean;
  arcWarned?: boolean;
  note?: string;
  /** Supply: raw source, no current regulation (only its 2 Ω internal resistance and a 5 kA breaker). */
  raw?: boolean;
  cir?: CircuitState;
  arcOn?: boolean;
  blown?: boolean;
  charred?: boolean;
  shockT?: number;
  /** Lead: which solid in the vessel it is clipped to ('' = bare tip, unset = automatic). Pseudo-electrode: that solid and its surface. */
  clipSolid?: string;
  solidSub?: string;
  areaCm2?: number;
  rSeries?: number;
  shockWarned?: boolean;
  /** Vessel: nuclides induced by neutrons (mol of atoms) and the thermal-neutron flux here. */
  ind?: Record<string, number>;
  phi?: number;
}

export type ParticleKind = 'drop' | 'grain' | 'shard' | 'stopper' | 'foam';
export interface Particle {
  id: number;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  life: number;
  T: number;
  contents?: Contents;
  src?: number;
  age: number;
  color?: string;
  /** Thrown out by spatter, bumping or a burst: hits a dummy wherever it stands. */
  splash?: boolean;
}

export interface SimEvent {
  id: number;
  t: number;
  kind: string;
  x: number;
  y: number;
  title: string;
  text: string;
  major: boolean;
  vesselId?: number;
}

export interface World {
  time: number;
  nextId: number;
  seed: number;
  objects: WObj[];
  particles: Particle[];
  grid: GasGrid;
  events: SimEvent[];
  eventSeq: number;
  /** Per-vessel process rates from the last step, for the inspector. */
  activity: Record<number, VesselActivity>;
  gridAcc?: number;
  /** Gas entering vessels below their liquid surface this step: where and how fast (mol/s). */
  sparge?: Record<number, { x: number; y: number; rate: number }>;
}

export interface VesselActivity {
  rates: Record<string, number>;
  diss: Record<string, number>;
  bubbles: number;
  boiling: boolean;
  vapour: number;
  flames: string[];
  P: number;
  heatW: number;
  stir: number;
  fireAtRim: number;
}

export function createWorld(): World {
  return { time: 0, nextId: 1, seed: 1234567, objects: [], particles: [], grid: createGrid(), events: [], eventSeq: 1, activity: {} };
}

export function cloneWorld(w: World): World {
  return {
    ...w,
    objects: structuredClone(w.objects),
    particles: structuredClone(w.particles),
    grid: cloneGrid(w.grid),
    events: w.events.slice(),
    activity: {},
  };
}

export function rand(w: World): number {
  // mulberry32
  let t = (w.seed = (w.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ───────── Geometry helpers ─────────

export function vesselPoly(v: WObj, def: ContainerDef): Pt[] {
  return toWorld(def.interior, v.x, v.y, v.angle);
}
export function rimWorld(v: WObj, def: ContainerDef): [Pt, Pt] {
  const [a, b] = rim(def);
  const w = toWorld([a, b], v.x, v.y, v.angle);
  return [w[0], w[1]];
}
function rimMid(v: WObj, def: ContainerDef): Pt {
  const [a, b] = rimWorld(v, def);
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}
function lowestPoint(v: WObj, def: ContainerDef): Pt {
  const p = vesselPoly(v, def);
  let best = p[0];
  for (const q of p) if (q[1] > best[1]) best = q;
  return [best[0], best[1] + def.wall];
}
function upVector(v: WObj): Pt {
  return [Math.sin(v.angle), -Math.cos(v.angle)];
}
export function liquidLevelY(v: WObj, def: ContainerDef): number {
  const poly = vesselPoly(v, def);
  const vol = liquidVolumeML(v.contents!) + solidVolumeML(v.contents!) * 0.5;
  return levelForArea(poly, (Math.min(vol, def.brim) / def.brim) * def.area);
}
export function headspaceL(v: WObj, def: ContainerDef): number {
  const c = v.contents!;
  return Math.max(0.0015, (def.brim * 1.05 - liquidVolumeML(c) - solidVolumeML(c)) / 1000);
}
function deviceEnds(o: WObj, def: DeviceDef): [Pt, Pt] {
  const L = def.length ?? def.w;
  const pts = toWorld([[0, 0], [L, 0]], o.x, o.y, o.angle);
  return [pts[0], pts[1]];
}
function nozzle(o: WObj): Pt {
  return toWorld([[0, -178]], o.x, o.y, o.angle)[0];
}

// ───────── Events ─────────

export function event(w: World, kind: string, x: number, y: number, title: string, text: string, major: boolean, vesselId?: number) {
  const recent = w.events.find((e) => e.kind === kind && e.vesselId === vesselId && w.time - e.t < 3);
  if (recent && !major) return;
  w.events.push({ id: w.eventSeq++, t: w.time, kind, x, y, title, text, major, vesselId });
  if (w.events.length > 60) w.events.splice(0, w.events.length - 60);
}

export function objName(o: WObj): string {
  return o.label ?? EQUIP.get(o.type)?.name ?? o.type;
}

const fmtT = (T: number) => `${(T - 273.15).toFixed(0)} °C`;

// ───────── Spawning and reagents ─────────

export function spawn(w: World, type: string, x: number, y: number, extra: Partial<WObj> = {}): WObj {
  const def = EQUIP.get(type);
  if (!def) throw new Error(`Unknown equipment ${type}`);
  const o: WObj = { id: w.nextId++, type, x, y, angle: 0, T: T_AMB, ...extra };
  if (def.kind === 'container') {
    o.contents = o.contents ?? emptyContents();
    o.seal = o.seal ?? (hasGascap(type) ? 'gascap' : 'open');
    if (def.heater) {
      o.on = o.on ?? false;
      o.setpoint = o.setpoint ?? def.heater.def ?? 323.15;
    }
    // headspace starts as room air
    const Vh = headspaceL(o, def);
    const n = Vh / (RL * T_AMB);
    o.contents.gas.N2 = (o.contents.gas.N2 ?? 0) + 0.79 * n;
    o.contents.gas.O2 = (o.contents.gas.O2 ?? 0) + 0.21 * n;
  } else if (def.kind === 'burner') {
    o.on = o.on ?? true;
    o.level = o.level ?? 0.7;
  } else if (def.kind === 'hotplate' || def.kind === 'mantle') {
    o.on = o.on ?? false;
    o.setpoint = o.setpoint ?? 373.15;
    o.plateT = T_AMB;
    o.stir = o.stir ?? false;
  } else if (def.kind === 'bath') {
    o.setpoint = def.bathT;
  } else if (def.kind === 'condenser') {
    o.on = o.on ?? true;
    o.drip = emptyContents();
    o.jacketT = T_TAP;
    o.jacketFill = 0;
    o.distilled = 0;
  } else if (def.kind === 'tap') {
    o.level = o.level ?? 0;
  } else if (def.kind === 'column') {
    o.drip = emptyContents();
  } else if (def.kind === 'cylinder') {
    o.level = o.level ?? 0;
    o.reg = o.reg ?? 2;
  } else if (def.kind === 'tubing') {
    o.tube = o.tube ?? [{ x, y }, { x: x + 150, y: y + 10 }];
  } else if (def.kind === 'pump') {
    o.on = o.on ?? false;
  } else if (def.kind === 'peristaltic') {
    o.on = o.on ?? false;
    o.level = o.level ?? 0.5;
  } else if (def.kind === 'dummy') {
    o.body = o.body ?? newBody();
  } else if (def.kind === 'psu') {
    o.on = o.on ?? false;
    o.volts = o.volts ?? 6;
    o.ilim = o.ilim ?? 1;
  } else if (def.kind === 'chamber') {
    initChamber(o, def);
  } else if (def.kind === 'furnace') {
    o.on = o.on ?? false;
    o.setpoint = o.setpoint ?? 1273;
    o.plateT = T_AMB;
  } else if (def.kind === 'induction') {
    o.on = o.on ?? false;
    o.level = o.level ?? 0.5;
  } else if (def.kind === 'arcmelter') {
    o.on = o.on ?? false;
    o.ilim = o.ilim ?? 100;
  } else if (def.kind === 'lead') {
    o.wire = o.wire ?? [{ x, y }, { x: x + 150, y: y + 10 }];
  } else if (def.kind === 'electrode') {
    o.mat = o.mat ?? 'graphite';
  } else if (def.kind === 'source') {
    o.nuclide = o.nuclide ?? (type === 'bagen' ? undefined : 'cs137');
  } else if (def.kind === 'injector') {
    o.load = o.load ?? emptyContents();
    o.gasLoad = o.gasLoad ?? {};
  } else if (def.kind === 'syringe' || def.kind === 'balloon') {
    o.store = o.store ?? {};
    if (def.kind === 'balloon') o.color = o.color ?? ['#e0505a', '#4f8fe0', '#e0b43c', '#5fbf6a', '#c06ad6'][w.nextId % 5];
  }
  w.objects.push(o);
  return o;
}

/** Builds the contents for `amount` units of a preset at equilibrium in its bottle. */
export function presetContents(p: Preset, amount: number, T = T_AMB): Contents {
  const c = emptyContents();
  for (const part of p.parts) {
    const n = part.mol * amount;
    const s = SUB.get(part.sub)!;
    if (part.sub === 'water') {
      c.W += n;
      continue;
    }
    if (part.dissolved && s.dissolve) {
      const d = DISS_BY_SUB.get(part.sub)!;
      for (const t of d.products) applyTerm(c, t, t.nu * n);
      c.W += d.water * n;
      continue;
    }
    if (s.state === 'g') c.gas[part.sub] = (c.gas[part.sub] ?? 0) + n;
    else if (s.state === 'l') {
      if (s.miscible) c.mol[part.sub] = (c.mol[part.sub] ?? 0) + n;
      else c.org[part.sub] = (c.org[part.sub] ?? 0) + n;
    } else addSolid(c, part.sub, n, AREA[s.form ?? 'powder']);
  }
  const hasSolutes =
    c.TOTH !== 0 ||
    Object.keys(c.ions).length > 0 ||
    Object.keys(c.sys).length > 0 ||
    Object.keys(c.cx).length > 0 ||
    Object.keys(c.mol).length > 0 ||
    Object.keys(c.org).length > 0 ||
    Object.keys(c.solids).length > 0 ||
    Object.keys(c.gas).length > 0;
  if (hasSolutes && (c.W > 0 || Object.keys(c.mol).length)) {
    // settle the solution isothermally (as it would be after sitting in the bottle)
    for (let i = 0; i < 120; i++) {
      const res = chemStep(c, { T, dt: 0.25, Vhead: 0.002, stir: 3, hotspotT: 0 });
      if (Object.keys(res.rates).length === 0 && Object.keys(res.diss).length === 0 && Math.abs(res.heat) < 1e-9) break;
    }
    for (const k in c.gas) if (k !== 'N2' && k !== 'O2') delete c.gas[k];
  }
  tidy(c);
  return c;
}

export function addReagent(w: World, presetId: string, amount: number, target: number | null, x: number, y: number) {
  const p = PRESET_BY_ID.get(presetId);
  if (!p || !(amount > 0)) return;
  const v = target !== null ? w.objects.find((o) => o.id === target) : undefined;
  const def = v ? containerDef(v.type) : null;
  if (v && !def && EQUIP.get(v.type)?.kind === 'block' && p.kind === 'liquid') {
    wetBlock(w, v, presetContents(p, amount), T_AMB);
    return;
  }
  if (v && def) {
    const portion = presetContents(p, amount);
    mergeMaterial(w, v, def, portion, T_AMB, true);
    return;
  }
  if (p.kind === 'gas') {
    spawn(w, 'gascyl', x, y + 90, { gasSub: p.parts[0].sub, label: `${p.name} cylinder` });
    return;
  }
  if (p.kind === 'solid' && SUB.get(p.substance)?.state === 's') {
    // a solid dropped on the bench is a free-standing block
    const b = spawnBlock(w, p.substance, amount, x, y);
    b.y = y + (b.bh ?? 20) / 2;
    snap(w, b);
    return;
  }
  const o = spawn(w, 'bottle', x, y + 70, { label: p.name });
  const c = presetContents(p, 250);
  mergeInto(o.contents!, c);
}

/**
 * Adds material to a vessel with full energy bookkeeping: instant equilibria (neutralisation) release heat now,
 * slower processes (dissolution, reactions) follow in later steps.
 */
export function mergeMaterial(w: World, v: WObj, def: ContainerDef, add: Contents, Tadd: number, fromSidebar = false) {
  const c = v.contents!;
  const before = liquidVolumeML(c);
  const T1 = v.T;
  if (def.absorber && polarVolumeML(add) > 1e-4) v.irrigT = w.time; // liquid on the packing wets it
  const aq1 = solveAqueous(c, T1);
  const H1 = chemEnthalpy(c, aq1);
  const aq2 = solveAqueous(add, Tadd);
  const H2 = chemEnthalpy(add, aq2);
  const cpV = def.mass * MATERIALS[def.material].cp;
  const Cp1 = heatCapacity(c) + cpV;
  const Cp2 = heatCapacity(add);
  const addDensity = polarVolumeML(add) > 0 ? polarMassG(add) / polarVolumeML(add) : 0.8;
  const hostDensity = polarVolumeML(c) > 0 ? polarMassG(c) / polarVolumeML(c) : 1;
  const addHasWater = add.W > 1e-5;
  const hostOrg = orgVolumeML(c) > 0.3 || Object.values(c.solids).some((e) => e.nl > 0);
  mergeInto(c, add);
  const Tmix = (Cp1 * T1 + Cp2 * Tadd) / (Cp1 + Cp2);
  const aq = solveAqueous(c, Tmix);
  const H = chemEnthalpy(c, aq);
  const Q = (H1 + H2 - H) * 1000;
  v.T = Tmix + Q / (Cp1 + Cp2);
  const [r1, r2] = rimWorld(v, def);
  const mid: Pt = [(r1[0] + r2[0]) / 2, (r1[1] + r2[1]) / 2];
  // Thermal shock: liquid hitting dry hot glass, or hot liquid into cold glass.
  const shock = MATERIALS[def.material].shock;
  if (before < 1 && Cp2 > 1 && Math.abs(T1 - Tadd) > shock && !v.cracked) {
    v.cracked = true;
    event(w, 'crack', mid[0], mid[1], `${objName(v)} cracked`,
      `${fmtT(Tadd)} liquid hit ${MATERIALS[def.material].name} at ${fmtT(T1)}. The sudden ${Math.abs(T1 - Tadd).toFixed(0)} K difference made one side expand faster than the other (this glass tolerates about ${shock} K).`, true, v.id);
  }
  // Local hot spot: heat released into a small region before it can mix.
  if (Q > 0 && before > 0.5 && !fromSidebar) {
    const local = Cp2 * (addDensity < hostDensity ? 2 : 10);
    if (Tmix + Q / Math.max(local, 0.5) > 388) spatter(w, v, def, Math.min(5, Math.max(0.5, liquidVolumeML(add) * 3)), 'spatter',
      'Spattering', `Mixing released heat faster than it could spread (${(Q / 1000).toFixed(2)} kJ in a small volume): the liquid boiled locally and spat out. With concentrated acid, add the acid to the water, not water to the acid.`);
  } else if (Q > 0 && fromSidebar && before > 0.5) {
    const local = Cp2 * (addDensity < hostDensity ? 2 : 10);
    if (Tmix + Q / Math.max(local, 0.5) > 400) spatter(w, v, def, Math.min(5, liquidVolumeML(add)), 'spatter', 'Spattering',
      `Mixing released ${(Q / 1000).toFixed(2)} kJ almost at once and the liquid boiled where it landed.`);
  }
  // Water into hot oil or molten material: flash to steam.
  if (addHasWater && T1 > 433 && hostOrg) {
    spatter(w, v, def, Math.max(3, orgVolumeML(c) * 0.3), 'steam', 'Steam explosion',
      `Water sank into ${fmtT(T1)} oil/melt, flashed to steam (1 mL of water → ~1.7 L of steam) and threw the hot liquid out. Never put water on an oil or wax fire.`, 1.8);
  }
}

function spatter(w: World, v: WObj, def: ContainerDef, volML: number, kind: string, title: string, text: string, power = 1) {
  const c = v.contents!;
  const [a, b] = rimWorld(v, def);
  const up = upVector(v);
  const total = Math.min(volML, liquidVolumeML(c) * 0.5);
  if (total <= 0.05) return;
  const n = Math.min(14, Math.max(3, Math.round(total * 2)));
  for (let i = 0; i < n; i++) {
    const portion = takeLiquid(c, total / n, true);
    const t = rand(w);
    const px = a[0] + (b[0] - a[0]) * t;
    const py = a[1] + (b[1] - a[1]) * t;
    const spd = (500 + rand(w) * 900) * power;
    const ang = (rand(w) - 0.5) * 1.6;
    const dir: Pt = [up[0] * Math.cos(ang) - up[1] * Math.sin(ang), up[0] * Math.sin(ang) + up[1] * Math.cos(ang)];
    addDrop(w, portion, v.T, px, py, dir[0] * spd, dir[1] * spd, v.id, true);
  }
  event(w, kind, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, title, text, kind === 'steam', v.id);
}

export function addDrop(w: World, c: Contents, T: number, x: number, y: number, vx: number, vy: number, src?: number, splash = false) {
  if (isEmpty(c)) return;
  const vol = liquidVolumeML(c) + solidVolumeML(c);
  w.particles.push({
    id: w.nextId++, kind: liquidVolumeML(c) > solidVolumeML(c) ? 'drop' : 'grain', x, y, vx, vy, rot: 0, vrot: 0,
    size: Math.max(1.4, Math.min(5, Math.cbrt(vol) * 3)), life: 7, T, contents: c, src, age: 0, splash: splash || undefined,
  });
}

// ───────── Commands ─────────

export type Command =
  | { type: 'spawn'; what: string; x: number; y: number }
  | { type: 'reagent'; preset: string; amount: number; target: number | null; x: number; y: number }
  | { type: 'move'; id: number; x: number; y: number; angle: number }
  | { type: 'grab'; id: number }
  | { type: 'drop'; id: number }
  | { type: 'set'; id: number; key: string; value: unknown }
  | { type: 'remove'; id: number }
  | { type: 'empty'; id: number }
  | { type: 'mix'; id: number }
  | { type: 'detach'; id: number }
  | { type: 'tubeEnd'; id: number; end: 0 | 1; x: number; y: number }
  | { type: 'dropEnd'; id: number; end: 0 | 1 }
  | { type: 'syringe'; id: number; action: 'draw' | 'expel' | 'inject'; amount?: number; route?: 'im' | 'iv' }
  | { type: 'build'; model: string; x: number; y: number }
  | { type: 'clear' };

export function applyCommand(w: World, cmd: Command) {
  switch (cmd.type) {
    case 'spawn': {
      const def = EQUIP.get(cmd.what);
      if (!def) return;
      const yOff = def.kind === 'container' ? 50 : def.kind === 'condenser' || def.kind === 'column' || def.kind === 'tubing' ? 0 : def.h / 2;
      const o = spawn(w, cmd.what, cmd.x - (def.kind === 'condenser' || def.kind === 'column' ? 0 : 0), cmd.y + yOff);
      if (def.kind === 'condenser') o.angle = 0.45;
      if (def.kind === 'column') o.angle = -Math.PI / 2;
      if (o.tube) {
        snapEnd(w, o, 0);
        snapEnd(w, o, 1);
        return;
      }
      snap(w, o);
      return;
    }
    case 'build':
      MODEL_BY_ID.get(cmd.model)?.build(w, cmd.x, cmd.y);
      return;
    case 'reagent':
      addReagent(w, cmd.preset, cmd.amount, cmd.target, cmd.x, cmd.y);
      return;
    case 'move': {
      const o = w.objects.find((q) => q.id === cmd.id);
      if (!o) return;
      if (o.wire) {
        const dx = cmd.x - o.x;
        const dy = cmd.y - o.y;
        for (const e of o.wire) {
          e.x += dx;
          e.y += dy;
        }
        o.x = cmd.x;
        o.y = cmd.y;
        return;
      }
      if (o.tube) {
        const dx = cmd.x - o.x;
        const dy = cmd.y - o.y;
        for (const e of o.tube) if (!e.link) {
          e.x += dx;
          e.y += dy;
        }
        o.x = cmd.x;
        o.y = cmd.y;
        return;
      }
      if (o.attach !== undefined) {
        // dragging an attached device detaches it
        o.attach = undefined;
        o.offset = undefined;
      }
      o.x = cmd.x;
      o.y = cmd.y;
      o.angle = cmd.angle;
      updateAttached(w, o);
      resolveEnds(w);
      return;
    }
    case 'grab': {
      const o = w.objects.find((q) => q.id === cmd.id);
      if (o) o.held = true;
      return;
    }
    case 'drop': {
      const o = w.objects.find((q) => q.id === cmd.id);
      if (!o) return;
      o.held = false;
      if (EQUIP.get(o.type)?.kind === 'block' && pourBlock(w, o)) return;
      snap(w, o);
      return;
    }
    case 'set': {
      const o = w.objects.find((q) => q.id === cmd.id) as unknown as Record<string, unknown> | undefined;
      if (!o) return;
      if (cmd.key === 'mass') {
        setBlockMass(o as unknown as WObj, Number(cmd.value));
        return;
      }
      if (cmd.key === 'emptyRecv') {
        (o as unknown as WObj).recv = {};
        return;
      }
      if (cmd.key === 'sublimeNow') {
        // Freeze dryer shortcut: finish the primary drying at once. All the ice goes to the cold trap, the solute stays behind.
        const w0 = o as unknown as WObj;
        const ice = w0.contents?.solids.ice;
        if (ice && ice.n > 0 && w0.T < 273.15) {
          w0.trap = (w0.trap ?? 0) + ice.n;
          delete w0.contents!.solids.ice;
        }
        return;
      }
      o[cmd.key] = cmd.value;
      const obj = o as unknown as WObj;
      if (cmd.key === 'seal' && cmd.value !== 'open') {
        const def = containerDef(obj.type);
        if (def && !def.necked) obj.seal = 'open';
      }
      return;
    }
    case 'remove': {
      const i = w.objects.findIndex((q) => q.id === cmd.id);
      if (i >= 0) {
        w.objects.splice(i, 1);
        for (const o of w.objects) if (o.attach === cmd.id) o.attach = undefined;
      }
      return;
    }
    case 'mix': {
      const o = w.objects.find((q) => q.id === cmd.id);
      if (o?.contents) o.mixing = 4;
      return;
    }
    case 'empty': {
      const o = w.objects.find((q) => q.id === cmd.id);
      if (!o?.contents) return;
      o.ind = undefined;
      o.fil = undefined;
      o.contents = emptyContents();
      const def = containerDef(o.type)!;
      const n = headspaceL(o, def) / (RL * o.T);
      o.contents.gas = { N2: 0.79 * n, O2: 0.21 * n };
      o.boiling = false;
      return;
    }
    case 'detach': {
      const o = w.objects.find((q) => q.id === cmd.id);
      if (o) {
        o.attach = undefined;
        o.offset = undefined;
      }
      return;
    }
    case 'tubeEnd': {
      const o = w.objects.find((q) => q.id === cmd.id);
      if (o?.wire) {
        o.wire[cmd.end].x = cmd.x;
        o.wire[cmd.end].y = cmd.y;
        return;
      }
      if (!o?.tube) return;
      const e = o.tube[cmd.end];
      e.link = undefined;
      e.x = cmd.x;
      e.y = cmd.y;
      return;
    }
    case 'dropEnd': {
      const o = w.objects.find((q) => q.id === cmd.id);
      if (o?.tube) snapEnd(w, o, cmd.end);
      return;
    }
    case 'syringe': {
      const o = w.objects.find((q) => q.id === cmd.id);
      if (!o || o.type !== 'injector') return;
      if (cmd.action === 'draw') drawSyringe(w, o, cmd.amount ?? 1);
      else if (cmd.action === 'expel') expelSyringe(w, o);
      else injectSyringe(w, o, cmd.route ?? 'im');
      return;
    }
    case 'clear':
      w.objects = [];
      w.particles = [];
      w.grid = createGrid();
      w.events = [];
      return;
  }
}

function updateAttached(w: World, parent: WObj) {
  for (const o of w.objects) {
    if (o.attach !== parent.id || !o.offset) continue;
    const [ox, oy, oa] = o.offset;
    const p = toWorld([[ox, oy]], parent.x, parent.y, parent.angle)[0];
    o.x = p[0];
    o.y = p[1];
    o.angle = parent.angle + oa;
    updateAttached(w, o);
  }
}

function attachTo(o: WObj, parent: WObj) {
  const local = toLocal([o.x, o.y], parent.x, parent.y, parent.angle);
  o.attach = parent.id;
  o.offset = [local[0], local[1], o.angle - parent.angle];
}

/** Snapping when something is dropped: onto hot plates, flask necks, into vessels. */
function snap(w: World, o: WObj) {
  const def = EQUIP.get(o.type)!;
  if (def.kind === 'container') {
    // settle onto a hot plate or mantle if close
    const cdef = def;
    if (def.filter) {
      // a funnel dropped above a vessel seats its stem just inside the opening
      let best: WObj | null = null;
      let bestD = 70;
      let at: Pt = [0, 0];
      for (const v of w.objects) {
        const vd = containerDef(v.type);
        if (!vd || v === o || vd.filter) continue;
        const m = rimMid(v, vd);
        const d = Math.hypot(m[0] - o.x, m[1] - o.y);
        if (d < bestD) {
          bestD = d;
          best = v;
          at = m;
        }
      }
      if (best) {
        const up = upVector(best);
        o.x = at[0] - up[0] * 14;
        o.y = at[1] - up[1] * 14;
        o.angle = best.angle;
        attachTo(o, best);
        updateAttached(w, o);
      }
      return;
    }
    const low = lowestPoint(o, cdef);
    for (const p of w.objects) {
      const pd = EQUIP.get(p.type)!;
      if (pd.kind === 'chamber') {
        // a vessel set down inside a chamber rests on its floor
        const cb = chamberBox(p, pd);
        if (low[0] > cb.ix0 + 4 && low[0] < cb.ix1 - 4 && low[1] > cb.floor - 30 && low[1] < cb.floor + 12) {
          o.y += cb.floor - low[1];
          o.angle = 0;
          updateAttached(w, o);
        }
        continue;
      }
      if (pd.kind !== 'hotplate' && pd.kind !== 'mantle' && pd.kind !== 'plate') continue;
      const top = p.y - pd.h;
      if (Math.abs(low[0] - p.x) < pd.w / 2 - 10 && low[1] > top - 30 && low[1] < p.y + 10) {
        o.y += top - low[1];
        o.angle = 0;
        o.x = Math.abs(o.x - p.x) < 15 ? p.x : o.x;
        updateAttached(w, o);
      }
    }
    return;
  }
  if (def.kind === 'block') {
    // a block set down near a hot plate, the furnace floor or the arc hearth comes to rest on it
    for (const p of w.objects) {
      const pd = EQUIP.get(p.type)!;
      if ((pd.kind === 'hotplate' || pd.kind === 'plate') && Math.abs(o.x - p.x) < pd.w / 2 && Math.abs(o.y - (p.y - pd.h)) < 30) o.y = p.y - pd.h;
      else if (pd.kind === 'arcmelter' && Math.abs(o.x - p.x) < pd.w / 2 - 20 && Math.abs(o.y - (p.y - pd.h * 0.38)) < 30) o.y = p.y - pd.h * 0.38;
      else if (pd.kind === 'furnace' && Math.abs(o.x - p.x) < pd.w / 2 - 22 && o.y > p.y - pd.h + 30 && o.y < p.y) o.y = p.y - 12;
      else if (pd.kind === 'chamber') {
        const cb = chamberBox(p, pd);
        if (o.x > cb.ix0 && o.x < cb.ix1 && o.y > cb.floor - 30 && o.y < cb.floor + 12) o.y = cb.floor;
      }
    }
    return;
  }
  if (def.kind === 'condenser' || def.kind === 'column') {
    const [inlet] = deviceEnds(o, def);
    let best: WObj | null = null;
    let bestD = 40;
    let bestPoint: Pt = inlet;
    for (const v of w.objects) {
      if (v === o) continue;
      const vd = EQUIP.get(v.type)!;
      if (vd.kind === 'container' && vd.necked && !hasGascap(v.type)) {
        const m = rimMid(v, vd);
        const d = Math.hypot(m[0] - inlet[0], m[1] - inlet[1]);
        if (d < bestD) {
          bestD = d;
          best = v;
          bestPoint = m;
        }
      } else if (vd.kind === 'column' && def.kind === 'condenser') {
        const [, top] = deviceEnds(v, vd);
        const d = Math.hypot(top[0] - inlet[0], top[1] - inlet[1]);
        if (d < bestD) {
          bestD = d;
          best = v;
          bestPoint = top;
        }
      }
    }
    if (best) {
      if (w.objects.some((q) => q !== o && q.attach === best!.id && (EQUIP.get(q.type)!.kind === 'condenser' || EQUIP.get(q.type)!.kind === 'column'))) return;
      o.x = bestPoint[0];
      o.y = bestPoint[1];
      if (def.kind === 'column') o.angle = best.angle - Math.PI / 2;
      attachTo(o, best);
      updateAttached(w, o);
    }
    return;
  }
  if (def.kind === 'probe' || def.kind === 'electrode') {
    // the probe tip is at its local origin
    if (def.kind === 'probe' && def.probe === 'thermometer') {
      // a thermometer at the still head (where the vapour enters a condenser or column) reads the vapour temperature
      let best: WObj | null = null;
      let bestD = 22;
      for (const d of w.objects) {
        const dd = EQUIP.get(d.type)!;
        if (dd.kind !== 'condenser' && dd.kind !== 'column') continue;
        const [inlet] = deviceEnds(d, dd);
        const dist = Math.hypot(inlet[0] - o.x, inlet[1] - o.y);
        // a condenser on top of a column has the head; prefer it
        if (dist < bestD || (best && dist < 22 && dd.kind === 'condenser' && EQUIP.get(best.type)!.kind === 'column')) {
          bestD = dist;
          best = d;
        }
      }
      if (best) {
        attachTo(o, best);
        return;
      }
    }
    for (const v of w.objects) {
      const vd = containerDef(v.type);
      if (!vd) continue;
      if (pointInPoly([o.x, o.y], vesselPoly(v, vd))) {
        attachTo(o, v);
        return;
      }
    }
  }
}

// ───────── Simulation step ─────────

interface Env {
  G: number;
  GT: number;
  P: number;
  stir: number;
  bathT?: number;
  inFurnace?: boolean;
}

export function stepWorld(w: World, dt: number) {
  const containers: [WObj, ContainerDef][] = [];
  const devices: [WObj, DeviceDef][] = [];
  for (const o of w.objects) {
    const d = EQUIP.get(o.type)!;
    if (d.kind === 'container') containers.push([o, d]);
    else devices.push([o, d]);
  }
  const ignitions: Ignition[] = [];
  const hoods: Hood[] = [];
  const g = w.grid;
  // environmental chambers: vessels standing inside one feel its temperature, pressure and gas instead of the room's
  const chambers = stepChambers(w, dt, containers.map(([v]) => v));

  // Motion-based agitation
  for (const [v] of containers) {
    if (v.lastX !== undefined && v.lastY !== undefined) {
      const sp = Math.hypot(v.x - v.lastX, v.y - v.lastY) / dt;
      v.shake = Math.max((v.shake ?? 0) * Math.exp(-dt / 0.6), Math.min(4, sp / 300));
    }
    v.lastX = v.x;
    v.lastY = v.y;
  }

  // Heat sources
  const env = new Map<number, Env>();
  for (const [v] of containers) env.set(v.id, { G: 0, GT: 0, P: 0, stir: 1 });
  const plateLoad = new Map<number, number>();
  for (const [d, dd] of devices) {
    if (dd.kind === 'burner' && d.on && (d.level ?? 0) > 0) {
      const base: Pt = [d.x, d.y - dd.h];
      const chB = chamberAt(w, base[0], base[1]);
      if (chB && chB.P * chB.xO2 < 0.08) continue;
      const L = 40 + 90 * (d.level ?? 0);
      const ft = dd.flameT ?? 1750;
      const pw = dd.power ?? 0.9;
      // ignition cells along the flame
      if (!chB) for (let s = 0; s <= L; s += 20) ignitions.push({ idx: cellIndex(g, base[0], base[1] - s), T: ft - 50 });
      for (const [v, vd] of containers) {
        const low = lowestPoint(v, vd);
        const dx = Math.abs(low[0] - d.x);
        const above = base[1] - low[1];
        if (dx < 24 + vd.bottomWidth * 0.25 && above > -6 && above < L + 15) {
          const t = Math.min(1, Math.max(0, above / L));
          const coupling = 0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.1));
          const G = pw * (d.level ?? 0) * coupling * Math.min(1, vd.bottomWidth / 60 + 0.3);
          const e = env.get(v.id)!;
          e.G += G;
          e.GT += G * ft;
        }
      }
    }
    if (dd.kind === 'hotplate' || dd.kind === 'mantle') {
      const top = d.y - dd.h;
      let load = 0;
      for (const [v, vd] of containers) {
        const low = lowestPoint(v, vd);
        if (Math.abs(low[0] - d.x) < dd.w / 2 - 6 && low[1] > top - 9 && low[1] < top + 8) {
          const contact = dd.kind === 'mantle' ? (v.type === 'rbf250' ? 1 : 0.2) : vd.contact;
          const G = (dd.kind === 'mantle' ? 4 : 3.5) * contact * Math.min(1, vd.bottomWidth / 70 + 0.15);
          const e = env.get(v.id)!;
          e.G += G;
          e.GT += G * (d.plateT ?? T_AMB);
          load += G * ((d.plateT ?? T_AMB) - v.T);
          if (d.stir && dd.kind === 'hotplate' && liquidVolumeML(v.contents!) > 2) e.stir = Math.max(e.stir, 4);
        }
      }
      plateLoad.set(d.id, load);
      // hot surfaces ignite vapours
      if ((d.plateT ?? 0) > 450) for (let s = -dd.w / 2; s <= dd.w / 2; s += 25) ignitions.push({ idx: cellIndex(g, d.x + s, top - 5), T: d.plateT! });
    }
    if (dd.kind === 'bath') {
      const surf = d.y - dd.h + 20;
      const bT = d.setpoint ?? dd.bathT ?? T_AMB;
      for (const [v, vd] of containers) {
        const low = lowestPoint(v, vd);
        const b = bounds(toWorld(vd.interior, v.x, v.y, v.angle));
        const inside = v.x > d.x - dd.w / 2 && v.x < d.x + dd.w / 2 && low[1] > surf && low[1] < d.y;
        const e = env.get(v.id)!;
        if (inside) {
          const frac = Math.min(1, Math.max(0, (Math.min(low[1], d.y - 6) - surf) / Math.max(10, b.maxY - b.minY)));
          const G = (d.type === 'ln2bath' ? 2.5 : 6) * frac * Math.min(1.5, vd.bottomWidth / 68 + 0.3);
          e.G += G;
          e.GT += G * bT;
          e.bathT = bT;
        }
      }
    }
    if (dd.kind === 'hood') hoods.push({ x0: d.x - dd.w / 2, x1: d.x + dd.w / 2, y0: d.y - dd.h, y1: d.y });
  }
  // Gas lines
  const burners: { x: number; top: number; L: number }[] = [];
  for (const [d, dd] of devices) {
    if (dd.kind === 'burner' && d.on && (d.level ?? 0) > 0) {
      const chB = chamberAt(w, d.x, d.y - dd.h);
      if (!chB || chB.P * chB.xO2 >= 0.08) burners.push({ x: d.x, top: d.y - dd.h, L: 40 + 90 * (d.level ?? 0) });
    }
  }
  stepTubing(w, dt, burners);
  for (const [d, dd] of devices) if (dd.kind === 'dummy') d.shockT = (d.shockT ?? 0) * Math.exp(-dt * 2);
  stepCircuit(w, dt, g, ignitions);
  stepHeaters(w, dt, env, containers, devices, ignitions, g);
  stepBlocks(w, dt, ignitions, g);
  stepRadiation(w, dt);
  // Plates heat up or cool down
  for (const [d, dd] of devices) {
    if (dd.kind !== 'hotplate' && dd.kind !== 'mantle') continue;
    const set = d.setpoint ?? 373;
    const Ph = d.on ? Math.min(900, Math.max(0, 70 * (set + 8 - (d.plateT ?? T_AMB)))) : 0;
    const loss = 0.9 * ((d.plateT ?? T_AMB) - T_AMB);
    d.plateT = (d.plateT ?? T_AMB) + ((Ph - loss - (plateLoad.get(d.id) ?? 0)) * dt) / 650;
  }

  // ── Containers ──
  for (const [v, def] of containers) {
    if (v.gone) continue; // destroyed earlier this step (by a blast)
    const c = v.contents!;
    const e = env.get(v.id)!;
    const mat = MATERIALS[def.material];
    const cpV = def.mass * mat.cp;
    const ch: ChamberEnv | undefined = chambers.get(v.id);
    const Tenv = ch ? ch.T : T_AMB;
    const Pambient = ch ? ch.P : 1; // what the outside of the vessel sees, atm
    const ign: Ignition[] = ch ? [] : ignitions; // a flame inside a sealed chamber does not light the room
    e.P += stepElectro(w, v, def, dt);
    const sparge = w.sparge?.[v.id];
    // an irrigated absorber packing gives the gas and the liquid a huge contact area (the 'stir' factor of the exchange rates)
    const packed = def.absorber ? (w.time - (v.irrigT ?? -1e9) < ABSORBER_WET_S && liquidVolumeML(c) > 1 ? ABSORBER_STIR : 1.5) : 1;
    const stir = Math.max(e.stir, 1 + (v.shake ?? 0), v.boiling ? 3 : 1, sparge ? Math.min(5, 2 + sparge.rate * 2000) : 1, packed);
    const outlet = trainOf(w, v);
    const exhaust = outlet ? trainExhaustOf(w, outlet) : null;
    const bung = v.cracked ? { open: false, piped: false } : bungState(w, v, def);
    const trainSealed = !!exhaust && exhaust.kind === 'closed';
    const vented = !!v.cracked || bung.open || (outlet ? !trainSealed : v.seal === 'open');
    // Bath thermal shock
    if (e.bathT !== undefined && !v.inBath && Math.abs(v.T - e.bathT) > mat.shock && !v.cracked && liquidVolumeML(c) < def.capacity) {
      v.cracked = true;
      const [a] = rimWorld(v, def);
      event(w, 'crack', a[0], a[1], `${objName(v)} cracked`,
        `Plunged from ${fmtT(v.T)} into a ${fmtT(e.bathT)} bath. The outside contracted while the inside was still hot (thermal shock, limit ~${mat.shock} K).`, true, v.id);
    }
    v.inBath = e.bathT !== undefined;

    const loose = Object.values(c.solids).some((q) => q.n > 1e-9);
    if (loose) mixStep(c, dt, (v.shake ?? 0) * 0.5 + ((v.mixing ?? 0) > 0 ? 1.5 : 0), liquidVolumeML(c) > 0.3);
    else c.mix = undefined;
    if ((v.mixing ?? 0) > 0) v.mixing = Math.max(0, (v.mixing ?? 0) - dt);

    let Vhead = headspaceL(v, def);
    const res = chemStep(c, { T: v.T, dt, Vhead, stir, hotspotT: v.hotspotT ?? 0 });
    let Cp = heatCapacity(c) + cpV;
    v.T += res.heat / Cp;
    // Foam: surfactant traps the gas bubbling through the liquid.
    if ((c.mol.detergent ?? 0) > 1e-6 && liquidVolumeML(c) > 0.5) v.foam = (v.foam ?? 0) + res.bubbles * 24465 * (v.T / 298) * 0.8;
    if (v.foam) {
      v.foam *= Math.exp(-dt / 30);
      if (v.foam < 0.05) v.foam = 0;
      const room = Math.max(0, def.brim - liquidVolumeML(c) - solidVolumeML(c));
      if (v.foam > room) {
        const over = v.foam - room;
        v.foam = room;
        const [fa, fb] = rimWorld(v, def);
        const up = upVector(v);
        const n = Math.min(6, Math.ceil(over / 2));
        for (let i = 0; i < n; i++) {
          const portion = takeLiquid(c, Math.min(0.4, (over * 0.02) / n), true);
          const t = rand(w);
          const spd = 150 + Math.min(900, over * 30) * rand(w);
          w.particles.push({
            id: w.nextId++, kind: 'foam', x: fa[0] + (fb[0] - fa[0]) * t, y: fa[1] + (fb[1] - fa[1]) * t,
            vx: up[0] * spd + (rand(w) - 0.5) * 120, vy: up[1] * spd, rot: 0, vrot: 0, size: 4 + rand(w) * 5, life: 14, T: v.T,
            contents: portion, age: 0, color: '#f4f2ec',
          });
        }
      }
    }
    // grid fire heating
    let fireAtRim = 0;
    const b = bounds(vesselPoly(v, def));
    let fireW = 0;
    for (let y = b.minY - 10; ch ? false : y <= b.maxY; y += g.cell) {
      for (let x = b.minX; x <= b.maxX; x += g.cell) {
        const k = cellIndex(g, x, y);
        if (k >= 0) fireW += g.heat[k] * 0.15;
      }
    }
    const rm = rimMid(v, def);
    const rimCell = cellIndex(g, rm[0], rm[1] - 8);
    if (rimCell >= 0 && !ch) fireAtRim = g.fire[rimCell];
    // Ambient convection + radiation (linearised) and all sources, solved implicitly.
    // In a chamber the vessel exchanges heat with the chamber's gas and walls; convection fades as the gas thins out.
    const A = def.ambientG / 10;
    const Grad = 4 * 0.9 * 5.67e-8 * A * Math.pow(Math.max(v.T, 200), 3);
    const Gconv = def.ambientG * (ch ? Math.max(0.02, Math.min(3, Math.sqrt(Pambient))) : 1);
    const G = e.G + (e.inFurnace ? 0 : Gconv + Grad);
    const GT = e.GT + (e.inFurnace ? 0 : (Gconv + Grad) * Tenv);
    Cp = heatCapacity(c) + cpV;
    const Told = v.T;
    v.T = (Cp * v.T + dt * (GT + fireW + e.P)) / (Cp + dt * G);
    const heatW = ((v.T - Told) * Cp) / dt;
    // NO₂ ⇌ N₂O₄
    Vhead = headspaceL(v, def);
    const qNO2 = no2Equilibrium(c, v.T, Vhead, dt);
    if (qNO2) v.T += qNO2 / Cp;
    // NH₃ + HCl smoke in the headspace
    if ((c.gas.NH3 ?? 0) > 0 && (c.gas.hcl ?? 0) > 0) {
      const n = Math.min(c.gas.NH3, c.gas.hcl) * Math.min(1, dt * 4);
      c.gas.NH3 -= n;
      c.gas.hcl -= n;
      c.gas.smoke_nh4cl = (c.gas.smoke_nh4cl ?? 0) + n;
    }
    const nucleation =
      !!v.chips || stir >= 2 || Object.values(c.solids).some((s) => s.n > 1e-5) || bubblingGas(res.bubbles, dt);
    // Under a pump or a gas line the liquid boils against whatever pressure is above it.
    const piped = (!!exhaust && !trainSealed) || (bung.piped && !bung.open);
    const Pext = piped ? Math.max(exhaust?.P ?? 0, headPressure(c, v.T, Vhead), 0.005) : Math.max(Pambient, 0.002);
    const ph = phaseStep(c, v.T, !!v.boiling, {
      dt, vented: vented || piped, Pext, Vhead, stir, nucleation, superheat: def.superheat, cpVessel: cpV,
      maxVapour: piped ? (Math.max(0.25 * Pext, 0.05) * Vhead) / (RL * v.T) : undefined,
    });
    v.T = ph.T;
    if (ph.bump > 0 && (v.seal === 'open' || v.cracked)) {
      const [a2, b2] = rimWorld(v, def);
      spatter(w, v, def, Math.min(8, liquidVolumeML(c) * 0.06), 'bump', 'Bumping',
        `The liquid superheated past its boiling point (smooth glass, nothing to start bubbles), then boiled all at once. Boiling chips or stirring prevent this.`, 1.2);
      void a2;
      void b2;
    }
    v.boiling = ph.boiling;
    // ── Headspace gas exchange ──
    // Gas that has just bubbled up through the liquid (dry ice in water) stays one more step so the water can take some of it.
    const held: Record<string, number> = {};
    if (c.bub) for (const id in c.bub) if ((c.gas[id] ?? 0) > 0) { held[id] = Math.min(c.gas[id], 0.01); c.gas[id] -= held[id]; }
    Vhead = headspaceL(v, def);
    let P = headPressure(c, v.T, Vhead);
    const nGasBefore = gasMoles(c);
    if (outlet && !trainSealed) {
      const Pout = exhaust ? exhaust.P : Pambient;
      let excess = ((P - Pout) * Vhead) / (RL * v.T);
      if (exhaust) excess = trainFlow(w, exhaust, P, Vhead, v.T, excess, dt);
      if (excess > 0) {
        const f = Math.min(1, excess / nGasBefore);
        const out: Record<string, number> = {};
        for (const k in c.gas) {
          out[k] = c.gas[k] * f;
          c.gas[k] -= out[k];
        }
        runTrain(w, outlet, out, v, dt, exhaust);
      } else if (excess < 0) {
        const n = -excess * (exhaust ? 1 : Math.min(1, dt / 0.5));
        if (exhaust) {
          const got = exhaust.take(n);
          for (const k in got) c.gas[k] = (c.gas[k] ?? 0) + got[k];
          noteTrainFlow(w, outlet, -n / dt);
        } else {
          c.gas.N2 = (c.gas.N2 ?? 0) + 0.79 * n;
          c.gas.O2 = (c.gas.O2 ?? 0) + 0.21 * n;
        }
      }
    } else if (vented) {
      const convective = res.flames.length > 0 || v.T > 400;
      if (ch) chamberExchange(ch, c, Vhead, v.T, P, dt, (def.neckTau * (bung.open ? 4 : 1)) / (convective ? 5 : 1) / (v.cracked ? 0.5 : 1));
      else openExchange(w, v, def, Vhead, P, dt, rm, convective, bung.open ? 4 : 1);
    } else if (v.seal === 'cap' && P - Pambient + 1 > 1.3) {
      const excess = ((P - Pambient - 0.3) * Vhead) / (RL * v.T);
      const n = Math.min(excess, (excess * dt) / 0.15);
      if (ch) chamberVent(ch, c, n);
      else ventTo(w, c, n, rimCell);
    }
    for (const id in held) c.gas[id] = (c.gas[id] ?? 0) + held[id];
    P = headPressure(c, v.T, Vhead);
    // ── Ignition of the headspace ──
    const hot = res.hotspot > 150;
    const flameAtMouth = vented && ign.some((ig) => ig.idx === rimCell && ig.T > 1000);
    const burning = res.flames.length > 0;
    if (hot || flameAtMouth || burning || fireAtRim > 0.3) {
      const igT = hot || flameAtMouth || burning || fireAtRim > 0.3 ? 1700 : v.T;
      deflagrate(w, v, def, igT, hot ? 'hot' : flameAtMouth ? 'flame' : burning ? 'burning' : 'fire', Vhead, ch);
    } else {
      // autoignition by temperature
      deflagrate(w, v, def, v.T, 'auto', Vhead, ch);
    }
    if (hot) {
      ign.push({ idx: rimCell, T: 1500 });
      if (res.hotspot > 3500) {
        spatter(w, v, def, Math.min(10, liquidVolumeML(c) * 0.3), 'violent', 'Violent reaction',
          `The metal reacted so fast (≈${(res.hotspot / 1000).toFixed(1)} kW at its surface) that it threw out hot alkaline solution.`, 2);
      }
    }
    if (burning) {
      v.hotspotT = 1900;
      ign.push({ idx: rimCell, T: 1500 });
    } else v.hotspotT = 0;
    // ── Failure checks ──
    if (!w.objects.includes(v)) continue;
    if (checkDetonation(w, v, def)) continue;
    P = headPressure(c, v.T, Vhead);
    // the walls feel the difference between inside and outside (the room, or the chamber the vessel stands in)
    const Pd = P - Pambient + 1;
    if (!vented && (v.seal === 'stopper' || v.seal === 'bung2') && Pd > 1.6) {
      popStopper(w, v, def, Pd);
    } else if (!vented && Pd > def.burst) {
      burst(w, v, def, Pd, `pressure`, undefined, ch);
      continue;
    } else if (!vented && def.implode && Pd < def.implode) {
      burst(w, v, def, Pd, 'vacuum', undefined, ch);
      continue;
    }
    if (v.T > mat.soften && !v.cracked) {
      v.cracked = true;
      const [a] = rimWorld(v, def);
      event(w, 'melt', a[0], a[1], `${objName(v)} softened`, `${mat.name} starts to soften around ${fmtT(mat.soften)}; the vessel sagged and split at ${fmtT(v.T)}.`, true, v.id);
    }
    w.activity[v.id] = {
      rates: res.rates,
      diss: res.diss,
      bubbles: res.bubbles / dt + (sparge?.rate ?? 0) * 0.5,
      boiling: ph.boiling,
      vapour: ph.vapour / dt,
      flames: res.flames.concat(hot ? [flameColorOf(res.rates)] : []),
      P,
      heatW,
      stir,
      fireAtRim,
    };
  }

  // ── Devices ──
  for (const [d, dd] of devices) {
    if (dd.kind === 'cylinder' && (d.level ?? 0) > 0 && d.gasSub && !linkedPort(w, d.id, 'out')) {
      const n = ((d.level ?? 0) * 20 * dt) / 24465;
      const nz = nozzle(d);
      let delivered = false;
      for (const [v, vd] of containers) {
        if (v.gone) continue;
        const poly = vesselPoly(v, vd);
        if (pointInPoly(nz, poly)) {
          v.contents!.gas[d.gasSub] = (v.contents!.gas[d.gasSub] ?? 0) + n;
          delivered = true;
          break;
        }
      }
      if (!delivered) addInert(g, cellIndex(g, nz[0], nz[1]), d.gasSub, n);
    }
    if (dd.kind === 'condenser' || dd.kind === 'column') {
      d.vaporT = (d.vaporT ?? T_AMB) + (T_AMB - (d.vaporT ?? T_AMB)) * Math.min(1, dt / 8);
    }
    if (dd.kind === 'condenser') {
      if (d.plumbed) {
        // flowing water flushes the jacket back towards tap temperature; standing water slowly loses heat to the room
        const q = d.coolFlow ?? 0;
        d.jacketFill = Math.min(1, (d.jacketFill ?? 0) + (q * dt) / 30);
        const G = q * 4.18 + 0.4;
        const target = (q * 4.18 * T_TAP + 0.4 * T_AMB) / G;
        d.jacketT = target + ((d.jacketT ?? T_TAP) - target) * Math.exp((-G * dt) / C_JACKET);
      } else {
        d.jacketT = d.on ? T_TAP : T_AMB;
        d.jacketFill = d.on ? 1 : 0;
      }
      const a = Math.min(1, dt / 5);
      const dist = d.distilled ?? 0;
      d.distRate = (d.distRate ?? 0) * (1 - a) + (Math.max(0, dist - (d.prevDist ?? dist)) / dt) * a;
      d.prevDist = dist;
    }
  }

  // ── Pouring, leaking ──
  for (const [v, def] of containers) {
    if (v.gone) continue;
    pour(w, v, def, dt);
    if (def.filter) stepFilter(w, v, def, dt);
  }

  // ── Particles ──
  stepParticles(w, dt, containers, devices);

  // ── Exposure dummies ──
  stepBodies(w, dt, burners);

  // ── Room air (at most 20 updates per simulated second) ──
  w.gridAcc = (w.gridAcc ?? 0) + dt;
  if (w.gridAcc >= 0.05 || ignitions.length > 0 && w.gridAcc >= 1 / 40) {
    stepGrid(g, Math.min(0.1, w.gridAcc), ignitions, hoods);
    w.gridAcc = 0;
  }

  w.time += dt;
}

function bubblingGas(bubbles: number, dt: number) {
  return bubbles / dt > 1e-5;
}

function flameColorOf(rates: Record<string, number>): string {
  if (rates.water_K || rates.acid_K) return '#c58cff';
  if (rates.water_Na || rates.acid_Na) return '#ffb22e';
  if (rates.water_Li || rates.acid_Li) return '#ff3b3b';
  return '#ffa43a';
}

function ventTo(w: World, c: Contents, n: number, cell: number) {
  const tot = gasMoles(c);
  if (tot <= 0 || n <= 0) return;
  const f = Math.min(1, n / tot);
  const out: Record<string, number> = {};
  for (const k in c.gas) {
    out[k] = c.gas[k] * f;
    c.gas[k] -= out[k];
  }
  addGasMix(w.grid, cell, out);
}

function openExchange(w: World, v: WObj, def: ContainerDef, Vhead: number, P: number, dt: number, mouth: Pt, convective: boolean, tauMul = 1) {
  const c = v.contents!;
  const g = w.grid;
  const idx = cellIndex(g, mouth[0], mouth[1] - 10);
  const ntot = gasMoles(c);
  const nEq = Vhead / (RL * v.T);
  if (P > 1) {
    ventTo(w, c, ((P - 1) * Vhead) / (RL * v.T), idx);
  } else if (P < 1) {
    const deficit = nEq - ntot;
    c.gas.N2 = (c.gas.N2 ?? 0) + 0.79 * deficit;
    c.gas.O2 = (c.gas.O2 ?? 0) + 0.21 * deficit;
  }
  const tau = (def.neckTau * tauMul) / (convective ? 5 : 1) / (v.cracked ? 0.5 : 1);
  const f = Math.min(1, dt / tau);
  const n = gasMoles(c);
  let nonAir = 0;
  let xN2 = 0;
  for (const k in g.sp) {
    const xw = cellFraction(g, idx, k);
    nonAir += xw;
    if (k === 'N2') {
      // surplus nitrogen outside: handled with the air below
      xN2 = xw;
      continue;
    }
    const xh = (c.gas[k] ?? 0) / n;
    const dn = (xw - xh) * n * f;
    if (dn > 0) c.gas[k] = (c.gas[k] ?? 0) + takeGas(g, idx, k, dn);
  }
  for (const k in c.gas) {
    if (k === 'N2' || k === 'O2') continue;
    const xw = cellFraction(g, idx, k);
    const xh = c.gas[k] / n;
    const dn = (xh - xw) * n * f;
    if (dn > 0) {
      c.gas[k] -= dn;
      addGas(g, idx, k, dn);
    }
  }
  const airShare = Math.max(0, 1 - nonAir);
  for (const [k, x] of [['N2', 0.79], ['O2', 0.21]] as const) {
    const target = (x * airShare + (k === 'N2' ? xN2 : 0)) * n;
    c.gas[k] = (c.gas[k] ?? 0) + (target - (c.gas[k] ?? 0)) * f;
  }
}

/** The condenser/column attached to a vessel's neck, if any. */
function trainOf(w: World, v: WObj): WObj | undefined {
  return w.objects.find((o) => o.attach === v.id && (EQUIP.get(o.type)!.kind === 'condenser' || EQUIP.get(o.type)!.kind === 'column'));
}

/** The last device of a train (the condenser on top of a column, or the device itself). */
function trainEnd(w: World, dev: WObj): WObj {
  const next = w.objects.find((o) => o.attach === dev.id && EQUIP.get(o.type)!.kind === 'condenser');
  return next ? trainEnd(w, next) : dev;
}

function trainExhaustOf(w: World, dev: WObj): Endpoint | null {
  const last = trainEnd(w, dev);
  return EQUIP.get(last.type)!.kind === 'condenser' ? trainExhaust(w, last) : null;
}

function noteTrainFlow(w: World, dev: WObj, rate: number) {
  const last = trainEnd(w, dev);
  for (const t of w.objects) if (t.tube?.some((e) => e.link?.id === last.id)) t.trainFlow = (t.trainFlow ?? 0) + rate * (t.tube[0].link?.id === last.id ? 1 : -1);
}

function linkedPort(w: World, id: number, port: string): boolean {
  return w.objects.some((t) => t.tube?.some((e) => e.link?.id === id && e.link.port === port));
}

const CONDENSABLE = (id: string) => {
  const s = SUB.get(id);
  return !!s && s.state !== 'g' && s.dHfGas !== undefined && !!s.bp;
};

/** Bubble point (K) of a liquid of the given composition (mol map) at 1 atm. */
function bubblePoint(comp: Record<string, number>): number {
  const c = emptyContents();
  for (const k in comp) {
    if (!CONDENSABLE(k)) continue;
    if (k === 'water') c.W += comp[k];
    else if (SUB.get(k)!.miscible) c.mol[k] = comp[k];
    else c.org[k] = comp[k];
  }
  let lo = 60;
  let hi = 700;
  const aq = solveAqueous(c, 350);
  for (let i = 0; i < 36; i++) {
    const mid = 0.5 * (lo + hi);
    const p = volatiles(c, mid, aq).reduce((a, v) => a + (v.ph === 's' ? 0 : v.P), 0);
    if (p > 1) hi = mid;
    else lo = mid;
  }
  return 0.5 * (lo + hi);
}

function vapourAt(comp: Record<string, number>, T: number): Record<string, number> {
  const c = emptyContents();
  for (const k in comp) {
    if (k === 'water') c.W += comp[k];
    else if (SUB.get(k)!.miscible) c.mol[k] = comp[k];
    else c.org[k] = comp[k];
  }
  const aq = solveAqueous(c, T);
  const out: Record<string, number> = {};
  let tot = 0;
  for (const v of volatiles(c, T, aq)) {
    if (v.ph === 's') continue;
    out[v.id] = v.P;
    tot += v.P;
  }
  for (const k in out) out[k] /= tot || 1;
  return out;
}

/** Sends gas from a vessel through its column/condenser chain. */
function runTrain(w: World, dev: WObj, gas: Record<string, number>, flask: WObj, dt: number, exhaust: Endpoint | null = null) {
  const dd = EQUIP.get(dev.type) as DeviceDef;
  const [, outlet] = deviceEnds(dev, dd);
  const cond: Record<string, number> = {};
  let condTot = 0;
  for (const k in gas) if (CONDENSABLE(k) && gas[k] > 0) {
    cond[k] = gas[k];
    condTot += gas[k];
  }
  if (condTot > 1e-9) {
    const Tv = bubblePoint(cond);
    const flow = condTot / dt;
    const a = Math.min(1, flow / 2e-4);
    dev.vaporT = (dev.vaporT ?? T_AMB) * (1 - a) + Tv * a;
  }
  if (dd.kind === 'column' && condTot > 1e-12) {
    // Theoretical plates: the vapour reaching the top is re-equilibrated once per plate; half is returned as reflux.
    let y: Record<string, number> = { ...cond };
    for (let p = 0; p < (dd.plates ?? 3); p++) {
      const Tb = bubblePoint(y);
      y = vapourAt(y, Tb);
    }
    const up: Record<string, number> = {};
    const upTot = condTot * 0.5;
    for (const k in cond) {
      const u = Math.min(cond[k], upTot * (y[k] ?? 0));
      up[k] = u;
      const back = cond[k] - u;
      if (back > 0) condenseInto(flask.contents!, k, back, flask.T);
    }
    for (const k in gas) if (!(k in cond)) up[k] = gas[k];
    const next = w.objects.find((o) => o.attach === dev.id && EQUIP.get(o.type)!.kind === 'condenser');
    if (next) runTrain(w, next, up, flask, dt, exhaust);
    else ventGasMap(w, up, outlet);
    return;
  }
  if (dd.kind === 'condenser') {
    condense(w, dev, gas, cond, condTot, outlet, dt, exhaust);
    return;
  }
  ventGasMap(w, gas, outlet);
}

/** Overall heat-transfer coefficient of a 300 mm Liebig condenser, W/K: water-filled jacket vs air outside. */
const UA_WATER = 6;
const UA_AIR = 0.6;
/** Heat capacity of the jacket water and glass, J/K. */
const C_JACKET = 250;

function coolingState(dev: WObj): { Tc: number; UA: number; why: string } {
  if (!dev.plumbed) {
    // no hoses: the built-in supply (the old on/off switch)
    return dev.on ? { Tc: T_TAP, UA: UA_WATER, why: '' } : { Tc: T_AMB, UA: UA_AIR, why: 'the cooling water is off' };
  }
  const fill = dev.jacketFill ?? 0;
  const UA = UA_AIR + (UA_WATER - UA_AIR) * fill * (dev.coolRev ? 0.5 : 1);
  const why = fill < 0.2
    ? 'no water has reached the jacket (check the tap and the hose to the lower nipple)'
    : dev.coolBlocked
      ? 'the outlet hose is clamped, so the water in the jacket stands still and heats up'
      : (dev.coolFlow ?? 0) <= 0
        ? 'the tap is off, so the water in the jacket stands still and heats up'
        : dev.coolRev
          ? 'the water enters at the upper nipple, so the jacket only half fills (water in at the bottom, out at the top)'
          : 'the heating is too strong for this condenser (turn the heat down or open the tap further)';
  return { Tc: dev.jacketT ?? T_TAP, UA, why };
}

/** Condenses what the jacket can take; the rest passes on to the outlet. */
function condense(w: World, dev: WObj, gas: Record<string, number>, cond: Record<string, number>, condTot: number, outlet: Pt, dt: number, exhaust: Endpoint | null) {
  const drip = (dev.drip ??= emptyContents());
  const { Tc, UA, why } = coolingState(dev);
  const Tv = condTot > 1e-12 ? Math.max(dev.vaporT ?? T_AMB, bubblePoint(cond)) : T_AMB;
  const capacity = Math.max(0, UA * (Tv - Tc)) * dt; // J this step
  const want: Record<string, number> = {};
  let needed = 0;
  for (const k in cond) {
    // what is left as vapour at the coolant temperature (relative to 1 atm) cannot condense
    const f = Math.max(0, Math.min(0.985, 1 - (k === 'water' ? psat('water', Tc + 3) : psat(k, Tc + 3))));
    want[k] = cond[k] * f;
    needed += want[k] * (dHfGas(k) - SUB.get(k)!.dHf) * 1000;
  }
  const s = needed > 0 ? Math.min(1, capacity / needed) : 1;
  const pass: Record<string, number> = {};
  let done = 0;
  const Tdrip = Math.min(Tv, Tc + 6);
  for (const k in gas) {
    if (!(k in cond)) {
      pass[k] = gas[k];
      continue;
    }
    const n = want[k] * s;
    condenseInto(drip, k, n, Tdrip);
    pass[k] = gas[k] - n;
    done += n;
  }
  const heat = needed * s;
  if (dev.plumbed) dev.jacketT = (dev.jacketT ?? T_TAP) + heat / C_JACKET;
  if (condTot > 1e-12) {
    const eff = done / condTot;
    const a = Math.min(1, dt / 3);
    dev.condEff = (dev.condEff ?? 1) * (1 - a) + eff * a;
    if (condTot / dt > 2e-4 && eff < 0.6 && w.time - (dev.escT ?? -99) > 20) {
      dev.escT = w.time;
      event(w, 'escape', outlet[0], outlet[1], 'Vapour escaping the condenser',
        `Only ${(eff * 100).toFixed(0)} % of the vapour is condensing: ${why || 'the condenser cannot take this much heat'}. A Liebig condenser removes roughly ${UA_WATER} W per kelvin between vapour and water. Uncondensed vapour leaves the outlet (flammable solvents are a fire risk near flames).`,
        false, dev.id);
    }
  }
  if (exhaust) {
    exhaust.give(pass);
    let n = 0;
    for (const k in pass) n += pass[k];
    noteTrainFlow(w, dev, n / dt);
  } else ventGasMap(w, pass, outlet);
  const vol = liquidVolumeML(drip) + solidVolumeML(drip);
  if (vol > 0.12) {
    dev.distilled = (dev.distilled ?? 0) + vol;
    addDrop(w, drip, Tdrip, outlet[0], outlet[1] + 3, 0, 40, dev.id);
    dev.drip = emptyContents();
  }
}

function ventGasMap(w: World, gas: Record<string, number>, at: Pt) {
  const idx = cellIndex(w.grid, at[0], at[1]);
  addGasMix(w.grid, idx, gas);
}

function deflagrate(w: World, v: WObj, def: ContainerDef, igT: number, cause: string, Vhead: number, ch?: ChamberEnv) {
  const c = v.contents!;
  const ntot = gasMoles(c);
  if (ntot <= 0) return;
  let L = 0;
  let minAit = Infinity;
  const fuels: string[] = [];
  for (const k in c.gas) {
    if (!isFlammable(k)) continue;
    const f = SUB.get(k)!.flammable!;
    const x = c.gas[k] / ntot;
    if (x <= 0) continue;
    L += x / f.lfl;
    minAit = Math.min(minAit, f.ait);
    fuels.push(k);
  }
  const xO2 = (c.gas.O2 ?? 0) / ntot;
  if (L < 1 || xO2 < 0.05 || igT < minAit) return;
  // burn what the oxygen allows
  let need = 0;
  for (const k of fuels) need += (combustion(k)?.o2 ?? 0) * c.gas[k];
  const s = Math.min(1, (c.gas.O2 ?? 0) / need);
  let Q = 0;
  const before = ntot;
  const T0 = v.T;
  for (const k of fuels) {
    const comb = combustion(k);
    if (!comb) continue;
    const xi = c.gas[k] * s;
    c.gas[k] -= xi;
    c.gas.O2 -= comb.o2 * xi;
    let dH = -dHfGas(k);
    for (const [p, nu] of comb.products) {
      c.gas[p] = (c.gas[p] ?? 0) + nu * xi;
      dH += nu * dHfGas(p);
    }
    Q += -dH * 1000 * xi;
  }
  const after = gasMoles(c);
  const Tad = Math.min(2900, T0 + Q / (after * 33));
  const P0 = headPressure(c, T0, Vhead) * (before / after);
  const Ppeak = P0 * (after / before) * (Tad / T0);
  const Cp = heatCapacity(c) + def.mass * MATERIALS[def.material].cp;
  v.T += (0.25 * Q) / Cp;
  const [a, b] = rimWorld(v, def);
  const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const fuelNames = fuels.map((k) => SUB.get(k)!.name.toLowerCase()).join(' and ');
  const why =
    cause === 'auto' ? `the gas reached ${fmtT(v.T)}, above the autoignition temperature (${fmtT(minAit)})`
      : cause === 'hot' ? 'the reacting metal was hot enough to light the hydrogen it was making'
        : cause === 'burning' ? 'something burning inside lit it'
          : 'a flame reached the mixture';
  const vented = v.seal === 'open' || !!v.cracked || !!trainOf(w, v);
  // flame effect in the room (not outside a sealed chamber)
  const idx = cellIndex(w.grid, m[0], m[1] - 10);
  if (!ch) setFire(w.grid, idx, 1);
  const PdPeak = ch ? Ppeak - ch.P + 1 : Ppeak;
  if (!vented && PdPeak > def.burst) {
    burst(w, v, def, PdPeak, 'deflagration', `A ${fuelNames}/air mixture in the sealed ${objName(v)} ignited because ${why}. Burning raised the pressure to ~${PdPeak.toFixed(1)} atm (rated ${def.burst} atm).`, ch);
    return;
  }
  if (!vented && v.seal === 'stopper' && PdPeak > 1.6) {
    popStopper(w, v, def, PdPeak);
  }
  if (Q > 2) {
    const small = Q < 300;
    event(w, small ? 'pop' : 'whoomp', m[0], m[1], small ? 'Pop!' : 'Flash fire',
      `The ${fuelNames} in the ${objName(v)} mixed with air (${(L * 100).toFixed(0)} % of the lower flammable limit) and ignited because ${why}. ${(Q / 1000).toFixed(2)} kJ released.${small && fuels.includes('H2') ? ' This is the classic squeaky pop test for hydrogen.' : ''}`,
      !small, v.id);
    // expel hot gas
    if (vented) {
      if (ch) chamberVent(ch, c, after * (1 - T0 / Tad));
      else ventTo(w, c, after * (1 - T0 / Tad), idx);
    }
  }
}

function popStopper(w: World, v: WObj, def: ContainerDef, P: number) {
  v.seal = 'open';
  const [a, b] = rimWorld(v, def);
  const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const up = upVector(v);
  const spd = 1200 + 900 * Math.min(3, P - 1.6);
  w.particles.push({ id: w.nextId++, kind: 'stopper', x: m[0], y: m[1], vx: up[0] * spd + (rand(w) - 0.5) * 200, vy: up[1] * spd, rot: 0, vrot: (rand(w) - 0.5) * 30, size: 10, life: 12, T: v.T, age: 0 });
  event(w, 'stopper', m[0], m[1], 'Stopper popped', `Headspace pressure reached ${P.toFixed(2)} atm and pushed the stopper out (friction holds it to about 1.6 atm). ${describeHead(v)}`, true, v.id);
}

function describeHead(v: WObj): string {
  const c = v.contents!;
  const tot = gasMoles(c);
  const parts = Object.entries(c.gas).filter(([, n]) => n / tot > 0.05).sort((a, b) => b[1] - a[1]).slice(0, 3);
  return `The gas was ${parts.map(([k, n]) => `${((100 * n) / tot).toFixed(0)} % ${SUB.get(k)?.name.toLowerCase() ?? k}`).join(', ')}.`;
}

function burst(w: World, v: WObj, def: ContainerDef, P: number, cause: string, explanation?: string, ch?: ChamberEnv) {
  const c = v.contents!;
  const Vhead = headspaceL(v, def);
  const E = Math.abs(P - 1) * 101325 * (Vhead / 1000) / 0.4;
  const [a, b] = rimWorld(v, def);
  const poly = vesselPoly(v, def);
  const bb = bounds(poly);
  const cx = (bb.minX + bb.maxX) / 2;
  const cy = (bb.minY + bb.maxY) / 2;
  const implode = cause === 'vacuum';
  const speed = Math.min(9000, Math.max(400, Math.sqrt((2 * E) / (def.mass / 1000)) * 1000 * 0.6)) * (implode ? 0.25 : 1);
  const shardColor = def.material === 'steel' ? '#9aa1a8' : def.material === 'porcelain' ? '#f2f0ea' : '#cfe7f5';
  const nShards = def.material === 'steel' ? 6 : 16;
  for (let i = 0; i < nShards; i++) {
    const ang = rand(w) * Math.PI * 2;
    const s = speed * (0.4 + rand(w) * 0.8);
    w.particles.push({
      id: w.nextId++, kind: 'shard', x: cx + (rand(w) - 0.5) * (bb.maxX - bb.minX), y: cy + (rand(w) - 0.5) * (bb.maxY - bb.minY),
      vx: Math.cos(ang) * s, vy: Math.sin(ang) * s - (implode ? 0 : 300), rot: rand(w) * 6, vrot: (rand(w) - 0.5) * 40,
      size: 4 + rand(w) * 9, life: 25, T: v.T, age: 0, color: shardColor,
    });
  }
  // contents fly out
  const vol = liquidVolumeML(c) + solidVolumeML(c);
  const n = Math.min(30, Math.max(4, Math.round(vol / 1.5)));
  for (let i = 0; i < n; i++) {
    const part = takeFraction(c, 1 / (n - i));
    const ang = rand(w) * Math.PI * 2;
    const s = speed * (0.2 + rand(w) * 0.5);
    addDrop(w, part, v.T, cx, cy, Math.cos(ang) * s, Math.sin(ang) * s - 200, undefined, true);
  }
  // gas to the chamber or room
  if (ch) {
    for (const k in c.gas) ch.gas[k] = (ch.gas[k] ?? 0) + c.gas[k];
  } else {
    const g = w.grid;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) addGasMix(g, cellIndex(g, cx + dx * g.cell, cy + dy * g.cell), c.gas, 1 / 9);
  }
  c.gas = {};
  const text =
    explanation ??
    (implode
      ? `The sealed ${objName(v)} imploded at ${P.toFixed(2)} atm inside: flat-bottomed flasks cannot take much vacuum. Vapour condensing as it cooled pulled the pressure down.`
      : `The sealed ${objName(v)} burst at ${P.toFixed(1)} atm (rated ${def.burst} atm) and ${fmtT(v.T)}. ${describeHead(v)} With no way out, the gas kept building pressure until the ${MATERIALS[def.material].name} failed. Stored energy ≈ ${E.toFixed(0)} J.`);
  const det = cause === 'detonation';
  event(w, det ? 'detonation' : implode ? 'implosion' : 'explosion', cx, cy, det ? 'Detonation' : implode ? 'Implosion' : 'Explosion', text, true, v.id);
  void a;
  void b;
  const i = w.objects.indexOf(v);
  if (i >= 0) w.objects.splice(i, 1);
  v.gone = true;
  for (const o of w.objects) if (o.attach === v.id) {
    o.attach = undefined;
    o.offset = undefined;
  }
}

// ── Detonation ──
// A high explosive that runs away thermally can go over from fast decomposition to a detonation: a shock wave that
// crosses the whole charge in microseconds and releases its energy at once. Here that happens when enough of it sits
// in a vessel that has got hot enough. Below the minimum charge it only decomposes (the tnt_decomp rule).
interface Detonable {
  id: string;
  name: string;
  kJg: number;
  mm: number;
  minG: number;
  /** Temperature at which it goes off. */
  T: number;
  products: [string, number][];
  /** Contact explosive: goes off when dry and disturbed (moved, knocked), whatever the temperature. */
  touch?: boolean;
  /** How it is set off, and what the cloud is, for the event text. */
  how?: string;
  smoke?: string;
}
const DETONABLE: Detonable[] = [
  // 2 NI₃·NH₃ → N₂ + 3 I₂ + 2 NH₃
  {
    id: 'ni3', name: 'nitrogen triiodide', kJg: 0.3, mm: 411.75, minG: 0.001, T: 340, products: [['N2', 0.5], ['I2', 1.5], ['NH3', 1]], touch: true,
    how: 'had dried out, and the slightest disturbance set it off', smoke: 'The violet cloud is iodine vapour, which settles as brown-purple stains.',
  },
  // 2 C₇H₅N₃O₆ → 3 N₂ + 5 H₂O + 7 CO + 7 C; 4.184 kJ/g is the definition of the "TNT equivalent"
  { id: 'tnt', name: 'TNT', kJg: 4.184, mm: 227.13, minG: 0.3, T: 570, products: [['N2', 1.5], ['water', 2.5], ['CO', 3.5], ['C', 3.5]] },
  // C₆H₃N₃O₆ → 1.5 N₂ + 1.5 H₂O + 4.5 CO + 1.5 C
  { id: 'trinitrobenzene', name: 'trinitrobenzene', kJg: 4.5, mm: 213.11, minG: 0.3, T: 560, products: [['N2', 1.5], ['water', 1.5], ['CO', 4.5], ['C', 1.5]] },
];

function checkDetonation(w: World, v: WObj, def: ContainerDef): boolean {
  const c = v.contents!;
  for (const x of DETONABLE) {
    const s = c.solids[x.id];
    if (!s) continue;
    const grams = (s.n + s.nl) * x.mm;
    if (grams < x.minG) continue;
    // a contact explosive is only dangerous dry (wet, it just sits there); knocking, shaking or stirring sets it off
    const dry = liquidVolumeML(c) < 0.05;
    const touched = !!x.touch && dry && ((v.shake ?? 0) > 0.02 || (v.mixing ?? 0) > 0);
    const hot = v.T >= x.T && (!x.touch || dry);
    if (hot || touched) return detonate(w, v, def, x, grams, hot);
  }
  return false;
}

/** Peak side-on overpressure (kPa) at distance R (m) from W kg of TNT (Kinney–Graham style fit in scaled distance). */
export function blastOverpressure(Rm: number, kgTNT: number): number {
  const Z = Math.max(0.05, Rm / Math.cbrt(Math.max(1e-9, kgTNT)));
  return Math.max(0, 1772 / Z ** 3 - 114 / Z ** 2 + 108 / Z);
}

function centreOf(o: WObj): Pt {
  const d = EQUIP.get(o.type);
  if (d?.kind === 'container') {
    const bb = bounds(vesselPoly(o, d));
    return [(bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2];
  }
  return [o.x, o.y - ((d as DeviceDef | undefined)?.h ?? 0) / 2];
}

/** Sets the charge off. Returns true when the vessel was destroyed (a tiny charge only cracks off inside it). */
function detonate(w: World, v: WObj, def: ContainerDef, x: Detonable, grams: number, thermal = true): boolean {
  const c = v.contents!;
  const s = c.solids[x.id];
  const n = s.n + s.nl;
  delete c.solids[x.id];
  for (const [p, nu] of x.products) {
    if (p === 'C') addSolid(c, 'C', nu * n);
    else c.gas[p] = (c.gas[p] ?? 0) + nu * n;
  }
  const kJ = grams * x.kJg;
  const small = kJ < 0.5;
  if (small) v.T += (kJ * 1000) / (heatCapacity(c) + def.mass * MATERIALS[def.material].cp);
  else v.T = 3000;
  const kg = (grams * x.kJg) / 4184;
  const [cx, cy] = centreOf(v);
  // fireball
  const g = w.grid;
  const r = Math.min(3, 1 + Math.round(Math.cbrt(grams)));
  if (!small) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) setFire(g, cellIndex(g, cx + dx * g.cell, cy + dy * g.cell), 1);
  // the blast wave (this vessel is about to be destroyed: mark it so a sympathetic detonation does not hit it again)
  if (!small) v.gone = true;
  const hit: string[] = [];
  for (const o of [...w.objects]) {
    if (o === v || o.gone || !w.objects.includes(o)) continue;
    const d = EQUIP.get(o.type);
    if (!d) continue;
    const [ox, oy] = centreOf(o);
    const Rm = Math.hypot(ox - cx, oy - cy) / 1000;
    const kPa = blastOverpressure(Rm, kg);
    if (d.kind === 'container' && o.contents) {
      const P = 1 + kPa / 101.325;
      // another charge caught in the blast goes off too (sympathetic detonation)
      const other = kPa > 30 ? DETONABLE.find((y) => { const e = o.contents!.solids[y.id]; return e && (e.n + e.nl) * y.mm >= y.minG; }) : undefined;
      let shattered = false;
      if (other) {
        const e = o.contents!.solids[other.id];
        shattered = detonate(w, o, d, other, (e.n + e.nl) * other.mm, true);
        hit.push(`set off the ${other.name} in the ${objName(o)}`);
      }
      if (!shattered && !o.gone && kPa > 30 && !small && (d.material !== 'steel' || P > d.burst)) {
        burst(w, o, d, 1 + kPa / 101.325, 'blast', `The blast wave from the detonation reached the ${objName(o)} ${(Rm * 100).toFixed(0)} cm away at about ${kPa.toFixed(0)} kPa above atmospheric, and shattered it.`);
        hit.push(`shattered the ${objName(o)}`);
      } else if (!shattered && !o.gone && kPa > (small ? 30 : 8) && d.material !== 'steel' && !o.cracked) {
        o.cracked = true;
        hit.push(`cracked the ${objName(o)}`);
      }
    } else if (d.kind === 'dummy' && kPa > 5) {
      blastHit(o, kPa, `A blast wave of about ${kPa.toFixed(0)} kPa from ${grams.toFixed(1)} g of detonating ${x.name} ${(Rm * 100).toFixed(0)} cm away`);
      hit.push(`hit the dummy at ${kPa.toFixed(0)} kPa`);
    }
  }
  const at = (m: number) => blastOverpressure(m, kg).toFixed(0);
  const how = x.how && !thermal ? x.how : `reached ${fmtT(x.T)} while decomposing, and the runaway turned into a detonation`;
  const smoke = x.smoke ?? `The black smoke is soot: ${x.name} has too little oxygen to burn all its own carbon.`;
  if (small) {
    if (v.gone) return true;
    event(w, 'detonation', cx, cy, 'Crack!',
      `${(grams * 1000).toFixed(0)} mg of ${x.name} in the ${objName(v)} ${how}: a sharp crack as it turned to gas in microseconds. Only about ${(kJ * 1000).toFixed(0)} J, not enough to break the vessel.${hit.length ? ` It ${hit.join(', ')}.` : ''} ${smoke}`, true, v.id);
    return false;
  }
  burst(w, v, def, 1e4, 'detonation',
    `${grams.toFixed(2)} g of ${x.name} in the ${objName(v)} ${how}: a shock wave ran through the material faster than sound and turned it into gas in microseconds. That released about ${kJ.toFixed(1)} kJ at once (${(kg * 1000).toFixed(2)} g TNT equivalent) and blew the vessel apart. The blast wave peaks at about ${at(0.3)} kPa at 30 cm and ${at(1)} kPa at 1 m.${hit.length ? ` It ${hit.join(', ')}.` : ''} ${smoke}`);
  return true;
}

function pour(w: World, v: WObj, def: ContainerDef, dt: number) {
  const c = v.contents!;
  const vol = liquidVolumeML(c);
  const poly = vesselPoly(v, def);
  const [r1, r2] = rimWorld(v, def);
  const lip = r1[1] > r2[1] ? r1 : r2;
  const other = lip === r1 ? r2 : r1;
  // Is the neck blocked?
  const blocked = v.seal !== 'open' && !v.cracked;
  const attached = trainOf(w, v);
  if (vol > 0.01 && !blocked && !attached) {
    const Al = (Math.min(vol, def.brim * 1.5) / def.brim) * def.area;
    const below = polyArea(clipBelow(poly, lip[1]));
    if (Al > below + 0.5) {
      const overflow = ((Al - below) / def.area) * def.brim;
      const flow = Math.min(overflow, (overflow * 7 + 3) * dt);
      const k = Math.min(4, Math.max(1, Math.ceil(flow / 0.5)));
      const out: Pt = [lip[0] - other[0], lip[1] - other[1]];
      const len = Math.hypot(out[0], out[1]) || 1;
      const dir: Pt = [out[0] / len, out[1] / len];
      const spd = 60 + 60 * Math.sqrt(flow / dt);
      for (let i = 0; i < k; i++) {
        const portion = takeLiquid(c, flow / k, true);
        addDrop(w, portion, v.T, lip[0] + dir[0] * 2, lip[1] + dir[1] * 2 + i * 0.5, dir[0] * spd, dir[1] * spd + 20, v.id);
      }
    }
  }
  // Solids tip out when the opening points down
  const up = upVector(v);
  if (!blocked && !attached && up[1] > -0.25 && Object.keys(c.solids).length) {
    const frac = Math.min(0.5, (up[1] + 0.25) * 1.2 * dt * 3);
    const s = takeSolids(c, frac);
    if (!isEmpty(s)) addDrop(w, s, v.T, lip[0], lip[1] + 2, (lip[0] - other[0]) * 0.5, 30, v.id);
  }
  // Cracked vessels leak from the bottom
  if (v.cracked && vol > 0.05) {
    const low = lowestPoint(v, def);
    const leak = Math.min(vol, 0.6 * dt);
    addDrop(w, takeLiquid(c, leak, false), v.T, low[0], low[1] + 1, 0, 10, v.id);
  }
}

function stepParticles(w: World, dt: number, containers: [WObj, ContainerDef][], devices: [WObj, DeviceDef][]) {
  const g = w.grid;
  let floor = -Infinity;
  for (const o of w.objects) floor = Math.max(floor, o.y);
  floor = (Number.isFinite(floor) ? floor : 0) + 1500;
  const dummies = devices.filter(([, dd]) => dd.kind === 'dummy').map(([d]) => d);
  const keep: Particle[] = [];
  for (const p of w.particles) {
    const x0 = p.x;
    const y0 = p.y;
    p.vy += (p.kind === 'foam' ? 2500 : 9810) * dt;
    const drag = p.kind === 'foam' ? 3.5 : p.kind === 'drop' ? 0.4 : 0.15;
    p.vx *= Math.exp(-drag * dt);
    p.vy *= Math.exp(-drag * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vrot * dt;
    p.age += dt;
    p.life -= dt;
    let consumed = false;
    if ((p.kind === 'drop' || p.kind === 'grain' || p.kind === 'foam') && p.contents) {
      for (const [v, def] of containers) {
        if (v.gone) continue;
        if (p.src === v.id && p.age < 0.25) continue;
        const [a, b] = rimWorld(v, def);
        const enters = segIntersect([x0, y0], [p.x, p.y], a, b);
        if (enters || (pointInPoly([p.x, p.y], vesselPoly(v, def)) && p.src !== v.id)) {
          const up = upVector(v);
          if (enters && p.vx * up[0] + p.vy * up[1] > 0) continue; // coming out
          mergeMaterial(w, v, def, p.contents, p.T);
          consumed = true;
          break;
        }
      }
      if (!consumed && dummies.length && (p.kind === 'drop' || p.kind === 'grain')) consumed = dummyHit(w, dummies, p, x0, y0);
      if (!consumed) {
        for (const [d, dd] of devices) {
          if (dd.kind === 'block' && d.contents && !(p.src === d.id && p.age < 0.4)) {
            const btop = d.y - (d.bh ?? 20);
            if (Math.abs(p.x - d.x) < (d.bw ?? 30) / 2 + 2 && y0 <= btop && p.y >= btop) {
              wetBlock(w, d, p.contents, p.T);
              consumed = true;
              break;
            }
          }
          if (dd.kind === 'hotplate' || dd.kind === 'mantle') {
            const top = d.y - dd.h;
            if (Math.abs(p.x - d.x) < dd.w / 2 && y0 <= top && p.y >= top) {
              if ((d.plateT ?? 0) > 380) sizzle(w, p, cellIndex(g, p.x, top - 6));
              consumed = true;
              break;
            }
          }
          if (dd.kind === 'burner' && d.on && (d.level ?? 0) > 0) {
            const base = d.y - dd.h;
            const L = 40 + 90 * (d.level ?? 0);
            if (Math.abs(p.x - d.x) < 14 && p.y < base && p.y > base - L) {
              sizzle(w, p, cellIndex(g, p.x, p.y));
              consumed = true;
              break;
            }
          }
          if (dd.kind === 'bath' || dd.kind === 'sink') {
            const surf = d.y - dd.h + (dd.kind === 'sink' ? 6 : 20);
            if (Math.abs(p.x - d.x) < dd.w / 2 && y0 <= surf && p.y >= surf) {
              consumed = true;
              break;
            }
          }
        }
      }
    }
    if (consumed) continue;
    if (p.life <= 0 || p.y > floor) continue;
    keep.push(p);
  }
  w.particles = keep.length > 1500 ? keep.slice(keep.length - 1500) : keep;
}

/** A drop hitting something very hot: its volatile part flashes into the air there. */
function sizzle(w: World, p: Particle, cell: number) {
  const c = p.contents!;
  const g = w.grid;
  const aq = solveAqueous(c, 400);
  for (const v of volatiles(c, 400, aq)) {
    if (v.ph === 's') continue;
    addGas(g, cell, v.id, v.avail);
  }
  void AIR_PER_CELL;
}

// ───────── Derived information for display ─────────

export function vesselSummary(v: WObj) {
  const c = v.contents!;
  return {
    pH: phOf(c),
    volume: liquidVolumeML(c),
    mass: totalMassG(c),
    T: v.T,
  };
}

