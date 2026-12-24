import type { InferFields } from './fields';

/**
 * Project schema v2 (V0.1B). See docs/model/schema-v2.md for semantics. Version 1
 * files are converted by migrate.ts.
 *
 * Units: ms, px, px/s, px/s², degrees clockwise (0° = +x, +y points down).
 * Origin (0,0) is the centre of the logical canvas.
 */
export const SCHEMA_VERSION = 2;
export const SIMULATION_HZ = 120;

export const LIMITS = {
  /** Size of an imported JSON document, in UTF-16 code units. */
  documentLength: 20_000_000,
  layers: 16,
  /** Sum of `maxParticles` over all emitters. */
  totalParticles: 10_000,
  /** Sum of `maxParticles` over the emitters that draw trails. */
  trailParticles: 4_000,
  assets: 32,
  framesPerAsset: 256,
  /** Size of one PNG file and of all of them together. */
  assetBytes: 4 * 1024 * 1024,
  totalAssetBytes: 12 * 1024 * 1024,
  assetSidePx: 4096,
  /** Width × height summed over all assets: 64 MiB once decoded. */
  totalAssetPixels: 4096 * 4096,
} as const;

export const PARTICLE_SHAPES = ['circle', 'square', 'diamond', 'spark', 'ring', 'glow'] as const;
/** `image` draws frames of a project asset instead of a procedural shape. */
export const PARTICLE_VISUALS = [...PARTICLE_SHAPES, 'image'] as const;
export const ORIENTATIONS = ['fixed', 'velocity'] as const;
export const PARTICLE_FRAME_MODES = ['life', 'fps', 'random'] as const;
export const SPRITE_PLAYBACKS = ['loop', 'once', 'pingpong'] as const;
export const ASSET_FILTERS = ['nearest', 'linear'] as const;
export const BLEND_MODES = ['normal', 'add'] as const;
export const EMISSION_MODES = ['continuous', 'burst'] as const;
export type ParticleShape = (typeof PARTICLE_SHAPES)[number];
export type ParticleVisual = (typeof PARTICLE_VISUALS)[number];
export type AssetFilter = (typeof ASSET_FILTERS)[number];
export type BlendMode = (typeof BLEND_MODES)[number];

export const METADATA_FIELDS = {
  name: { kind: 'text', maxLength: 80 },
  author: { kind: 'text', maxLength: 80, allowEmpty: true },
} as const;

export const CANVAS_FIELDS = {
  width: { kind: 'number', min: 16, max: 1024, integer: true },
  height: { kind: 'number', min: 16, max: 1024, integer: true },
} as const;

export const PROJECT_FIELDS = {
  durationMs: { kind: 'number', min: 100, max: 30_000 },
  loop: { kind: 'boolean' },
  seed: { kind: 'number', min: 0, max: 0xffffffff, integer: true },
} as const;

export const LAYER_FIELDS = {
  name: { kind: 'text', maxLength: 60 },
  /** Hidden layers are neither simulated nor drawn. */
  visible: { kind: 'boolean' },
  blend: { kind: 'enum', values: BLEND_MODES },
  /**
   * Transform of the whole layer around its origin, relative to the canvas centre:
   * scale, then rotate, then move. It also turns directions and accelerations.
   */
  x: { kind: 'number', min: -2048, max: 2048 },
  y: { kind: 'number', min: -2048, max: 2048 },
  rotationDeg: { kind: 'number', min: -360, max: 360 },
  scaleX: { kind: 'number', min: -16, max: 16 },
  scaleY: { kind: 'number', min: -16, max: 16 },
  startMs: { kind: 'number', min: 0, max: 30_000 },
  /** Emission window (emitter) or visible window (halo, sprite). Living particles outlast it. */
  durationMs: { kind: 'number', min: 10, max: 30_000 },
} as const;

