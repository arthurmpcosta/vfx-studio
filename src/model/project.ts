import type { FieldSpec, InferFields } from './fields';

/**
 * Project schema v3 (V0.3). See docs/model/schema-v3.md for semantics. Files of versions 1
 * and 2 are converted by migrate.ts.
 *
 * Units: ms, px, px/s, px/s², degrees clockwise (0° = +x, +y points down).
 * Origin (0,0) is the centre of the logical canvas.
 */
export const SCHEMA_VERSION = 3;
export const SIMULATION_HZ = 120;

export const LIMITS = {
  /** Size of an imported JSON document, in UTF-16 code units. */
  documentLength: 20_000_000,
  /** Groups included. */
  layers: 128,
  /** Groups inside groups, counting the outermost. */
  groupDepth: 4,
  keysPerTrack: 32,
  /** Sum over every track of every layer. */
  totalKeys: 2048,
  verticesPerPath: 64,
  /**
   * Sum over the shapes of the most triangles each can need, whatever its size at an
   * instant (`shapeTriangles`). Bounds the geometry built and sent to the GPU per frame.
   */
  shapeTriangles: 65_536,
  /** Sides of the polygon that stands for a whole turn of a curve. */
  curveSegments: 128,
  strandsPerTrail: 4,
  /** Sum of `maxParticles` × strands over the emitters that draw trails. */
  trailRibbons: 8_000,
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
export const TRAIL_MATERIALS = ['particle', 'own'] as const;
export const TRAIL_WIDTH_MODES = ['relative', 'fixed'] as const;
export const CAPS = ['flat', 'round'] as const;
export const TRAIL_ORDERS = ['behind', 'front'] as const;
export const PRIMITIVES = [
  'rectangle', 'ellipse', 'circle', 'polygon', 'star', 'ring', 'arc', 'segment', 'path',
] as const;
export const FILLS = ['none', 'solid', 'linear', 'radial'] as const;
export const EASINGS = ['linear', 'hold', 'bezier'] as const;
export type Primitive = (typeof PRIMITIVES)[number];
export type Cap = (typeof CAPS)[number];
export type Easing = (typeof EASINGS)[number];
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
  /** Multiplies the opacity of everything in the layer, and of the layers of a group. */
  opacity: { kind: 'number', min: 0, max: 1 },
  /** Only the editor cares: a locked layer, or one in a locked group, refuses edits. */
  locked: { kind: 'boolean' },
} as const;

/** Look of a trail that does not follow the particle's. New in schema 3. */
export const TRAIL_MATERIAL_FIELDS = {
  /**
   * `particle` is the look of V0.1B: colour, opacity and blend of the particle. `own` uses
   * the fields below instead, together with `trailOpacity` and, if relative, `trailWidth`.
   */
  trailMaterial: { kind: 'enum', values: TRAIL_MATERIALS },
  trailBlend: { kind: 'enum', values: BLEND_MODES },
  /** The next three run along the trail, from the head (0) to the tail (1). */
  trailColorAlong: { kind: 'ramp' },
  trailOpacityAlong: { kind: 'curve', min: 0, max: 1 },
  trailWidthAlong: { kind: 'curve', min: 0, max: 1 },
  /** The whole trail over the particle's life; it keeps the last value after death. */
  trailOpacityOverLife: { kind: 'curve', min: 0, max: 1 },
  trailWidthMode: { kind: 'enum', values: TRAIL_WIDTH_MODES },
  trailWidthPx: { kind: 'number', min: 0, max: 512 },
  trailCap: { kind: 'enum', values: CAPS },
  /** Relative to all the particles of the layer. */
  trailOrder: { kind: 'enum', values: TRAIL_ORDERS },
  trailStrands: { kind: 'strands', max: LIMITS.strandsPerTrail },
} as const;

