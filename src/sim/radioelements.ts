import type { Nuclide } from './radiation';

// The radioactive elements. Each stock element is made of one chosen isotope (or, for the weakly radioactive natural
// ones, a mix); this table says which nuclides it contains, what they emit and what they decay into. Half-lives and
// energies are rounded literature values; for the heaviest artificial elements (Z > 105) they are approximate.
// Decay chains are collapsed: a parent atom becomes a single final atom (usually lead or bismuth) plus the helium
// from its alpha particles, and the daughters' gamma rays are folded into the parent where they dominate the
// readings of a real sample (radium and uranium in equilibrium with their daughters).

const YEAR = 365.25 * 86400;
const DAY = 86400;
const H = 3600;

const nu = (id: string, name: string, half: number, emissions: Nuclide['emissions'], note: string, neutrons?: number): Nuclide => ({ id, name, half, emissions, act0: 0, note, neutrons });
const A = (E: number, y = 1) => ({ kind: 'alpha' as const, E, y });
const B = (E: number, y = 1) => ({ kind: 'beta' as const, E, y });
const G = (E: number, y = 1) => ({ kind: 'gamma' as const, E, y });

export const ELEMENT_NUCLIDES: Record<string, Nuclide> = {
  tc99: nu('tc99', 'Technetium-99', 2.111e5 * YEAR, [B(0.294)], 'A pure, soft beta emitter: the long-lived waste of nuclear medicine.'),
  pm147: nu('pm147', 'Promethium-147', 2.62 * YEAR, [B(0.225)], 'A soft beta emitter once used in luminous paint.'),
  po210: nu('po210', 'Polonium-210', 138.376 * DAY, [A(5.304)], 'A pure alpha emitter. One gram gives off about 140 W of heat, enough to glow red.'),
  at210: nu('at210', 'Astatine-210', 8.1 * H, [G(1.181, 0.99)], 'Gone in hours, and the rarest element on Earth.'),
  rn222: nu('rn222', 'Radon-222 (with daughters)', 3.8235 * DAY, [A(5.49), A(6.0), B(1.0), G(0.352, 0.36), G(0.609, 0.45)], 'A heavy radioactive gas that seeps from rock and settles in cellars.'),
  fr223: nu('fr223', 'Francium-223', 22 * 60, [B(1.1, 0.99), G(0.05, 0.35)], 'The most unstable of the first 101 elements: half of it is gone in 22 minutes.'),
  ra226: nu('ra226', 'Radium-226 (with daughters)', 1600 * YEAR, [A(4.78), A(6.0), B(1.5), G(0.609, 0.45), G(1.764, 0.15)], 'Glows faintly in the dark. Its daughters (radon, bismuth) give most of the gamma rays.'),
  ac227: nu('ac227', 'Actinium-227', 21.77 * YEAR, [B(0.045, 0.98), A(5.9)], 'Beta decays, with alpha-emitting daughters.'),
  th232: nu('th232', 'Thorium-232', 1.405e10 * YEAR, [A(4.01)], 'Alpha emitter, nearly stable on human timescales: thorium is as old as the Earth.'),
  pa231: nu('pa231', 'Protactinium-231', 32760 * YEAR, [A(5.01), G(0.027, 0.1)], 'Alpha emitter from the uranium-235 chain.'),
  u238: nu('u238', 'Uranium-238 (with daughters)', 4.468e9 * YEAR, [A(4.2), B(2.27), G(1.001, 0.0084)], 'Alpha emitter, with a hard beta from its protactinium daughter. Dense: it shields itself well.'),
  u235: nu('u235', 'Uranium-235', 7.04e8 * YEAR, [A(4.4), G(0.186, 0.57)], 'The fissile isotope, 0.72 % of natural uranium.'),
  np237: nu('np237', 'Neptunium-237', 2.144e6 * YEAR, [A(4.77), G(0.0865, 0.13)], 'Alpha emitter.'),
  pu239: nu('pu239', 'Plutonium-239', 24110 * YEAR, [A(5.15)], 'Alpha emitter that warms itself by about 2 W per kilogram. Toxic if inhaled.'),
  cm244: nu('cm244', 'Curium-244', 18.1 * YEAR, [A(5.8)], 'Alpha emitter, hot enough to power space probes.'),
  bk247: nu('bk247', 'Berkelium-247', 1380 * YEAR, [A(5.7)], 'Alpha emitter.'),
  cf252: nu('cf252', 'Californium-252', 2.645 * YEAR, [A(6.1), G(0.043, 0.0001)], 'An alpha emitter that also fissions spontaneously, giving off 2.3 million neutrons per second per microgram. A compact neutron source: put chemicals near it.', 0.1165),
  es253: nu('es253', 'Einsteinium-253', 20.47 * DAY, [A(6.63)], 'Alpha emitter.'),
  fm257: nu('fm257', 'Fermium-257', 100.5 * DAY, [A(6.52)], 'Alpha emitter.'),
  md258: nu('md258', 'Mendelevium-258', 51.5 * DAY, [A(6.79)], 'Alpha emitter.'),
  no259: nu('no259', 'Nobelium-259', 58 * 60, [A(7.5)], 'Alpha emitter.'),
  lr266: nu('lr266', 'Lawrencium-266', 11 * H, [A(8.0)], 'Decays in about half a day.'),
  rf267: nu('rf267', 'Rutherfordium-267', 1.3 * H, [A(7.9)], 'Made an atom at a time.'),
  db268: nu('db268', 'Dubnium-268', 16 * H, [A(7.5)], 'Made an atom at a time.'),
  sg269: nu('sg269', 'Seaborgium-269', 3 * 60, [A(8.5)], 'Made an atom at a time.'),
  bh270: nu('bh270', 'Bohrium-270', 61, [A(8.9)], 'Made an atom at a time.'),
  hs277: nu('hs277', 'Hassium-277', 10 * 60, [A(9.0)], 'Made an atom at a time.'),
  mt278: nu('mt278', 'Meitnerium-278', 8, [A(9.6)], 'Made an atom at a time.'),
  ds281: nu('ds281', 'Darmstadtium-281', 14, [A(9.0)], 'Made an atom at a time.'),
  rg282: nu('rg282', 'Roentgenium-282', 100, [A(9.1)], 'Made an atom at a time.'),
  cn285: nu('cn285', 'Copernicium-285', 29, [A(9.2)], 'Made an atom at a time.'),
  nh286: nu('nh286', 'Nihonium-286', 9.5, [A(9.6)], 'Made an atom at a time.'),
  fl289: nu('fl289', 'Flerovium-289', 2.1, [A(9.9)], 'Made an atom at a time.'),
  mc290: nu('mc290', 'Moscovium-290', 0.8, [A(10.0)], 'Made an atom at a time.'),
  lv293: nu('lv293', 'Livermorium-293', 0.06, [A(10.6)], 'Made an atom at a time.'),
  ts294: nu('ts294', 'Tennessine-294', 0.05, [A(10.9)], 'Made an atom at a time.'),
  og294: nu('og294', 'Oganesson-294', 0.0007, [A(11.65)], 'The heaviest element: it lasts less than a millisecond.'),
  // weakly radioactive natural isotopes in ordinary elements
  rb87: nu('rb87', 'Rubidium-87', 4.923e10 * YEAR, [B(0.283)], 'Natural: 27.8 % of all rubidium.'),
  in115: nu('in115', 'Indium-115', 4.41e14 * YEAR, [B(0.495)], 'Natural: 95.7 % of all indium, with a half-life 30 000 times the age of the universe.'),
  la138: nu('la138', 'Lanthanum-138', 1.02e11 * YEAR, [G(1.436, 0.66), G(0.789, 0.34)], 'Natural: 0.09 % of all lanthanum.'),
  sm147: nu('sm147', 'Samarium-147', 1.06e11 * YEAR, [A(2.31)], 'Natural: 15 % of all samarium.'),
  lu176: nu('lu176', 'Lutetium-176', 3.76e10 * YEAR, [B(0.593), G(0.307, 0.94), G(0.202, 0.78)], 'Natural: 2.6 % of all lutetium.'),
  // induced by neutrons
  au198: nu('au198', 'Gold-198', 2.695 * DAY, [B(0.961), G(0.412, 0.96)], 'Induced in gold by neutrons.'),
  in116: nu('in116', 'Indium-116m', 54.3 * 60, [B(0.87), G(1.294, 0.85), G(1.097, 0.56)], 'Induced in indium by neutrons.'),
  v52: nu('v52', 'Vanadium-52', 3.74 * 60, [B(2.54), G(1.434)], 'Induced in vanadium by neutrons.'),
  sc46: nu('sc46', 'Scandium-46', 83.8 * DAY, [B(0.357), G(0.889), G(1.121)], 'Induced in scandium by neutrons.'),
  dy165: nu('dy165', 'Dysprosium-165', 2.33 * H, [B(1.29, 0.83), G(0.095, 0.036)], 'Induced in dysprosium by neutrons: its capture cross-section is huge.'),
  w187: nu('w187', 'Tungsten-187', 23.9 * H, [B(0.62), G(0.686, 0.27), G(0.479, 0.22)], 'Induced in tungsten by neutrons.'),
  la140: nu('la140', 'Lanthanum-140', 40.3 * H, [B(1.35), G(1.596, 0.95), G(0.487, 0.43)], 'Induced in lanthanum by neutrons.'),
  ir192: nu('ir192', 'Iridium-192', 73.8 * DAY, [B(0.67), G(0.316, 0.83), G(0.468, 0.48)], 'Induced in iridium by neutrons: a standard industrial radiography source.'),
};

