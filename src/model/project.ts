import type { InferFields } from './fields';

/**
 * Project schema v1 (V0.1A subset). See docs/model/schema-v1.md for semantics.
 *
 * Units: ms, px, px/s, px/s², degrees clockwise (0° = +x, +y points down).
 * Origin (0,0) is the centre of the logical canvas.
 */
export const SCHEMA_VERSION = 1;
export const SIMULATION_HZ = 120;

export const LIMITS = {
  /** Size of an imported JSON document, in UTF-16 code units. */
  documentLength: 1_000_000,
  layers: 16,
  /** Sum of `maxParticles` over all emitters. */
  totalParticles: 10_000,
} as const;

export const PARTICLE_SHAPES = ['circle', 'square', 'diamond', 'spark', 'ring', 'glow'] as const;
export const BLEND_MODES = ['normal', 'add'] as const;
export const EMISSION_MODES = ['continuous', 'burst'] as const;
export type ParticleShape = (typeof PARTICLE_SHAPES)[number];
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
  blend: { kind: 'enum', values: BLEND_MODES },
  /** Layer position relative to the canvas centre. */
  x: { kind: 'number', min: -2048, max: 2048 },
  y: { kind: 'number', min: -2048, max: 2048 },
  startMs: { kind: 'number', min: 0, max: 30_000 },
  /** Emission window (emitter) or visible window (halo). Living particles outlast it. */
  durationMs: { kind: 'number', min: 10, max: 30_000 },
} as const;

/** `*Variation` v scales the base value by a random factor in [1 − v, 1 + v). */
export const EMITTER_FIELDS = {
  shape: { kind: 'enum', values: PARTICLE_SHAPES },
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
  sizeStartPx: { kind: 'number', min: 0, max: 1024 },
  sizeEndPx: { kind: 'number', min: 0, max: 1024 },
  sizeVariation: { kind: 'number', min: 0, max: 1 },
  colorStart: { kind: 'color' },
  colorEnd: { kind: 'color' },
  opacityStart: { kind: 'number', min: 0, max: 1 },
  opacityEnd: { kind: 'number', min: 0, max: 1 },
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

export type Layer = EmitterLayer | HaloLayer;

export interface Project extends InferFields<typeof PROJECT_FIELDS> {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly projectId: string;
  readonly simulationHz: typeof SIMULATION_HZ;
  readonly metadata: InferFields<typeof METADATA_FIELDS>;
  readonly canvas: InferFields<typeof CANVAS_FIELDS>;
  /** Drawn first to last: the last layer is on top. */
  readonly layers: readonly Layer[];
}
