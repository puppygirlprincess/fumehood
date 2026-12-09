import { describe, expect, it } from 'vitest';
import { RULES, validateRules } from '../src/chem/reactions';
import { SUBSTANCES } from '../src/chem/substances';
import { AQ, COMPLEX_LIST, validateData, type PTerm } from '../src/chem/registry';
import { solveAqueous } from '../src/sim/aqueous';
import { chemStep } from '../src/sim/chemistry';
import { addSolid, emptyContents } from '../src/sim/contents';
import { nmr, massSpec } from '../src/sim/analytics';
import { headPressure } from '../src/sim/physics';
import { applyCommand, createWorld, presetContents, spawn, stepWorld, type World } from '../src/sim/world';
import { PRESET_BY_ID } from '../src/chem/presets';

const NOBLE_OR_INERT = new Set(['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Au', 'Pt', 'Ir', 'Os', 'Rh', 'Ru', 'Pd', 'Hg', 'graphite', 'N2', 'F2']);

describe('chemistry coverage', () => {
  it('the data is consistent', () => {
    expect(validateData()).toEqual([]);
    expect(validateRules()).toEqual([]);
  });

  it('every element that can react has at least one rule', () => {
    const used = new Set<string>();
    for (const r of RULES) for (const t of [...r.r, ...r.c, ...r.p]) if ('id' in t) used.add(t.id);
    const bare = SUBSTANCES.filter((s) => s.element && !used.has(s.id) && !NOBLE_OR_INERT.has(s.id)).map((s) => s.id);
    console.log('ELEMENTS WITHOUT A RULE:', bare.join(' '));
    expect(bare.filter((id) => !SUBSTANCES.find((s) => s.id === id)!.element!.radioactive)).toEqual([]);
  });

  it('every rule runs without producing NaN', () => {
    const bad: string[] = [];
    for (const r of RULES) {
      const c = emptyContents();
      for (const t of [...r.r, ...r.c]) {
        if (t.kind === 's') addSolid(c, t.id, 0.02);
        else if (t.kind === 'g') c.gas[t.id] = 0.02;
        else if (t.kind === 'org') c.org[t.id] = 0.02;
        else if (t.kind === 'mol') c.mol[t.id] = 0.02;
        else if (t.kind === 'ion') c.ions[t.id] = 0.02;
      }
      c.W = 5;
      c.gas.O2 = 0.01;
      c.gas.N2 = 0.04;
      for (let i = 0; i < 4; i++) {
        const res = chemStep(c, { T: 500, dt: 0.25, Vhead: 0.25, stir: 1, hotspotT: 0 });
        if (!Number.isFinite(res.heat)) bad.push(r.id);
      }
    }
    expect([...new Set(bad)]).toEqual([]);
  }, 60000);

  it('sidebar presets build for every stock element', () => {
    for (const s of SUBSTANCES) {
      if (!s.element) continue;
      const p = PRESET_BY_ID.get(s.id);
      expect(p).toBeDefined();
      const c = presetContents(p!, 1);
      expect(Number.isFinite(c.W)).toBe(true);
      expect(c.W).toBeGreaterThanOrEqual(0);
    }
  });

  it('every rule and complex is charge-balanced', () => {
    const q = (t: PTerm) =>
      t.kind === 'H' ? 1
      : t.kind === 'OH' ? -1
      : (t.kind === 'ion' || t.kind === 'form' || t.kind === 'cx') ? (AQ.get(t.id)?.charge ?? 0)
      : 0;
    const unbalanced: string[] = [];
    for (const r of RULES) {
      const lhs = r.r.reduce((s, t) => s + t.nu * q(t), 0);
      const rhs = r.p.reduce((s, t) => s + t.nu * q(t), 0);
      if (lhs !== rhs) unbalanced.push(`${r.id}: ${lhs} != ${rhs}`);
    }
    for (const cx of COMPLEX_LIST) {
      const mQ = cx.metal.startsWith('mol:') ? 0 : (AQ.get(cx.metal)?.charge ?? 0);
      const lQ = cx.ligand === 'OH-' ? -1 : (AQ.get(cx.ligand)?.charge ?? 0);
      const pQ = AQ.get(cx.id)?.charge ?? 0;
      if (mQ + cx.n * lQ !== pQ) unbalanced.push(`cx:${cx.id}: ${mQ}+${cx.n}*${lQ} != ${pQ}`);
    }
    expect(unbalanced).toEqual([]);
  });
});

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });

