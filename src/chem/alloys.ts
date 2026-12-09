import type { ClassicSpec } from './classics';
import type { Hazard, Substance } from './types';

// Metal + metal: amalgams, gallium alloys, the common engineering alloys and the intermetallics. Mercury and gallium wet
// and dissolve many metals at room temperature (gold in mercury, aluminium in gallium); the rest alloy once the lower-melting
// metal is molten. An alloy is modelled as a 1:1 compound that melts low, and it keeps the reactivity of its active metal:
// alkali-metal and aluminium amalgams split water, zinc amalgam dissolves in acid, and heating an amalgam drives the mercury off.

const EN: Record<string, number> = {
  Li: 0.98, Na: 0.93, K: 0.82, Rb: 0.82, Cs: 0.79, Mg: 1.31, Ca: 1.0, Sr: 0.95, Ba: 0.89, Be: 1.57, Al: 1.61, Ga: 1.81, In: 1.78, Tl: 1.62,
  Sn: 1.96, Pb: 2.33, Bi: 2.02, Sb: 2.05, Cd: 1.69, Zn: 1.65, Hg: 2.0, Cu: 1.9, Ag: 1.93, Au: 2.54, Fe: 1.83, Co: 1.88, Ni: 1.91,
  Mn: 1.55, Cr: 1.66, Ti: 1.54, Pd: 2.2, Pt: 2.28,
};
const IDS = Object.keys(EN);
/** Standard potentials of metals that are not in the reactivity table, for deciding which partner stays behind. */
const EXTRA_E: Record<string, number> = { Hg: 0.85, Ga: -0.53, Bi: 0.3, Sb: 0.2, Pt: 1.2, Pd: 0.95, Ti: -1.6, Be: -1.85 };

const set = (s: string) => new Set(s.split(' '));
const HEAVY_ALKALI = set('Na K Rb Cs');
const HG_OK = set('Li Na K Rb Cs Mg Ca Sr Ba Al Ga In Tl Sn Pb Bi Cd Zn Cu Ag Au Pd Pt Sb');
const GA_OK = set('Al In Sn Zn Bi Cd Pb Hg Ag Au Cu Mg Na K Tl Pd Pt Li');
const ALKALI_PARTNERS = set('Na K Rb Cs Hg Tl Pb Sn Bi Sb Cd Au Ga In');
const LI_PARTNERS = set('Al Mg Sn Pb Bi Sb Ag Au Zn Cd Ga In Hg Tl');
const MGCA_PARTNERS = set('Al Zn Cu Ni Sn Pb Bi Sb Ag Au Cd In Ga Tl Hg Pd Pt Mg Ca');
const SRBA_PARTNERS = set('Al Pb Sn Zn Cd Hg Sb Bi');
const BULK = set('Al Zn Cu Ag Au Sn Pb Bi Cd In Ni Co Fe Mn Cr Ti Pd Pt Sb Tl');
const NO = new Set(
  ('Fe-Pb Fe-Bi Fe-Cd Fe-Ag Fe-In Fe-Tl Fe-Cu Co-Pb Co-Bi Co-Cd Co-Ag Co-Cu Ni-Pb Ni-Bi Ni-Ag Cu-Pb Cu-Cr Al-Pb Al-Bi Al-Cd Al-Tl Pb-Zn ' +
    'Ti-Pb Ti-Bi Ti-Cd Cr-Pb Cr-Bi Cr-Cd Cr-Ag Cr-Sn Mn-Pb Cd-Ti Bi-Fe').split(' ').map((p) => p.split('-').sort().join('-')),
);
const key = (a: string, b: string) => [a, b].sort().join('-');

export function alloyPair(a: string, b: string): boolean {
  if (a === b || !(a in EN) || !(b in EN)) return false;
  // the partner of whichever of the two is in the role set
  const via = (role: Set<string>, partners: Set<string>): boolean | undefined => {
    if (!role.has(a) && !role.has(b)) return undefined;
    const o = role.has(a) ? b : a;
    return partners.has(o) || (role.has(a) && role.has(b));
  };
  if (a === 'Hg' || b === 'Hg') return HG_OK.has(a === 'Hg' ? b : a);
  if (a === 'Ga' || b === 'Ga') return GA_OK.has(a === 'Ga' ? b : a);
  const r = via(HEAVY_ALKALI, ALKALI_PARTNERS) ?? via(set('Li'), LI_PARTNERS) ?? via(set('Mg Ca'), MGCA_PARTNERS) ?? via(set('Sr Ba'), SRBA_PARTNERS);
  if (r !== undefined) return r;
  return BULK.has(a) && BULK.has(b) && !NO.has(key(a, b));
}

