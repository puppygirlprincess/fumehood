import type { Substance } from './types';

// Chemistry of the elements as a table: what each element becomes when it burns in air (its oxide, and the
// temperature at which a lump or powder ignites), and how the metals behave in water and acid (their aqueous ion,
// standard potential and reaction speeds). The substances, species and reaction rules are generated from it
// (substances.ts, aqueous-data.ts, reactions.ts), so every element has a real fate. Thermochemistry is from the NBS and
// CRC tables; values for the rarer elements (lanthanides, actinides) are rounded and approximate.

export interface OxideRow {
  el: string;
  nM: number;
  nO: number;
  /** Enthalpy of formation per formula unit, kJ/mol. */
  dHf: number;
  density: number;
  mp: number;
  /** Ignition temperature in air for powder or small lumps, K. */
  ait: number;
  flame?: string;
  /** Burning speed scale. */
  speed?: number;
  hazards?: Substance['hazards'];
}

// el, nM, nO, dHf, density, mp, ait, flame
const o = (el: string, nM: number, nO: number, dHf: number, density: number, mp: number, ait: number, flame?: string, speed?: number, hazards?: Substance['hazards']): OxideRow => ({ el, nM, nO, dHf, density, mp, ait, flame, speed, hazards });

export const OXIDES: OxideRow[] = [
  o('Li', 2, 1, -597.9, 2.01, 1711, 450, '#ff3b3b', 3), o('Na', 2, 1, -414.2, 2.27, 1405, 390, '#ffb22e', 4), o('K', 2, 1, -363.0, 2.35, 1013, 335, '#c58cff', 5),
  o('Rb', 2, 1, -339.0, 4.0, 773, 320, '#b8284e', 5), o('Cs', 2, 1, -346.0, 4.65, 763, 300, '#7a8cff', 5),
  o('Be', 1, 1, -609.4, 3.01, 2820, 1100, '#ffffff', 1, ['toxic']), o('Mg', 1, 1, -601.6, 3.58, 3098, 746, '#ffffff', 6), o('Ca', 1, 1, -634.9, 3.34, 2886, 800, '#ff7a3a', 2),
  o('Sr', 1, 1, -592.0, 4.7, 2804, 500, '#ff3a3a', 2), o('Ba', 1, 1, -548.0, 5.72, 2286, 500, '#9be36b', 2, ['toxic']), o('Ra', 1, 1, -523.0, 5.0, 2200, 500, '#ff4d6a', 2, ['radioactive']),
  o('B', 2, 3, -1273.5, 2.46, 723, 1000, '#7cff9a', 1), o('Al', 2, 3, -1675.7, 3.95, 2345, 1100, '#fff2c0', 2), o('Ga', 2, 3, -1089.1, 6.44, 2066, 900),
  o('In', 2, 3, -925.8, 7.18, 2183, 1000, '#ff3a5a'), o('Tl', 2, 3, -390.4, 9.65, 970, 700, undefined, 1, ['toxic']),
  o('Sc', 2, 3, -1908.8, 3.86, 2712, 800), o('Y', 2, 3, -1905.3, 5.01, 2698, 800),
  o('Ti', 1, 2, -944.0, 4.23, 2130, 1200, '#ffffff', 2), o('Zr', 1, 2, -1100.6, 5.68, 2988, 900, '#ffffff', 2), o('Hf', 1, 2, -1144.7, 9.68, 3031, 1000, '#ffffff'),
  o('V', 2, 5, -1550.6, 3.36, 947, 1000), o('Nb', 2, 5, -1899.5, 4.6, 1785, 1100), o('Ta', 2, 5, -2046.0, 8.2, 2150, 1100),
  o('Cr', 2, 3, -1139.7, 5.22, 2708, 1300), o('Mo', 1, 3, -745.1, 4.69, 1068, 900), o('W', 1, 3, -842.9, 7.16, 1746, 900), o('Mn', 3, 4, -1387.8, 4.86, 1840, 800),
  o('Re', 2, 7, -1240.1, 6.1, 570, 900), o('Fe', 2, 3, -824.2, 5.24, 1838, 900, '#ffb347'), o('Co', 3, 4, -891.0, 6.11, 1160, 900),
  o('Ni', 1, 1, -239.7, 6.67, 2230, 1100), o('Cu', 1, 1, -157.3, 6.31, 1599, 900, '#4fd18a'), o('Zn', 1, 1, -350.5, 5.61, 2248, 800, '#bfe3ff'),
  o('Cd', 1, 1, -258.4, 8.15, 1832, 800, '#ff8a3a', 2, ['toxic']), o('Sn', 1, 2, -577.6, 6.95, 1903, 900), o('Pb', 1, 1, -217.3, 9.53, 1161, 900, '#9bb8ff', 1, ['toxic']),
  o('Ge', 1, 2, -580.0, 4.23, 1389, 900), o('As', 2, 3, -657.4, 3.74, 586, 900, '#e0f0ff', 1, ['toxic']), o('Sb', 2, 3, -708.0, 5.2, 928, 900, '#e0f0ff', 1, ['harmful']),
  o('Bi', 2, 3, -573.9, 8.9, 1090, 900, '#9bd0ff'), o('Se', 1, 2, -225.4, 3.95, 611, 600, '#6aa8ff', 1, ['toxic']), o('Te', 1, 2, -322.6, 6.0, 1006, 700, '#6aa8ff'),
  o('La', 2, 3, -1791.6, 6.51, 2588, 440, '#ffffff', 2), o('Ce', 1, 2, -1088.7, 7.22, 2673, 440, '#ffd08a', 2), o('Pr', 2, 3, -1809.9, 7.07, 2583, 500), o('Nd', 2, 3, -1807.9, 7.24, 2593, 500),
  o('Sm', 2, 3, -1823.0, 8.35, 2603, 500), o('Eu', 2, 3, -1651.4, 7.42, 2623, 400, '#ff9a8a'), o('Gd', 2, 3, -1819.7, 7.41, 2693, 800), o('Tb', 2, 3, -1865.2, 8.33, 2683, 800),
  o('Dy', 2, 3, -1863.4, 7.8, 2681, 800), o('Ho', 2, 3, -1881.1, 8.41, 2688, 800), o('Er', 2, 3, -1897.9, 8.64, 2688, 800), o('Tm', 2, 3, -1889.3, 8.6, 2613, 800),
  o('Yb', 2, 3, -1814.5, 9.17, 2708, 700), o('Lu', 2, 3, -1878.2, 9.42, 2763, 800),
  o('Fr', 2, 1, -330.0, 3.0, 700, 300, '#d0c8a0', 5, ['radioactive']), o('Ac', 2, 3, -1756.0, 9.2, 2400, 500, undefined, 1, ['radioactive']), o('Np', 1, 2, -1074.0, 11.1, 2820, 500, undefined, 1, ['radioactive']),
  o('Cm', 2, 3, -1684.0, 11.7, 2540, 500, undefined, 1, ['radioactive']), o('Cf', 2, 3, -1650.0, 8.4, 2000, 500, undefined, 1, ['radioactive']), o('Es', 2, 3, -1650.0, 8.0, 2000, 500, undefined, 1, ['radioactive']),
  o('Tc', 2, 7, -1126.0, 3.5, 392, 400, undefined, 1, ['radioactive']), o('Pm', 2, 3, -1900.0, 6.8, 2580, 500, undefined, 1, ['radioactive']), o('Po', 1, 2, -250.0, 8.9, 773, 400, undefined, 1, ['radioactive', 'toxic']),
  o('Pa', 2, 5, -2250.0, 8.0, 2100, 500, undefined, 1, ['radioactive']), o('Bk', 1, 2, -1030.0, 10.0, 2000, 500, undefined, 1, ['radioactive']),
  o('Th', 1, 2, -1226.4, 10.0, 3623, 800, '#ffffff', 2, ['radioactive']), o('U', 3, 8, -3574.8, 8.38, 1900, 500, '#ffd38a', 3, ['radioactive', 'toxic']), o('Pu', 1, 2, -1056.0, 11.5, 2663, 430, '#ffd38a', 3, ['radioactive', 'toxic']),
];