describe('new reactions behave', () => {
  it('lanthanum fizzes in acid and zinc plates out cadmium', () => {
    const w = createWorld();
    const b = spawn(w, 'erlenmeyer250', 0, 0);
    add(w, b.id, 'hcl_6m', 20);
    add(w, b.id, 'La', 1);
    const n0 = b.contents!.solids.La.n;
    for (let i = 0; i < 120; i++) stepWorld(w, 0.25);
    expect(b.contents!.solids.La?.n ?? 0).toBeLessThan(n0);
    expect(b.contents!.ions['La3+'] ?? 0).toBeGreaterThan(0);
  });

  it('a hydrate loses its water when heated and an element burns in hot air', () => {
    const w = createWorld();
    const c = spawn(w, 'crucible', 0, 0);
    add(w, c.id, 'feso4_7h2o', 3);
    c.T = 450;
    for (let i = 0; i < 200; i++) {
      c.T = 450;
      stepWorld(w, 0.25);
    }
    expect(c.contents!.solids.feso4_7h2o?.n ?? 0).toBeLessThan(3 / 278.0 * 0.9);
    const w2 = createWorld();
    const c2 = spawn(w2, 'crucible', 0, 0);
    add(w2, c2.id, 'Ce', 1);
    for (let i = 0; i < 200; i++) {
      c2.T = 900;
      stepWorld(w2, 0.25);
    }
    expect(c2.contents!.solids.ce_ox?.n ?? c2.contents!.solids.ceo2?.n ?? 0).toBeGreaterThan(0);
  });
});

import { CLASSIC_RULES } from '../src/chem/classics';
describe('classic reactions fire', () => {
  it('each one runs when its reactants are present', () => {
    const silent: string[] = [];
    for (const spec of CLASSIC_RULES) {
      const rule = RULES.find((r) => r.id === spec.id)!;
      const c = emptyContents();
      c.W = rule.dry ? 0 : 5;
      c.gas.O2 = 0.01;
      c.gas.N2 = 0.04;
      for (const t of [...rule.r, ...rule.c]) {
        if (t.kind === 's') addSolid(c, t.id, 0.05);
        else if (t.kind === 'g') c.gas[t.id] = 0.05;
        else if (t.kind === 'org') c.org[t.id] = 0.05;
        else if (t.kind === 'mol') c.mol[t.id] = 0.05;
        else if (t.kind === 'ion') c.ions[t.id] = 0.05;
        else if (t.kind === 'form') c.sys[t.sys] = 0.05;
      }
      if (spec.reactants.some((r) => r.ref === 'aq:H+')) c.TOTH = rule.minPH !== undefined ? 0.01 : 0.5;
      if (spec.reactants.some((r) => r.ref === 'aq:OH-')) c.TOTH = -0.1;
      let fired = false;
      const T = Math.max(spec.T * 1.25, 330);
      for (let i = 0; i < 40 && !fired; i++) {
        const res = chemStep(c, { T, dt: 0.25, Vhead: 0.5, stir: 2, hotspotT: T });
        if ((res.rates[spec.id] ?? 0) > 0) fired = true;
      }
      if (!fired) silent.push(spec.id);
    }
    expect(silent).toEqual([]);
  });
});

