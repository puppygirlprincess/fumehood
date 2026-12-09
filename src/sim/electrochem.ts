import { IONS } from '../chem/elementchem';
import { AQ, SUB, SYS } from '../chem/registry';
import { solveAqueous, type AqState } from './aqueous';
import { addSolid, type Contents } from './contents';
import { EQUIP, containerDef, type ContainerDef } from './equipment';
import { pointInPoly } from './geometry';
import { leadTip, RAW_MAX, RAW_R } from './circuit';
import { liquidLevelY, vesselPoly, type WObj, type World } from './world';

// Electrochemistry. Electrodes hang in a vessel; a bench supply drives current through the solution's ions (or two
// different metals wired together make a cell). The current follows from the conductivity of what is dissolved, the
// cell geometry and the voltage needed to make the reactions run (standard potentials, Nernst correction,
// overpotentials). The charge passed then turns into matter by Faraday's law: n = Q / (z F).
//
// Simplifications: the first + and first − electrode of a vessel form the circuit, plates are 12 mm wide and
// at most 70 mm of them count, concentrations stand in for activities, current efficiency is 100 %.

export const FARADAY = 96485;

export interface ElectrodeMat {
  name: string;
  color: string;
  /** Own metal: substance id, ion, electrons, standard potential (V), molar mass. */
  metal?: { sub: string; ion: string; z: number; E0: number; mm: number };
  /** Overpotential for hydrogen and oxygen evolution on this surface (V). */
  etaH: number;
  etaO: number;
}

export const ELECTRODES: Record<string, ElectrodeMat> = {
  graphite: { name: 'graphite', color: '#3a3d42', etaH: 0.45, etaO: 0.6 },
  platinum: { name: 'platinum', color: '#c9ced4', etaH: 0.05, etaO: 0.4 },
  copper: { name: 'copper', color: '#c77b4a', metal: { sub: 'Cu', ion: 'Cu2+', z: 2, E0: 0.34, mm: 63.55 }, etaH: 0.4, etaO: 0.5 },
  zinc: { name: 'zinc', color: '#a9b0b8', metal: { sub: 'Zn', ion: 'Zn2+', z: 2, E0: -0.76, mm: 65.38 }, etaH: 0.75, etaO: 0.6 },
  iron: { name: 'iron', color: '#7a7f86', metal: { sub: 'Fe', ion: 'Fe2+', z: 2, E0: -0.44, mm: 55.85 }, etaH: 0.35, etaO: 0.5 },
  silver: { name: 'silver', color: '#dfe3e8', metal: { sub: 'Ag', ion: 'Ag+', z: 1, E0: 0.8, mm: 107.87 }, etaH: 0.3, etaO: 0.5 },
  lead: { name: 'lead', color: '#6d737c', metal: { sub: 'Pb', ion: 'Pb2+', z: 2, E0: -0.13, mm: 207.2 }, etaH: 0.9, etaO: 0.6 },
  magnesium: { name: 'magnesium', color: '#c9ced2', metal: { sub: 'Mg', ion: 'Mg2+', z: 2, E0: -2.37, mm: 24.305 }, etaH: 0.5, etaO: 0.5 },
  aluminium: { name: 'aluminium', color: '#cfd3d8', metal: { sub: 'Al', ion: 'Al3+', z: 3, E0: -1.66, mm: 26.98 }, etaH: 0.6, etaO: 0.5 },
  tin: { name: 'tin', color: '#b8bcc1', metal: { sub: 'Sn', ion: 'Sn2+', z: 2, E0: -0.14, mm: 118.71 }, etaH: 0.8, etaO: 0.5 },
  inert: { name: 'solid surface', color: '#c9c3b5', etaH: 0.6, etaO: 0.6 },
  gold: { name: 'gold', color: '#e3b341', etaH: 0.15, etaO: 0.45 },
  metal: { name: 'metal', color: '#9aa0a6', etaH: 0.5, etaO: 0.5 },
  nickel: { name: 'nickel', color: '#a8afb6', metal: { sub: 'Ni', ion: 'Ni2+', z: 2, E0: -0.26, mm: 58.69 }, etaH: 0.3, etaO: 0.5 },
};
export const matOf = (o: WObj): ElectrodeMat => ELECTRODES[o.mat ?? 'graphite'] ?? ELECTRODES.graphite;

