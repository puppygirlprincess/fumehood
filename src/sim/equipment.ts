import { circleArc, polyArea, type Pt } from './geometry';

// Equipment definitions. Local coordinates in mm: origin at the bottom centre, y pointing down (so the top is negative).
// A container's interior polygon runs from the left rim, down around the bottom, up to the right rim; the closing edge
// is the opening.

export type Material = 'borosilicate' | 'soda-lime' | 'porcelain' | 'steel' | 'ptfe' | 'alumina' | 'graphite' | 'sapphire';

export interface MaterialProps {
  name: string;
  cp: number; // J/(g·K)
  shock: number; // K of sudden temperature difference it survives
  soften: number; // K
}
export const MATERIALS: Record<Material, MaterialProps> = {
  borosilicate: { name: 'borosilicate glass', cp: 0.83, shock: 130, soften: 1090 },
  'soda-lime': { name: 'soda-lime glass', cp: 0.84, shock: 60, soften: 990 },
  porcelain: { name: 'porcelain', cp: 0.85, shock: 220, soften: 1650 },
  steel: { name: 'stainless steel', cp: 0.5, shock: 10000, soften: 1650 },
  ptfe: { name: 'PTFE', cp: 1.0, shock: 10000, soften: 600 },
  alumina: { name: 'alumina ceramic', cp: 0.88, shock: 150, soften: 2300 },
  sapphire: { name: 'sapphire', cp: 0.76, shock: 300, soften: 2300 },
  graphite: { name: 'graphite', cp: 0.71, shock: 600, soften: 3900 },
};

export interface ContainerDef {
  kind: 'container';
  id: string;
  name: string;
  interior: Pt[];
  wall: number; // drawn wall thickness, mm
  capacity: number; // nominal mL
  brim: number; // mL when full to the rim
  area: number; // interior polygon area, mm²
  mass: number; // g
  material: Material;
  /** Time constant (s) for gas exchange through the opening with the room. */
  neckTau: number;
  /** Can take a stopper / clamp. */
  necked: boolean;
  /** Burst pressure, atm absolute. */
  burst: number;
  /** Fails inward below this pressure (flat-bottomed flasks under vacuum). */
  implode?: number;
  ambientG: number; // W/K convective loss to the room
  bottomWidth: number; // contact width with hot plates, mm
  contact: number; // 0..1 how flat the bottom is
  superheat: number; // K of superheat before bumping, if nothing nucleates boiling
  graduations?: number[]; // mL marks
  opaque?: boolean;
  /** Built-in electric heating (a vacuum oven): highest set temperature in K and element power in W. */
  heater?: { maxT: number; power: number; /** Lowest set temperature, K (shelf chilling) */ minT?: number; /** Chilling power, W */ cool?: number; /** Default set temperature, K */ def?: number; /** Cold trap that freezes water vapour out of the chamber before the pump */ trap?: boolean };
  /** A rated chamber: ships with a locked, gas-ported lid (like the pressure vessels) instead of an open neck. */
  gascap?: boolean;
  /** A packed absorption column: irrigated packing gives gas and liquid a huge contact area; `sump` is the weir level (mL) above which liquid runs out of the drain. */
  absorber?: { sump: number };
  /** A filter funnel: liquid drains from the stem, solids stay behind. */
  filter?: FilterSpec;
  /** A rotary evaporator: the rotating flask is warmed by its own bath, and the vapour condenses into a built-in receiver. */
  rota?: { /** Receiver capacity, mL */ receiver: number };
  description: string;
}

export interface FilterSpec {
  /** Gravity flow with a full funnel of water through medium paper, mL/s. */
  rate: number;
  /** Uses a paper disc (destroyed by concentrated acid) rather than a sintered-glass plate. */
  paper: boolean;
  /** Flow multiplier when suction is on (Büchner funnels). */
  suction?: number;
  /** Chromatography column / silica plug: what is loaded on top is sorted by polarity as eluent washes it through. */
  chrom?: boolean;
}

export interface DeviceDef {
  kind: 'burner' | 'hotplate' | 'bath' | 'condenser' | 'column' | 'probe' | 'cylinder' | 'hood' | 'mantle' | 'tubing' | 'pump' | 'syringe' | 'balloon' | 'tap' | 'sink' | 'dummy' | 'injector' | 'furnace' | 'induction' | 'arcmelter' | 'psu' | 'electrode' | 'geiger' | 'source' | 'shield' | 'lead' | 'solid' | 'block' | 'plate' | 'chamber' | 'peristaltic' | 'analyzer';
  id: string;
  name: string;
  w: number;
  h: number;
  description: string;
  bathT?: number;
  bathColor?: string;
  probe?: 'thermometer' | 'ph' | 'pressure';
  length?: number;
  plates?: number;
  /** Furnace: highest set temperature, K. Burner: flame temperature (K) and strength multiplier. */
  maxT?: number;
  flameT?: number;
  power?: number;
  /** Analytical instrument: reads the composition of the nearest container. */
  analyzer?: 'nmr' | 'ms';
}