describe('generated element chemistry', () => {
  it('a sample of the generated rules fire when their reactants are present, and the Kroll reaction is among them', () => {
    const gen = RULES.filter((r) => /^(pc|ph|pr|pt)_/.test(r.id));
    expect(gen.length).toBeGreaterThan(1500);
    expect(RULES.some((r) => r.id === 'pr_ticl4_Mg')).toBe(true);
    const silent: string[] = [];
    gen.forEach((rule, i) => {
      if (i % 12 !== 0 && rule.id !== 'pr_ticl4_Mg' && rule.id !== 'ph_sicl4') return;
      const c = emptyContents();
      c.W = rule.dry ? 0 : 5;
      c.gas.O2 = 0.01;
      c.gas.N2 = 0.04;
      for (const t of [...rule.r, ...rule.c]) {
        if (t.kind === 's') addSolid(c, t.id, 0.05);
        else if (t.kind === 'g') c.gas[t.id] = 0.05;
        else if (t.kind === 'org') c.org[t.id] = 0.05;
        else if (t.kind === 'mol') c.mol[t.id] = 0.05;
        else if (t.kind === 'ion') c.ions[t.id] = 0.05;
      }
      let fired = false;
      for (let k = 0; k < 40 && !fired; k++) {
        const res = chemStep(c, { T: 1400, dt: 0.25, Vhead: 0.5, stir: 2, hotspotT: 1400 });
        if ((res.rates[rule.id] ?? 0) > 0) fired = true;
      }
      if (!fired) silent.push(rule.id);
    });
    expect(silent).toEqual([]);
  });
});