/** Nuclides carried by each element substance, as fractions of its atoms. */
export const RADIO: Record<string, { nuc: string; frac: number }[]> = {
  Tc: [{ nuc: 'tc99', frac: 1 }],
  Pm: [{ nuc: 'pm147', frac: 1 }],
  Po: [{ nuc: 'po210', frac: 1 }],
  At: [{ nuc: 'at210', frac: 1 }],
  Rn: [{ nuc: 'rn222', frac: 1 }],
  Fr: [{ nuc: 'fr223', frac: 1 }],
  Ra: [{ nuc: 'ra226', frac: 1 }],
  Ac: [{ nuc: 'ac227', frac: 1 }],
  Th: [{ nuc: 'th232', frac: 1 }],
  Pa: [{ nuc: 'pa231', frac: 1 }],
  U: [{ nuc: 'u238', frac: 0.9927 }, { nuc: 'u235', frac: 0.0072 }],
  Np: [{ nuc: 'np237', frac: 1 }],
  Pu: [{ nuc: 'pu239', frac: 1 }],
  Am: [{ nuc: 'am241', frac: 1 }],
  Cm: [{ nuc: 'cm244', frac: 1 }],
  Bk: [{ nuc: 'bk247', frac: 1 }],
  Cf: [{ nuc: 'cf252', frac: 1 }],
  Es: [{ nuc: 'es253', frac: 1 }],
  Fm: [{ nuc: 'fm257', frac: 1 }],
  Md: [{ nuc: 'md258', frac: 1 }],
  No: [{ nuc: 'no259', frac: 1 }],
  Lr: [{ nuc: 'lr266', frac: 1 }],
  Rf: [{ nuc: 'rf267', frac: 1 }],
  Db: [{ nuc: 'db268', frac: 1 }],
  Sg: [{ nuc: 'sg269', frac: 1 }],
  Bh: [{ nuc: 'bh270', frac: 1 }],
  Hs: [{ nuc: 'hs277', frac: 1 }],
  Mt: [{ nuc: 'mt278', frac: 1 }],
  Ds: [{ nuc: 'ds281', frac: 1 }],
  Rg: [{ nuc: 'rg282', frac: 1 }],
  Cn: [{ nuc: 'cn285', frac: 1 }],
  Nh: [{ nuc: 'nh286', frac: 1 }],
  Fl: [{ nuc: 'fl289', frac: 1 }],
  Mc: [{ nuc: 'mc290', frac: 1 }],
  Lv: [{ nuc: 'lv293', frac: 1 }],
  Ts: [{ nuc: 'ts294', frac: 1 }],
  Og: [{ nuc: 'og294', frac: 1 }],
  Rb: [{ nuc: 'rb87', frac: 0.2783 }],
  In: [{ nuc: 'in115', frac: 0.9571 }],
  La: [{ nuc: 'la138', frac: 0.0009 }],
  Sm: [{ nuc: 'sm147', frac: 0.1499 }],
  Lu: [{ nuc: 'lu176', frac: 0.0259 }],
};