export type EquipDef = ContainerDef | DeviceDef;

function container(d: Omit<ContainerDef, 'kind' | 'area' | 'brim'> & { brim?: number }): ContainerDef {
  const area = polyArea(d.interior);
  return { kind: 'container', ...d, area, brim: d.brim ?? d.capacity * 1.2 };
}

function beaker(w: number, h: number): Pt[] {
  return [[-w / 2, -h], [-w / 2, -4], [-w / 2 + 4, 0], [w / 2 - 4, 0], [w / 2, -4], [w / 2, -h]];
}

function erlenmeyer(base: number, h: number, neck: number, neckLen: number): Pt[] {
  const b = base / 2;
  const n = neck / 2;
  return [[-n, -h], [-n, -(h - neckLen)], [-b + 3, -10], [-b, -3], [-b + 4, 0], [b - 4, 0], [b, -3], [b - 3, -10], [n, -(h - neckLen)], [n, -h]];
}

function roundBottom(r: number, neck: number, top: number): Pt[] {
  const n = neck / 2;
  const cy = -r;
  // angle where the neck meets the sphere (measured from +x axis, y down)
  const a = Math.asin(n / r); // offset from vertical
  const left = -Math.PI / 2 - a;
  const right = -Math.PI / 2 + a;
  // go from the left neck junction around the bottom to the right junction
  const arc = circleArc(0, cy, r, left, right - 2 * Math.PI, 40).map(([x, y]) => [x, y] as Pt);
  const yj = cy - Math.cos(a) * r;
  return [[-n, -top], [-n, yj], ...arc.slice(1, -1), [n, yj], [n, -top]];
}

function testTube(w: number, h: number): Pt[] {
  const r = w / 2;
  const arc = circleArc(0, -r, r, Math.PI, 0, 14);
  return [[-r, -h], ...arc.map(([x, y]) => [x, y] as Pt), [r, -h]];
}

function crucible(top: number, bottom: number, h: number): Pt[] {
  return [[-top / 2, -h], [-bottom / 2, -3], [-bottom / 2 + 3, 0], [bottom / 2 - 3, 0], [bottom / 2, -3], [top / 2, -h]];
}

function dish(top: number, h: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const x = -top / 2 + top * t;
    pts.push([x, -h * Math.pow(2 * t - 1, 2)]);
  }
  return pts;
}

/** Funnel: open cone on top, narrowing into a stem that ends at the origin (the drip tip). */
function funnelShape(top: number, h: number, stemW: number, stemLen: number, coneDepth: number): Pt[] {
  const t = top / 2;
  const s = stemW / 2;
  return [[-t, -h], [-t, -(h - coneDepth * 0.12)], [-s, -stemLen], [-s, 0], [s, 0], [s, -stemLen], [t, -(h - coneDepth * 0.12)], [t, -h]];
}

/** Chromatography column: a long straight tube that tapers to a stem at the bottom (frit at the taper). */
function columnShape(w: number, h: number, stemW: number): Pt[] {
  const t = w / 2;
  const s = stemW / 2;
  return [[-t, -h], [-t, -62], [-s, -42], [-s, 0], [s, 0], [s, -42], [t, -62], [t, -h]];
}

function bottle(w: number, h: number, neck: number, total: number): Pt[] {
  const b = w / 2;
  const n = neck / 2;
  return [[-n, -total], [-n, -(h + 14)], [-b + 6, -h], [-b, -(h - 8)], [-b, -4], [-b + 4, 0], [b - 4, 0], [b, -4], [b, -(h - 8)], [b - 6, -h], [n, -(h + 14)], [n, -total]];
}

