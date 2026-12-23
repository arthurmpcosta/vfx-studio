import type { BlendMode, ParticleShape } from '../../model/project';

/**
 * Read-only visual state handed to the renderer. Arrays are views over buffers
 * reused by the simulation: valid until its next step, seek or reset, and only
 * the first `count` entries are meaningful.
 */
export interface ParticlesSnapshot {
  readonly kind: 'particles';
  readonly layerId: string;
  readonly shape: ParticleShape;
  readonly blend: BlendMode;
  /** Buffer capacity: the emitter's particle limit. */
  readonly capacity: number;
  readonly count: number;
  /** Canvas-centred logical pixels. */
  readonly x: Float64Array;
  readonly y: Float64Array;
  /** Diameter in logical pixels. */
  readonly size: Float64Array;
  /** Radians, clockwise on screen. */
  readonly rotation: Float64Array;
  readonly alpha: Float64Array;
  /** 0xRRGGBB, not premultiplied. */
  readonly color: Uint32Array;
}

export interface HaloSnapshot {
  readonly kind: 'halo';
  readonly layerId: string;
  readonly blend: BlendMode;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly alpha: number;
  readonly color: number;
}

export type LayerSnapshot = ParticlesSnapshot | HaloSnapshot;

export interface Snapshot {
  readonly step: number;
  readonly timeMs: number;
  /** Same order as the project's layers: first drawn first. */
  readonly layers: readonly LayerSnapshot[];
}
