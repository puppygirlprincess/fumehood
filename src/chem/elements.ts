import type { Hazard, Substance } from './types';

// The rest of the periodic table. Elements that already have a hand-written entry in substances.ts are skipped
// (hydrogen, helium, carbon, nitrogen, oxygen, chlorine, argon, bromine, iodine, phosphorus and the common metals).
// Every other element from beryllium to oganesson is generated from this table: atomic mass, density, melting and
// boiling point, molar heat capacity at 25 °C, colour and group. Values are for the bulk element at room conditions
// (CRC Handbook); for the artificial elements past fermium they are predictions or estimates.

export type Group =
  | 'Alkali metals' | 'Alkaline earths' | 'Transition metals' | 'Lanthanides' | 'Post-transition metals'
  | 'Metalloids' | 'Nonmetals' | 'Halogens' | 'Noble gases' | 'Actinides' | 'Superheavy elements';

// Z, id, name, mass, density g/mL, melting K, boiling K, Cp J/(mol·K), colour, group, extra
type Row = [number, string, string, number, number, number, number, number, string, Group, ('l' | 'g' | 'r' | 'tox' | 'harm' | 'wr' | 'fl')[]?];

const TM: Group = 'Transition metals';
const LN: Group = 'Lanthanides';
const AC: Group = 'Actinides';
const SH: Group = 'Superheavy elements';
const PT: Group = 'Post-transition metals';

