import type { EmitterProperties, HaloProperties, LayerCommon, SpriteProperties } from './project';

/** Starting values for new layers. Changing them never affects saved projects. */
export const LAYER_DEFAULTS: Omit<LayerCommon, 'name'> = {
  visible: true,
  blend: 'normal',
  x: 0,
  y: 0,
  rotationDeg: 0,
  scaleX: 1,
  scaleY: 1,
  startMs: 0,
  durationMs: 1000,
};

export const EMITTER_DEFAULTS: EmitterProperties = {
  shape: 'circle',
  assetId: null,
  frameMode: 'life',
  framesPerSecond: 12,
  emissionMode: 'continuous',
  ratePerSecond: 60,
  burstCount: 40,
  maxParticles: 400,
  spawnRadiusPx: 0,
  lifeMs: 800,
  lifeVariation: 0.25,
  speedPxPerS: 80,
  speedVariation: 0.3,
  directionDeg: 0,
  spreadDeg: 360,
  accelXPxPerS2: 0,
  accelYPxPerS2: 0,
  orientation: 'fixed',
  rotationDeg: 0,
  rotationVariationDeg: 0,
  spinDegPerS: 0,
  spinVariation: 0,
  sizeOverLife: { interpolation: 'linear', keys: [{ t: 0, value: 12 }, { t: 1, value: 0 }] },
  sizeVariation: 0.2,
  colorOverLife: { interpolation: 'linear', keys: [{ t: 0, color: '#ffffff' }, { t: 1, color: '#ffffff' }] },
  opacityOverLife: { interpolation: 'linear', keys: [{ t: 0, value: 1 }, { t: 1, value: 0 }] },
  trailEnabled: false,
  trailMs: 250,
  trailLengthPx: 160,
  trailOpacity: 0.6,
  trailWidth: 0.6,
  trailTaper: 0.8,
  trailFade: 1,
};

export const HALO_DEFAULTS: HaloProperties = {
  color: '#5aa9ff',
  opacity: 0.6,
  radiusStartPx: 80,
  radiusEndPx: 80,
  fadeInMs: 200,
  fadeOutMs: 300,
  pulseAmount: 0,
  pulseHz: 2,
};

/** `assetId` has no default: a sprite only exists once there is an image. */
export const SPRITE_DEFAULTS: Omit<SpriteProperties, 'assetId'> = {
  tint: '#ffffff',
  opacity: 1,
  anchorX: 0.5,
  anchorY: 0.5,
  fadeInMs: 0,
  fadeOutMs: 0,
  firstFrame: 0,
  lastFrame: 0,
  framesPerSecond: 12,
  playback: 'loop',
};
