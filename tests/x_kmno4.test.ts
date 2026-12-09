import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World } from '../src/sim/world';
import { X_KMNO4, XK_SPECIES } from '../src/chem/x_kmno4';
import { SUB } from '../src/chem/registry';

const add = (w: World, id: number, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: id, x: 0, y: 0 });
const run = (w: World, s: number, dt = 0.25) => { for (let i = 0; i < s / dt; i++) stepWorld(w, dt); };
const flask = (w: World) => spawn(w, 'erlenmeyer250', 0, 0, { seal: 'clamp' });
const mn = (f: ReturnType<typeof flask>) => f.contents!.ions['MnO4-'] ?? 0;
const mno2 = (f: ReturnType<typeof flask>) => f.contents!.solids.mno2?.n ?? 0;

/** permanganate 0.02 M with some reagents; returns the flask after the run */
function mix(reagents: [string, number][], secs = 60) {
  const w = createWorld();
  const f = flask(w);
  for (const [p, a] of reagents) add(w, f.id, p, a);
  const n0 = mn(f);
  run(w, secs);
  return { w, f, n0 };
}

describe('permanganate: balance of generated rules', () => {
  it('every generated rule balances atoms and charge', () => {
    const rules = X_KMNO4.rules(SUB).filter((r) => r.id.startsWith('xk_') && !r.id.includes('glycerol_fire'));
    expect(rules.length).toBeGreaterThan(40);
    const look = (ref: string) => XK_SPECIES[ref] ?? XK_SPECIES[ref.slice(ref.indexOf(':') + 1)];
    for (const r of rules) {
      const tot: Record<string, number> = {};
      let q = 0;
      const acc = (list: { ref: string; nu: number }[], sgn: number) => {
        for (const t of list) {
          const sp = look(t.ref);
          expect(sp, `${r.id}: ${t.ref}`).toBeDefined();
          for (const [el, n] of Object.entries(sp[1])) tot[el] = (tot[el] ?? 0) + sgn * t.nu * n;
          q += sgn * t.nu * sp[2];
        }
      };
      acc(r.reactants, 1);
      acc(r.products, -1);
      for (const [el, n] of Object.entries(tot)) expect(Math.abs(n), `${r.id} ${el}`).toBeLessThan(1e-9);
      expect(Math.abs(q), `${r.id} charge`).toBeLessThan(1e-9);
    }
  });
});

describe('permanganate with inorganic reductants', () => {
  it('iodide in acid gives iodine and manganese(II)', () => {
    const { f, n0 } = mix([['kmno4_002m', 20], ['h2so4_1m', 20], ['ki_05m', 8]]);
    expect(n0).toBeGreaterThan(1e-4);
    expect(mn(f)).toBeLessThan(n0 * 0.2);
    expect(f.contents!.ions['Mn2+'] ?? 0).toBeGreaterThan(n0 * 0.5 * 0.2);
  });
  it('iodide in neutral solution gives brown manganese dioxide', () => {
    const { f } = mix([['kmno4_002m', 20], ['ki_05m', 3]]);
    expect(mno2(f)).toBeGreaterThan(1e-5);
  });
  it('thiosulfate gives manganese dioxide and sulfate', () => {
    const { f, n0 } = mix([['kmno4_002m', 20], ['na2s2o3_01m', 10]]);
    expect(mn(f)).toBeLessThan(n0);
    expect(f.contents!.sys.sulf ?? 0).toBeGreaterThan(1e-5);
  });
  it('sulfite decolourises acidified permanganate', () => {
    const { f, n0 } = mix([['kmno4_002m', 20], ['h2so4_1m', 10], ['na2so3', 0.2]]);
    expect(mn(f)).toBeLessThan(n0 * 0.3);
  });
  it('zinc and iron reduce acidified permanganate', () => {
    for (const m of ['Zn', 'Fe']) {
      const { f, n0 } = mix([['kmno4_002m', 20], ['h2so4_1m', 10], [m, 0.3]], 120);
      expect(mn(f), m).toBeLessThan(n0 * 0.6);
    }
  });
  it('manganese(II) and permanganate comproportionate to MnO2', () => {
    const { f } = mix([['kmno4_002m', 20], ['mnso4_h2o', 0.3]]);
    expect(mno2(f)).toBeGreaterThan(1e-5);
  });
  it('ascorbic acid decolourises permanganate', () => {
    const { f, n0 } = mix([['kmno4_002m', 20], ['ascorbic', 0.3]]);
    expect(mn(f)).toBeLessThan(n0 * 0.2);
  });
  it('solid permanganate in concentrated hydrochloric acid evolves chlorine', () => {
    const { f } = mix([['hcl_conc', 20], ['kmno4', 0.5]], 40);
    expect(f.contents!.gas.Cl2 ?? 0).toBeGreaterThan(1e-4);
  });
  it('nitrite is oxidised when the nitrite species exists', () => {
    const rules = X_KMNO4.rules(SUB).filter((r) => r.id.startsWith('xk_nitrite'));
    expect(rules.length).toBeGreaterThan(0);
  });
});

describe('permanganate with organic reductants', () => {
  it('formic acid is oxidised to carbon dioxide', () => {
    const { f, n0 } = mix([['kmno4_002m', 20], ['h2so4_1m', 10], ['formic', 1]], 120);
    expect(mn(f)).toBeLessThan(n0 * 0.5);
  });
  it('alkaline glucose turns permanganate green (manganate)', () => {
    const { f, n0 } = mix([['kmno4_002m', 20], ['naoh_1m', 20], ['glucose', 0.5]], 5);
    expect(f.contents!.ions['MnO4^2-'] ?? 0).toBeGreaterThan(n0 * 0.2);
    expect(mn(f)).toBeLessThan(n0 * 0.8);
  });
  it('hexene decolourises permanganate and gives brown MnO2', () => {
    const { f } = mix([['kmno4_002m', 20], ['hexene', 2]], 120);
    expect(mno2(f)).toBeGreaterThan(1e-5);
  });
  it('phenol and glycerol reduce permanganate', () => {
    for (const p of ['phenol', 'glycerol']) {
      const { f, n0 } = mix([['kmno4_002m', 20], [p, 0.5]], 300);
      expect(mn(f), p).toBeLessThan(n0 * 0.95);
    }
  });
  it('glycerol on solid permanganate heats up and burns after a delay', () => {
    const w = createWorld();
    const f = spawn(w, 'erlenmeyer250', 0, 0);
    add(w, f.id, 'kmno4', 3);
    add(w, f.id, 'glycerol', 2);
    const T0 = f.T;
    let mx = T0;
    for (let i = 0; i < 1200; i++) { stepWorld(w, 0.25); mx = Math.max(mx, f.T); }
    expect(mx).toBeGreaterThan(T0 + 25);
    expect(mno2(f)).toBeGreaterThan(1e-3);
  });
});