export const EQUIPMENT: EquipDef[] = [
  container({
    id: 'beaker100', name: 'Beaker 100 mL', interior: beaker(50, 72), wall: 1.6, capacity: 100, brim: 138, mass: 60,
    material: 'borosilicate', neckTau: 4, necked: false, burst: 99, ambientG: 0.22, bottomWidth: 50, contact: 1, superheat: 3,
    graduations: [20, 40, 60, 80, 100], description: 'Wide-mouthed glass for mixing and heating.',
  }),
  container({
    id: 'beaker250', name: 'Beaker 250 mL', interior: beaker(68, 95), wall: 1.8, capacity: 250, brim: 340, mass: 110,
    material: 'borosilicate', neckTau: 4, necked: false, burst: 99, ambientG: 0.35, bottomWidth: 68, contact: 1, superheat: 3,
    graduations: [50, 100, 150, 200, 250], description: 'Wide-mouthed glass for mixing and heating.',
  }),
  container({
    id: 'beaker600', name: 'Beaker 600 mL', interior: beaker(90, 125), wall: 2, capacity: 600, brim: 790, mass: 210,
    material: 'borosilicate', neckTau: 4, necked: false, burst: 99, ambientG: 0.55, bottomWidth: 90, contact: 1, superheat: 3,
    graduations: [100, 200, 300, 400, 500, 600], description: 'Large beaker, good as a water bath.',
  }),
  container({
    id: 'erlenmeyer250', name: 'Erlenmeyer flask 250 mL', interior: erlenmeyer(84, 140, 30, 36), wall: 1.8, capacity: 250, brim: 300,
    mass: 130, material: 'borosilicate', neckTau: 25, necked: true, burst: 2.2, implode: 0.15, ambientG: 0.35, bottomWidth: 80,
    contact: 1, superheat: 3, graduations: [50, 100, 150, 200, 250], description: 'Conical flask: swirl without spilling, stopper it. The flat bottom is weak under pressure or vacuum.',
  }),
  container({
    id: 'rbf250', name: 'Round-bottom flask 250 mL', interior: roundBottom(40, 24, 140), wall: 1.8, capacity: 250, brim: 310,
    mass: 120, material: 'borosilicate', neckTau: 40, necked: true, burst: 4.5, ambientG: 0.3, bottomWidth: 30, contact: 0.3,
    superheat: 4, description: 'Spherical flask for distillation and reflux; the strongest shape under pressure.',
  }),
  container({
    id: 'testtube', name: 'Test tube', interior: testTube(15, 150), wall: 1.1, capacity: 20, brim: 24, mass: 15,
    material: 'borosilicate', neckTau: 18, necked: true, burst: 6, ambientG: 0.06, bottomWidth: 15, contact: 0.1, superheat: 6,
    description: 'For small-scale tests. Narrow tubes are prone to bumping.',
  }),
  container({
    id: 'cylinder100', name: 'Graduated cylinder 100 mL', interior: beaker(27, 220), wall: 1.6, capacity: 100, brim: 118,
    mass: 120, material: 'borosilicate', neckTau: 30, necked: true, burst: 2.0, ambientG: 0.25, bottomWidth: 27, contact: 1,
    superheat: 3, graduations: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100], description: 'For measuring volumes.',
  }),
  container({
    id: 'crucible', name: 'Crucible', interior: crucible(44, 28, 40), wall: 3, capacity: 30, brim: 35, mass: 30,
    material: 'porcelain', neckTau: 3, necked: false, burst: 99, ambientG: 0.07, bottomWidth: 28, contact: 0.8, superheat: 3,
    description: 'Porcelain cup for strong heating, up to ~1300 °C.',
  }),
  container({
    id: 'crucible_al', name: 'Alumina crucible', interior: crucible(44, 28, 40), wall: 3, capacity: 30, brim: 35, mass: 28,
    material: 'alumina', neckTau: 3, necked: false, burst: 99, ambientG: 0.07, bottomWidth: 28, contact: 0.8, superheat: 3,
    description: 'Sintered alumina: survives about 2000 °C, so it holds molten gold, copper or steel in a furnace.',
  }),
  container({
    id: 'crucible_gr', name: 'Graphite crucible', interior: crucible(44, 28, 40), wall: 4, capacity: 30, brim: 35, mass: 22,
    material: 'graphite', neckTau: 3, necked: false, burst: 99, ambientG: 0.07, bottomWidth: 28, contact: 0.8, superheat: 3,
    description: 'The jeweller\'s melting crucible. Conducts, so an induction coil heats the crucible itself and an arc can strike to it. Survives far above any melt here.',
  }),
  container({
    id: 'evapdish', name: 'Evaporating dish', interior: dish(100, 28), wall: 2.5, capacity: 100, brim: 110, mass: 90,
    material: 'porcelain', neckTau: 2, necked: false, burst: 99, ambientG: 0.3, bottomWidth: 50, contact: 0.7, superheat: 3,
    description: 'Shallow and wide: evaporate solutions to grow crystals.',
  }),
  container({
    id: 'bottle', name: 'Reagent bottle 500 mL', interior: bottle(76, 120, 26, 156), wall: 2.5, capacity: 500, brim: 560, mass: 350,
    material: 'soda-lime', neckTau: 60, necked: true, burst: 2.5, ambientG: 0.5, bottomWidth: 76, contact: 1, superheat: 3,
    description: 'Stock bottle. Capped, the cap vents above ~1.3 atm.',
  }),
  container({
    id: 'jar', name: 'Powder jar 250 mL', interior: beaker(60, 86), wall: 2.5, capacity: 250, brim: 260, mass: 200,
    material: 'soda-lime', neckTau: 30, necked: true, burst: 2.5, ambientG: 0.4, bottomWidth: 60, contact: 1, superheat: 3,
    description: 'Wide-mouthed stock jar for solids.',
  }),
  container({
    id: 'washbottle', name: 'Gas wash bottle', interior: bottle(70, 110, 26, 150), wall: 2.5, capacity: 250, brim: 280, mass: 260,
    material: 'borosilicate', neckTau: 40, necked: true, burst: 6, ambientG: 0.4, bottomWidth: 70, contact: 1, superheat: 3,
    gascap: true,
    description: 'Drechsel bottle for scrubbing gases. Fill it with water (or another absorbing liquid), connect the gas to the long inlet tube, which reaches under the liquid, and take the cleaned gas from the short outlet at the top. The gas bubbles through, and soluble gases such as HCl, NH₃ or NO₂ dissolve out. The lid is locked: keep the outlet connected, or the bottle pressurises.',
  }),
  container({
    id: 'pressure', name: 'Steel pressure vessel', interior: bottle(70, 100, 20, 122), wall: 4, capacity: 250, brim: 300, mass: 1500,
    material: 'steel', neckTau: 60, necked: true, burst: 60, ambientG: 0.6, bottomWidth: 70, contact: 1, superheat: 3, opaque: true,
    description: 'Rated to 60 atm. Opaque: use the inspector or a gauge to see inside.',
  }),
  container({
    id: 'glasspressure', name: 'Glass pressure vessel', interior: bottle(64, 96, 20, 118), wall: 6, capacity: 200, brim: 240, mass: 650,
    material: 'borosilicate', neckTau: 60, necked: true, burst: 10, ambientG: 0.5, bottomWidth: 64, contact: 1, superheat: 3,
    graduations: [50, 100, 150, 200], description: 'Thick-walled borosilicate with a locked cap and gas ports (a Fisher–Porter tube): you can see inside. Rated to 10 atm; above that it shatters. Connect a gas cylinder or heat it sealed to build pressure.',
  }),
  container({
    id: 'viewcell', name: 'Sapphire view cell', interior: bottle(40, 70, 16, 92), wall: 9, capacity: 60, brim: 70, mass: 900,
    material: 'sapphire', neckTau: 80, necked: true, burst: 200, ambientG: 0.5, bottomWidth: 40, contact: 1, superheat: 3,
    description: 'A steel body with a sapphire window or tube, the kind used to watch reactions and phase changes at high pressure. Transparent, rated to 200 atm.',
  }),
  container({
    id: 'vacoven', name: 'Vacuum drying oven', interior: beaker(230, 140), wall: 6, capacity: 3000, brim: 3600, mass: 9000,
    material: 'steel', neckTau: 80, necked: true, burst: 3, ambientG: 1.4, bottomWidth: 230, contact: 1, superheat: 3,
    heater: { maxT: 473.15, power: 600 }, gascap: true,
    description: 'A heated, sealed chamber with a glass door, for drying damp solids gently: at low pressure water leaves at a low temperature, so nothing is cooked or oxidised. Pour the damp solid in, connect the port to a vacuum pump with tubing, switch the heater on and set the temperature. Rated to 3 atm; it is made for vacuum, not for pressure.',
  }),
  container({
    id: 'freezedryer', name: 'Freeze dryer', interior: beaker(210, 150), wall: 6, capacity: 2500, brim: 3000, mass: 3000,
    material: 'steel', neckTau: 80, necked: true, burst: 3, ambientG: 1.4, bottomWidth: 210, contact: 1, superheat: 3,
    heater: { maxT: 313.15, minT: 223.15, power: 300, cool: 600, def: 238.15, trap: true }, gascap: true,
    description: 'A lyophiliser: a chilled shelf freezes the sample solid, a vacuum pump pulls the chamber down, and the ice sublimes straight to vapour without melting. A cold trap at about −50 °C freezes the vapour out before it reaches the pump. Pour the liquid in, connect the port to a vacuum pump with tubing, switch the shelf on at −40 °C to freeze it, start the pump, then warm the shelf a little (−10 to +20 °C) to feed the sublimation. Gentle on delicate materials: nothing is heated above the ice point. Rated to 3 atm.',
  }),
  container({
    id: 'rotavap', name: 'Rotary evaporator', interior: roundBottom(62, 26, 150), wall: 2, capacity: 500, brim: 620, mass: 2500,
    material: 'borosilicate', neckTau: 60, necked: true, burst: 3, ambientG: 0.4, bottomWidth: 40, contact: 0.3, superheat: 8,
    heater: { maxT: 373.15, power: 350, def: 313.15 }, gascap: true, rota: { receiver: 500 },
    description: 'A flask that turns in a warm water bath under vacuum, so the solvent boils off gently at a low temperature without bumping and condenses on a built-in cold finger into a receiving flask. Pour the solution in, connect the port to a vacuum pump with tubing, switch the bath on (30-100 °C) and watch the receiver fill while the less volatile product stays in the flask. Water boils slowly unless the pressure is low; flammable solvent vapour is condensed, not vented.',
  }),
  container({
    id: 'chromcol', name: 'Chromatography column', interior: columnShape(36, 260, 7), wall: 2, capacity: 120, brim: 140, mass: 210,
    material: 'borosilicate', neckTau: 2, necked: false, burst: 99, ambientG: 0.25, bottomWidth: 7, contact: 0.05, superheat: 3,
    filter: { rate: 0.7, paper: false, chrom: true },
    description: 'A glass column packed with silica gel for flash chromatography or a silica plug. Add the silica gel first, then load the mixture and wash it through with an eluent (a solvent): non-polar compounds run ahead and leave first, polar compounds stick to the silica and come off later or only with a more polar eluent. Hold a flask or test tube under the stem and swap vessels to collect fractions.',
  }),
  container({
    id: 'tubereactor', name: 'Catalytic tube reactor', interior: beaker(56, 200), wall: 5, capacity: 40, brim: 50, mass: 500,
    material: 'alumina', neckTau: 80, necked: true, burst: 6, ambientG: 0.03, bottomWidth: 56, contact: 1, superheat: 3,
    heater: { maxT: 1300, power: 1800 }, gascap: true,
    description: 'A small heated flow tube with a catalyst bed in the bottom, like the platinum-gauze converter that burns ammonia to nitric oxide. Drop a catalytic solid in (Pt, Rh, Ni, Fe, Cu ...) as the bed, connect the gas feed to the inlet port (it enters at the bed) with tubing and take the product from the outlet port, switch the furnace on and set the temperature (up to 1300 K). Gas passing through is held at the tube temperature and reacts wherever the bed allows; its small volume keeps the contact time short, so the feed has to be pushed through steadily (a cylinder, or a feed vessel at higher pressure). Rated to 6 atm.',
  }),
  container({
    id: 'absorber', name: 'Packed absorption column', interior: beaker(70, 360), wall: 3, capacity: 1000, brim: 1200, mass: 1800,
    material: 'borosilicate', neckTau: 60, necked: true, burst: 3, ambientG: 0.8, bottomWidth: 70, contact: 1, superheat: 3,
    gascap: true, absorber: { sump: 250 }, graduations: [250, 500, 750, 1000],
    description: 'A tall glass tube filled with packing (rings or saddles). Gas goes in at the bottom (the inlet port), the scrubbing liquid is fed in at the top (the liquid port: hose a tap or a pump to it, or pour it on) and trickles down over the packing against the rising gas, so the two touch over a huge surface. Treated gas leaves from the outlet at the top; the liquid collects in the sump and runs off through the drain port once it passes the weir. Soluble or reactive gases (HCl, NH₃, SO₂, NO₂, CO₂ into alkali) are taken out far better than in a bubbler, but only while liquid is flowing. Rated to 3 atm.',
  }),
  container({
    id: 'tray', name: 'Catch tray', interior: beaker(300, 22), wall: 2, capacity: 1500, brim: 1600, mass: 400, material: 'steel',
    neckTau: 2, necked: false, burst: 99, ambientG: 0.8, bottomWidth: 300, contact: 1, superheat: 3,
    description: 'Collects spills instead of letting them fall away.',
  }),
  container({
    id: 'funnel', name: 'Filter funnel with paper', interior: funnelShape(76, 120, 7, 46, 70), wall: 1.4, capacity: 80, brim: 95, mass: 55,
    material: 'borosilicate', neckTau: 2, necked: false, burst: 99, ambientG: 0.25, bottomWidth: 7, contact: 0.05, superheat: 3,
    filter: { rate: 3, paper: true },
    description: 'Glass funnel with a folded paper filter. Pour a suspension in: the liquid (filtrate) drips from the stem, the solid stays on the paper as the residue. Put the stem in a flask neck to catch it. Fine powders clog the paper and the finest slip through coarse paper; concentrated acid destroys it.',
  }),
  container({
    id: 'buchner', name: 'Büchner funnel with paper', interior: funnelShape(96, 76, 14, 26, 30), wall: 3, capacity: 150, brim: 180, mass: 190,
    material: 'porcelain', neckTau: 2, necked: false, burst: 99, ambientG: 0.35, bottomWidth: 14, contact: 0.05, superheat: 3,
    filter: { rate: 10, paper: true, suction: 6 },
    description: 'Flat porcelain funnel with a paper disc, made for suction filtration: much faster than gravity, so it handles bulky crystals and thick slurries. Turn on suction in the inspector (a simplified water-aspirator).',
  }),
  container({
    id: 'frit', name: 'Sintered-glass funnel', interior: funnelShape(64, 100, 8, 40, 50), wall: 2, capacity: 60, brim: 72, mass: 95,
    material: 'borosilicate', neckTau: 2, necked: false, burst: 99, ambientG: 0.25, bottomWidth: 8, contact: 0.05, superheat: 3,
    filter: { rate: 1.6, paper: false, suction: 5 },
    description: 'A fused glass plate instead of paper: it does not tear, so it can take strong acids and oxidisers, and it holds back very fine solids. Slower than paper.',
  }),
  { kind: 'chamber', id: 'chamber', name: 'Environmental chamber', w: 520, h: 360, maxT: 573.15, description: 'A sealed, resizable test chamber with its own climate. Set the temperature (−50 to 300 °C), the pressure (from a rough vacuum to 10 atm) and the gas that fills it (air, nitrogen, argon, helium, oxygen, CO₂, hydrogen, chlorine, ammonia), then switch the controller on: it pumps down, tops up and purges until the chamber matches. Everything you set inside it (flasks, tubes, dishes, metal blocks) feels the chamber instead of the room: open vessels breathe its gas and boil against its pressure, sealed ones are loaded by the difference, metals will not burn in an inert atmosphere, and in a vacuum a vessel loses heat only by radiation. Resize it in the inspector. Toggle the door seal off to let it leak back to room air.' },
  { kind: 'furnace', id: 'furnace', name: 'Muffle furnace', w: 220, h: 170, maxT: 1873, description: 'An insulated box with electric heating elements, up to 1600 °C. Put a crucible in the chamber: it warms by radiation. Glass will not survive the top of the range. Shown cut-away so you can watch the chamber glow.' },
  { kind: 'induction', id: 'induction', name: 'Induction heater', w: 150, h: 110, description: 'A water-cooled coil with an alternating field. It heats conductive material from within (metal, graphite, steel), and barely touches the glass or liquid around it. Molten metal stirs itself. Stand a crucible with metal in the coil.' },
  { kind: 'burner', id: 'torch', name: 'Oxy-acetylene torch', w: 30, h: 150, flameT: 3300, power: 4, description: 'A jeweller\'s torch: a flame of about 3300 K with four times the heating power of a Bunsen burner. Ignites anything flammable. Aim it at the bottom of a crucible.' },
  { kind: 'arcmelter', id: 'arcmelter', name: 'Arc melter', w: 200, h: 160, description: 'A tungsten electrode strikes an arc to a metal charge sitting on a water-cooled copper hearth. Set the current (10–500 A). It needs a metal or graphite charge to strike. Bright: real ones are viewed through a filter.' },
  { kind: 'burner', id: 'burner', name: 'Bunsen burner', w: 36, h: 120, description: 'Gas flame, ~1500 °C at the tip of the inner cone. Ignites flammable vapours.' },
  { kind: 'hotplate', id: 'hotplate', name: 'Hot plate stirrer', w: 160, h: 50, description: 'Heats to the set temperature (max 400 °C) and stirs.' },
  { kind: 'plate', id: 'plate', name: 'Ceramic plate', w: 170, h: 12, description: 'A flat glazed ceramic plate. Set solids on it (they stay as blocks, not in a jar), pour liquids onto them, or set a beaker on it. Withstands high heat.' },
  { kind: 'mantle', id: 'mantle', name: 'Heating mantle', w: 110, h: 60, description: 'Cradles a round-bottom flask; heats to the set temperature.' },
  { kind: 'bath', id: 'icebath', name: 'Ice bath', w: 200, h: 110, bathT: 273.15, bathColor: '#cfe8f7', description: 'Ice and water at 0 °C.' },
  { kind: 'bath', id: 'saltbath', name: 'Ice–salt bath', w: 200, h: 110, bathT: 253.15, bathColor: '#dfeef5', description: 'Ice with salt, about −20 °C.' },
  { kind: 'bath', id: 'drybath', name: 'Dry ice / acetone bath', w: 200, h: 110, bathT: 195.15, bathColor: '#e8eef4', description: 'About −78 °C.' },
  { kind: 'bath', id: 'ln2bath', name: 'Liquid nitrogen dewar', w: 160, h: 140, bathT: 77.4, bathColor: '#f2f8fc', description: '−196 °C. Wear gloves.' },
  { kind: 'bath', id: 'waterbath', name: 'Hot water bath', w: 200, h: 110, bathT: 353.15, bathColor: '#bfdcf0', description: 'Water held at 80 °C (adjustable).' },
  { kind: 'condenser', id: 'condenser', name: 'Liebig condenser', w: 300, h: 22, length: 300, description: 'Water-cooled tube. Attach to a flask neck; condensate drips from the far end. Hose the lower jacket nipple to a tap and the upper one to a sink, or leave both free for the built-in supply.' },
  { kind: 'column', id: 'vigreux', name: 'Vigreux column', w: 180, h: 22, length: 180, plates: 3, description: 'Fractionating column (~3 theoretical plates) for separating close-boiling liquids.' },
  { kind: 'probe', id: 'thermometer', name: 'Thermometer', w: 8, h: 180, probe: 'thermometer', description: 'Drop it into a vessel to read its temperature.' },
  { kind: 'probe', id: 'phmeter', name: 'pH meter', w: 20, h: 170, probe: 'ph', description: 'Drop it into a solution to read the pH.' },
  { kind: 'probe', id: 'gauge', name: 'Pressure gauge', w: 40, h: 60, probe: 'pressure', description: 'Attach to a vessel to read the headspace pressure.' },
  { kind: 'cylinder', id: 'gascyl', name: 'Gas cylinder', w: 50, h: 170, description: 'Compressed gas with a regulator and valve. Point the nozzle into a vessel, or connect tubing to the outlet.' },
  { kind: 'tubing', id: 'tubing', name: 'Rubber tubing', w: 160, h: 10, description: 'Flexible line for gas, water or liquid. Drag each end onto a port (cylinder, bung tube, pump, syringe, balloon, condenser outlet or water jacket, tap, sink) or leave it loose: a loose end blows into or sucks from wherever it lies, under a liquid it bubbles. Primed with liquid it siphons; a pinch clamp shuts it.' },
  { kind: 'pump', id: 'vacpump', name: 'Vacuum pump', w: 130, h: 70, description: 'Rotary pump, down to ~0.01 atm. Connect with tubing to a sealed vessel or a condenser outlet.' },
  { kind: 'peristaltic', id: 'peristaltic', name: 'Peristaltic pump', w: 130, h: 70, description: 'Rollers squeeze the tubing and push liquid along it, so the liquid never touches the pump. Put the inlet tube end under the liquid in one vessel and the outlet tube end in another, switch the pump on and set the rate (up to 240 mL/min). Moves liquid only.' },
  { kind: 'syringe', id: 'gassyringe', name: 'Gas syringe 100 mL', w: 180, h: 30, description: 'Glass syringe with a free-moving plunger: collects gas at room pressure and shows its volume.' },
  { kind: 'balloon', id: 'balloon', name: 'Balloon', w: 40, h: 60, description: 'Rubber balloon. Fill it through tubing; disconnected, it keeps its gas and floats if that gas is lighter than air.' },
  { kind: 'tap', id: 'tap', name: 'Water tap', w: 70, h: 230, description: 'Cold tap water (≈15 °C) from a gooseneck faucet. Hose the spout to a condenser jacket, or let it run into a vessel.' },
  { kind: 'sink', id: 'sink', name: 'Bench sink', w: 160, h: 50, description: 'Drain for cooling water: hose a condenser outlet to its nipple. Anything poured into it goes down the drain.' },
  { kind: 'injector', id: 'injector', name: 'Syringe with needle 10 mL', w: 14, h: 150, description: 'Small syringe for liquids or gas. Put the needle tip under a liquid (or into a headspace, or the room) and pull the plunger to draw up to 10 mL; push it to squirt the content into a vessel. On the exposure dummy it can inject into a muscle or a vein: in a lab that is a needlestick accident.' },
  { kind: 'dummy', id: 'dummy', name: 'Exposure dummy', w: 380, h: 510, description: 'Lab-safety teaching manikin. It breathes the air at its face, takes splashes on its skin and eyes and feels nearby flames; its vital signs react and recover. Toggle the X-ray view, goggles and lab coat in the inspector. A coarse, qualitative model: not a prediction for a real person.' },
  { kind: 'psu', id: 'psu', name: 'DC power supply', w: 150, h: 70, description: 'Bench supply, 0–30 V with an adjustable current limit. It powers every vessel that holds one + and one − electrode within reach of it. Set the voltage and the current limit in the inspector, then switch the output on.' },
  { kind: 'lead', id: 'lead', name: 'Test lead (crocodile clips)', w: 160, h: 6, description: 'A flexible lead. Drag one end onto a supply terminal (red + or black −), then drag the other end where the current should go: into a liquid (a bare electrode), onto the two ends of a solid, onto the exposure dummy, or leave two tips apart in the air to see whether a spark jumps.' },
  { kind: 'block', id: 'block', name: 'Block of solid', w: 40, h: 30, description: 'A free-standing lump of a solid. It warms and cools in the room, melts at its melting point and boils away at its boiling point, takes heat from a hot plate, flame, furnace, induction coil or arc, and (if radioactive) warms itself. Drag it over a vessel to put it in.' },
  { kind: 'solid', id: 'fusewire', name: 'Fuse wire (copper, 0.1 mm)', w: 90, h: 3, description: 'A hair-thin copper wire. Clip a lead to each end. It melts when I²R heating gets it hot enough, which opens the circuit.' },
  { kind: 'solid', id: 'curod', name: 'Copper rod', w: 110, h: 10, description: 'A solid copper conductor: almost no resistance, so clipped across a supply it draws the full current limit.' },
  { kind: 'solid', id: 'carbonrod', name: 'Graphite rod', w: 110, h: 8, description: 'A resistive conductor that gets hot and stays solid to very high temperature.' },
  { kind: 'solid', id: 'saltblock', name: 'Rock-salt block', w: 80, h: 30, description: 'A solid crystal: an insulator while solid, but molten salt conducts well.' },
  { kind: 'solid', id: 'glassrod', name: 'Glass rod', w: 110, h: 8, description: 'An excellent insulator until the field is high enough to puncture it.' },
  { kind: 'solid', id: 'woodblock', name: 'Dry wood block', w: 100, h: 20, description: 'A poor insulator at high voltage: current can burn a track through it, after which it conducts, heats and catches fire.' },
  { kind: 'electrode', id: 'electrode', name: 'Electrode', w: 12, h: 170, description: 'A plate that hangs in a liquid: drop it into a vessel. Choose graphite, platinum, copper, zinc, iron, silver, lead or nickel in the inspector and set its terminal (+ anode, − cathode). With a supply on, current flows through the ions and the electrodes react (Faraday). Wire two different metals together without a supply and they make a cell.' },
  { kind: 'geiger', id: 'geiger', name: 'Geiger counter', w: 60, h: 120, description: 'Pancake Geiger–Müller counter: clicks, counts per minute and dose rate. Window at the bottom. Sees alpha, beta and gamma radiation, falls off with distance, and is blocked by shielding in the line between it and the source.' },
  { kind: 'source', id: 'source', name: 'Sealed radioactive source', w: 36, h: 14, description: 'A sealed check source (the kind schools and labs keep in a lead pot). Choose the nuclide in the inspector. It cannot leak or be opened: it only emits. Keep distance, time and shielding in mind.' },
  { kind: 'source', id: 'bagen', name: 'Ba-137m isotope generator', w: 60, h: 40, description: 'A tiny sealed Cs-137 cow. Press Elute to produce a short-lived Ba-137m sample (half-life 2.55 min) on a planchet: count it with the Geiger counter every 30 s and measure the half-life yourself.' },
  { kind: 'shield', id: 'paper', name: 'Paper sheet', w: 140, h: 2, description: 'Stops alpha particles. Everything else passes.' },
  { kind: 'shield', id: 'alplate', name: 'Aluminium plate (3 mm)', w: 140, h: 6, description: 'Stops beta particles; gamma mostly passes.' },
  { kind: 'shield', id: 'waxblock', name: 'Paraffin wax block', w: 100, h: 100, description: 'Hydrogen-rich wax slows and absorbs neutrons. Lead hardly bothers them; wax stops them.' },
  { kind: 'shield', id: 'leadbrick', name: 'Lead brick', w: 100, h: 50, description: 'Dense lead: cuts gamma radiation strongly. Rotate it to put it between source and counter.' },
  { kind: 'analyzer', id: 'nmr', analyzer: 'nmr', name: 'NMR spectrometer', w: 90, h: 150, description: 'Benchtop proton NMR: put a sample vessel next to it and read the ¹H signals in the inspector. It reports each hydrogen-containing species in the liquid, with its approximate chemical shift and its share of the integrated signal (proportional to moles times hydrogens). Read-only: it does not disturb the sample.' },
  { kind: 'analyzer', id: 'ms', analyzer: 'ms', name: 'Mass spectrometer', w: 90, h: 120, description: 'A small GC-MS style detector: put a sample vessel next to it and read the m/z peaks in the inspector. It reports the molecular ion of each volatile or dissolved molecule in the sample, with its relative abundance. Read-only; salts and bulk solids do not ionise.' },
  { kind: 'hood', id: 'hood', name: 'Fume hood (extraction)', w: 520, h: 380, description: 'Pulls gases and smoke out of the area it covers.' },
];