/** `*Variation` v scales the base value by a random factor in [1 − v, 1 + v). */
export const EMITTER_FIELDS = {
  shape: { kind: 'enum', values: PARTICLE_VISUALS },
  /** Used, and then required, only when `shape` is `image`. */
  assetId: { kind: 'asset', optional: true },
  /** Which asset frame a particle shows: spread over its life, at a rate, or one at random. */
  frameMode: { kind: 'enum', values: PARTICLE_FRAME_MODES },
  framesPerSecond: { kind: 'number', min: 0, max: 120 },
  emissionMode: { kind: 'enum', values: EMISSION_MODES },
  ratePerSecond: { kind: 'number', min: 0, max: 5000 },
  burstCount: { kind: 'number', min: 0, max: 5000, integer: true },
  maxParticles: { kind: 'number', min: 1, max: LIMITS.totalParticles, integer: true },
  spawnRadiusPx: { kind: 'number', min: 0, max: 1024 },
  lifeMs: { kind: 'number', min: 10, max: 10_000 },
  lifeVariation: { kind: 'number', min: 0, max: 1 },
  speedPxPerS: { kind: 'number', min: 0, max: 4000 },
  speedVariation: { kind: 'number', min: 0, max: 1 },
  directionDeg: { kind: 'number', min: -360, max: 360 },
  /** Full opening of the emission cone. */
  spreadDeg: { kind: 'number', min: 0, max: 360 },
  accelXPxPerS2: { kind: 'number', min: -5000, max: 5000 },
  accelYPxPerS2: { kind: 'number', min: -5000, max: 5000 },
  /** `velocity` points +x of the shape along the motion; the angles below are added to it. */
  orientation: { kind: 'enum', values: ORIENTATIONS },
  rotationDeg: { kind: 'number', min: -360, max: 360 },
  /** Full range of the random initial angle, centred on `rotationDeg`. */
  rotationVariationDeg: { kind: 'number', min: 0, max: 360 },
  spinDegPerS: { kind: 'number', min: -3600, max: 3600 },
  /** Above 1, some particles spin the other way. */
  spinVariation: { kind: 'number', min: 0, max: 2 },
  /** Over particle life, not over the timeline. */
  sizeOverLife: { kind: 'curve', min: 0, max: 1024 },
  sizeVariation: { kind: 'number', min: 0, max: 1 },
  colorOverLife: { kind: 'ramp' },
  opacityOverLife: { kind: 'curve', min: 0, max: 1 },
  trailEnabled: { kind: 'boolean' },
  /** How long a point of the path stays visible, also after the particle dies. */
  trailMs: { kind: 'number', min: 20, max: 2000 },
  trailLengthPx: { kind: 'number', min: 1, max: 2048 },
  trailOpacity: { kind: 'number', min: 0, max: 1 },
  /** Thickness as a fraction of the particle's. */
  trailWidth: { kind: 'number', min: 0, max: 2 },
  /** Share of the thickness lost at the tail. */
  trailTaper: { kind: 'number', min: 0, max: 1 },
  /** Share of the opacity lost at the tail. */
  trailFade: { kind: 'number', min: 0, max: 1 },
} as const;

export const HALO_FIELDS = {
  color: { kind: 'color' },
  opacity: { kind: 'number', min: 0, max: 1 },
  radiusStartPx: { kind: 'number', min: 0, max: 1024 },
  radiusEndPx: { kind: 'number', min: 0, max: 1024 },
  fadeInMs: { kind: 'number', min: 0, max: 30_000 },
  fadeOutMs: { kind: 'number', min: 0, max: 30_000 },
  /** Fraction of the opacity removed at the trough of the pulse. */
  pulseAmount: { kind: 'number', min: 0, max: 1 },
  pulseHz: { kind: 'number', min: 0, max: 30 },
} as const;