export interface IonRow {
  el: string;
  ion: string;
  n: number;
  /** Enthalpy of formation of the aqueous ion, kJ/mol. */
  dHf: number;
  /** Standard potential M^n+/M, V. */
  E: number;
  /** Rate constant with 1 M acid at 25 °C (per unit surface) and its activation energy, kJ/mol. */
  kAcid: number;
  Ea: number;
  /** Rate with water, if it reacts. */
  kWater?: number;
  mass: number;
  lambda: number;
  name: string;
}

const ion = (el: string, ionId: string, n: number, dHf: number, E: number, kAcid: number, Ea: number, mass: number, name: string, kWater?: number): IonRow => ({ el, ion: ionId, n, dHf, E, kAcid, Ea, kWater, mass, lambda: 60 + 4 * n, name });

/** Metals added to the reactivity series (those already in reactions.ts are not repeated). */
export const IONS: IonRow[] = [
  ion('Sc', 'Sc3+', 3, -614.2, -2.08, 0.01, 30, 44.96, 'scandium ion', 5e-5), ion('Y', 'Y3+', 3, -723.4, -2.37, 0.02, 30, 88.91, 'yttrium ion', 1e-4),
  ion('La', 'La3+', 3, -707.1, -2.38, 0.03, 28, 138.91, 'lanthanum ion', 3e-4), ion('Ce', 'Ce3+', 3, -696.2, -2.34, 0.03, 28, 140.12, 'cerium(III) ion', 2e-4),
  ion('Pr', 'Pr3+', 3, -706.0, -2.35, 0.03, 28, 140.91, 'praseodymium ion', 2e-4), ion('Nd', 'Nd3+', 3, -696.2, -2.32, 0.03, 28, 144.24, 'neodymium ion', 2e-4),
  ion('Sm', 'Sm3+', 3, -690.0, -2.3, 0.03, 28, 150.36, 'samarium ion', 3e-4), ion('Eu', 'Eu3+', 3, -605.0, -1.99, 0.05, 25, 151.96, 'europium ion', 2e-3),
  ion('Gd', 'Gd3+', 3, -686.0, -2.28, 0.03, 28, 157.25, 'gadolinium ion', 1e-4), ion('Tb', 'Tb3+', 3, -682.8, -2.31, 0.03, 28, 158.93, 'terbium ion', 1e-4),
  ion('Dy', 'Dy3+', 3, -699.0, -2.29, 0.03, 28, 162.5, 'dysprosium ion', 1e-4), ion('Ho', 'Ho3+', 3, -707.0, -2.33, 0.03, 28, 164.93, 'holmium ion', 1e-4),
  ion('Er', 'Er3+', 3, -705.4, -2.32, 0.03, 28, 167.26, 'erbium ion', 1e-4), ion('Tm', 'Tm3+', 3, -697.9, -2.32, 0.03, 28, 168.93, 'thulium ion', 1e-4),
  ion('Yb', 'Yb3+', 3, -674.5, -2.22, 0.03, 28, 173.05, 'ytterbium ion', 1e-3), ion('Lu', 'Lu3+', 3, -665.0, -2.28, 0.03, 28, 174.97, 'lutetium ion', 1e-4),
  ion('Th', 'Th4+', 4, -769.0, -1.83, 1e-4, 50, 232.04, 'thorium ion'), ion('U', 'U4+', 4, -591.2, -1.38, 2e-4, 50, 238.03, 'uranium(IV) ion'),
  ion('Fr', 'Fr+', 1, -255.0, -2.92, 0.8, 20, 223.02, 'francium ion', 0.4), ion('Ac', 'Ac3+', 3, -700.0, -2.13, 0.03, 28, 227.03, 'actinium ion', 2e-4),
  ion('Np', 'Np4+', 4, -556.9, -1.3, 5e-4, 45, 237.05, 'neptunium(IV) ion'), ion('Cm', 'Cm3+', 3, -615.0, -2.06, 1e-3, 40, 244.06, 'curium ion'),
  ion('Pm', 'Pm3+', 3, -690.0, -2.3, 0.03, 28, 145, 'promethium ion'), ion('Bk', 'Bk3+', 3, -601.0, -2.0, 1e-3, 40, 247.07, 'berkelium ion'),
  ion('Cf', 'Cf3+', 3, -590.0, -1.95, 1e-3, 40, 252.08, 'californium ion'), ion('Es', 'Es3+', 3, -590.0, -1.98, 1e-3, 40, 253.08, 'einsteinium ion'),
  ion('Pu', 'Pu3+', 3, -591.5, -2.0, 1e-3, 40, 239.05, 'plutonium(III) ion'), ion('Am', 'Am3+', 3, -616.7, -2.07, 1e-3, 40, 241.06, 'americium ion'),
  ion('Mn', 'Mn2+', 2, -220.75, -1.18, 2e-4, 45, 54.94, 'manganese(II) ion'), ion('Co', 'Co2+', 2, -58.2, -0.28, 5e-6, 50, 58.93, 'cobalt(II) ion'),
  ion('Cr', 'Cr2+', 2, -143.5, -0.91, 3e-6, 60, 52.0, 'chromium(II) ion'), ion('In', 'In3+', 3, -105.0, -0.34, 1e-6, 55, 114.82, 'indium ion'),
  ion('Tl', 'Tl+', 1, -5.4, -0.34, 1e-6, 55, 204.38, 'thallium(I) ion'),
];