/** Emitter of schema 2. `*Variation` v scales the base value by a random factor in [1 − v, 1 + v). */
export const EMITTER_FIELDS_V2 = {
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

export const EMITTER_FIELDS = { ...EMITTER_FIELDS_V2, ...TRAIL_MATERIAL_FIELDS } as const;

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

/**
 * Geometry around the layer's origin, before its transform. Each primitive uses only some
 * of the measures (`PRIMITIVE_FIELDS`); the others keep their values, unused.
 */
export const SHAPE_FIELDS = {
  primitive: { kind: 'enum', values: PRIMITIVES },
  widthPx: { kind: 'number', min: 0, max: 2048 },
  heightPx: { kind: 'number', min: 0, max: 2048 },
  /** Outer radius, to the corners in polygons and stars. */
  radiusPx: { kind: 'number', min: 0, max: 1024 },
  /** Never larger than `radiusPx` when drawn. */
  innerRadiusPx: { kind: 'number', min: 0, max: 1024 },
  /** Corners of a polygon, points of a star. */
  sides: { kind: 'number', min: 3, max: 32, integer: true },
  startDeg: { kind: 'number', min: -360, max: 360 },
  /** Clockwise when positive. */
  sweepDeg: { kind: 'number', min: -360, max: 360 },
  lengthPx: { kind: 'number', min: 0, max: 2048 },
  /** At the start (−x) and at the end (+x) of a segment. */
  thicknessPx: { kind: 'number', min: 0, max: 1024 },
  endThicknessPx: { kind: 'number', min: 0, max: 1024 },
  cap: { kind: 'enum', values: CAPS },
  vertices: { kind: 'vertices', min: 3, max: LIMITS.verticesPerPath, limit: 1024 },
  /** Fraction of the box that sits on the layer's origin. Paths have their own coordinates. */
  anchorX: { kind: 'number', min: 0, max: 1 },
  anchorY: { kind: 'number', min: 0, max: 1 },
  fill: { kind: 'enum', values: FILLS },
  fillColor: { kind: 'color' },
  fillGradient: { kind: 'gradient' },
  /** Direction of a linear gradient, across the whole box. */
  fillAngleDeg: { kind: 'number', min: -360, max: 360 },
  /** Centre of a radial gradient, as a fraction of the box; its radius, in half boxes. */
  fillCentreX: { kind: 'number', min: 0, max: 1 },
  fillCentreY: { kind: 'number', min: 0, max: 1 },
  fillRadius: { kind: 'number', min: 0.01, max: 4 },
  fillOpacity: { kind: 'number', min: 0, max: 1 },
  /** Centred on the outline and drawn over the fill. */
  strokeEnabled: { kind: 'boolean' },
  strokeColor: { kind: 'color' },
  strokeWidthPx: { kind: 'number', min: 0, max: 256 },
  strokeOpacity: { kind: 'number', min: 0, max: 1 },
} as const;

/** Measures each primitive reads, in the order the inspector shows them. */
export const PRIMITIVE_FIELDS = {
  rectangle: ['widthPx', 'heightPx'],
  ellipse: ['widthPx', 'heightPx'],
  circle: ['radiusPx'],
  polygon: ['sides', 'radiusPx'],
  star: ['sides', 'radiusPx', 'innerRadiusPx'],
  ring: ['radiusPx', 'innerRadiusPx'],
  arc: ['radiusPx', 'innerRadiusPx', 'startDeg', 'sweepDeg'],
  segment: ['lengthPx', 'thicknessPx', 'endThicknessPx', 'cap'],
  path: ['vertices'],
} as const satisfies Readonly<Record<Primitive, readonly (keyof typeof SHAPE_FIELDS)[]>>;

/** The most triangles a shape can need: fill, plus three for each side of the outline. */
export function shapeTriangles({ primitive, sides, cap, vertices, fill, strokeEnabled }: ShapeProperties): number {
  const turn = LIMITS.curveSegments;
  const [inside, outline] = {
    rectangle: [4, 4],
    ellipse: [turn, turn],
    circle: [turn, turn],
    polygon: [sides, sides],
    star: [2 * sides, 2 * sides],
    ring: [2 * turn, 2 * turn],
    arc: [2 * turn, 2 * turn + 2],
    segment: cap === 'round' ? [turn + 2, turn + 2] : [4, 4],
    path: [vertices.length - 2, vertices.length],
  }[primitive] as [number, number];
  return (fill === 'none' ? 0 : inside) + (strokeEnabled ? 3 * outline : 0);
}

export const GROUP_FIELDS = {
  /** Composition point: only on groups outside any other. */
  slot: { kind: 'slot' },
} as const;

export const KEYFRAME_FIELDS = {
  timeMs: { kind: 'number', min: 0, max: 30_000 },
  easing: { kind: 'enum', values: EASINGS },
} as const;
/** x1, y1, x2, y2 of a cubic Bézier from (0, 0) to (1, 1); y may overshoot. */
export const EASING_CURVE = {
  x: { kind: 'number', min: 0, max: 1 },
  y: { kind: 'number', min: -2, max: 3 },
} as const satisfies Record<string, FieldSpec>;

const { x, y, scaleX, scaleY, opacity } = LAYER_FIELDS;
/** Properties of any layer that keyframes can drive, with the range of their values. */
export const ANIMATED_LAYER_FIELDS = {
  x,
  y,
  /** Wider than the fixed field, for several turns. */
  rotationDeg: { kind: 'number', min: -36_000, max: 36_000 },
  scaleX,
  scaleY,
  opacity,
} as const;
/** Only for shapes, besides the ones above. */
export const ANIMATED_SHAPE_FIELDS = {
  widthPx: SHAPE_FIELDS.widthPx,
  heightPx: SHAPE_FIELDS.heightPx,
  radiusPx: SHAPE_FIELDS.radiusPx,
  innerRadiusPx: SHAPE_FIELDS.innerRadiusPx,
  startDeg: ANIMATED_LAYER_FIELDS.rotationDeg,
  sweepDeg: SHAPE_FIELDS.sweepDeg,
  lengthPx: SHAPE_FIELDS.lengthPx,
  thicknessPx: SHAPE_FIELDS.thicknessPx,
  endThicknessPx: SHAPE_FIELDS.endThicknessPx,
  fillOpacity: SHAPE_FIELDS.fillOpacity,
  strokeWidthPx: SHAPE_FIELDS.strokeWidthPx,
  strokeOpacity: SHAPE_FIELDS.strokeOpacity,
} as const;
export type AnimatedShapeField = keyof typeof ANIMATED_SHAPE_FIELDS;
export type AnimatedField = keyof typeof ANIMATED_LAYER_FIELDS | AnimatedShapeField;

/** Range of a track's values, or `undefined` if that type of layer cannot animate it. */
export function animatedSpec(type: string, property: string): { readonly min: number; readonly max: number } | undefined {
  const tables = type === 'shape' ? { ...ANIMATED_LAYER_FIELDS, ...ANIMATED_SHAPE_FIELDS } : ANIMATED_LAYER_FIELDS;
  return Object.hasOwn(tables, property) ? (tables as Record<string, { min: number; max: number }>)[property] : undefined;
}

export type EasingCurve = readonly [x1: number, y1: number, x2: number, y2: number];

export interface Keyframe {
  /** Since the layer's `startMs`: moving the layer in time moves its keyframes. */
  readonly timeMs: number;
  readonly value: number;
  /** How the value travels from this key to the next. */
  readonly easing: Easing;
  /** Present exactly when `easing` is `bezier`. */
  readonly curve?: EasingCurve;
}

/** Replaces the fixed value of a property. Before the first key and after the last, theirs hold. */
export interface Track {
  readonly property: AnimatedField;
  readonly keys: readonly Keyframe[];
}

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
export type ShapeProperties = InferFields<typeof SHAPE_FIELDS>;
export type GroupProperties = InferFields<typeof GROUP_FIELDS>;
export type LayerCommon = InferFields<typeof LAYER_FIELDS>;

interface LayerBase extends LayerCommon {
  /** Stable identifier; also part of an emitter's random stream. */
  readonly id: string;
  /** The group this layer is in, which comes before it in the list. */
  readonly parentId: string | null;
  /** At most one track per property. */
  readonly animation: readonly Track[];
}

export interface EmitterLayer extends LayerBase {
  readonly type: 'emitter';
  readonly properties: EmitterProperties;
}

export interface HaloLayer extends LayerBase {
  readonly type: 'halo';
  readonly properties: HaloProperties;
}

export interface SpriteLayer extends LayerBase {
  readonly type: 'sprite';
  readonly properties: SpriteProperties;
}

export interface ShapeLayer extends LayerBase {
  readonly type: 'shape';
  readonly properties: ShapeProperties;
}

/**
 * Moves, fades, hides and orders its layers together. It draws nothing and is not an
 * isolated picture: each layer inside blends with what is below on its own. `blend` and
 * `durationMs` have no effect on a group.
 */
export interface GroupLayer extends LayerBase {
  readonly type: 'group';
  readonly properties: GroupProperties;
}

export type DrawnLayer = EmitterLayer | HaloLayer | SpriteLayer | ShapeLayer;
export type Layer = DrawnLayer | GroupLayer;

export interface Project extends InferFields<typeof PROJECT_FIELDS> {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly projectId: string;
  readonly simulationHz: typeof SIMULATION_HZ;
  readonly metadata: InferFields<typeof METADATA_FIELDS>;
  readonly canvas: InferFields<typeof CANVAS_FIELDS>;
  readonly assets: readonly Asset[];
  /**
   * Drawn first to last: the last layer is on top. The layers of a group come right after
   * it, so a group is always one stretch of the list.
   */
  readonly layers: readonly Layer[];
}

/** The asset a layer draws, if any. */
export function layerAssetId(layer: Layer): string | null {
  if (layer.type === 'sprite') return layer.properties.assetId;
  return layer.type === 'emitter' && layer.properties.shape === 'image' ? layer.properties.assetId : null;
}

/** Layers that are neither hidden nor in a hidden group, groups included. */
export function visibleLayers(layers: readonly Layer[]): readonly Layer[] {
  const hidden = new Set<string>();
  return layers.filter((layer) => {
    if (layer.visible && !hidden.has(layer.parentId ?? '')) return true;
    hidden.add(layer.id);
    return false;
  });
}

/** Images drawn by visible layers. */
export function usedAssets({ layers, assets }: Project): readonly Asset[] {
  const used = new Set(visibleLayers(layers).map(layerAssetId));
  return assets.filter((asset) => used.has(asset.id));
}