export const SPRITE_FIELDS = {
  assetId: { kind: 'asset', optional: false },
  /** Multiplies the image colours; white keeps them. */
  tint: { kind: 'color' },
  opacity: { kind: 'number', min: 0, max: 1 },
  /** Fraction of the frame that sits on the layer position and is the pivot of its transform. */
  anchorX: { kind: 'number', min: 0, max: 1 },
  anchorY: { kind: 'number', min: 0, max: 1 },
  fadeInMs: { kind: 'number', min: 0, max: 30_000 },
  fadeOutMs: { kind: 'number', min: 0, max: 30_000 },
  /** Zero-based and inclusive; indices past the last frame of the asset use that frame. */
  firstFrame: { kind: 'number', min: 0, max: LIMITS.framesPerAsset - 1, integer: true },
  lastFrame: { kind: 'number', min: 0, max: LIMITS.framesPerAsset - 1, integer: true },
  framesPerSecond: { kind: 'number', min: 0, max: 120 },
  playback: { kind: 'enum', values: SPRITE_PLAYBACKS },
} as const;

export const ASSET_FIELDS = {
  name: { kind: 'text', maxLength: 80 },
  author: { kind: 'text', maxLength: 80, allowEmpty: true },
  license: { kind: 'text', maxLength: 120, allowEmpty: true },
  filter: { kind: 'enum', values: ASSET_FILTERS },
  width: { kind: 'number', min: 1, max: LIMITS.assetSidePx, integer: true },
  height: { kind: 'number', min: 1, max: LIMITS.assetSidePx, integer: true },
} as const;

/** Frame rectangle in image pixels, from the top left corner. */
export const FRAME_FIELDS = {
  x: { kind: 'number', min: 0, max: LIMITS.assetSidePx, integer: true },
  y: { kind: 'number', min: 0, max: LIMITS.assetSidePx, integer: true },
  width: { kind: 'number', min: 1, max: LIMITS.assetSidePx, integer: true },
  height: { kind: 'number', min: 1, max: LIMITS.assetSidePx, integer: true },
} as const;

export type AssetFrame = InferFields<typeof FRAME_FIELDS>;

/** An imported image, embedded in the project so it never depends on other files. */
export interface Asset extends InferFields<typeof ASSET_FIELDS> {
  readonly id: string;
  readonly mime: 'image/png';
  /** In playback order. */
  readonly frames: readonly AssetFrame[];
  /** The original PNG file, byte for byte, in base64. */
  readonly data: string;
}

export type SpriteProperties = InferFields<typeof SPRITE_FIELDS>;
export type EmitterProperties = InferFields<typeof EMITTER_FIELDS>;
export type HaloProperties = InferFields<typeof HALO_FIELDS>;
export type LayerCommon = InferFields<typeof LAYER_FIELDS>;

export interface EmitterLayer extends LayerCommon {
  /** Stable identifier; also part of the emitter's random stream. */
  readonly id: string;
  readonly type: 'emitter';
  readonly properties: EmitterProperties;
}

export interface HaloLayer extends LayerCommon {
  readonly id: string;
  readonly type: 'halo';
  readonly properties: HaloProperties;
}

export interface SpriteLayer extends LayerCommon {
  readonly id: string;
  readonly type: 'sprite';
  readonly properties: SpriteProperties;
}

export type Layer = EmitterLayer | HaloLayer | SpriteLayer;

export interface Project extends InferFields<typeof PROJECT_FIELDS> {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly projectId: string;
  readonly simulationHz: typeof SIMULATION_HZ;
  readonly metadata: InferFields<typeof METADATA_FIELDS>;
  readonly canvas: InferFields<typeof CANVAS_FIELDS>;
  readonly assets: readonly Asset[];
  /** Drawn first to last: the last layer is on top. */
  readonly layers: readonly Layer[];
}

/** The asset a layer draws, if any. */
export function layerAssetId(layer: Layer): string | null {
  if (layer.type === 'sprite') return layer.properties.assetId;
  return layer.type === 'emitter' && layer.properties.shape === 'image' ? layer.properties.assetId : null;
}

/** Images drawn by visible layers. */
export function usedAssets({ layers, assets }: Project): readonly Asset[] {
  const used = new Set(layers.filter((layer) => layer.visible).map(layerAssetId));
  return assets.filter((asset) => used.has(asset.id));
}