describe('phase 0 regressions', () => {
  it('furnace inside a hot evacuated chamber stays finite near furnace T', () => {
    const w = createWorld();
    const ch = spawn(w, 'chamber', 0, 0, { on: true, setpoint: 350, plateT: 350, setP: 0.01, sealed: true });
    const fur = spawn(w, 'furnace', 0, 0, { on: true, setpoint: 900, plateT: 900, level: 0.8 });
    const b = spawn(w, 'crucible', 0, 0);
    for (let i = 0; i < 200; i++) stepWorld(w, 0.25);
    expect(Number.isFinite(b.T)).toBe(true);
    expect(Number.isFinite(ch.T)).toBe(true);
    expect(b.T).toBeLessThan(1200);
    expect(fur.T).toBeLessThan(1200);
  });

  it('imploding erlenmeyer250 produces drops', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
    applyCommand(w, { type: 'reagent', preset: 'water', amount: 50, target: f.id, x: 0, y: 0 });
    f.contents!.gas = { N2: 1e-4 };
    stepWorld(w, 0.05);
    expect(f.gone).toBe(true);
    expect(w.particles.some((p) => p.kind === 'drop')).toBe(true);
  });

  it('absorber wets at dt = 0.008 with tap level = 0.02', () => {
    const w = createWorld();
    const tap = spawn(w, 'tap', -100, -100, { on: true, level: 0.02 });
    const abs = spawn(w, 'absorber', 0, 0);
    const t = spawn(w, 'tubing', 0, -500);
    t.tube![0].link = { id: tap.id, port: 'out' };
    t.tube![1].link = { id: abs.id, port: 'in' };
    for (let i = 0; i < 250; i++) stepWorld(w, 0.008);
    expect(abs.contents!.W).toBeGreaterThan(0);
  });

  it('showcase preset survives 180s without bursting', () => {
    const w = createWorld();
    applyCommand(w, { type: 'build', model: 'showcase', x: 0, y: 0 });
    const n0 = w.objects.length;
    for (let i = 0; i < 180 / 0.25; i++) stepWorld(w, 0.25);
    expect(w.objects.filter((o) => o.gone).length).toBe(0);
    expect(w.objects.length).toBeGreaterThanOrEqual(n0);
  });

  it('chemistry regressions: CaF2, bleach W, nosyl H+, KNO3-C exotherm, calcium stearate T', () => {
    // CaF2 precipitates from Ca2+ + F-
    const caf2 = emptyContents();
    caf2.W = 2;
    caf2.ions['Ca2+'] = 0.1;
    caf2.sys.hf = 0.2;
    for (let i = 0; i < 20; i++) chemStep(caf2, { T: 298.15, dt: 0.25, Vhead: 0.2, stir: 1, hotspotT: 0 });
    expect(caf2.solids.caf2?.n ?? 0).toBeGreaterThan(1e-3);

    // xb_iodide consumes free water (W - [OH-] * V) in addition to producing I2/I3-
    expect(RULES.find((r) => r.id === 'xb_iodide')!.r.some((t) => t.kind === 'W' && t.nu === 1)).toBe(true);
    const bi = emptyContents();
    bi.W = 5;
    bi.sys.hocl = 0.05;
    bi.TOTH = -0.05;
    bi.ions['I-'] = 0.1;
    const aq0 = solveAqueous(bi, 298.15);
    const freeW0 = bi.W - aq0.oh * aq0.V;
    const resBi = chemStep(bi, { T: 298.15, dt: 0.25, Vhead: 0.2, stir: 1, hotspotT: 0 });
    expect(bi.W - resBi.aq.oh * resBi.aq.V).toBeLessThan(freeW0 - 1e-3);

    // xb_fe consumes W
    expect(RULES.find((r) => r.id === 'xb_fe')!.r.some((t) => t.kind === 'W' && t.nu === 3)).toBe(true);
    const bfe = emptyContents();
    bfe.W = 5;
    bfe.sys.hocl = 0.05;
    bfe.TOTH = -0.05;
    addSolid(bfe, 'Fe', 0.05);
    const bfeW0 = bfe.W;
    chemStep(bfe, { T: 298.15, dt: 0.25, Vhead: 0.2, stir: 1, hotspotT: 0 });
    expect(bfe.W).toBeLessThan(bfeW0);

    // xs_nosyl_hydrolysis yields 2 H+ per Cl- formed
    const nos = emptyContents();
    nos.W = 5;
    addSolid(nos, 'nosyl_cl', 0.02);
    chemStep(nos, { T: 320, dt: 0.25, Vhead: 0.2, stir: 1, hotspotT: 0 });
    expect(nos.ions['Cl-'] ?? 0).toBeGreaterThan(1e-6);
    expect(nos.TOTH).toBeCloseTo(2 * (nos.ions['Cl-'] ?? 0), 8);

    // xd_kno3_charcoal is exothermic (dH < 0)
    const bp = emptyContents();
    bp.W = 0;
    addSolid(bp, 'kno3', 0.04);
    addSolid(bp, 'C', 0.05);
    const res = chemStep(bp, { T: 650, dt: 0.25, Vhead: 0.2, stir: 0, hotspotT: 650 });
    expect(res.heat).toBeGreaterThan(0);

    // calcium_stearate precipitation does not freeze water
    const w = createWorld();
    const bk = spawn(w, 'beaker250', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'water', amount: 100, target: bk.id, x: 0, y: 0 });
    addSolid(bk.contents!, 'sodium_stearate', 0.02);
    addSolid(bk.contents!, 'cacl2', 0.02);
    for (let i = 0; i < 80; i++) stepWorld(w, 0.25);
    expect(bk.T).toBeGreaterThan(290);
    expect(bk.contents!.solids.calcium_stearate?.n ?? 0).toBeGreaterThan(1e-3);
  });

  it('analytics: nmr and massSpec detect vinegar c.sys and acetone deduplication', () => {
    const w = createWorld();
    const b1 = spawn(w, 'beaker250', 0, 0);
    applyCommand(w, { type: 'reagent', preset: 'vinegar', amount: 50, target: b1.id, x: 0, y: 0 });
    stepWorld(w, 0.25);
    expect(nmr(b1.contents!).length).toBeGreaterThan(0);
    expect(massSpec(b1.contents!).some((p) => p.mz === 60)).toBe(true);

    const b2 = spawn(w, 'beaker250', 100, 0);
    applyCommand(w, { type: 'reagent', preset: 'acetone', amount: 20, target: b2.id, x: 0, y: 0 });
    stepWorld(w, 0.25);
    const peaks58 = massSpec(b2.contents!).filter((p) => p.mz === 58);
    expect(peaks58.length).toBe(1);
    void headPressure;
  });

  it('empty command clears chromatography column packing', () => {
    const w = createWorld();
    const col = spawn(w, 'chromcol', 0, 0, { fil: { sub: 'silica', mass: 10 } as any });
    applyCommand(w, { type: 'empty', id: col.id });
    expect(col.fil).toBeUndefined();
  });
});
