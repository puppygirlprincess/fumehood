import { OXIDES, OXIDE_ID } from './elementchem';
import { HALIDES } from './halogens';
import type { ClassicSpec } from './classics';
import type { Substance } from './types';

// Gap-filling families. Everything here is generated for substances that no other rule uses yet, so the hand-written and
// element-by-element rules always win:
//   binary sulfides, carbides, nitrides and hydrides: burning, acid, water, chlorination;
//   ionic halides: displacement by a more reactive halogen;
//   organic homologues, hydrolyses and oxidations that the functional-group rules left out.

export interface MetalInfo {
  ion: string;
  n: number;
  E: number;
}

const NUM = (n: number) => (n === 1 ? '' : Number.isInteger(n) ? String(n) : String(+n.toFixed(2)));
const GAS_DHF: Record<string, number> = { SO2: -296.8, CO2: -393.5, N2: 0, water: -241.8, H2S: -20.6, NH3: -45.9, CH4: -74.6, H2: 0, hcl: -92.3 };
const X2REF: Record<string, string> = { F: 'g:F2', Cl: 'g:Cl2', Br: 'org:bromine', I: 's:I2' };
const X2ID: Record<string, string> = { F: 'F2', Cl: 'Cl2', Br: 'bromine', I: 'I2' };
const ORDER = ['I', 'Br', 'Cl', 'F'];

function atomsOf(q: Substance): Record<string, number> | undefined {
  if (q.atoms) return q.atoms;
  if (/[()·.]/.test(q.formula)) return undefined;
  const out: Record<string, number> = {};
  for (const m of q.formula.matchAll(/([A-Z][a-z]?)([₀-₉]*)/g)) {
    const n = m[2] ? Number([...m[2]].map((c) => '₀₁₂₃₄₅₆₇₈₉'.indexOf(c)).join('')) : 1;
    out[m[1]] = (out[m[1]] ?? 0) + n;
  }
  return Object.keys(out).length ? out : undefined;
}

