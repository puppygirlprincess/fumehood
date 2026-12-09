import type { ChemModule } from './x_types';

// Classic coordination complexes. Metals and ligands are existing aqueous species (checked against aqueous-data.ts,
// elementchem.ts, periodic.ts, classics.ts and organic.ts). Overall logβ values at 25 °C, dH approximate (kJ/mol).
// Complex species carry dHf 0: their enthalpy of formation is derived from the metal, ligands and dH in the registry.

export const X_COMPLEX: ChemModule = {
  substances: [],
  species: [
    // Ammines
    { id: '[Zn(NH3)4]2+', name: 'tetraamminezinc(II)', charge: 2, dHf: 0 },
    { id: '[Ni(NH3)6]2+', name: 'hexaamminenickel(II)', charge: 2, dHf: 0, color: { hex: '#6b5be0', ref: 0.1 } },
    { id: '[Co(NH3)6]2+', name: 'hexaamminecobalt(II)', charge: 2, dHf: 0, color: { hex: '#e8d6a8', ref: 0.3 } },
    { id: '[Cd(NH3)4]2+', name: 'tetraamminecadmium(II)', charge: 2, dHf: 0 },
    // Silver: fixer (thiosulfate) and chloro complexes
    { id: '[Ag(S2O3)2]3-', name: 'bis(thiosulfato)argentate(I)', charge: -3, dHf: 0 },
    // Lead and tin hydroxo / chloro complexes
    { id: '[Pb(OH)3]-', name: 'trihydroxoplumbate(II)', charge: -1, dHf: 0 },
    { id: '[Sn(OH)3]-', name: 'trihydroxostannate(II)', charge: -1, dHf: 0 },
    { id: '[PbCl3]-', name: 'trichloroplumbate(II)', charge: -1, dHf: 0 },
    // Mercury
    { id: '[HgCl4]2-', name: 'tetrachloromercurate(II)', charge: -2, dHf: 0 },
    { id: '[HgI4]2-', name: 'tetraiodomercurate(II)', charge: -2, dHf: 0 },
    // Oxalato, fluoro, thiocyanato, phenoxo and salicylato iron / copper / aluminium
    { id: '[Fe(C2O4)3]3-', name: 'trisoxalatoferrate(III)', charge: -3, dHf: 0, color: { hex: '#2fb36b', ref: 0.1 } },
    { id: '[Cu(C2O4)2]2-', name: 'bis(oxalato)cuprate(II)', charge: -2, dHf: 0 },
    { id: '[FeF6]3-', name: 'hexafluoroferrate(III)', charge: -3, dHf: 0 },
    { id: '[AlF6]3-', name: 'hexafluoroaluminate', charge: -3, dHf: 0 },
    { id: '[Fe(SCN)2]+', name: 'bis(thiocyanato)iron(III)', charge: 1, dHf: 0, color: { hex: '#c02a2a', ref: 0.0006 } },
    { id: '[Fe(OC6H5)]2+', name: 'phenoxoiron(III)', charge: 2, dHf: 0, color: { hex: '#6a2f9e', ref: 0.005 } },
    { id: '[Fe(Sal)]2+', name: 'salicylatoiron(III)', charge: 2, dHf: 0, color: { hex: '#7a2fb0', ref: 0.002 } },
    { id: '[CuCl4]2-', name: 'tetrachlorocuprate(II)', charge: -2, dHf: 0, color: { hex: '#b8c93a', ref: 0.5 } },
  ],
  systems: [],
  complexes: [
    { id: '[Zn(NH3)4]2+', metal: 'Zn2+', ligand: 'NH3(aq)', n: 4, logBeta: 9.46, dH: -55 },
    { id: '[Ni(NH3)6]2+', metal: 'Ni2+', ligand: 'NH3(aq)', n: 6, logBeta: 8.74, dH: -120 },
    { id: '[Co(NH3)6]2+', metal: 'Co2+', ligand: 'NH3(aq)', n: 6, logBeta: 5.1, dH: -90 },
    { id: '[Cd(NH3)4]2+', metal: 'Cd2+', ligand: 'NH3(aq)', n: 4, logBeta: 7.12, dH: -60 },
    { id: '[Ag(S2O3)2]3-', metal: 'Ag+', ligand: 'S2O3^2-', n: 2, logBeta: 13.46, dH: -25 },
    { id: '[Pb(OH)3]-', metal: 'Pb2+', ligand: 'OH-', n: 3, logBeta: 13.9, dH: -20 },
    { id: '[Sn(OH)3]-', metal: 'Sn2+', ligand: 'OH-', n: 3, logBeta: 9, dH: -20 },
    { id: '[PbCl3]-', metal: 'Pb2+', ligand: 'Cl-', n: 3, logBeta: 1.8, dH: 5 },
    { id: '[HgCl4]2-', metal: 'Hg2+', ligand: 'Cl-', n: 4, logBeta: 14.9, dH: -40 },
    { id: '[HgI4]2-', metal: 'Hg2+', ligand: 'I-', n: 4, logBeta: 30.0, dH: -90 },
    { id: '[Fe(C2O4)3]3-', metal: 'Fe3+', ligand: 'C2O4^2-', n: 3, logBeta: 20.2, dH: -40 },
    { id: '[Cu(C2O4)2]2-', metal: 'Cu2+', ligand: 'C2O4^2-', n: 2, logBeta: 8.9, dH: -20 },
    { id: '[FeF6]3-', metal: 'Fe3+', ligand: 'F-', n: 6, logBeta: 16.1, dH: -50 },
    { id: '[AlF6]3-', metal: 'Al3+', ligand: 'F-', n: 6, logBeta: 19.8, dH: -60 },
    { id: '[Fe(SCN)2]+', metal: 'Fe3+', ligand: 'SCN-', n: 2, logBeta: 3.6, dH: -12 },
    { id: '[Fe(OC6H5)]2+', metal: 'Fe3+', ligand: 'C6H5O-', n: 1, logBeta: 8, dH: -15 },
    { id: '[Fe(Sal)]2+', metal: 'Fe3+', ligand: 'Sal-', n: 1, logBeta: 4.5, dH: -15 },
    { id: '[CuCl4]2-', metal: 'Cu2+', ligand: 'Cl-', n: 4, logBeta: -2.2, dH: 10 },
  ],
  rules: () => [],
};