type MetalCouple = NonNullable<ElectrodeMat['metal']>;
/** Solids a lead can be clipped to inside a vessel, by substance id → electrode material. */
const SOLID_ELECTRODE: Record<string, string> = {
  Au: 'gold', steel_wool: 'iron', Cu: 'copper', Zn: 'zinc', Fe: 'iron', Ag: 'silver', Pb: 'lead', Ni: 'nickel', Mg: 'magnesium', Al: 'aluminium', Sn: 'tin', graphite: 'graphite', carbon_foam: 'graphite',
};
export interface ClipTarget {
  sub: string;
  mat: string;
  n: number;
  /** Wetted surface, cm². */
  area: number;
  /** Resistance of the solid itself in series, Ω: metals and graphite none, salts and oxides are insulators unless molten. */
  rSeries: number;
}
/** Conductive solids in a vessel that a lead can be clipped to. */
export function clipTargets(c: Contents): ClipTarget[] {
  const out: ClipTarget[] = [];
  for (const sub in c.solids) {
    const e = c.solids[sub];
    const s = SUB.get(sub);
    if (!s || e.n + e.nl < 1e-6) continue;
    // every solid can be clipped to; metals with no data of their own act as an inert metal surface, everything else as a bare surface
    const mat = SOLID_ELECTRODE[sub] ?? (s.classes.includes('metal') ? 'metal' : 'inert');
    const conductor = mat !== 'inert';
    const molten = e.nl > 0.5 * (e.n + e.nl);
    const semi = ['Si', 'Ge', 'Se', 'Te', 'As', 'Sb', 'B'].includes(sub);
    const rSeries = conductor || molten ? 0.05 : semi ? 2e3 : 1e7;
    const vol = (e.n * s.mm) / (s.density ?? 2);
    out.push({ sub, mat, n: e.n, rSeries, area: Math.min(120, 6 * Math.pow(vol, 2 / 3) * Math.sqrt(Math.max(1, e.area))) });
  }
  return out.sort((a, b) => b.n - a.n);
}

const METALS: MetalCouple[] = Object.values(ELECTRODES).flatMap((m) => (m.metal ? [m.metal] : []));

/** Limiting equivalent ionic conductivities at 25 °C, S·cm²/eq. */
const LAMBDA: Record<string, number> = {
  'H+': 349.8, 'OH-': 198.6, 'Na+': 50.1, 'K+': 73.5, 'Li+': 38.7, 'NH4+': 73.5, 'Ca2+': 59.5, 'Mg2+': 53.1, 'Ba2+': 63.6, 'Rb+': 77.8, 'Cs+': 77.2, 'Sr2+': 59.4, 'Ra2+': 66.8, 'Be2+': 45, 'Cd2+': 54, 'Al3+': 61, 'Zn2+': 52.8,
  'Fe2+': 54, 'Fe3+': 68, 'Cu2+': 53.6, 'Ag+': 61.9, 'Pb2+': 70, 'Sn2+': 50, 'Ni2+': 50, 'Co2+': 53, 'Mn2+': 53, 'PseH+': 25,
  'Cl-': 76.3, 'Br-': 78.1, 'I-': 76.8, 'NO3-': 71.4, 'MnO4-': 61.3, 'SCN-': 66.5, 'HCO3-': 44.5, 'CO3^2-': 69.3, 'CH3COO-': 40.9, 'SO4^2-': 80,
  'HSO4-': 50, 'H2PO4-': 36, 'HPO4^2-': 57, 'PO4^3-': 69, 'ClO-': 45, 'HSO3-': 50, 'SO3^2-': 72, 'HC2O4-': 40, 'C2O4^2-': 74, 'S2O3^2-': 85,
  'S4O6^2-': 80, 'H2BO3-': 30, 'C6H5COO-': 32,
};

for (const r of IONS) LAMBDA[r.ion] ??= r.lambda;

