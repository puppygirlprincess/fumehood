import { ORGANIC_SYSTEM_NAMES } from '../chem/organic';
import { AQ, SUB } from '../chem/registry';
import type { AqState } from './aqueous';
import type { Contents } from './contents';

// Names what is in a vessel the way a chemist would label it: "0.5 M sodium chloride solution", "hydrochloric acid",
// "ethanol–water mixture", "silver chloride precipitate in sodium nitrate solution". Built from the amounts in the
// vessel, so it changes as things react.

interface Piece {
  name: string;
  mol: number;
}

const ACID_OF_ANION: Record<string, string> = {
  chloride: 'hydrochloric acid', bromide: 'hydrobromic acid', iodide: 'hydroiodic acid', nitrate: 'nitric acid', sulfate: 'sulfuric acid',
  'hydrogen sulfate': 'sulfuric acid', phosphate: 'phosphoric acid', 'dihydrogen phosphate': 'phosphoric acid', thiocyanate: 'thiocyanic acid',
  permanganate: 'permanganic acid',
};

/** Weak acid / base systems: below pKa the protonated form is named, above it the anion pairs with cations. */
const SYSTEM: Record<string, { acid: string; anion: (pH: number) => string; pKa: number }> = {
  carb: { acid: 'carbonic acid (dissolved carbon dioxide)', anion: (p) => (p < 10.33 ? 'hydrogen carbonate' : 'carbonate'), pKa: 6.35 },
  acet: { acid: 'acetic acid', anion: () => 'acetate', pKa: 4.76 },
  phos: { acid: 'phosphoric acid', anion: (p) => (p < 7.2 ? 'dihydrogen phosphate' : p < 12.35 ? 'hydrogen phosphate' : 'phosphate'), pKa: 2.15 },
  sulf: { acid: 'sulfuric acid', anion: (p) => (p < 1.99 ? 'hydrogen sulfate' : 'sulfate'), pKa: 1.99 },
  sulfite: { acid: 'sulfurous acid (dissolved sulfur dioxide)', anion: (p) => (p < 7.17 ? 'hydrogen sulfite' : 'sulfite'), pKa: 1.86 },
  oxal: { acid: 'oxalic acid', anion: (p) => (p < 4.27 ? 'hydrogen oxalate' : 'oxalate'), pKa: 1.25 },
  hocl: { acid: 'hypochlorous acid', anion: () => 'hypochlorite', pKa: 7.53 },
  hf: { acid: 'hydrofluoric acid', anion: () => 'fluoride', pKa: 3.17 },
  h2s: { acid: 'hydrogen sulfide', anion: () => 'sulfide', pKa: 7.0 },
  hobr: { acid: 'hypobromous acid', anion: () => 'hypobromite', pKa: 8.65 },
  boric: { acid: 'boric acid', anion: () => 'borate', pKa: 9.24 },
  benz: { acid: 'benzoic acid', anion: () => 'benzoate', pKa: 4.2 },
};

Object.assign(SYSTEM, ORGANIC_SYSTEM_NAMES);

const COMPLEX_NAME: Record<string, string> = {
  '[Cu(NH3)4]2+': 'tetraamminecopper(II) complex', '[Ag(NH3)2]+': 'diamminesilver(I) complex', '[FeSCN]2+': 'iron(III) thiocyanate complex',
  '[Al(OH)4]-': 'aluminate', '[Zn(OH)4]2-': 'zincate', '[CoCl4]2-': 'tetrachlorocobaltate(II)', 'I3-': 'triiodide',
};

const lc = (s: string) => s.replace(/\s*\(.*\)\s*$/, '').toLowerCase();
const ionName = (id: string) => (AQ.get(id)?.name ?? id).replace(/ ion$/, '');

function conc(m: number): string {
  if (m >= 10) return `${m.toFixed(0)} M`;
  if (m >= 1) return `${m.toFixed(1)} M`;
  if (m >= 0.1) return `${m.toFixed(2)} M`;
  if (m >= 0.001) return `${(m * 1000).toFixed(m >= 0.01 ? 0 : 1)} mM`;
  return '';
}

