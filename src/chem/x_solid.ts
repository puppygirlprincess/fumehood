import type { ClassicSpec } from './classics';
import type { ChemModule } from './x_types';

// Dry and solid-state reactions: black powder and the other fuel-oxidiser mixtures (nitrate and chlorate), the
// flash powders, thermal decompositions not already covered, ammonium salts with bases (ammonia from a dry mix),
// and carbothermal reductions. Everything here is `dry`: it needs no liquid water to run.

const R = (
  id: string, name: string, eq: string,
  r: [string, number, number?][], p: [string, number][],
  k: number, T: number, Ea: number, extra: Partial<ClassicSpec> = {},
): ClassicSpec => ({
  id, name, equation: eq,
  reactants: r.map(([ref, nu, order]) => ({ ref, nu, order })),
  products: p.map(([ref, nu]) => ({ ref, nu })),
  k, T, Ea, kind: 'redox', dry: true, ...extra,
} as ClassicSpec);

const HOT = { ignitable: true, heatFraction: 0.5 };
const LILAC = '#c9a7ff'; // potassium flame
const BLACK_POWDER_NOTE = 'Black powder: a ground mix of saltpetre, sulfur and charcoal. Once lit it burns in a fraction of a second, most of it turning to gas, which is what makes it push.';

export const X_SOLID: ChemModule = {
  substances: [],
  species: [],
  systems: [],
  complexes: [],
  rules: (subs) => {
    const out: ClassicSpec[] = [];
    const has = (...ids: string[]) => ids.every((i) => subs.has(i));

    // ── black powder and other nitrate fuels ───────────────────────────────
    if (has('kno3', 'S', 'C', 'k2co3', 'k2so4')) {
      out.push(R('xd_blackpowder_full', 'Black powder burning', '10KNO₃ + 3S + 8C → 2K₂CO₃ + 3K₂SO₄ + 6CO₂ + 5N₂',
        [['s:kno3', 10], ['s:S', 3], ['s:C', 8]], [['s:k2co3', 2], ['s:k2so4', 3], ['g:CO2', 6], ['g:N2', 5]],
        0.05, 600, 100, { kmax: 0.5, kind: 'combustion', flame: '#ffb060', ...HOT, explain: BLACK_POWDER_NOTE }));
    } else if (has('kno3', 'S', 'C', 'k2s')) {
      out.push(R('xd_blackpowder', 'Black powder burning', '2KNO₃ + S + 3C → K₂S + N₂ + 3CO₂',
        [['s:kno3', 2], ['s:S', 1], ['s:C', 3]], [['s:k2s', 1], ['g:N2', 1], ['g:CO2', 3]],
        0.05, 600, 100, { kmax: 0.5, kind: 'combustion', flame: '#ffb060', ...HOT, explain: BLACK_POWDER_NOTE }));
    }
    if (has('kno3', 'sucrose', 'k2co3')) {
      out.push(R('xd_rocket_candy', 'Rocket candy (sugar and saltpetre) burning', '48KNO₃ + 5C₁₂H₂₂O₁₁ → 24K₂CO₃ + 24N₂ + 36CO₂ + 55H₂O',
        [['s:kno3', 48], ['s:sucrose', 5]], [['s:k2co3', 24], ['g:N2', 24], ['g:CO2', 36], ['g:water', 55]],
        0.03, 550, 100, { kmax: 0.3, kind: 'combustion', flame: '#ffb060', ...HOT,
          explain: 'Rocket candy is sugar melted with saltpetre. It burns steadily rather than exploding, and the gas it throws out is what drives a rocket.' }));
    }
    // Flash powders: a metal and saltpetre burn with a bright, almost instant flash.
    if (has('kno3', 'Mg', 'k2o', 'mgo')) {
      out.push(R('xd_flash_mg', 'Magnesium and saltpetre flash', '2KNO₃ + 5Mg → K₂O + 5MgO + N₂',
        [['s:kno3', 2], ['s:Mg', 5]], [['s:k2o', 1], ['s:mgo', 5], ['g:N2', 1]],
        0.1, 750, 110, { kmax: 0.6, kind: 'combustion', flame: '#fff2c0', ...HOT,
          explain: 'Magnesium and saltpetre make a brilliant white flash. Mixed dry, it can go off from a spark or a little heat.' }));
    }
    if (has('kno3', 'Al', 'k2o', 'al2o3')) {
      out.push(R('xd_flash_al', 'Aluminium and saltpetre flash', '6KNO₃ + 10Al → 3K₂O + 5Al₂O₃ + 3N₂',
        [['s:kno3', 6], ['s:Al', 10]], [['s:k2o', 3], ['s:al2o3', 5], ['g:N2', 3]],
        0.08, 800, 120, { kmax: 0.5, kind: 'combustion', flame: '#ffe9b0', ...HOT,
          explain: 'Aluminium powder and saltpetre burn hotter than black powder, with a bright flash, and leave a lot of hot oxide behind.' }));
    }
    if (has('kno3', 'Zn', 'k2o', 'zno')) {
      out.push(R('xd_flash_zn', 'Zinc and saltpetre flash', '2KNO₃ + 5Zn → K₂O + 5ZnO + N₂',
        [['s:kno3', 2], ['s:Zn', 5]], [['s:k2o', 1], ['s:zno', 5], ['g:N2', 1]],
        0.05, 800, 130, { kmax: 0.3, kind: 'combustion', flame: '#fffbe0', ...HOT,
          explain: 'Zinc in saltpetre burns more slowly than magnesium, giving a steady, pale flame and a cloud of white zinc oxide.' }));
    }
    if (has('kno3', 'C', 'k2co3')) {
      out.push(R('xd_kno3_charcoal', 'Saltpetre and charcoal', '4KNO₃ + 5C → 2K₂CO₃ + 3CO₂ + 2N₂',
        [['s:kno3', 4], ['s:C', 5]], [['s:k2co3', 2], ['g:CO2', 3], ['g:N2', 2]],
        0.03, 650, 120, { kmax: 0.3, kind: 'combustion', flame: '#ffb060', ...HOT,
          explain: 'Saltpetre with charcoal alone burns exothermically to potassium carbonate, carbon dioxide and nitrogen: without sulfur it is slower and less vigorous than black powder.' }));
    }

    // ── chlorate mixtures: very easy to ignite; friction and impact sensitivity is the danger ──
    if (has('kclo3', 'sucrose', 'kcl')) {
      out.push(R('xd_kclo3_sugar', 'Chlorate and sugar burning', '8KClO₃ + C₁₂H₂₂O₁₁ → 8KCl + 12CO₂ + 11H₂O',
        [['s:kclo3', 8], ['s:sucrose', 1]], [['s:kcl', 8], ['g:CO2', 12], ['g:water', 11]],
        0.05, 450, 100, { kmax: 0.6, kind: 'combustion', flame: LILAC, ...HOT,
          explain: 'A chlorate and sugar mix is a classic primary explosive: a little friction or a spark sets it off. It is extremely sensitive and must never be ground or struck.' }));
    }
    if (has('kclo3', 'C', 'kcl')) {
      out.push(R('xd_kclo3_c', 'Chlorate and charcoal burning', '2KClO₃ + 3C → 2KCl + 3CO₂',
        [['s:kclo3', 2], ['s:C', 3]], [['s:kcl', 2], ['g:CO2', 3]],
        0.04, 500, 110, { kmax: 0.5, kind: 'combustion', flame: LILAC, ...HOT,
          explain: 'Potassium chlorate and charcoal ignite readily and burn fiercely, and the mixture is dangerously friction sensitive.' }));
    }
    if (has('kclo3', 'S', 'kcl')) {
      out.push(R('xd_kclo3_s', 'Chlorate and sulfur burning', '2KClO₃ + 3S → 2KCl + 3SO₂',
        [['s:kclo3', 2], ['s:S', 3]], [['s:kcl', 2], ['g:SO2', 3]],
        0.08, 420, 80, { kmax: 0.8, kind: 'combustion', flame: LILAC, ...HOT,
          explain: 'Chlorate and sulfur are among the most shock- and friction-sensitive mixtures known: they go off on a light blow, which is why they are never mixed in a bottle.' }));
    }
    if (has('kclo3', 'P_red', 'p4o10', 'kcl')) {
      out.push(R('xd_kclo3_p', 'Chlorate and red phosphorus (match head)', '10KClO₃ + 12P → 10KCl + 3P₄O₁₀',
        [['s:kclo3', 10], ['s:P_red', 12]], [['s:kcl', 10], ['s:p4o10', 3]],
        0.05, 400, 90, { kmax: 0.6, kind: 'combustion', flame: LILAC, ...HOT,
          explain: 'The old friction match: chlorate and red phosphorus flare when rubbed. The mix is sensitive to friction and must not be ground.' }));
    }
    if (has('kclo3', 'Mg', 'kcl', 'mgo')) {
      out.push(R('xd_kclo3_mg', 'Chlorate and magnesium powder', 'KClO₃ + 3Mg → KCl + 3MgO',
        [['s:kclo3', 1], ['s:Mg', 3]], [['s:kcl', 1], ['s:mgo', 3]],
        0.08, 700, 110, { kmax: 0.6, kind: 'combustion', flame: LILAC, ...HOT,
          explain: 'Magnesium and chlorate make a violent flash, even more so than saltpetre.' }));
    }
    if (has('kclo3', 'Al', 'kcl', 'al2o3')) {
      out.push(R('xd_kclo3_al', 'Chlorate and aluminium powder', 'KClO₃ + 2Al → KCl + Al₂O₃',
        [['s:kclo3', 1], ['s:Al', 2]], [['s:kcl', 1], ['s:al2o3', 1]],
        0.06, 800, 120, { kmax: 0.5, kind: 'combustion', flame: LILAC, ...HOT }));
    }
    if (has('kclo3', 'Zn', 'kcl', 'zno')) {
      out.push(R('xd_kclo3_zn', 'Chlorate and zinc powder', 'KClO₃ + 3Zn → KCl + 3ZnO',
        [['s:kclo3', 1], ['s:Zn', 3]], [['s:kcl', 1], ['s:zno', 3]],
        0.04, 800, 130, { kmax: 0.3, kind: 'combustion', flame: LILAC, ...HOT }));
    }
    if (has('kclo3', 'Fe', 'kcl', 'fe2o3')) {
      out.push(R('xd_kclo3_fe', 'Chlorate and iron powder', 'KClO₃ + 2Fe → KCl + Fe₂O₃',
        [['s:kclo3', 1], ['s:Fe', 2]], [['s:kcl', 1], ['s:fe2o3', 1]],
        0.03, 800, 130, { kmax: 0.3, kind: 'combustion', flame: LILAC, ...HOT,
          explain: 'Iron powder in chlorate burns only when well heated, but then gives off a shower of sparks.' }));
    }

    // ── thermal decompositions ─────────────────────────────────────────────
    if (has('kno3', 'kno2')) {
      out.push(R('xd_kno3_dec', 'Potassium nitrate losing oxygen', '2KNO₃ → 2KNO₂ + O₂', [['s:kno3', 2]], [['s:kno2', 2], ['g:O2', 1]],
        0.005, 800, 220, { kind: 'decomposition', kmax: 0.1,
          explain: 'Strong heating makes saltpetre give up part of its oxygen, leaving the nitrite. This is why nitrate mixtures get hotter as they burn.' }));
    }
    if (has('nano3', 'nano2')) {
      out.push(R('xd_nano3_dec', 'Sodium nitrate losing oxygen', '2NaNO₃ → 2NaNO₂ + O₂', [['s:nano3', 2]], [['s:nano2', 2], ['g:O2', 1]],
        0.003, 900, 230, { kind: 'decomposition', kmax: 0.1,
          explain: 'Above its melting point sodium nitrate slowly gives up oxygen, leaving sodium nitrite.' }));
    }
    if (has('oxalic')) {
      out.push(R('xd_oxalic_dec', 'Oxalic acid breaking down', 'H₂C₂O₄·2H₂O → CO + CO₂ + 3H₂O', [['s:oxalic', 1]], [['g:CO', 1], ['g:CO2', 1], ['g:water', 3]],
        0.01, 420, 110, { kind: 'decomposition', kmax: 0.2,
          explain: 'Heated, oxalic acid falls apart into carbon monoxide, carbon dioxide and water. The carbon monoxide is poisonous, so do not heat it in a closed vessel.' }));
    }

    // ── ammonium salts with a base: ammonia from a dry mix ────────────────
    if (has('nh4cl', 'cao', 'cacl2')) {
      out.push(R('xd_nh4cl_cao', 'Ammonium chloride and quicklime', '2NH₄Cl + CaO → CaCl₂ + 2NH₃ + H₂O', [['s:nh4cl', 2], ['s:cao', 1]], [['s:cacl2', 1], ['g:NH3', 2], ['g:water', 1]],
        0.02, 450, 80, { kind: 'decomposition', kmax: 0.2 }));
    }
    if (has('nh4cl', 'caoh2', 'cacl2')) {
      out.push(R('xd_nh4cl_caoh2', 'Ammonium chloride and slaked lime', '2NH₄Cl + Ca(OH)₂ → CaCl₂ + 2NH₃ + 2H₂O', [['s:nh4cl', 2], ['s:caoh2', 1]], [['s:cacl2', 1], ['g:NH3', 2], ['g:water', 2]],
        0.02, 450, 80, { kind: 'decomposition', kmax: 0.2,
          explain: 'The classic way to make ammonia in the lab: warm solid ammonium chloride with slaked lime. The gas is pungent and turns damp red litmus blue.' }));
    }
    if (has('nh42so4', 'caoh2', 'caso4')) {
      out.push(R('xd_nh42so4_caoh2', 'Ammonium sulfate and slaked lime', '(NH₄)₂SO₄ + Ca(OH)₂ → CaSO₄ + 2NH₃ + 2H₂O', [['s:nh42so4', 1], ['s:caoh2', 1]], [['s:caso4', 1], ['g:NH3', 2], ['g:water', 2]],
        0.02, 450, 80, { kind: 'decomposition', kmax: 0.2,
          explain: 'Ammonium sulfate released ammonia when mixed with lime, which is why fertiliser salts and lime are never stored together.' }));
    }
    if (has('nh42so4', 'naoh', 'na2so4')) {
      out.push(R('xd_nh42so4_naoh', 'Ammonium sulfate and solid caustic soda', '(NH₄)₂SO₄ + 2NaOH → Na₂SO₄ + 2NH₃ + 2H₂O', [['s:nh42so4', 1], ['s:naoh', 2]], [['s:na2so4', 1], ['g:NH3', 2], ['g:water', 2]],
        0.02, 380, 90, { kind: 'decomposition', kmax: 0.2 }));
    }
    if (has('nh4no3', 'naoh', 'nano3')) {
      out.push(R('xd_nh4no3_naoh', 'Ammonium nitrate and solid caustic soda', 'NH₄NO₃ + NaOH → NaNO₃ + NH₃ + H₂O', [['s:nh4no3', 1], ['s:naoh', 1]], [['s:nano3', 1], ['g:NH3', 1], ['g:water', 1]],
        0.01, 350, 80, { kind: 'decomposition', kmax: 0.1,
          explain: 'A dry mix of ammonium nitrate and caustic soda gives off ammonia even at room temperature when damp, and more readily as it warms.' }));
    }

    // ── carbothermal reductions: carbon takes the oxygen, giving the metal and carbon monoxide ──
    if (has('zno', 'C', 'Zn')) {
      out.push(R('xd_zno_c', 'Zinc oxide reduced by carbon', 'ZnO + C → Zn + CO', [['s:zno', 1], ['s:C', 1]], [['s:Zn', 1], ['g:CO', 1]],
        0.01, 1200, 250, { kind: 'redox', kmax: 0.05,
          explain: 'Zinc was first made on a large scale by heating its oxide with charcoal: the carbon takes the oxygen and the zinc distils off.' }));
    }
    if (has('pbo', 'C', 'Pb')) {
      out.push(R('xd_pbo_c', 'Lead oxide reduced by carbon', 'PbO + C → Pb + CO', [['s:pbo', 1], ['s:C', 1]], [['s:Pb', 1], ['g:CO', 1]],
        0.02, 900, 180, { kind: 'redox', kmax: 0.1,
          explain: 'Lead has been smelted this way since antiquity: litharge is heated with charcoal and the metal runs out of the furnace.' }));
    }
    if (has('fe2o3', 'C', 'Fe')) {
      out.push(R('xd_fe2o3_c', 'Iron oxide reduced by carbon', 'Fe₂O₃ + 3C → 2Fe + 3CO', [['s:fe2o3', 1], ['s:C', 3]], [['s:Fe', 2], ['g:CO', 3]],
        0.01, 1100, 220, { kind: 'redox', kmax: 0.1,
          explain: 'Rust mixed with charcoal and heated gives iron: the carbon, through carbon monoxide, takes the oxygen away.' }));
    }
    return out;
  },
};