/** Conductivity of the polar phase, S/cm. */
export function conductivity(c: Contents, aq: AqState, T: number): number {
  if (!aq.hasWater) return 0;
  const species: [string, number][] = [];
  for (const k in c.ions) species.push([k, c.ions[k]]);
  for (const k in c.cx) species.push([k, c.cx[k]]);
  for (const s in c.sys) {
    const sy = SYS.get(s);
    const al = aq.alpha[s];
    if (!sy || !al) continue;
    for (let j = 0; j < sy.forms.length; j++) species.push([sy.forms[j], c.sys[s] * (al[j] ?? 0)]);
  }
  let sum = 0;
  let ionic = 0;
  const add = (id: string, conc: number, z: number) => {
    sum += conc * Math.abs(z) * (LAMBDA[id] ?? 40);
    ionic += 0.5 * conc * z * z;
  };
  for (const [id, mol] of species) {
    const z = AQ.get(id)?.charge ?? 0;
    if (z !== 0 && mol > 0) add(id, mol / aq.V, z);
  }
  add('H+', aq.h, 1);
  add('OH-', aq.oh, -1);
  const kappa = sum / 1000 / (1 + 0.3 * Math.sqrt(ionic));
  return kappa * (1 + 0.02 * (T - 298.15));
}

interface Half {
  name: string;
  /** Electrode potential this process needs (V vs SHE). */
  E: number;
  /** Electrons per mole of reactant. */
  z: number;
  /** Reactant available, mol. */
  avail: number;
  gas?: boolean;
  run: (n: number) => void;
}

export interface ElectroState {
  mode: 'idle' | 'supply' | 'cell';
  /** Why nothing is happening, or a short status. */
  note: string;
  I: number;
  /** Voltage across the cell terminals, V. */
  Vt: number;
  /** Voltage needed to make the reactions run, V. */
  Emin: number;
  R: number;
  kappa: number;
  limited: boolean;
  anode: string;
  cathode: string;
  Q: number;
  heat: number;
  anodeId: number;
  cathodeId: number;
}

const log10 = (x: number) => Math.log(x) / Math.LN10;
const depOf = (o: WObj) => (o.dep ??= {});
const erodedOf = (o: WObj) => (o.eroded ??= {});

function conc(c: Contents, aq: AqState, id: string) {
  return (c.ions[id] ?? 0) / aq.V;
}

function cathodeHalves(c: Contents, aq: AqState, o: WObj, pH: number): Half[] {
  const out: Half[] = [];
  for (const m of METALS) {
    const n = c.ions[m.ion] ?? 0;
    const cc = n / aq.V;
    if (cc < 1e-5) continue;
    out.push({
      name: `${m.ion} + ${m.z}e⁻ → ${m.sub}`, E: m.E0 + (0.0592 / m.z) * log10(cc), z: m.z, avail: n,
      run: (k) => {
        c.ions[m.ion] -= k;
        if (o.solidSub) addSolid(c, m.sub, k, 2, 0);
        else depOf(o)[m.sub] = (depOf(o)[m.sub] ?? 0) + k;
      },
    });
  }
  const f3 = c.ions['Fe3+'] ?? 0;
  if (f3 / aq.V > 1e-5) {
    out.push({
      name: 'Fe³⁺ + e⁻ → Fe²⁺', E: 0.77 + 0.0592 * log10(conc(c, aq, 'Fe3+') / Math.max(1e-6, conc(c, aq, 'Fe2+'))), z: 1, avail: f3,
      run: (k) => {
        c.ions['Fe3+'] -= k;
        c.ions['Fe2+'] = (c.ions['Fe2+'] ?? 0) + k;
      },
    });
  }
  out.push({
    name: '2 H₂O + 2e⁻ → H₂ + 2 OH⁻', E: -0.0592 * Math.max(pH, 7) - matOf(o).etaH, z: 1, avail: Infinity, gas: true,
    run: (k) => {
      c.TOTH -= k;
      c.gas.H2 = (c.gas.H2 ?? 0) + k / 2;
    },
  });
  return out.sort((a, b) => b.E - a.E);
}