export function nameContents(c: Contents, aq: AqState): string {
  const pH = Number.isFinite(aq.h) && aq.h > 0 ? -Math.log10(aq.h) : NaN;
  const water = aq.hasWater;
  const cations: Piece[] = [];
  const anions: Piece[] = [];
  const neutrals: Piece[] = [];
  const eq = (list: Piece[], name: string, mol: number) => {
    if (mol > 1e-9) list.push({ name, mol });
  };
  for (const k in c.ions) {
    const ch = AQ.get(k)?.charge ?? 0;
    if (ch > 0) eq(cations, ionName(k), c.ions[k] * ch);
    else if (ch < 0) eq(anions, ionName(k), c.ions[k] * -ch);
  }
  for (const s in c.sys) {
    const sy = SYSTEM[s];
    if (s === 'amm') {
      if (pH < 9.25) eq(cations, 'ammonium', c.sys[s]);
      else eq(neutrals, 'ammonia', c.sys[s]);
      continue;
    }
    if (!sy) continue;
    if (Number.isFinite(pH) && pH < sy.pKa - 0.3) eq(neutrals, sy.acid, c.sys[s]);
    else eq(anions, sy.anion(pH), c.sys[s] * (s === 'phos' ? 2 : s === 'carb' || s === 'sulf' || s === 'sulfite' || s === 'oxal' ? (pH > 6 ? 2 : 1) : 1));
  }
  if (water && Number.isFinite(pH)) {
    if (pH < 6) eq(cations, 'hydrogen', aq.h * aq.V);
    if (pH > 8) eq(anions, 'hydroxide', aq.oh * aq.V);
  }
  for (const k in c.cx) eq(neutrals, COMPLEX_NAME[k] ?? k, c.cx[k]);

  // dissolved ionic compounds: each anion is shared among the cations in proportion
  const salts: Piece[] = [];
  const cTot = cations.reduce((a, p) => a + p.mol, 0);
  for (const a of anions) {
    for (const k of cations) {
      const share = cTot > 0 ? (a.mol * k.mol) / cTot : 0;
      if (share <= 1e-9) continue;
      const name = k.name === 'hydrogen' ? ACID_OF_ANION[a.name] ?? `${a.name} acid` : a.name === 'hydroxide' && k.name === 'ammonium' ? 'ammonia' : `${k.name} ${a.name}`;
      const e = salts.find((x) => x.name === name);
      if (e) e.mol += share;
      else salts.push({ name, mol: share });
    }
  }
  const solutes = [...salts, ...neutrals];
  for (const k in c.mol) {
    const s = SUB.get(k);
    if (s && c.mol[k] > 1e-9) solutes.push({ name: lc(s.name), mol: c.mol[k] });
  }
  solutes.sort((a, b) => b.mol - a.mol);
  const top = solutes[0]?.mol ?? 0;
  const shown = solutes.filter((p) => p.mol >= top * 0.04).slice(0, 2);

  const orgs = Object.keys(c.org).filter((k) => c.org[k] > 1e-9).sort((a, b) => c.org[b] - c.org[a]).map((k) => lc(SUB.get(k)?.name ?? k));
  const parts: string[] = [];
  const hasWater = c.W * 18.015 > 0.05;
  const molOnly = shown.length > 0 && shown.every((p) => Object.keys(c.mol).some((k) => lc(SUB.get(k)?.name ?? k) === p.name));
  if (shown.length) {
    const names = shown.map((p) => p.name).join(' and ');
    const lone = shown.length === 1 && water && aq.V > 0 ? conc(shown[0].mol / aq.V) : '';
    if (molOnly && hasWater) parts.push(`${names}–water mixture`);
    else if (molOnly || /acid( \(.*\))?$/.test(shown[shown.length - 1].name) || /^(ammonia)$/.test(names)) parts.push(`${lone ? `${lone} ` : ''}${names}${molOnly ? '' : ' solution'}`);
    else parts.push(`${lone ? `${lone} ` : ''}${names} solution`);
  } else if (hasWater) parts.push('water');
  if (orgs.length) parts.push(`${orgs.slice(0, 2).join(' and ')} layer`);

  const solids: string[] = [];
  // largest amount first, so the label names the main products rather than whatever sorts first alphabetically
  for (const k of Object.keys(c.solids).sort((a, b) => (c.solids[b].n + c.solids[b].nl) - (c.solids[a].n + c.solids[a].nl))) {
    const e = c.solids[k];
    const s = SUB.get(k);
    if (!s) continue;
    const melt = e.nl / Math.max(1e-30, e.n + e.nl);
    if (e.nl > 1e-9 && melt >= 0.5) solids.push(`molten ${lc(s.name)}`);
    else if (e.nl > 1e-9 && melt >= 0.01) solids.push(`partly molten ${lc(s.name)} (${Math.round(melt * 100)} % liquid)`);
    else if (e.n > 1e-9) solids.push(`${lc(s.name)} ${e.susp > 0.3 && (hasWater || orgs.length > 0) ? 'precipitate' : e.area >= 5 ? 'powder' : e.area >= 2 ? 'crystals' : 'solid'}`);
  }
  const sol = solids.slice(0, 2).join(' and ');
  const liquid = parts.join(' over ');
  const out = sol && liquid ? `${sol} in ${liquid}` : sol || liquid;
  const txt = out.length > 90 ? `${out.slice(0, 88)}…` : out;
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}
