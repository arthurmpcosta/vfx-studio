import type { EmitterProperties, Layer, SpriteProperties } from '../../model/project';
import { layerAssetId } from '../../model/project';
import { asset, BASE, emitter, sprite, type Common } from '../build';
import type { Preset } from '../catalog';
import * as images from './images';

/** Names shown under Recursos in the editor. */
const TEXTURES = {
  slash: 'Arco de corte',
  cleave: 'Corte rasgado',
  star: 'Estrela de impacto',
  rays: 'Linhas de força',
  crack: 'Rachadura',
  rock: 'Pedras',
  crystal: 'Cristais',
  stakes: 'Estacas de gelo',
  snowflake: 'Floco de neve',
  blaze: 'Labareda',
  smoke: 'Fumaça',
  column: 'Coluna de fogo',
  bolt: 'Raios',
  arc: 'Arcos elétricos',
  beam: 'Fluxo de energia',
  wave: 'Onda crescente',
  aura: 'Chama de aura',
  swirl: 'Redemoinho',
} satisfies Record<keyof typeof images, string>;
export type Texture = keyof typeof TEXTURES;

/** Emits everything at once, at the start of the layer. */
export function burst(common: Common, count: number, properties: Partial<EmitterProperties>): Layer {
  return emitter(
    { durationMs: 10, ...common },
    { emissionMode: 'burst', burstCount: count, maxParticles: Math.max(1, count), ...properties },
  );
}

/** Emits all the time the layer lasts, with a particle limit that is never reached. */
export function stream(common: Common, rate: number, properties: Partial<EmitterProperties> & { lifeMs: number }): Layer {
  const { lifeMs, lifeVariation = 0.25, trailEnabled, trailMs = 250 } = properties;
  const occupiedMs = lifeMs * (1 + lifeVariation) + (trailEnabled ? trailMs : 0);
  return emitter(common, { ratePerSecond: rate, maxParticles: Math.ceil((rate * occupiedMs) / 1000) + 2, ...properties });
}

/**
 * A single particle that stays where it is born: its curves over life work as keyframes of
 * size, colour and opacity, which sprite layers do not have.
 */
export function solo(common: Common, properties: Partial<EmitterProperties>): Layer {
  return burst(common, 1, { lifeVariation: 0, spreadDeg: 0, speedPxPerS: 0, speedVariation: 0, sizeVariation: 0, ...properties });
}

export function image(texture: Texture, frameMode: EmitterProperties['frameMode'] = 'random'): Partial<EmitterProperties> {
  return { shape: 'image', assetId: texture, frameMode };
}

/** Sprite layer that plays all frames of a texture. */
export function flipbook(common: Common, texture: Texture, properties: Partial<SpriteProperties>): Layer {
  return sprite(common, { assetId: texture, lastFrame: images[texture].frames.length - 1, ...properties });
}

interface Recipe extends Omit<Preset, 'provenance' | 'version' | 'project'> {
  readonly canvas: { readonly width: number; readonly height: number };
  readonly durationMs: number;
  readonly seed: number;
  /** Drawn first to last. */
  readonly layers: readonly Layer[];
}

/** Completes a library entry: the images come from what the layers use. */
export function preset({ canvas, durationMs, seed, layers, ...entry }: Recipe): Preset {
  const used = new Set(layers.map(layerAssetId).filter((id) => id !== null)) as ReadonlySet<Texture>;
  return {
    ...entry,
    provenance: 'Original do VFX Studio, criado para a Starter Library',
    version: 1,
    project: {
      ...BASE,
      projectId: `preset-${entry.id}`,
      metadata: { name: entry.name, author: 'VFX Studio' },
      canvas,
      durationMs,
      seed,
      assets: [...used].map((id) => asset(id, TEXTURES[id], 'linear', images[id])),
      layers,
    },
  };
}