function anodeHalves(c: Contents, aq: AqState, o: WObj, pH: number): Half[] {
  const out: Half[] = [];
  const mat = matOf(o);
  const metalHalf = (m: MetalCouple, avail: number, own: boolean): Half => ({
    name: `${m.sub} → ${m.ion} + ${m.z}e⁻`,
    E: m.E0 + (0.0592 / m.z) * log10(Math.max(conc(c, aq, m.ion), 1e-6)),
    z: m.z,
    avail,
    run: (k) => {
      c.ions[m.ion] = (c.ions[m.ion] ?? 0) + k;
      if (own && o.solidSub && c.solids[m.sub]) {
        c.solids[m.sub].n = Math.max(0, c.solids[m.sub].n - k);
        return;
      }
      const d = depOf(o);
      const fromDep = Math.min(k, d[m.sub] ?? 0);
      if (fromDep > 0) d[m.sub] -= fromDep;
      if (own && k > fromDep) erodedOf(o)[m.sub] = (erodedOf(o)[m.sub] ?? 0) + (k - fromDep);
    },
  });
  for (const m of METALS) {
    const d = depOf(o)[m.sub] ?? 0;
    if (mat.metal?.sub === m.sub) out.push(metalHalf(m, o.solidSub ? (c.solids[m.sub]?.n ?? 0) : Infinity, true));
    else if (d > 1e-12) out.push(metalHalf(m, d, false));
  }
  const f2 = c.ions['Fe2+'] ?? 0;
  if (f2 / aq.V > 1e-5) {
    out.push({
      name: 'Fe²⁺ → Fe³⁺ + e⁻', E: 0.77 + 0.0592 * log10(Math.max(1e-6, conc(c, aq, 'Fe3+')) / conc(c, aq, 'Fe2+')), z: 1, avail: f2,
      run: (k) => {
        c.ions['Fe2+'] -= k;
        c.ions['Fe3+'] = (c.ions['Fe3+'] ?? 0) + k;
      },
    });
  }
  const iod = c.ions['I-'] ?? 0;
  if (iod / aq.V > 1e-5) {
    out.push({
      name: '2 I⁻ → I₂ + 2e⁻', E: 0.535 - 0.0592 * log10(conc(c, aq, 'I-')), z: 1, avail: iod,
      run: (k) => {
        c.ions['I-'] -= k;
        addSolid(c, 'I2', k / 2, 6, 0.3);
      },
    });
  }
  const bro = c.ions['Br-'] ?? 0;
  if (bro / aq.V > 1e-5) {
    out.push({
      name: '2 Br⁻ → Br₂ + 2e⁻', E: 1.07 - 0.0592 * log10(conc(c, aq, 'Br-')), z: 1, avail: bro, gas: true,
      run: (k) => {
        c.ions['Br-'] -= k;
        const bucket = SUB.get('bromine')?.miscible ? c.mol : c.org;
        bucket.bromine = (bucket.bromine ?? 0) + k / 2;
      },
    });
  }
  const chl = c.ions['Cl-'] ?? 0;
  if (chl / aq.V > 1e-5) {
    out.push({
      name: '2 Cl⁻ → Cl₂ + 2e⁻', E: 1.36 - 0.0592 * log10(conc(c, aq, 'Cl-')) + 0.05, z: 1, avail: chl, gas: true,
      run: (k) => {
        c.ions['Cl-'] -= k;
        c.gas.Cl2 = (c.gas.Cl2 ?? 0) + k / 2;
      },
    });
  }
  out.push({
    name: '2 H₂O → O₂ + 4 H⁺ + 4e⁻', E: 1.23 - 0.0592 * Math.min(pH, 7) + mat.etaO, z: 1, avail: Infinity, gas: true,
    run: (k) => {
      c.TOTH += k;
      c.gas.O2 = (c.gas.O2 ?? 0) + k / 4;
    },
  });
  return out.sort((a, b) => a.E - b.E);
}

/** Pushes `ne` mol of electrons through a list of half reactions, best first. */
function drive(halves: Half[], ne: number): boolean {
  let left = ne;
  let gas = false;
  for (const h of halves) {
    if (left <= 1e-18) break;
    if (!(h.avail > 1e-12)) continue;
    const k = Math.min(left / h.z, h.avail);
    h.run(k);
    left -= k * h.z;
    if (h.gas) gas = true;
  }
  return gas;
}

const first = (h: Half[]): Half | undefined => h.find((x) => x.avail > 1e-12);

function eArea(o: WObj, level: number): number {
  return o.areaCm2 !== undefined ? o.areaCm2 : (wetDepth(o, level) / 10) * 1.2 * 2;
}

