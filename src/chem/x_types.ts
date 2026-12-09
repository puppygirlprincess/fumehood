import type { ClassicSpec } from './classics';
import type { AcidBaseSystem, AqSpecies, Complex, Substance } from './types';

/** A self-contained batch of chemistry (substances, aqueous species, acid–base systems, complexes and rules). */
export interface ChemModule {
  substances: Substance[];
  species: AqSpecies[];
  systems: AcidBaseSystem[];
  complexes: Complex[];
  /** Rules; `subs` is the full substance map, so guard rules with has() like acetylene.ts does. */
  rules: (subs: Map<string, Substance>) => ClassicSpec[];
}
