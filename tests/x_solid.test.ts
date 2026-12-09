import { describe, expect, it } from 'vitest';
import { chemStep } from '../src/sim/chemistry';
import { addSolid, emptyContents, type Contents } from '../src/sim/contents';

// Run the dry chemistry at a fixed temperature (no flame: hotspotT 0), a few steps at a time.
const run = (c: Contents, T: number, steps: number) => {
  for (let i = 0; i < steps; i++) chemStep(c, { T, dt: 0.5, Vhead: 0.25, stir: 1, hotspotT: 0 });
};
const solid = (c: Contents, id: string) => c.solids[id]?.n ?? 0;
const gas = (c: Contents, id: string) => c.gas[id] ?? 0;

describe('dry solid-state reactions', () => {
  it('black powder burns to potassium sulfide and gases once hot, and is inert at room temperature', () => {
    const cold = emptyContents();
    addSolid(cold, 'kno3', 0.05); addSolid(cold, 'S', 0.02); addSolid(cold, 'C', 0.06);
    run(cold, 298.15, 20);
    expect(solid(cold, 'k2s')).toBeLessThan(1e-5);
    expect(solid(cold, 'kno3')).toBeGreaterThan(0.0499);

    const hot = emptyContents();
    addSolid(hot, 'kno3', 0.05); addSolid(hot, 'S', 0.02); addSolid(hot, 'C', 0.06);
    run(hot, 600, 20);
    expect(solid(hot, 'k2s')).toBeGreaterThan(1e-4);
    expect(gas(hot, 'N2')).toBeGreaterThan(1e-4);
    expect(gas(hot, 'CO2')).toBeGreaterThan(1e-4);
  });

  it('potassium chlorate and sugar go off at a low temperature, giving potassium chloride and carbon dioxide', () => {
    const c = emptyContents();
    addSolid(c, 'kclo3', 0.05); addSolid(c, 'sucrose', 0.01);
    run(c, 298.15, 20);
    expect(solid(c, 'kcl')).toBeLessThan(1e-5);
    run(c, 450, 20);
    expect(solid(c, 'kcl')).toBeGreaterThan(1e-4);
    expect(gas(c, 'CO2')).toBeGreaterThan(1e-4);
  });

  it('a chlorate and sulfur mixture forms potassium chloride and sulfur dioxide when warmed', () => {
    const c = emptyContents();
    addSolid(c, 'kclo3', 0.05); addSolid(c, 'S', 0.07);
    run(c, 420, 20);
    expect(solid(c, 'kcl')).toBeGreaterThan(1e-4);
    expect(gas(c, 'SO2')).toBeGreaterThan(1e-4);
  });

  it('magnesium and saltpetre flash to magnesium oxide and nitrogen', () => {
    const c = emptyContents();
    addSolid(c, 'kno3', 0.05); addSolid(c, 'Mg', 0.1);
    run(c, 750, 20);
    expect(solid(c, 'mgo')).toBeGreaterThan(1e-4);
    expect(gas(c, 'N2')).toBeGreaterThan(1e-4);
  });

  it('warm ammonium chloride and slaked lime release ammonia, and nothing at room temperature', () => {
    const cold = emptyContents();
    addSolid(cold, 'nh4cl', 0.05); addSolid(cold, 'caoh2', 0.025);
    run(cold, 298.15, 20);
    expect(gas(cold, 'NH3')).toBeLessThan(1e-5);

    const warm = emptyContents();
    addSolid(warm, 'nh4cl', 0.05); addSolid(warm, 'caoh2', 0.025);
    run(warm, 450, 20);
    expect(solid(warm, 'cacl2')).toBeGreaterThan(1e-4);
    expect(gas(warm, 'NH3')).toBeGreaterThan(1e-4);
  });

  it('oxalic acid dihydrate breaks down to carbon monoxide, carbon dioxide and water when warm', () => {
    const c = emptyContents();
    addSolid(c, 'oxalic', 0.05);
    run(c, 298.15, 20);
    expect(gas(c, 'CO')).toBeLessThan(1e-5);
    run(c, 420, 20);
    expect(gas(c, 'CO')).toBeGreaterThan(1e-4);
    expect(gas(c, 'CO2')).toBeGreaterThan(1e-4);
  });

  it('saltpetre gives up oxygen to make nitrite when strongly heated, and sugar with saltpetre burns to carbonate', () => {
    const cold = emptyContents();
    addSolid(cold, 'kno3', 0.05);
    run(cold, 298.15, 20);
    expect(solid(cold, 'kno2')).toBeLessThan(1e-5);

    const hot = emptyContents();
    addSolid(hot, 'kno3', 0.05);
    run(hot, 850, 20);
    expect(solid(hot, 'kno2')).toBeGreaterThan(1e-5);

    const candy = emptyContents();
    addSolid(candy, 'kno3', 0.5); addSolid(candy, 'sucrose', 0.05);
    run(candy, 600, 20);
    expect(solid(candy, 'k2co3')).toBeGreaterThan(1e-4);
    expect(gas(candy, 'N2')).toBeGreaterThan(1e-4);
  });

  it('zinc oxide and carbon give zinc metal and carbon monoxide at high temperature, and not at room temperature', () => {
    const c = emptyContents();
    addSolid(c, 'zno', 0.05); addSolid(c, 'C', 0.05);
    run(c, 298.15, 20);
    expect(solid(c, 'Zn')).toBeLessThan(1e-5);
    run(c, 1200, 20);
    expect(solid(c, 'Zn')).toBeGreaterThan(1e-4);
    expect(gas(c, 'CO')).toBeGreaterThan(1e-4);
  });
});