export const EQUIP = new Map<string, EquipDef>(EQUIPMENT.map((e) => [e.id, e]));

export function containerDef(id: string): ContainerDef | null {
  const d = EQUIP.get(id);
  return d && d.kind === 'container' ? d : null;
}

/** Rim (opening) points of a container in local coordinates. */
export function rim(def: ContainerDef): [Pt, Pt] {
  return [def.interior[0], def.interior[def.interior.length - 1]];
}

export function containerHeight(def: ContainerDef): number {
  let m = 0;
  for (const p of def.interior) m = Math.min(m, p[1]);
  return -m;
}

export function containerWidth(def: ContainerDef): number {
  let a = 0;
  let b = 0;
  for (const p of def.interior) {
    a = Math.min(a, p[0]);
    b = Math.max(b, p[0]);
  }
  return b - a;
}

/** Types that are sealed with a gas-ported lid from the start (the pressure vessels and the vacuum oven). */
export function hasGascap(type: string): boolean {
  const d = EQUIP.get(type);
  return type === 'pressure' || type === 'glasspressure' || type === 'viewcell' || (d?.kind === 'container' && !!d.gascap);
}

// ── Environmental chamber geometry ──
export const CHAMBER_DEPTH = 400; // mm, front to back (sets the volume)
export const CHAMBER_WALL = 14; // mm
export const CHAMBER_BASE = 34; // mm, plinth with the controls under the floor
export const CHAMBER_MIN_T = 223.15;
export const CHAMBER_SIZE = { minW: 200, maxW: 1400, minH: 160, maxH: 800 };

export interface ChamberSized {
  x: number;
  y: number;
  cw?: number;
  ch?: number;
}
/** Outer size and the inside box of a chamber (world mm, y down; `floor` is where things stand). */
export function chamberBox(o: ChamberSized, def: { w: number; h: number }) {
  const w = Math.max(CHAMBER_SIZE.minW, Math.min(CHAMBER_SIZE.maxW, o.cw ?? def.w));
  const h = Math.max(CHAMBER_SIZE.minH, Math.min(CHAMBER_SIZE.maxH, o.ch ?? def.h));
  const x0 = o.x - w / 2;
  return { w, h, x0, x1: x0 + w, top: o.y - h, ix0: x0 + CHAMBER_WALL, ix1: x0 + w - CHAMBER_WALL, itop: o.y - h + CHAMBER_WALL, floor: o.y - CHAMBER_BASE };
}
/** Interior gas volume, litres. */
export function chamberVolumeL(o: ChamberSized, def: { w: number; h: number }): number {
  const b = chamberBox(o, def);
  return ((b.ix1 - b.ix0) * (b.floor - b.itop) * (CHAMBER_DEPTH - 2 * CHAMBER_WALL)) / 1e6;
}