/** Substance id of each element's oxide (filled in when substances are built). */
export const OXIDE_ID: Record<string, string> = {};
/** Ids of the oxides generated here (the others were already hand-written). */
export const GENERATED_OXIDES = new Set<string>();

const sub = (n: number) => (n > 1 ? String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d]) : '');
const AMASS: Record<string, number> = {
  Li: 6.94, Na: 22.99, K: 39.1, Rb: 85.47, Cs: 132.91, Be: 9.012, Mg: 24.305, Ca: 40.08, Sr: 87.62, Ba: 137.33, Ra: 226.03, B: 10.81, Al: 26.98, Ga: 69.72, In: 114.82, Tl: 204.38,
  Sc: 44.96, Y: 88.91, Ti: 47.87, Zr: 91.22, Hf: 178.49, V: 50.94, Nb: 92.91, Ta: 180.95, Cr: 52.0, Mo: 95.95, W: 183.84, Mn: 54.94, Re: 186.21, Fe: 55.845, Co: 58.93, Ni: 58.69,
  Cu: 63.55, Zn: 65.38, Cd: 112.41, Sn: 118.71, Pb: 207.2, Ge: 72.63, As: 74.92, Sb: 121.76, Bi: 208.98, Se: 78.97, Te: 127.6, La: 138.91, Ce: 140.12, Pr: 140.91, Nd: 144.24,
  Sm: 150.36, Eu: 151.96, Gd: 157.25, Tb: 158.93, Dy: 162.5, Ho: 164.93, Er: 167.26, Tm: 168.93, Yb: 173.05, Lu: 174.97, Th: 232.04, U: 238.03, Pu: 239.05, Fr: 223.02, Ac: 227.03, Np: 237.05, Cm: 244.06, Cf: 252.08, Es: 253.08, Tc: 98.0, Pm: 145.0, Po: 209.0, Pa: 231.04, Bk: 247.07, O: 16.0,
};