const ROWS: Row[] = [
  [4, 'Be', 'Beryllium', 9.0122, 1.85, 1560, 2742, 16.4, '#b9bcbf', 'Alkaline earths', ['tox']],
  [5, 'B', 'Boron', 10.81, 2.34, 2349, 4200, 11.1, '#3a3330', 'Metalloids'],
  [9, 'F2', 'Fluorine', 37.997, 0, 53.5, 85.0, 31.3, '#dfe8a8', 'Halogens', ['g', 'tox']],
  [10, 'Ne', 'Neon', 20.18, 0, 24.56, 27.07, 20.79, '#ffd0c0', 'Noble gases', ['g']],
  [21, 'Sc', 'Scandium', 44.956, 2.99, 1814, 3109, 25.5, '#c8c9c9', TM],
  [22, 'Ti', 'Titanium', 47.867, 4.506, 1941, 3560, 25.0, '#aeb0b3', TM],
  [23, 'V', 'Vanadium', 50.942, 6.0, 2183, 3680, 24.9, '#9ea3a8', TM],
  [24, 'Cr', 'Chromium', 51.996, 7.15, 2180, 2944, 23.4, '#b4b8bb', TM],
  [25, 'Mn', 'Manganese', 54.938, 7.21, 1519, 2334, 26.3, '#a8a9ab', TM],
  [27, 'Co', 'Cobalt', 58.933, 8.9, 1768, 3200, 24.8, '#9aa0a8', TM],
  [32, 'Ge', 'Germanium', 72.63, 5.323, 1211, 3106, 23.3, '#8b8f94', 'Metalloids'],
  [33, 'As', 'Arsenic (grey)', 74.922, 5.727, 1090, 1093, 24.6, '#6b6d70', 'Metalloids', ['tox']],
  [34, 'Se', 'Selenium (grey)', 78.971, 4.81, 494, 958, 25.4, '#4d4a4a', 'Nonmetals', ['tox']],
  [36, 'Kr', 'Krypton', 83.798, 0, 115.8, 119.9, 20.79, '#e8e0f0', 'Noble gases', ['g']],
  [37, 'Rb', 'Rubidium', 85.468, 1.532, 312.5, 961, 31.1, '#c9ccd0', 'Alkali metals', ['wr', 'fl']],
  [38, 'Sr', 'Strontium', 87.62, 2.64, 1050, 1655, 26.4, '#d4d5cf', 'Alkaline earths', ['wr', 'fl']],
  [39, 'Y', 'Yttrium', 88.906, 4.472, 1799, 3609, 26.5, '#c2c5c8', TM],
  [40, 'Zr', 'Zirconium', 91.224, 6.52, 2128, 4682, 25.4, '#b3b7ba', TM],
  [41, 'Nb', 'Niobium', 92.906, 8.57, 2750, 5017, 24.6, '#a2a8ae', TM],
  [42, 'Mo', 'Molybdenum', 95.95, 10.28, 2896, 4912, 24.1, '#a9adb2', TM],
  [44, 'Ru', 'Ruthenium', 101.07, 12.37, 2607, 4423, 24.1, '#b0b3b6', TM],
  [45, 'Rh', 'Rhodium', 102.906, 12.41, 2237, 3968, 25.0, '#c4c7ca', TM],
  [46, 'Pd', 'Palladium', 106.42, 12.02, 1828, 3236, 26.0, '#c9ccce', TM],
  [48, 'Cd', 'Cadmium', 112.414, 8.65, 594.2, 1040, 26.0, '#b1b6bd', TM, ['tox']],
  [49, 'In', 'Indium', 114.818, 7.31, 429.7, 2345, 26.7, '#a9aeb4', PT],
  [51, 'Sb', 'Antimony', 121.76, 6.697, 903.8, 1860, 25.2, '#a3a7ad', 'Metalloids', ['harm']],
  [52, 'Te', 'Tellurium', 127.6, 6.24, 722.7, 1261, 25.7, '#8d9094', 'Metalloids', ['harm']],
  [54, 'Xe', 'Xenon', 131.293, 0, 161.4, 165.0, 20.79, '#d8e0ff', 'Noble gases', ['g']],
  [55, 'Cs', 'Caesium', 132.905, 1.93, 301.6, 944, 32.2, '#d9c27d', 'Alkali metals', ['wr', 'fl']],
  [56, 'Ba', 'Barium', 137.327, 3.51, 1000, 2118, 28.1, '#c4c7bf', 'Alkaline earths', ['wr', 'fl', 'tox']],
  [57, 'La', 'Lanthanum', 138.905, 6.162, 1193, 3737, 27.1, '#bfc2c4', LN],
  [58, 'Ce', 'Cerium', 140.116, 6.77, 1068, 3716, 26.9, '#bcbfc1', LN],
  [59, 'Pr', 'Praseodymium', 140.908, 6.77, 1208, 3793, 27.2, '#c0c3b8', LN],
  [60, 'Nd', 'Neodymium', 144.242, 7.01, 1297, 3347, 27.5, '#bbbdb8', LN],
  [62, 'Sm', 'Samarium', 150.36, 7.52, 1345, 2067, 29.5, '#bcbfc1', LN],
  [63, 'Eu', 'Europium', 151.964, 5.244, 1099, 1802, 27.7, '#c4c2b4', LN],
  [64, 'Gd', 'Gadolinium', 157.25, 7.9, 1585, 3546, 37.0, '#c0c3c6', LN],
  [65, 'Tb', 'Terbium', 158.925, 8.23, 1629, 3503, 28.9, '#bec1c3', LN],
  [66, 'Dy', 'Dysprosium', 162.5, 8.55, 1680, 2840, 28.2, '#bdc0c2', LN],
  [67, 'Ho', 'Holmium', 164.93, 8.795, 1734, 2993, 27.2, '#c2c0b6', LN],
  [68, 'Er', 'Erbium', 167.259, 9.066, 1802, 3141, 28.1, '#c3bfbb', LN],
  [69, 'Tm', 'Thulium', 168.934, 9.321, 1818, 2223, 27.0, '#bfc1c2', LN],
  [70, 'Yb', 'Ytterbium', 173.045, 6.9, 1097, 1469, 26.7, '#c1c3c0', LN],
  [71, 'Lu', 'Lutetium', 174.967, 9.841, 1925, 3675, 26.9, '#bfc2c4', LN],
  [72, 'Hf', 'Hafnium', 178.49, 13.31, 2506, 4876, 25.7, '#a6a9ac', TM],
  [73, 'Ta', 'Tantalum', 180.948, 16.69, 3290, 5731, 25.4, '#8f979f', TM],
  [74, 'W', 'Tungsten', 183.84, 19.25, 3695, 5828, 24.3, '#80858a', TM],
  [75, 'Re', 'Rhenium', 186.207, 21.02, 3459, 5869, 25.5, '#8f9296', TM],
  [76, 'Os', 'Osmium', 190.23, 22.59, 3306, 5285, 24.7, '#7f8a95', TM, ['tox']],
  [77, 'Ir', 'Iridium', 192.217, 22.56, 2719, 4701, 25.1, '#c6c9cc', TM],
  [78, 'Pt', 'Platinum', 195.084, 21.45, 2041, 4098, 25.9, '#d4d6d8', TM],
  [80, 'Hg', 'Mercury', 200.592, 13.534, 234.3, 629.9, 27.98, '#c9ced3', TM, ['l', 'tox']],
  [81, 'Tl', 'Thallium', 204.38, 11.85, 577, 1746, 26.3, '#a5a9b0', PT, ['tox']],
  [83, 'Bi', 'Bismuth', 208.98, 9.78, 544.6, 1837, 25.5, '#c9b8b0', PT],
  // radioactive: masses are those of the isotope the stock is made of
  [43, 'Tc', 'Technetium-99', 98.906, 11.0, 2430, 4538, 24.3, '#8c9096', TM, ['r']],
  [61, 'Pm', 'Promethium-147', 146.915, 7.26, 1315, 3273, 27.1, '#bcbfc1', LN, ['r']],
  [84, 'Po', 'Polonium-210', 209.983, 9.196, 527, 1235, 26.4, '#8a8f95', PT, ['r', 'tox']],
  [85, 'At', 'Astatine-210', 209.987, 6.4, 575, 610, 25.0, '#4a4147', 'Halogens', ['r']],
  [86, 'Rn', 'Radon-222', 222.018, 0, 202, 211.5, 20.79, '#c8d8ff', 'Noble gases', ['g', 'r']],
  [87, 'Fr', 'Francium-223', 223.02, 1.87, 300, 950, 31.0, '#d0c8a0', 'Alkali metals', ['r', 'wr']],
  [88, 'Ra', 'Radium-226', 226.025, 5.5, 973, 2010, 27.0, '#d6d8d0', 'Alkaline earths', ['r', 'wr', 'tox']],
  [89, 'Ac', 'Actinium-227', 227.028, 10.07, 1500, 3500, 27.2, '#b9c0c8', AC, ['r']],
  [90, 'Th', 'Thorium-232', 232.038, 11.72, 2023, 5061, 26.2, '#9ea3a6', AC, ['r']],
  [91, 'Pa', 'Protactinium-231', 231.036, 15.37, 1841, 4300, 27.0, '#a6abb0', AC, ['r']],
  [92, 'U', 'Uranium (natural)', 238.029, 19.1, 1405, 4404, 27.7, '#7e8286', AC, ['r', 'tox']],
  [93, 'Np', 'Neptunium-237', 237.048, 20.45, 917, 4273, 29.5, '#8f9499', AC, ['r']],
  [94, 'Pu', 'Plutonium-239', 239.052, 19.84, 912.5, 3505, 35.5, '#9a9ea3', AC, ['r', 'tox']],
  [95, 'Am', 'Americium-241', 241.057, 13.67, 1449, 2880, 25.5, '#c9ccd0', AC, ['r']],
  [96, 'Cm', 'Curium-244', 244.063, 13.51, 1613, 3383, 27.0, '#c3c6ca', AC, ['r']],
  [97, 'Bk', 'Berkelium-247', 247.07, 14.78, 1259, 2900, 27.0, '#c0c3c7', AC, ['r']],
  [98, 'Cf', 'Californium-252', 252.082, 15.1, 1173, 1743, 27.0, '#c0c3c7', AC, ['r']],
  [99, 'Es', 'Einsteinium-253', 253.085, 8.84, 1133, 1269, 27.0, '#bfc2c6', AC, ['r']],
  [100, 'Fm', 'Fermium-257', 257.095, 9.7, 1800, 2000, 27.0, '#bfc2c6', AC, ['r']],
  [101, 'Md', 'Mendelevium-258', 258.098, 10.3, 1100, 1800, 27.0, '#bfc2c6', AC, ['r']],
  [102, 'No', 'Nobelium-259', 259.101, 9.9, 1100, 1800, 27.0, '#bfc2c6', AC, ['r']],
  [103, 'Lr', 'Lawrencium-266', 266.12, 14.4, 1900, 3200, 27.0, '#bfc2c6', AC, ['r']],
  [104, 'Rf', 'Rutherfordium-267', 267.12, 17.0, 2400, 5800, 26.0, '#a0a4a8', SH, ['r']],
  [105, 'Db', 'Dubnium-268', 268.13, 21.6, 2800, 5000, 26.0, '#a0a4a8', SH, ['r']],
  [106, 'Sg', 'Seaborgium-269', 269.13, 23.5, 3000, 5500, 26.0, '#a0a4a8', SH, ['r']],
  [107, 'Bh', 'Bohrium-270', 270.13, 26.9, 3000, 5500, 26.0, '#a0a4a8', SH, ['r']],
  [108, 'Hs', 'Hassium-277', 277.15, 28.6, 3000, 5500, 26.0, '#a0a4a8', SH, ['r']],
  [109, 'Mt', 'Meitnerium-278', 278.16, 27.0, 2500, 4500, 26.0, '#a0a4a8', SH, ['r']],
  [110, 'Ds', 'Darmstadtium-281', 281.16, 26.0, 2000, 4000, 26.0, '#a0a4a8', SH, ['r']],
  [111, 'Rg', 'Roentgenium-282', 282.17, 22.0, 1500, 3000, 26.0, '#c9b68a', SH, ['r']],
  [112, 'Cn', 'Copernicium-285', 285.18, 14.0, 283, 340, 26.0, '#a8acb0', SH, ['r', 'l']],
  [113, 'Nh', 'Nihonium-286', 286.18, 16.0, 700, 1400, 26.0, '#a0a4a8', SH, ['r']],
  [114, 'Fl', 'Flerovium-289', 289.19, 14.0, 200, 380, 26.0, '#a8acb0', SH, ['r', 'l']],
  [115, 'Mc', 'Moscovium-290', 290.2, 13.5, 670, 1400, 26.0, '#a0a4a8', SH, ['r']],
  [116, 'Lv', 'Livermorium-293', 293.2, 12.9, 710, 1085, 26.0, '#a0a4a8', SH, ['r']],
  [117, 'Ts', 'Tennessine-294', 294.21, 7.2, 700, 883, 26.0, '#6e656a', SH, ['r']],
  [118, 'Og', 'Oganesson-294', 294.21, 4.9, 325, 450, 26.0, '#a6a0b0', SH, ['r']],
];

