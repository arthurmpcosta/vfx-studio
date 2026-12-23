import type { EmitterProperties, HaloProperties, Layer, Project, SpriteProperties } from '../model/project';
import { usedAssets } from './metadata';

/** See docs/formats/recipe.md. Raise the version when a field changes meaning or goes away. */
export const RECIPE_FORMAT = 'vfx-studio-recipe';
export const RECIPE_VERSION = 1;

/**
 * Names of the algorithms the simulation uses, documented with the format. They change if
 * the numbers they produce ever change, so a consumer can tell.
 */
const ALGORITHMS = {
  random: 'sfc32-splitmix32-fnv1a/1',
  integration: 'semi-implicit-euler/1',
  colorInterpolation: 'srgb-gamma',
} as const;

function emitterRecipe(p: EmitterProperties) {
  return {
    emission: {
      mode: p.emissionMode,
      ...(p.emissionMode === 'burst' ? { count: p.burstCount } : { ratePerSecond: p.ratePerSecond }),
      maxParticles: p.maxParticles,
      area: { shape: 'disc', radiusPx: p.spawnRadiusPx },
    },
    motion: {
      directionDeg: p.directionDeg,
      spreadDeg: p.spreadDeg,
      speedPxPerS: p.speedPxPerS,
      speedVariation: p.speedVariation,
      accelerationPxPerS2: { x: p.accelXPxPerS2, y: p.accelYPxPerS2 },
    },
    life: { durationMs: p.lifeMs, variation: p.lifeVariation },
    appearance: {
      visual:
        p.shape === 'image'
          ? {
              type: 'image',
              image: p.assetId,
              frames: p.frameMode === 'fps' ? { mode: 'fps', framesPerSecond: p.framesPerSecond } : { mode: p.frameMode },
            }
          : { type: 'shape', shape: p.shape },
      sizePx: p.sizeOverLife,
      sizeVariation: p.sizeVariation,
      color: p.colorOverLife,
      opacity: p.opacityOverLife,
    },
    rotation: {
      orientation: p.orientation,
      initialDeg: p.rotationDeg,
      initialVariationDeg: p.rotationVariationDeg,
      spinDegPerS: p.spinDegPerS,
      spinVariation: p.spinVariation,
    },
    trail: p.trailEnabled
      ? {
          persistenceMs: p.trailMs,
          maxLengthPx: p.trailLengthPx,
          opacity: p.trailOpacity,
          width: p.trailWidth,
          taper: p.trailTaper,
          fade: p.trailFade,
        }
      : null,
  };
}

function haloRecipe(p: HaloProperties) {
  return {
    color: p.color,
    opacity: p.opacity,
    radiusPx: { start: p.radiusStartPx, end: p.radiusEndPx },
    fadeMs: { in: p.fadeInMs, out: p.fadeOutMs },
    pulse: { amount: p.pulseAmount, frequencyHz: p.pulseHz },
  };
}

function spriteRecipe(p: SpriteProperties) {
  return {
    image: p.assetId,
    tint: p.tint,
    opacity: p.opacity,
    anchor: { x: p.anchorX, y: p.anchorY },
    fadeMs: { in: p.fadeInMs, out: p.fadeOutMs },
    animation: {
      firstFrame: p.firstFrame,
      lastFrame: p.lastFrame,
      framesPerSecond: p.framesPerSecond,
      playback: p.playback,
    },
  };
}

function content(layer: Layer) {
  switch (layer.type) {
    case 'emitter':
      return { emitter: emitterRecipe(layer.properties) };
    case 'halo':
      return { halo: haloRecipe(layer.properties) };
    case 'sprite':
      return { sprite: spriteRecipe(layer.properties) };
  }
}

export const recipeImagePath = (assetId: string) => `images/${assetId}.png`;

/**
 * Description of the effect for other programs: what is drawn, without what only the
 * editor needs (hidden layers, unused images, inactive settings). It cannot be opened as
 * a project again.
 */
export function effectRecipe(project: Project): object {
  return {
    format: RECIPE_FORMAT,
    formatVersion: RECIPE_VERSION,
    generator: 'VFX Studio',
    effect: { id: project.projectId, name: project.metadata.name, author: project.metadata.author },
    canvas: project.canvas,
    conventions: { origin: 'canvas-centre', xAxis: 'right', yAxis: 'down', angles: 'degrees-clockwise', time: 'ms' },
    timeline: { durationMs: project.durationMs, loop: project.loop },
    simulation: { stepsPerSecond: project.simulationHz, seed: project.seed, ...ALGORITHMS },
    images: usedAssets(project).map(({ id, name, author, license, filter, width, height, frames }) => ({
      id,
      file: recipeImagePath(id),
      name,
      author,
      license,
      filter,
      width,
      height,
      frames,
    })),
    // Drawn first to last: the last layer is on top.
    layers: project.layers
      .filter((layer) => layer.visible)
      .map((layer) => ({
        id: layer.id,
        name: layer.name,
        type: layer.type,
        blend: layer.blend,
        startMs: layer.startMs,
        durationMs: layer.durationMs,
        transform: { x: layer.x, y: layer.y, rotationDeg: layer.rotationDeg, scaleX: layer.scaleX, scaleY: layer.scaleY },
        ...content(layer),
      })),
  };
}
