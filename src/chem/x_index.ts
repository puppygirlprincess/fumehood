import type { ChemModule } from './x_types';
import { X_PRECIP } from './x_precip';
import { X_COMPLEX } from './x_complex';
import { X_OXYANION } from './x_oxyanion';
import { X_SALTS } from './x_salts';
import { X_BLEACH } from './x_bleach';
import { X_REDOX } from './x_redox';
import { X_KMNO4 } from './x_kmno4';
import { X_ORGANIC } from './x_organic';
import { X_BIO } from './x_bio';
import { X_SOLID } from './x_solid';
import { X_SYNTH_REAGENTS } from './x_synth_reagents';
import { X_SYNTH_ROUTE } from './x_synth_route';
import { X_SYNTH_PROC } from './x_synth_proc';

export const X_MODULES: ChemModule[] = [X_OXYANION, X_SALTS, X_PRECIP, X_COMPLEX, X_BLEACH, X_REDOX, X_KMNO4, X_ORGANIC, X_BIO, X_SOLID, X_SYNTH_REAGENTS, X_SYNTH_ROUTE, X_SYNTH_PROC];