const NAMED: Record<string, [string, string]> = {
  'Cu-Zn': ['Brass', '#c9a44a'], 'Cu-Sn': ['Bronze', '#a8743a'], 'Pb-Sn': ['Solder (tin–lead)', '#aeb2b6'], 'Ag-Au': ['Electrum', '#e0c868'],
  'Cr-Ni': ['Nichrome', '#9aa0a6'], 'Fe-Ni': ['Invar (iron–nickel)', '#9a9d9f'], 'Cu-Ni': ['Cupronickel', '#c9b79a'], 'Al-Mg': ['Magnalium', '#cfd2d6'],
  'Al-Cu': ['Duralumin (aluminium–copper)', '#c4c6c8'], 'K-Na': ['NaK (sodium–potassium alloy)', '#c4c9cf'], 'Ga-In': ['Gallium–indium eutectic', '#c4c8cc'],
  'Au-Cu': ['Rose gold', '#d9a089'], 'Ag-Cu': ['Sterling silver', '#cfd0d1'], 'Pb-Sb': ['Type metal (lead–antimony)', '#8d9096'], 'Sb-Sn': ['Britannia metal', '#b9bcc0'],
  'Bi-Sn': ['Fusible alloy (bismuth–tin)', '#b0b3b8'], 'Au-Pd': ['White gold', '#dcd6c0'], 'Cd-Sn': ['Cadmium–tin solder', '#a8abb0'], 'Ni-Ti': ['Nitinol', '#a8aaa8'],
  'Al-Ni': ['Nickel aluminide', '#aeb0b0'], 'Al-Zn': ['Zinc–aluminium alloy', '#b9bec3'], 'Mg-Zn': ['Magnesium–zinc alloy', '#c8cbce'], 'Fe-Sn': ['Tinplate alloy (iron–tin)', '#9a9d9f'],
  'Fe-Zn': ['Galvanising alloy (iron–zinc)', '#9fa4a8'], 'Au-Ag': ['Electrum', '#e0c868'],
};
const BAD = set('Hg Pb Cd Tl Be');

/** Short element name from a substance name such as "Copper turnings". */
const shortName = (s: Substance) => s.name.split(' ')[0];

export interface AlloyDef {
  id: string;
  a: string;
  b: string;
}
export function alloyList(have: (id: string) => boolean): AlloyDef[] {
  const out: AlloyDef[] = [];
  for (let i = 0; i < IDS.length; i++) {
    for (let j = i + 1; j < IDS.length; j++) {
      const [a, b] = [IDS[i], IDS[j]].sort();
      if (have(a) && have(b) && alloyPair(a, b)) out.push({ id: `alloy_${a}_${b}`, a, b });
    }
  }
  return out;
}

const hazardsOf = (...s: Substance[]): Hazard[] => [...new Set(s.flatMap((x) => x.hazards))].filter((h) => h !== 'flammable' || s.some((x) => x.hazards.includes('flammable')));

