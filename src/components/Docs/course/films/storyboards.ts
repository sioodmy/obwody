export type { Curve, Drawing, Shot } from './storyboardTypes.ts';
import type { Shot } from './storyboardTypes.ts';
import { basicsFilms } from './storyboardsBasics.ts';
import { acMethodsFilms } from './storyboardsAcMethods.ts';
import { transientsSpectrumFilms } from './storyboardsTransientsSpectrum.ts';
import { advancedFilms } from './storyboardsAdvanced.ts';

export const films: Record<string, Shot[]> = {
  ...basicsFilms,
  ...acMethodsFilms,
  ...transientsSpectrumFilms,
  ...advancedFilms,
};
