import type { Substance } from './types';

// Hydrates lose their water of crystallisation when heated, leaving the anhydrous salt (and taking it up again). The
// anhydrous salts that were not already in the data are generated from their hydrate: same solubility, heat of
// formation from the dehydration enthalpy (about 55 kJ per mol of water, plus the vaporisation of the water).

export const HYDRATE_PAIRS: { hydrate: string; anhydrous: string; n: number }[] = [];

/** Temperatures (K) at which a hydrate dehydrates quickly; the default is 400 K. */
export const DEHYDRATION_T: Record<string, number> = { na2so4_10h2o: 305, na2s2o3_5h2o: 321, naac_3h2o: 331, feso4_7h2o: 330, mgso4_7h2o: 400, caso4_2h2o: 400 };

export function anhydrousSubstances(existing: Substance[]): Substance[] {
  const out: Substance[] = [];
  const ids = new Set(existing.map((s) => s.id));
  for (const h of existing) {
    const m = h.id.match(/^(.+)_(\d+)h2o$/);
    if (!m || h.state !== 's') continue;
    const n = Number(m[2]);
    const id = m[1];
    HYDRATE_PAIRS.push({ hydrate: h.id, anhydrous: id, n });
    if (ids.has(id) || !h.dissolve) continue;
    ids.add(id);
    out.push({
      ...h,
      id,
      name: h.name.replace(/ ?(mono|di|tri|tetra|penta|hexa|hepta|octa|nona|deca)hydrate/i, '').replace(/\s*\(.*hydrate.*\)/i, '') + ' (anhydrous)',
      formula: h.formula.replace(/·.*$/, ''),
      mm: h.mm - n * 18.015,
      density: (h.density ?? 2) * 1.3,
      cp: Math.max(45, h.cp - n * 75.3),
      dHf: h.dHf + n * (55 + 241.83),
      mp: undefined,
      dissolve: { ...h.dissolve, water: 0 },
      atoms: undefined,
      color: '#f4f4f0',
      hidden: true,
      tier: 'B',
    });
  }
  return out;
}