export function alloySubstances(all: Substance[]): Substance[] {
  const by = new Map(all.map((s) => [s.id, s]));
  const out: Substance[] = [];
  for (const { id, a, b } of alloyList((x) => by.has(x))) {
    const A = by.get(a)!;
    const B = by.get(b)!;
    const named = NAMED[key(a, b)];
    const hg = a === 'Hg' || b === 'Hg';
    const ga = a === 'Ga' || b === 'Ga';
    const other = hg ? (a === 'Hg' ? B : A) : A;
    const name = named ? named[0] : hg ? `${shortName(other)} amalgam` : `${shortName(A)}–${shortName(B)} alloy`;
    const dEN = (EN[a] ?? 1.8) - (EN[b] ?? 1.8);
    const mp = hg ? 250 : ga ? 290 : Math.round(0.85 * ((A.mp ?? 900) + (B.mp ?? 900)) / 2);
    out.push({
      id, name, formula: `${a}${b}`, state: 's', mm: A.mm + B.mm,
      density: (A.mm + B.mm) / (A.mm / (A.density ?? 8) + B.mm / (B.density ?? 8)),
      cp: A.cp + B.cp, dHf: -Math.min(60, 12 + 20 * dEN * dEN), mp,
      color: named ? named[1] : hg ? '#b9bfc6' : '#aeb2b7', form: 'lump', classes: ['metal'], hazards: hazardsOf(A, B), tier: 'B', hidden: true,
      notes: hg ? `${other.name} dissolved in mercury: a silvery paste or liquid. Heating drives the mercury off again.` : ga ? `Gallium wets the metal and creeps along its grain boundaries, softening and embrittling it.` : `Made by melting the two metals together. Heat of formation estimated.`,
    });
  }
  // iron carbide: the hard phase in steel and cast iron
  if (by.has('Fe') && by.has('C')) {
    out.push({ id: 'fe3c', name: 'Iron carbide (cementite)', formula: 'Fe₃C', state: 's', mm: 179.55, density: 7.69, cp: 105, dHf: 25, mp: 1500, color: '#6a6d72', form: 'lump', classes: ['metal'], hazards: [], tier: 'B', hidden: true, notes: 'The hard phase that carbon makes in iron: steel and cast iron.' });
  }
  return out;
}

export interface MetalInfo {
  ion: string;
  n: number;
  E: number;
  kAcid: number;
  EaAcid: number;
  kWater?: number;
  hotspot?: number;
  flame?: string;
}

