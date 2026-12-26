import type { Gradient, TrailStrand } from '../../model/fields';
import type { BlendMode, Cap, ParticleVisual } from '../../model/project';

/** Scale, then rotate, then move, relative to the group the layer is in or to the canvas centre. */
export interface LayerTransform {
  readonly x: number;
  readonly y: number;
  /** Radians, clockwise on screen. */
  readonly rotation: number;
  readonly scaleX: number;
  readonly scaleY: number;
}

/**
 * a, b, c, d, tx, ty: x' = a·x + c·y + tx and y' = b·x + d·y + ty. Always complete: groups
 * that rotate and scale unevenly also shear, which no position, angle and scale can say.
 */
export type Matrix = readonly [a: number, b: number, c: number, d: number, tx: number, ty: number];

export interface LayerPlacement {
  /** Of the layer alone, at this instant. The same as `matrix` for a layer outside groups. */
  readonly transform: LayerTransform;
  /** From the layer's coordinates to the canvas, with every group applied. */
  readonly matrix: Matrix;
  /** Composition point of the outermost group, if it has one. The order of the layers still holds. */
  readonly slot: string | null;
}

interface LayerSnapshotBase extends LayerPlacement {
  readonly layerId: string;
  readonly blend: BlendMode;
}

/** A trail with its own look, drawn as one band for each strand along the same samples. */
export interface TrailMaterial {
  readonly blend: BlendMode;
  /** Relative to the particles of the layer. */
  readonly order: 'behind' | 'front';
  readonly cap: Cap;
  /**
   * From back to front, for each particle in turn. A strand multiplies the width, the
   * alpha and, channel by channel, the colour of the samples.
   */
  readonly strands: readonly (Omit<TrailStrand, 'color'> & { readonly color: number })[];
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
  /** `null`: a soft ribbon behind the particles, blended like them. */
  readonly material: TrailMaterial | null;
}

/**
 * Read-only visual state handed to the renderer. Arrays are views over buffers
 * reused by the simulation: valid until its next step, seek or reset, and only
 * the first `count` entries are meaningful. Coordinates are local to the layer. Every
 * alpha already includes the opacity of the layer and of its groups.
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

export type Paint =
  | { readonly kind: 'solid'; readonly color: number }
  | {
      /** Position in the gradient: x' for `linear`, √(x'² + y'²) for `radial`, limited to 0–1. */
      readonly kind: 'linear' | 'radial';
      readonly gradient: Gradient;
      /** From the layer's coordinates to those of the gradient. */
      readonly matrix: Matrix;
    };

/** Triangles in the layer's coordinates. New objects when they change, never reused buffers. */
export interface ShapePart {
  /** x, y of each vertex. */
  readonly vertices: Float32Array;
  readonly indices: Uint16Array;
  readonly paint: Paint;
  readonly alpha: number;
}

export interface ShapeSnapshot extends LayerSnapshotBase {
  readonly kind: 'shape';
  /** Drawn in order: the fill, then the stroke over it. Only what is visible. */
  readonly parts: readonly ShapePart[];
}

export type LayerSnapshot = ParticlesSnapshot | HaloSnapshot | SpriteSnapshot | ShapeSnapshot;

export interface Snapshot {
  readonly step: number;
  readonly timeMs: number;
  /** Visible layers, without the groups, in the project's order: first drawn first. */
  readonly layers: readonly LayerSnapshot[];
}

export const DEG_TO_RAD = Math.PI / 180;