/** Atoms of the radioactive element per formula unit, for compounds such as oxides (set up in radiation.ts). */
export const ATOMS_PER: Record<string, number> = {};

/** What a decayed atom becomes, and how many helium nuclei (alpha particles) it gives off on the way. */
export const DECAY: Record<string, { to: string; he: number }> = {
  Tc: { to: 'Ru', he: 0 }, Pm: { to: 'Sm', he: 0 }, Po: { to: 'Pb', he: 1 }, At: { to: 'Bi', he: 0 }, Rn: { to: 'Pb', he: 3 },
  Fr: { to: 'Pb', he: 5 }, Ra: { to: 'Pb', he: 5 }, Ac: { to: 'Pb', he: 5 }, Th: { to: 'Pb', he: 6 }, Pa: { to: 'Pb', he: 6 },
  U: { to: 'Pb', he: 8 }, Np: { to: 'Bi', he: 7 }, Pu: { to: 'Pb', he: 8 }, Am: { to: 'Bi', he: 8 }, Cm: { to: 'Pb', he: 9 },
  Bk: { to: 'Pb', he: 9 }, Cf: { to: 'Pb', he: 11 }, Es: { to: 'Pb', he: 11 }, Fm: { to: 'Pb', he: 12 }, Md: { to: 'Pb', he: 12 },
  No: { to: 'Pb', he: 12 }, Lr: { to: 'Pb', he: 14 }, Rf: { to: 'Pb', he: 15 }, Db: { to: 'Pb', he: 15 }, Sg: { to: 'Pb', he: 15 },
  Bh: { to: 'Pb', he: 16 }, Hs: { to: 'Pb', he: 17 }, Mt: { to: 'Pb', he: 17 }, Ds: { to: 'Pb', he: 18 }, Rg: { to: 'Pb', he: 18 },
  Cn: { to: 'Pb', he: 19 }, Nh: { to: 'Pb', he: 19 }, Fl: { to: 'Pb', he: 20 }, Mc: { to: 'Pb', he: 20 }, Lv: { to: 'Pb', he: 21 },
  Ts: { to: 'Pb', he: 21 }, Og: { to: 'Pb', he: 22 },
};