export function alloyRules(subs: Map<string, Substance>, metalOf: (el: string) => MetalInfo | undefined): ClassicSpec[] {
  const out: ClassicSpec[] = [];
  const ph = (id: string) => ({ s: 's', l: 'org', g: 'g' }[subs.get(id)!.state]);
  const ref = (id: string) => `${ph(id)}:${id}`;
  const T = (r: string, nu: number, order?: number) => ({ ref: r, nu, order });
  const eOf = (x: string) => metalOf(x)?.E ?? EXTRA_E[x];
  for (const { id, a, b } of alloyList((x) => subs.has(x))) {
    if (!subs.has(id)) continue;
    const al = subs.get(id)!;
    const hg = a === 'Hg' || b === 'Hg';
    const ga = a === 'Ga' || b === 'Ga';
    const other = hg ? (a === 'Hg' ? b : a) : ga ? (a === 'Ga' ? b : a) : '';
    const lowMp = Math.min(subs.get(a)!.mp ?? 900, subs.get(b)!.mp ?? 900);
    // ── forming the alloy ──
    let k = 0.02, Tr = Math.max(350, lowMp), Ea = 60, extra: Partial<ClassicSpec> = { dry: true, kmax: 1 };
    if (hg) {
      Tr = 298.15; Ea = 15; extra = { kmax: 2 };
      if (HEAVY_ALKALI.has(other) || other === 'Li') { k = 0.5; extra = { kmax: 5, hotspot: 0.25, flame: '#ffd9a0' }; }
      else if (['Ca', 'Sr', 'Ba'].includes(other)) k = 0.1;
      else if (['Zn', 'Cd', 'Sn', 'Pb', 'Bi', 'In', 'Tl', 'Ga'].includes(other)) k = 0.03;
      else if (other === 'Au') k = 0.02;
      else if (other === 'Ag') k = 0.008;
      else if (other === 'Al' || other === 'Mg') k = 0.004;
      else k = 5e-4; // Cu, Pd, Pt, Sb: slow
    } else if (ga) {
      Tr = 303; Ea = 20; extra = { kmax: 2 };
      k = ['Al', 'In', 'Sn', 'Zn', 'Bi', 'Cd'].includes(other) ? 0.03 : ['Na', 'K', 'Li', 'Mg'].includes(other) ? 0.05 : 0.003;
    }
    const ra = hg ? (a === 'Hg' ? 'org:Hg' : ref(a)) : ref(a);
    const rb = hg ? (b === 'Hg' ? 'org:Hg' : ref(b)) : ref(b);
    const nm = (x: string) => subs.get(x)!.formula;
    out.push({
      id, name: `${al.name} forming`, equation: `${nm(a)} + ${nm(b)} → ${al.formula}`, reactants: [T(ra, 1), T(rb, 1)], products: [T(`s:${id}`, 1)],
      k, T: Tr, Ea, kind: 'redox', explain: al.notes, ...extra,
    } as ClassicSpec);
    // heating an amalgam drives the mercury off again
    if (hg) {
      const solid = other;
      out.push({
        id: `alloydec_${id}`, name: `${al.name} heated`, equation: `${al.formula} → ${nm(solid)} + Hg`, reactants: [T(`s:${id}`, 1, 1)], products: [T(ref(solid), 1), T('org:Hg', 1)],
        k: 0.004, T: 650, Ea: 100, kind: 'decomposition', dry: true, kmax: 0.1,
        explain: 'Mercury boils away below the melting point of the metal it held, which is how gold amalgam is refined. The vapour is toxic.',
      } as ClassicSpec);
    }
    // ── reactivity of the active metal, with the other metal left behind ──
    for (const [x, y] of [[a, b], [b, a]]) {
      const mi = metalOf(x);
      const ey = eOf(y);
      if (!mi || ey === undefined || ey <= mi.E || mi.E > -0.3) continue;
      const keep = [T(ref(y), 1)];
      const water = x === 'Al' && (y === 'Hg' || y === 'Ga') ? 0.03 : mi.kWater ? mi.kWater * 0.6 : 0;
      if (water > 0) {
        out.push({
          id: `alloywater_${id}_${x}`, name: `${al.name} and water`, equation: `${al.formula} + ${mi.n}H₂O → ${mi.ion} + ${mi.n}OH⁻ + ${mi.n / 2}H₂ + ${y}`,
          reactants: [T(`s:${id}`, 1), T('aq:H2O', mi.n)], products: [T(`aq:${mi.ion}`, 1), T('aq:OH-', mi.n), T('g:H2', mi.n / 2), ...keep],
          k: water, T: 298.15, Ea: 25, kmax: 2, kind: 'water-metal', hotspot: (mi.hotspot ?? 0) * 0.3, flame: mi.flame,
          explain: x === 'Al' ? `${y === 'Hg' ? 'Mercury' : 'Gallium'} keeps stripping the oxide skin off the aluminium, so it reacts with water like an alkali metal and gives hydrogen.` : `The active metal in the alloy reacts with water while the ${y} is left behind.`,
        } as ClassicSpec);
      }
      if (mi.kAcid > 0) {
        out.push({
          id: `alloyacid_${id}_${x}`, name: `${al.name} in acid`, equation: `${al.formula} + ${mi.n}H⁺ → ${mi.ion} + ${mi.n / 2}H₂ + ${y}`,
          reactants: [T(`s:${id}`, 1), T('aq:H+', mi.n, 1)], products: [T(`aq:${mi.ion}`, 1), T('g:H2', mi.n / 2), ...keep],
          k: mi.kAcid * 1.5, T: 298.15, Ea: mi.EaAcid, kind: 'acid-metal', hotspot: mi.hotspot, flame: mi.flame,
        } as ClassicSpec);
      }
    }
  }
  // nickel aluminide burns without air: the two metals combine with a flash
  const na = out.find((r) => r.id === 'alloy_Al_Ni');
  if (na) Object.assign(na, { k: 0.05, T: 900, Ea: 120, kind: 'thermite', ignitable: true, heatFraction: 0.6, flame: '#fff2c0', kmax: 0.5, explain: 'Nickel and aluminium combine with a flash, a self-sustaining reaction once started.' });
  // steel: iron takes up carbon in the furnace
  if (subs.has('fe3c') && subs.has('Fe') && subs.has('C')) {
    out.push({
      id: 'alloy_fe3c', name: 'Iron taking up carbon', equation: '3Fe + C → Fe₃C', reactants: [T('s:Fe', 3), T('s:C', 1)], products: [T('s:fe3c', 1)],
      k: 0.01, T: 1300, Ea: 150, kind: 'redox', dry: true, kmax: 0.1, explain: 'Hot iron dissolves carbon: with a little it is steel, with a lot cast iron.',
    } as ClassicSpec);
  }
  return out;
}
