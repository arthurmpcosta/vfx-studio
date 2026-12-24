import type { Preset } from './catalog';
import { FIRST_PRESETS } from './first';
import { STARTER_LIBRARY } from './library/index';

/**
 * Every preset of the library, in display order. All are original: procedural shapes, plus
 * images drawn by scripts/make-assets.mjs. No external assets.
 */
export const PRESETS: readonly Preset[] = [...FIRST_PRESETS, ...STARTER_LIBRARY];
