import { GROUP_DEFAULTS, LAYER_DEFAULTS, SHAPE_DEFAULTS } from '../../src/model/defaults';
import type { Gradient, HexColor, Vertex } from '../../src/model/fields';
import type { AnimatedField, Easing, EasingCurve, GroupLayer, Keyframe, Layer, ShapeLayer, ShapeProperties, Track } from '../../src/model/project';
import type { Common } from '../../src/presets/build';

/** Short notation for what schema 3 added, next to the one of the presets. */
export type Placed = Common & Partial<Pick<Layer, 'parentId' | 'animation'>>;

/** Curves with an exact meaning: see docs/model/schema-v3.md. */
export const EASE = {
  /** √x */
  root: [0, 1 / 3, 1 / 3, 2 / 3],
  /** 1 − (1 − x)² */
  out: [1 / 3, 2 / 3, 2 / 3, 1],
  /** 1 − (1 − x)³ */
  outStrong: [1 / 3, 1, 2 / 3, 1],
  /** x² */
  in: [1 / 3, 0, 2 / 3, 1 / 3],
  /** x²(3 − 2x) */
  smooth: [1 / 3, 0, 2 / 3, 1],
} as const satisfies Record<string, EasingCurve>;

type Point = readonly [timeMs: number, value: number, easing?: Exclude<Easing, 'bezier'> | keyof typeof EASE];

/** `track('x', [0, 10, 'root'], [200, 60])`: time, value and how it goes on to the next. */
export function track(property: AnimatedField, ...points: readonly Point[]): Track {
  const keys = points.map(([timeMs, value, easing = 'linear']): Keyframe =>
    easing === 'linear' || easing === 'hold' ? { timeMs, value, easing } : { timeMs, value, easing: 'bezier', curve: EASE[easing] },
  );
  return { property, keys };
}

export function group(common: Placed, slot: string | null = null): GroupLayer {
  return { ...LAYER_DEFAULTS, ...common, type: 'group', properties: { ...GROUP_DEFAULTS, slot } };
}

export function shape(common: Placed, properties: Partial<ShapeProperties>): ShapeLayer {
  return { ...LAYER_DEFAULTS, ...common, type: 'shape', properties: { ...SHAPE_DEFAULTS, ...properties } };
}

export type Stop = readonly [t: number, color: HexColor, opacity: number];

/** `gradient([0, '#ffffff', 1], [1, '#5aa9ff', 0])`: position, colour and opacity. */
export function gradient(...stops: readonly Stop[]): Gradient {
  return { interpolation: 'linear', keys: stops.map(([t, color, opacity]) => ({ t, color, opacity })) };
}

export function points(...list: readonly (readonly [x: number, y: number])[]): readonly Vertex[] {
  return list.map(([x, y]) => ({ x, y }));
}
