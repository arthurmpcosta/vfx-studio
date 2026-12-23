import type { BlendMode, Layer, ParticleVisual } from '../../model/project';

/** Scale, then rotate, then move, relative to the canvas centre. */
export interface LayerTransform {
  readonly x: number;
  readonly y: number;
  /** Radians, clockwise on screen. */
  readonly rotation: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

interface LayerSnapshotBase {
  readonly layerId: string;
  readonly blend: BlendMode;
  readonly transform: LayerTransform;
}

/**
 * Ribbons behind the particles, as `points` samples per particle from head to tail.
 * The samples of particle i start at i × points. Unused samples have zero width.
 */
export interface TrailsSnapshot {
  readonly points: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly width: Float32Array;
  readonly alpha: Float32Array;
  readonly color: Uint32Array;
}

/**
 * Read-only visual state handed to the renderer. Arrays are views over buffers
 * reused by the simulation: valid until its next step, seek or reset, and only
 * the first `count` entries are meaningful. Coordinates are local to the layer.
 */
export interface ParticlesSnapshot extends LayerSnapshotBase {
  readonly kind: 'particles';
  readonly shape: ParticleVisual;
  /** Set only when `shape` is `image`. */
  readonly assetId: string | null;
  /** Buffer capacity: the emitter's particle limit. */
  readonly capacity: number;
  /** Includes dead particles whose trail is still fading; those have zero size. */
  readonly count: number;
  readonly x: Float64Array;
  readonly y: Float64Array;
  /** Diameter, or longest side of an image frame, in logical pixels. */
  readonly size: Float64Array;
  /** Radians, clockwise on screen. */
  readonly rotation: Float64Array;
  readonly alpha: Float64Array;
  /** 0xRRGGBB, not premultiplied. */
  readonly color: Uint32Array;
  /** Asset frame index; zero for shapes. */
  readonly frame: Uint16Array;
  readonly trails: TrailsSnapshot | null;
}

export interface HaloSnapshot extends LayerSnapshotBase {
  readonly kind: 'halo';
  readonly radius: number;
  readonly alpha: number;
  readonly color: number;
}

export interface SpriteSnapshot extends LayerSnapshotBase {
  readonly kind: 'sprite';
  readonly assetId: string;
  readonly frame: number;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly alpha: number;
  readonly color: number;
}

export type LayerSnapshot = ParticlesSnapshot | HaloSnapshot | SpriteSnapshot;

export interface Snapshot {
  readonly step: number;
  readonly timeMs: number;
  /** Visible layers in the project's order: first drawn first. */
  readonly layers: readonly LayerSnapshot[];
}

export const DEG_TO_RAD = Math.PI / 180;

export function layerTransform(layer: Layer): LayerTransform {
  const { x, y, rotationDeg, scaleX, scaleY } = layer;
  return { x, y, rotation: rotationDeg * DEG_TO_RAD, scaleX, scaleY };
}