export function familyRules(subs: Map<string, Substance>, metalOf: (el: string) => MetalInfo | undefined, used: Set<string>): ClassicSpec[] {
  const out: ClassicSpec[] = [];
  const have = new Set<string>();
  const phase = (id: string) => ({ s: 's', l: 'org', g: 'g' }[subs.get(id)!.state]);
  const ref = (id: string) => `${phase(id)}:${id}`;
  const f = (id: string) => subs.get(id)!.formula;
  const dHf = (id: string) => (subs.get(id)?.state === 'g' || id in GAS_DHF ? GAS_DHF[id] ?? subs.get(id)!.dHf : subs.get(id)!.dHf);
  const push = (r: ClassicSpec) => {
    if (have.has(r.id)) return;
    have.add(r.id);
    out.push(r);
  };
  type T = { ref: string; nu: number; order?: number };
  const mk = (id: string, name: string, equation: string, reactants: T[], products: T[], k: number, Tr: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
    push({ id, name, equation, reactants, products, k, T: Tr, Ea, kind: 'redox', ...extra } as ClassicSpec);

  // ── binary compounds of sulfur, carbon, nitrogen and hydrogen ─────────────
  for (const c of subs.values()) {
    if (c.state !== 's' || used.has(c.id)) continue;
    const at = atomsOf(c);
    if (!at) continue;
    const keys = Object.keys(at);
    if (keys.length !== 2) continue;
    const X = keys.find((k) => k === 'S' || k === 'C' || k === 'N' || k === 'H');
    const M = keys.find((k) => k !== X);
    if (!X || !M || ['S', 'C', 'N', 'H', 'O', 'P', 'Cl', 'Br', 'I', 'F'].includes(M)) continue;
    const a = at[M];
    const b = at[X];
    const row = OXIDES.find((o) => o.el === M);
    const oxId = OXIDE_ID[M];
    const metal = metalOf(M);
    const nm = c.name;
    // burning
    if (row && oxId && subs.has(oxId)) {
      const oxUnits = a / row.nM;
      const o2 = (oxUnits * row.nO + (X === 'S' ? 2 * b : X === 'C' ? 2 * b : X === 'H' ? b / 2 : 0)) / 2;
      const prod: T[] = [{ ref: `s:${oxId}`, nu: oxUnits }];
      let gasH = 0;
      if (X === 'S') { prod.push({ ref: 'g:SO2', nu: b }); gasH = b * GAS_DHF.SO2; }
      if (X === 'C') { prod.push({ ref: 'g:CO2', nu: b }); gasH = b * GAS_DHF.CO2; }
      if (X === 'N') { prod.push({ ref: 'g:N2', nu: b / 2 }); }
      if (X === 'H') { prod.push({ ref: 'g:water', nu: b / 2 }); gasH = (b / 2) * GAS_DHF.water; }
      const dH = oxUnits * dHf(oxId) + gasH - c.dHf;
      if (dH < -20) {
        mk(`fb_${c.id}`, `${nm} burning`, `${c.formula} + ${NUM(o2)}O₂ → …`, [{ ref: `s:${c.id}`, nu: 1 }, { ref: 'g:O2', nu: o2, order: 1 }], prod, 0.02,
          X === 'S' ? 800 : X === 'H' ? 600 : X === 'N' ? 1200 : 1400, 150, { kmax: 0.05, ignitable: true, dry: true, kind: 'combustion', heatFraction: 0.3, flame: X === 'S' ? '#5b7cff' : '#ffa43a' });
      }
    }
    // acids and water
    if (metal) {
      const na = metal.n * a;
      if (X === 'S' && na === 2 * b && metal.E < 0.05 && subs.has('H2S')) {
        mk(`fa_${c.id}`, `${nm} and acid`, `${c.formula} + ${2 * b}H⁺ → ${NUM(a)}${metal.ion} + ${NUM(b)}H₂S`, [{ ref: `s:${c.id}`, nu: 1 }, { ref: 'aq:H+', nu: 2 * b, order: 1 }],
          [{ ref: `aq:${metal.ion}`, nu: a }, { ref: 'g:H2S', nu: b }], 3e-3 * Math.exp(-metal.E * 3), 298.15, 45, { explain: 'A metal sulfide dissolves in acid, giving off rotten-egg hydrogen sulfide gas.' });
        if (metal.E < -2.2) {
          mk(`fw_${c.id}`, `${nm} and water`, `${c.formula} + ${2 * b}H₂O → ${NUM(a)}${metal.ion} + ${2 * b}OH⁻ + ${NUM(b)}H₂S`, [{ ref: `s:${c.id}`, nu: 1 }, { ref: 'aq:H2O', nu: 2 * b }],
            [{ ref: `aq:${metal.ion}`, nu: a }, { ref: 'aq:OH-', nu: 2 * b }, { ref: 'g:H2S', nu: b }], 0.03, 298.15, 35, { kmax: 0.5, explain: 'The sulfide of a very reactive metal hydrolyses in water, releasing hydrogen sulfide.' });
        }
      }
      if (X === 'H' && a === 1 && metal.n === b && metal.E < 0.05) {
        mk(`fa_${c.id}`, `${nm} and acid`, `${c.formula} + ${b}H⁺ → ${metal.ion} + ${b}H₂`, [{ ref: `s:${c.id}`, nu: 1 }, { ref: 'aq:H+', nu: b, order: 1 }], [{ ref: `aq:${metal.ion}`, nu: 1 }, { ref: 'g:H2', nu: b }], 0.02, 298.15, 35, { kmax: 1 });
        if (metal.E < -1.9) {
          mk(`fw_${c.id}`, `${nm} and water`, `${c.formula} + ${b}H₂O → ${metal.ion} + ${b}OH⁻ + ${b}H₂`, [{ ref: `s:${c.id}`, nu: 1 }, { ref: 'aq:H2O', nu: b }],
            [{ ref: `aq:${metal.ion}`, nu: 1 }, { ref: 'aq:OH-', nu: b }, { ref: 'g:H2', nu: b }], 0.05, 298.15, 30, { kmax: 1, hotspot: 0.2, kind: 'water-metal', explain: 'An ionic hydride reacts violently with water, releasing hydrogen.' });
        }
      }
      if (X === 'N' && na === 3 * b && metal.E < -0.3) {
        mk(`fa_${c.id}`, `${nm} and acid`, `${c.formula} + ${4 * b}H⁺ → ${NUM(a)}${metal.ion} + ${NUM(b)}NH₄⁺`, [{ ref: `s:${c.id}`, nu: 1 }, { ref: 'aq:H+', nu: 4 * b, order: 1 }],
          [{ ref: `aq:${metal.ion}`, nu: a }, { ref: 'aq:NH4+', nu: b }], 1e-3, 298.15, 50);
        if (metal.E < -1.5) {
          mk(`fw_${c.id}`, `${nm} and water`, `${c.formula} + ${3 * b}H₂O → ${NUM(a)}${metal.ion} + ${3 * b}OH⁻ + ${NUM(b)}NH₃`, [{ ref: `s:${c.id}`, nu: 1 }, { ref: 'aq:H2O', nu: 3 * b }],
            [{ ref: `aq:${metal.ion}`, nu: a }, { ref: 'aq:OH-', nu: 3 * b }, { ref: 'g:NH3', nu: b }], 0.01, 298.15, 45, { kmax: 0.3, explain: 'An ionic nitride hydrolyses in water, giving ammonia.' });
        }
      }
      if (X === 'C' && na === 4 * b && metal.E < -0.3 && subs.has('CH4')) {
        mk(`fa_${c.id}`, `${nm} and acid`, `${c.formula} + ${4 * b}H⁺ → ${NUM(a)}${metal.ion} + ${NUM(b)}CH₄`, [{ ref: `s:${c.id}`, nu: 1 }, { ref: 'aq:H+', nu: 4 * b, order: 1 }],
          [{ ref: `aq:${metal.ion}`, nu: a }, { ref: 'g:CH4', nu: b }], 1e-3, 298.15, 50);
      }
    }
    // chlorination to the covalent halide (the way titanium carbide, zirconium nitride and the like are processed)
    const hal = [...subs.values()].filter((q) => {
      const qa = atomsOf(q);
      return !!qa && Object.keys(qa).length === 2 && qa[M] === 1 && qa.Cl !== undefined;
    });
    if (hal.length) {
      const h = hal.sort((p, q) => atomsOf(q)!.Cl - atomsOf(p)!.Cl)[0];
      const v = atomsOf(h)!.Cl;
      const prod: T[] = [{ ref: ref(h.id), nu: a }];
      let extra = 0;
      let cl2 = (a * v) / 2;
      if (X === 'S') prod.push({ ref: 's:S', nu: b });
      else if (X === 'C') prod.push({ ref: 's:C', nu: b });
      else if (X === 'N') prod.push({ ref: 'g:N2', nu: b / 2 });
      else { prod.push({ ref: 'g:hcl', nu: b }); extra = GAS_DHF.hcl * b; cl2 += b / 2; }
      const solidX = X === 'S' || X === 'C' ? 0 : 0;
      const dH = a * h.dHf + extra + solidX - c.dHf;
      if (dH < -40 && subs.has('Cl2')) {
        mk(`fc_${c.id}`, `${nm} and chlorine`, `${c.formula} + ${NUM(cl2)}Cl₂ → ${NUM(a)}${h.formula} + …`, [{ ref: `s:${c.id}`, nu: 1 }, { ref: 'g:Cl2', nu: cl2, order: 1 }], prod, 0.01,
          X === 'H' ? 450 : 900, 100, { kmax: 0.15, kind: 'halogenation', dry: true, flame: '#ffe9b0', hotspot: 0.15, explain: 'Heated in chlorine the compound is converted to the volatile chloride of the metal.' });
      }
    }
  }

  // ── ionic halides: a more reactive halogen displaces the less reactive one ─
  for (const c of subs.values()) {
    if (c.state !== 's' || used.has(c.id)) continue;
    const at = atomsOf(c);
    if (!at) continue;
    const keys = Object.keys(at);
    if (keys.length !== 2) continue;
    const X = keys.find((k) => ORDER.includes(k));
    const M = keys.find((k) => k !== X);
    if (!X || !M || ORDER.includes(M) || ['H', 'O', 'S', 'N', 'C', 'P'].includes(M)) continue;
    const a = at[M];
    const b = at[X];
    for (const Y of ORDER) {
      if (ORDER.indexOf(Y) <= ORDER.indexOf(X)) continue;
      const prod = [...subs.values()].find((q) => {
        const qa = atomsOf(q);
        return q.state === 's' && qa && Object.keys(qa).length === 2 && qa[M] === a && qa[Y] === b;
      });
      if (!prod || !subs.has(X2ID[Y]) || !subs.has(X2ID[X])) continue;
      const dH = prod.dHf + (b / 2) * (X === 'Br' ? 0 : 0) - c.dHf;
      if (dH > -15) continue;
      mk(`fd_${c.id}_${Y}`, `${c.name} and ${subs.get(X2ID[Y])!.name.toLowerCase()}`, `${c.formula} + ${NUM(b / 2)}${Y}₂ → ${prod.formula} + ${NUM(b / 2)}${X}₂`,
        [{ ref: `s:${c.id}`, nu: 1 }, { ref: X2REF[Y], nu: b / 2, order: 1 }], [{ ref: `s:${prod.id}`, nu: 1 }, { ref: X2REF[X], nu: b / 2 }], 0.004, 400, 60,
        { kmax: 0.2, dry: true, explain: 'A more reactive halogen takes the place of a less reactive one in its salt.' });
    }
  }
  void HALIDES;

  // ── organic and other extras ──────────────────────────────────────────────
  const has = (...ids: string[]) => ids.every((i) => subs.has(i));
  const R = (id: string, name: string, eq: string, r: [string, number, number?][], p: [string, number][], k: number, Tr: number, Ea: number, extra: Partial<ClassicSpec> = {}) =>
    mk(id, name, eq, r.map(([rf, nu, order]) => ({ ref: rf, nu, order })), p.map(([rf, nu]) => ({ ref: rf, nu })), k, Tr, Ea, extra);
  for (const [from, to] of [['propyne', 'propene'], ['butyne', 'butene'], ['heptene', 'heptane'], ['octene', 'octane'], ['cyclohexanone', 'cyclohexanol'], ['pentanone3', 'pentanol3'], ['hexanone', 'hexanol2']] as const) {
    if (!has(from, to, 'Ni')) continue;
    R(`xhydrog_${from}`, `${subs.get(from)!.name} hydrogenated`, `${f(from)} + H₂ → ${f(to)}`, [[ref(from), 1, 1], ['g:H2', 1, 1]], [[ref(to), 1]], 0.02, 400, 60, { catalysts: [{ ref: 's:Ni', nu: 0, order: 1 }], kmax: 0.5 });
  }
  for (const [alc, alk] of [['hexanol', 'hexene'], ['heptanol', 'heptene'], ['octanol', 'octene'], ['isopropanol', 'propene'], ['butan2ol', 'butene']] as const) {
    if (!has(alc, alk)) continue;
    R(`xdehyd_${alc}`, `${subs.get(alc)!.name} dehydrated`, `${f(alc)} → ${f(alk)} + H₂O (conc. H₂SO₄)`, [[ref(alc), 1, 1]], [[ref(alk), 1], ['aq:H2O', 1]], 1e-3, 443, 100,
      { catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 1 }], kind: 'dehydration', explain: 'Hot concentrated sulfuric acid removes water from an alcohol, leaving the alkene.' });
  }
  if (has('ethylene_glycol', 'oxalic')) R('xoxid_glycol', 'Ethylene glycol oxidised to oxalic acid', '5 C₂H₆O₂ + 8 MnO₄⁻ + 24 H⁺ → 5 (COOH)₂ + 8 Mn²⁺ + 22 H₂O', [[ref('ethylene_glycol'), 5, 1], ['aq:MnO4-', 8, 1], ['aq:H+', 24, 1]], [[ref('oxalic'), 5], ['aq:Mn2+', 8], ['aq:H2O', 22]], 2e-4, 298.15, 55);
  if (has('propylene_glycol', 'lactic')) R('xoxid_pglycol', 'Propylene glycol oxidised to lactic acid', '5 C₃H₈O₂ + 4 MnO₄⁻ + 12 H⁺ → 5 C₃H₆O₃ + 4 Mn²⁺ + 11 H₂O', [[ref('propylene_glycol'), 5, 1], ['aq:MnO4-', 4, 1], ['aq:H+', 12, 1]], [[ref('lactic'), 5], ['aq:Mn2+', 4], ['aq:H2O', 11]], 2e-4, 298.15, 55);
  if (has('formic', 'CO')) R('xformic_dehyd', 'Formic acid dehydrated by sulfuric acid', 'HCOOH → CO + H₂O', [[ref('formic'), 1, 1]], [['g:CO', 1], ['aq:H2O', 1]], 1e-3, 380, 90, { catalysts: [{ ref: 'mol:h2so4', nu: 0, order: 1 }], kind: 'dehydration', explain: 'The laboratory route to carbon monoxide: hot concentrated sulfuric acid takes the water from formic acid.' });
  if (has('chloroform')) R('xchloroform_oh', 'Chloroform and hydroxide', 'CHCl₃ + 4 OH⁻ → HCOO⁻ + 3 Cl⁻ + 2 H₂O', [[ref('chloroform'), 1, 1], ['aq:OH-', 4, 1]], [['aq:HCOO-', 1], ['aq:Cl-', 3], ['aq:H2O', 2]], 3e-7, 298.15, 80, { explain: 'Hot alkali slowly hydrolyses chloroform to formate.' });
  if (has('acetonitrile', 'acetic')) R('xnitrile_hyd', 'Acetonitrile hydrolysed', 'CH₃CN + 2 H₂O + H⁺ → CH₃COOH + NH₄⁺', [[ref('acetonitrile'), 1, 1], ['aq:H2O', 2], ['aq:H+', 1, 1]], [['aq:CH3COOH', 1], ['aq:NH4+', 1]], 1e-8, 298.15, 80, { explain: 'A nitrile is hydrolysed by hot acid to the carboxylic acid and ammonium.' });
  if (has('urea')) R('xurea_hyd', 'Urea hydrolysing', 'CO(NH₂)₂ + H₂O → 2 NH₃ + CO₂', [[ref('urea'), 1, 1], ['aq:H2O', 1]], [['g:NH3', 2], ['g:CO2', 1]], 1e-5, 400, 90, { kind: 'decomposition', explain: 'Hot, or with the enzyme urease, urea breaks down to ammonia and carbon dioxide.' });
  if (has('kmno4', 'glycerol', 'k2co3', 'mn2o3')) {
    R('xglycerol_kmno4', 'Glycerol and potassium permanganate', '14 KMnO₄ + 4 C₃H₈O₃ → 7 K₂CO₃ + 7 Mn₂O₃ + 5 CO₂ + 16 H₂O', [['s:kmno4', 14], [ref('glycerol'), 4, 1]], [['s:k2co3', 7], ['s:mn2o3', 7], ['g:CO2', 5], ['g:water', 16]], 5e-4, 298.15, 70,
      { kmax: 0.3, kind: 'combustion', ignitable: false, heatFraction: 0.7, hotspot: 0.3, flame: '#c58cff', dry: true, explain: 'Permanganate and glycerol: nothing for a minute, then smoke, a purple flame and fire. The reaction heats itself until it runs away.' });
  }
  if (has('p2s5', 'H2S')) R('xp2s5_water', 'Phosphorus(V) sulfide and water', 'P₂S₅ + 8 H₂O → 2 H₃PO₄ + 5 H₂S', [['s:p2s5', 1], ['aq:H2O', 8]], [['aq:H3PO4', 2], ['g:H2S', 5]], 0.02, 298.15, 45, { kmax: 0.5, explain: 'Hydrolyses to phosphoric acid and hydrogen sulfide, which is why it smells of rotten eggs in damp air.' });
  if (has('C2H2', 'C', 'H2')) R('xethyne_decomp', 'Acetylene decomposing', 'C₂H₂ → 2 C + H₂', [['g:C2H2', 1, 1]], [['s:C', 2], ['g:H2', 1]], 1e-3, 900, 180, { kind: 'decomposition', dry: true, heatFraction: 1, explain: 'Acetylene is endothermic: it carries 227 kJ/mol of stored energy, so hot or compressed it can fall apart into soot and hydrogen without any air. This is why it is dissolved in acetone in cylinders.' });
  if (has('C2H2', 'C', 'O2')) R('xethyne_sooty', 'Acetylene burning with too little air', '2 C₂H₂ + O₂ → 4 C + 2 H₂O', [['g:C2H2', 2, 1], ['g:O2', 1, 1]], [['s:C', 4], ['g:water', 2]], 0.02, 700, 120, { kind: 'combustion', ignitable: true, kmax: 0.1, flame: '#ffb347', heatFraction: 0.5, explain: 'In a flame short of oxygen acetylene leaves soot: the yellow, smoky flame.' });
  if (has('mno2', 'Cl2')) R('xmno2_hcl', 'Manganese dioxide and hydrochloric acid', 'MnO₂ + 4 H⁺ + 2 Cl⁻ → Mn²⁺ + Cl₂ + 2 H₂O', [['s:mno2', 1], ['aq:H+', 4, 1], ['aq:Cl-', 2, 1]], [['aq:Mn2+', 1], ['g:Cl2', 1], ['aq:H2O', 2]], 1e-4, 350, 70, { explain: 'The old way to make chlorine: warm concentrated hydrochloric acid and manganese dioxide.' });
  return out;
}