function wetDepth(o: WObj, level: number): number {
  return Math.max(0, Math.min(70, o.y - level + (o.type === 'lead' ? 15 : 0)));
}

export function nearestSupply(w: World, v: WObj): WObj | null {
  let best: WObj | null = null;
  let bd = 700;
  for (const p of w.objects) {
    if (EQUIP.get(p.type)?.kind !== 'psu' || !p.on) continue;
    const d = Math.hypot(p.x - v.x, p.y - v.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

export function electrodesOf(w: World, v: WObj): WObj[] {
  const out = w.objects.filter((o) => o.attach === v.id && EQUIP.get(o.type)?.kind === 'electrode');
  // the bare tip of a test lead dipped in the liquid is an electrode too (copper clip)
  const def = containerDef(v.type);
  if (def) {
    for (const l of w.objects) {
      const tip = leadTip(l);
      if (!tip || !l.src || !pointInPoly(tip, vesselPoly(v, def))) continue;
      // clipped to a solid in the vessel (a metal pile, a graphite rod) or just a bare copper tip
      const opts = v.contents ? clipTargets(v.contents) : [];
      const level = liquidLevelY(v, def);
      const wetTip = tip[1] > level - 2 || (opts.length > 0 && tip[1] > v.y - 40);
      const pick = l.clipSolid === '' ? undefined : l.clipSolid ? opts.find((t) => t.sub === l.clipSolid) : wetTip ? opts.find((t) => t.rSeries < 1e3) : undefined;
      const taken = out.some((q) => q.solidSub && q.solidSub === pick?.sub);
      const sel = taken ? undefined : pick;
      out.push({
        ...l, x: tip[0], y: tip[1], mat: sel ? sel.mat : 'copper', pole: l.src.pole, dep: (l.dep ??= {}), eroded: (l.eroded ??= {}),
        solidSub: sel?.sub, areaCm2: sel?.area, rSeries: sel?.rSeries,
      });
    }
  }
  return out;
}

function supplyFor(w: World, v: WObj, plus?: WObj, minus?: WObj): WObj | null {
  const id = plus?.src?.psu ?? minus?.src?.psu;
  if (id !== undefined) {
    const p = w.objects.find((q) => q.id === id);
    return p && p.on ? p : null;
  }
  return nearestSupply(w, v);
}

/** One step of the electrochemistry of a vessel. Returns the heating power, W. */
export function stepElectro(w: World, v: WObj, def: ContainerDef, dt: number): number {
  const els = electrodesOf(w, v);
  if (els.length === 0) {
    v.ec = undefined;
    return 0;
  }
  for (const e of els) if (!e.pole) e.pole = els.some((q) => q !== e && q.pole === '+') ? '-' : '+';
  const idle = (note: string) => {
    v.ec = { mode: 'idle', note, I: 0, Vt: 0, Emin: 0, R: 0, kappa: 0, limited: false, anode: '', cathode: '', Q: v.ec?.Q ?? 0, heat: 0, anodeId: 0, cathodeId: 0 };
    return 0;
  };
  const c = v.contents!;
  const aq = solveAqueous(c, v.T);
  if (!aq.hasWater) return idle('no solution: nothing for the current to flow through');
  const level = liquidLevelY(v, def);
  const pH = Number.isFinite(aq.h) && aq.h > 0 ? -log10(aq.h) : 7;
  const wet = els.filter((e) => (e.areaCm2 !== undefined ? e.areaCm2 > 0 : wetDepth(e, level) > 1));
  const plus = wet.find((e) => e.pole === '+');
  const minus = wet.find((e) => e.pole === '-');
  const psu = plus && minus ? supplyFor(w, v, plus, minus) : null;
  let anode: WObj | undefined;
  let cathode: WObj | undefined;
  let mode: ElectroState['mode'] = 'idle';
  let aHalves: Half[] = [];
  let cHalves: Half[] = [];
  if (psu && plus && minus) {
    mode = 'supply';
    anode = plus;
    cathode = minus;
    aHalves = anodeHalves(c, aq, anode, pH);
    cHalves = cathodeHalves(c, aq, cathode, pH);
  } else {
    // two electrodes wired together make a cell: the less noble metal dissolves, the other one collects
    const wired = wet.filter((e) => e.wired);
    if (wired.length >= 2) {
      let bestE = 0.02;
      for (const [a, b] of [[wired[0], wired[1]], [wired[1], wired[0]]]) {
        // at a cell's tiny currents hydrogen needs little overpotential
        const ah = anodeHalves(c, aq, a, pH).filter((h) => !h.name.startsWith('2 H₂O'));
        const ch = cathodeHalves(c, aq, b, pH)
          .map((h) => (h.name.startsWith('2 H₂O') ? { ...h, E: h.E + 0.7 * matOf(b).etaH } : h))
          .sort((x, y) => y.E - x.E);
        const a0 = first(ah);
        const c0 = first(ch);
        if (a0 && c0 && c0.E - a0.E > bestE) {
          bestE = c0.E - a0.E;
          anode = a;
          cathode = b;
          aHalves = ah;
          cHalves = ch;
        }
      }
      if (anode) mode = 'cell';
    }
  }
  if (mode === 'idle' || !anode || !cathode) {
    if (!plus || !minus) return idle(els.length < 2 ? 'needs a second electrode' : wet.length < els.length ? 'an electrode is out of the liquid' : 'needs a + and a − electrode');
    return idle(psu ? 'no reaction possible' : 'no supply switched on within reach');
  }
  const a0 = first(aHalves);
  const c0 = first(cHalves);
  if (!a0 || !c0) return idle('nothing to react at an electrode');
  // a supply must beat the difference the electrodes want (anode high, cathode low); a cell delivers the opposite difference
  const Emin = Math.max(0, mode === 'supply' ? a0.E - c0.E : c0.E - a0.E);
  const kappa = conductivity(c, aq, v.T);
  const dist = Math.max(0.3, Math.hypot(anode.x - cathode.x, anode.y - cathode.y) / 10);
  const area = Math.max(1e-3, Math.min(eArea(anode, level), eArea(cathode, level)));
  const R = 0.2 + dist / Math.max(kappa * area, 1e-9) + (anode.rSeries ?? 0) + (cathode.rSeries ?? 0);
  let I = 0;
  let Vt = 0;
  let limited = false;
  if (mode === 'supply') {
    const V = psu!.volts ?? 6;
    const raw = !!psu!.raw;
    const lim = raw ? RAW_MAX : psu!.ilim ?? 1;
    const Rint = raw ? RAW_R : 0;
    if (V > Emin) {
      I = (V - Emin) / (R + Rint);
      Vt = V - I * Rint;
      if (I > lim) {
        I = lim;
        Vt = Emin + I * R;
        limited = true;
      }
    }
  } else {
    // a cell delivers its voltage minus what its own resistance (plus a 1 Ω wire and meter) drops
    I = Emin / (R + 1);
    Vt = Emin - I * R;
  }
  const ne = (I * dt) / FARADAY;
  let gas = false;
  if (ne > 0) {
    const g1 = drive(aHalves, ne);
    const g2 = drive(cHalves, ne);
    gas = g1 || g2;
  }
  if (gas && I > 0) {
    w.sparge ??= {};
    const cur = w.sparge[v.id];
    w.sparge[v.id] = { x: cur?.x ?? cathode.x, y: cur?.y ?? cathode.y, rate: (cur?.rate ?? 0) + (I / FARADAY) * 0.6 };
  }
  const heat = Math.min(2e7, mode === 'supply' ? Math.max(0, I * (Vt - Math.min(Emin, 1.48))) : I * I * R);
  v.ec = {
    mode, note: limited ? 'current limit reached' : I > 0 ? 'running' : 'below the decomposition voltage', I, Vt, Emin, R, kappa, limited,
    anode: a0.name, cathode: c0.name, Q: (v.ec?.Q ?? 0) + I * dt, heat, anodeId: anode.id, cathodeId: cathode.id,
  };
  return heat;
}

/** Net mass gained by an electrode from plating, minus what dissolved, g. */
export function electrodeMassChange(o: WObj): number {
  const mm = (k: string) => METALS.find((x) => x.sub === k)?.mm ?? 0;
  let m = 0;
  for (const k in o.dep ?? {}) m += (o.dep![k] ?? 0) * mm(k);
  for (const k in o.eroded ?? {}) m -= (o.eroded![k] ?? 0) * mm(k);
  return m;
}