/** Elements with a different id in the hand-written list: symbol → substance id. */
export const ELEMENT_ALIAS: Record<string, string> = {
  H: 'H2', He: 'He', Li: 'Li', C: 'graphite', N: 'N2', O: 'O2', Na: 'Na', Mg: 'Mg', Al: 'Al', Si: 'Si', P: 'P_red', S: 'S', Cl: 'Cl2', Ar: 'Ar',
  K: 'K', Ca: 'Ca', Fe: 'Fe', Ni: 'Ni', Cu: 'Cu', Zn: 'Zn', Ga: 'Ga', Br: 'bromine', Ag: 'Ag', Sn: 'Sn', I: 'I2', Au: 'Au', Pb: 'Pb',
};

/** The element a generated substance is made of: id → symbol. */
export const ELEMENT_OF: Record<string, string> = {};

const HAZARD: Record<string, Hazard> = { tox: 'toxic', harm: 'harmful', wr: 'water-reactive', fl: 'flammable', r: 'radioactive' };

export function elementSubstances(existing: Set<string>): Substance[] {
  const out: Substance[] = [];
  for (const [Z, id, name, mm, density, mp, bp, cp, color, group, ex = []] of ROWS) {
    if (existing.has(id)) continue;
    const gas = ex.includes('g');
    const liquid = ex.includes('l');
    const sym = id === 'F2' ? 'F' : id;
    ELEMENT_OF[id] = sym;
    const hazards = ex.filter((e) => HAZARD[e]).map((e) => HAZARD[e]);
    const radioactive = ex.includes('r');
    const s: Substance = {
      id,
      name,
      formula: gas && id === 'F2' ? 'F₂' : id,
      state: gas ? 'g' : liquid ? 'l' : 's',
      mm,
      cp,
      dHf: 0,
      mp,
      bp,
      color,
      classes: gas ? ['gas'] : group === 'Metalloids' || group === 'Nonmetals' ? ['nonmetal', 'material'] : ['metal'],
      hazards,
      tier: 'B',
      atoms: { [sym]: id === 'F2' ? 2 : 1 },
      element: { Z, group: radioactive ? 'Radioactive' : group, radioactive },
    };
    if (gas) {
      s.dHfGas = 0;
    } else {
      s.density = density;
      if (!liquid) s.form = 'lump';
      else {
        s.miscible = false;
        s.dHfGas = id === 'Hg' ? 61.38 : 40;
        if (id === 'Hg') s.antoine = { A: 7.975, B: 3255.6, C: 278 };
      }
    }
    if (id === 'Hg') s.notes = 'The only metal that is liquid at room temperature. Its vapour is toxic; it dissolves silver and gold.';
    if (id === 'Rn') s.notes = 'A radioactive noble gas, seven and a half times denser than air. It decays to polonium and lead.';
    if (radioactive && !s.notes) s.notes = 'Radioactive. Put a Geiger counter near it.';
    out.push(s);
  }
  return out;
}
