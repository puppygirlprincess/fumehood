import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, spawn, stepWorld, type World, type WObj } from '../src/sim/world';
import { solveAqueous } from '../src/sim/aqueous';
import { nameContents } from '../src/sim/naming';
import { emptyContents } from '../src/sim/contents';

const add = (w: World, v: WObj, preset: string, amount: number) => applyCommand(w, { type: 'reagent', preset, amount, target: v.id, x: 0, y: 0 });
const nameOf = (v: WObj) => nameContents(v.contents!, solveAqueous(v.contents!, v.T));
function mix(parts: [string, number][], settle = 0) {
  const w = createWorld();
  const v = spawn(w, 'beaker250', 0, 0);
  for (const [p, a] of parts) add(w, v, p, a);
  for (let i = 0; i < settle * 30; i++) stepWorld(w, 1 / 30);
  return nameOf(v);
}

describe('naming what is in a vessel', () => {
  it('names plain things', () => {
    expect(mix([['water', 50]])).toBe('Water');
    expect(mix([['nacl_1m', 20]])).toMatch(/^(0\.9\d|1\.0) M sodium chloride solution$/);
    expect(mix([['hcl_1m', 20]])).toMatch(/hydrochloric acid/);
    expect(mix([['hno3_2m', 20]])).toMatch(/nitric acid/);
    expect(mix([])).toBe('');
  });
  it('names a mixture after what the ingredients become', () => {
    const n = mix([['agno3_01m', 20], ['nacl_1m', 5]], 3);
    expect(n).toMatch(/silver chloride/i);
    expect(n).toMatch(/sodium nitrate/);
    expect(n.toLowerCase()).toMatch(/precipitate|powder/);
  });
  it('recognises an alkali and a neutralised acid', () => {
    expect(mix([['naoh_1m', 20]])).toMatch(/sodium hydroxide/);
    const n = mix([['hcl_1m', 20], ['naoh_1m', 20]], 2);
    expect(n).toMatch(/sodium chloride/);
    expect(n).not.toMatch(/hydrochloric/);
  });
  it('calls ethanol and water a mixture', () => {
    expect(mix([['ethanol', 10], ['water', 20]])).toMatch(/ethanol.*water mixture/i);
  });
  it('names a solid with its liquid', () => {
    expect(mix([['water', 30], ['sio2', 3]])).toMatch(/sand.*in water|water.*sand/i);
  });

  it('says molten or partly molten for a metal that has melted', () => {
    const c = emptyContents();
    c.solids.Au = { n: 0, nl: 0.1, area: 1, susp: 0 };
    expect(nameContents(c, solveAqueous(c, 1400))).toMatch(/molten gold/i);
    c.solids.Au = { n: 0.08, nl: 0.02, area: 1, susp: 0 };
    expect(nameContents(c, solveAqueous(c, 1337))).toMatch(/partly molten gold.*20 %/i);
    c.solids.Au = { n: 0.1, nl: 0, area: 1, susp: 0 };
    expect(nameContents(c, solveAqueous(c, 300))).toMatch(/gold solid|gold crystals|gold powder/i);
  });
});
