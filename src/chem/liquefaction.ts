// Gas ↔ liquid phase change for the substances that are gases at room temperature: they liquefy when cooled or squeezed
// (propane at 9 atm, chlorine at 7 atm, CO₂ at 58 atm, nitrogen at −196 °C) and boil again when the pressure drops.
// Each gas has a vapour-pressure curve ln P = A − B/T through a reference point on the liquid line (normally the normal
// boiling point, for CO₂ and acetylene the triple point) and the critical point; above the critical temperature there is no liquid.

export interface LiqProps {
  /** Reference point on the liquid line: temperature K and pressure atm. */
  T1: number;
  P1: number;
  /** Critical temperature K and pressure atm. */
  Tc: number;
  Pc: number;
  /** Molar heat of vaporisation, kJ/mol. */
  hvap: number;
  /** Liquid density g/mL. */
  rho: number;
  /** Melting (or triple-point) temperature K. */
  mp?: number;
}

// id: [T1, P1, Tc, Pc, hvap, rho, mp]
const TABLE: Record<string, [number, number, number, number, number, number, number?]> = {
  NH3: [239.8, 1, 405.5, 111.3, 23.35, 0.682, 195.4], Cl2: [239.1, 1, 417, 76.1, 20.4, 1.56, 171.6], CO2: [216.6, 5.18, 304.2, 73.8, 15.3, 0.77, 216.6],
  H2S: [213.5, 1, 373.5, 89.6, 18.7, 0.99, 187.7], SO2: [263.1, 1, 430.8, 77.8, 24.9, 1.46, 197.7], hcl: [188.1, 1, 324.7, 82.6, 16.2, 1.19, 158.9],
  hbr: [206.1, 1, 363.2, 85.5, 17.3, 2.17, 186.3], hi: [237.6, 1, 424, 82, 19.8, 2.8, 222.4], hf: [292.7, 1, 461, 64, 7.5, 0.99, 190],
  O2: [90.2, 1, 154.6, 49.8, 6.82, 1.14, 54.4], N2: [77.35, 1, 126.2, 33.5, 5.57, 0.807, 63.15], H2: [20.3, 1, 33.2, 12.8, 0.9, 0.071, 14],
  He: [4.22, 1, 5.2, 2.24, 0.083, 0.125], Ar: [87.3, 1, 150.9, 48.1, 6.43, 1.39, 83.8], Ne: [27.07, 1, 44.4, 26.2, 1.73, 1.21, 24.6],
  Kr: [119.9, 1, 209.4, 54.3, 9.03, 2.41, 115.8], Xe: [165, 1, 289.7, 58.4, 12.6, 2.94, 161.4], Rn: [211.5, 1, 377, 62, 16.4, 4.4, 202],
  F2: [85, 1, 144.1, 52.2, 6.54, 1.51, 53.5], CH4: [111.7, 1, 190.6, 45.4, 8.19, 0.42, 90.7], ethane: [184.6, 1, 305.3, 48.1, 14.7, 0.55, 90.4],
  propane: [231.1, 1, 369.8, 41.9, 18.8, 0.5, 85.5], butane: [272.7, 1, 425.1, 37.5, 22.4, 0.58, 134.8], isobutane: [261.4, 1, 408, 36, 21.3, 0.56, 113.5],
  ethene: [169.4, 1, 282.4, 49.7, 13.5, 0.57, 104], propene: [225.5, 1, 364.9, 45.4, 18.4, 0.61, 87.9], C2H2: [192.4, 1.27, 308.3, 60.6, 16.7, 0.62, 192.4],
  NO: [121.4, 1, 180, 64, 13.8, 1.27, 109.5], O3: [161.3, 1, 261, 54.6, 11.1, 1.35, 80.7], CO: [81.6, 1, 132.9, 34.5, 6.04, 0.79, 68.1],
  N2O: [184.7, 1, 309.6, 72.4, 16.6, 1.22, 182.3], vinyl_chloride: [259.2, 1, 432, 55, 20.6, 0.91, 119.4], dimethyl_ether: [248.3, 1, 400, 53, 21.5, 0.66, 131.7],
  chloromethane: [249, 1, 416, 66.8, 21.5, 0.92, 175.4], methylamine: [266.8, 1, 430, 74.3, 25.6, 0.7, 179.7], formaldehyde: [254, 1, 408, 65, 24.5, 0.82, 155],
};

const cache = new Map<string, LiqProps | null>();

/** Liquid-line data for a substance that is a gas at room temperature, or undefined if it has none. */
export function liqProps(id: string, s: { state: string; bp?: number; mm: number }): LiqProps | undefined {
  if (s.state !== 'g') return undefined;
  const hit = cache.get(id);
  if (hit !== undefined) return hit ?? undefined;
  let p: LiqProps | null = null;
  const t = TABLE[id];
  if (t) p = { T1: t[0], P1: t[1], Tc: t[2], Pc: t[3], hvap: t[4], rho: t[5], mp: t[6] };
  else if (s.bp && s.bp > 20) {
    // Guldberg's rule and Trouton's rule for the rest
    p = { T1: s.bp, P1: 1, Tc: 1.55 * s.bp, Pc: 45, hvap: 0.0885 * s.bp, rho: Math.min(1.6, 0.35 + s.mm / 120), mp: undefined };
  }
  cache.set(id, p);
  return p ?? undefined;
}

/** Vapour pressure (atm) of the liquid at temperature T. */
export function psatLiq(p: LiqProps, T: number): number {
  const B = Math.log(p.Pc / p.P1) / (1 / p.T1 - 1 / p.Tc);
  return p.P1 * Math.exp(B * (1 / p.T1 - 1 / T));
}