/** Oxide substances that do not exist yet. Also fills OXIDE_ID by matching existing substances on their atoms. */
export function oxideSubstances(existing: Substance[]): Substance[] {
  const out: Substance[] = [];
  const ids = new Set(existing.map((s) => s.id));
  for (const r of OXIDES) {
    const hit = existing.find((s) => s.state === 's' && s.atoms && Object.keys(s.atoms).length === 2 && s.atoms[r.el] === r.nM && s.atoms.O === r.nO);
    if (hit) {
      OXIDE_ID[r.el] = hit.id;
      continue;
    }
    let id = `${r.el}${r.nM > 1 ? r.nM : ''}O${r.nO > 1 ? r.nO : ''}`.toLowerCase();
    if (existing.some((s) => s.id === id && s.state === 's' && s.classes.includes('oxide'))) {
      OXIDE_ID[r.el] = id;
      continue;
    }
    if (ids.has(id)) id += '_ox';
    ids.add(id);
    OXIDE_ID[r.el] = id;
    GENERATED_OXIDES.add(id);
    out.push({
      id, name: `${existing.find((s) => s.id === r.el)?.name.replace(/ \(.*\)$/, '').replace(/ (filings|turnings)$/, '') ?? r.el} oxide`, formula: `${r.el}${sub(r.nM)}O${sub(r.nO)}`,
      state: 's', mm: r.nM * AMASS[r.el] + r.nO * AMASS.O, density: r.density, cp: 30 * (r.nM + r.nO), dHf: r.dHf, mp: r.mp,
      color: '#d8d4cc', form: 'powder', classes: ['oxide'], hazards: r.hazards ?? [], tier: 'B', hidden: true, atoms: { [r.el]: r.nM, O: r.nO },
    });
  }
  return out;
}
