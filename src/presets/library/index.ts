import type { Preset } from '../catalog';
import { AURAS } from './auras';
import { BEAMS } from './beams';
import { CUTS } from './cuts';
import { FIRE, PILLARS } from './fire';
import { HITS } from './hits';
import { ICE } from './ice';
import { LIGHTNING } from './lightning';
import { SHATTERS } from './shatters';
import { SPARKS } from './sparks';
import { WAVES } from './waves';
import { WIND } from './wind';

/** Two variations of each family, in display order. */
export const STARTER_LIBRARY: readonly Preset[] = [
  ...CUTS,
  ...HITS,
  ...SPARKS,
  ...SHATTERS,
  ...FIRE,
  ...PILLARS,
  ...ICE,
  ...WIND,
  ...LIGHTNING,
  ...WAVES,
  ...BEAMS,
  ...AURAS,
];
