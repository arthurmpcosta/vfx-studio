import { animationTimeMs, trackValue } from '../core/animation/tracks';
import { msToSteps } from '../core/simulation/window';
import {
  ANIMATED_LAYER_FIELDS,
  ANIMATED_SHAPE_FIELDS,
  animatedSpec,
  PRIMITIVE_FIELDS,
  SIMULATION_HZ,
  type AnimatedField,
  type Easing,
  type EasingCurve,
  type Keyframe,
  type Layer,
} from '../model/project';

/** Times are kept to a microsecond, far below one step. */
const round = (value: number, digits = 3) => Number(value.toFixed(digits));

/** Common curves, by what they do between two keyframes. All but the last are exact. */
export const EASING_PRESETS = {
  smooth: { label: 'Suave nas duas pontas', curve: [1 / 3, 0, 2 / 3, 1] },
  out: { label: 'Desacelera', curve: [1 / 3, 2 / 3, 2 / 3, 1] },
  outStrong: { label: 'Desacelera forte', curve: [1 / 3, 1, 2 / 3, 1] },
  root: { label: 'Expansão em raiz quadrada', curve: [0, 1 / 3, 1 / 3, 2 / 3] },
  in: { label: 'Acelera', curve: [1 / 3, 0, 2 / 3, 1 / 3] },
  inStrong: { label: 'Acelera forte', curve: [1 / 3, 0, 2 / 3, 0] },
  overshoot: { label: 'Passa do ponto e volta', curve: [0.34, 1.56, 0.64, 1] },
} as const satisfies Record<string, { label: string; curve: EasingCurve }>;
export type EasingPreset = keyof typeof EASING_PRESETS;
export type EasingChoice = Exclude<Easing, 'bezier'> | EasingPreset | 'custom';

export function easingChoice({ easing, curve }: Pick<Keyframe, 'easing' | 'curve'>): EasingChoice {
  if (easing !== 'bezier') return easing;
  const presets = Object.keys(EASING_PRESETS) as EasingPreset[];
  return presets.find((name) => EASING_PRESETS[name].curve.every((value, i) => value === curve![i])) ?? 'custom';
}

export function withEasing({ timeMs, value, curve }: Keyframe, choice: EasingChoice): Keyframe {
  if (choice === 'linear' || choice === 'hold') return { timeMs, value, easing: choice };
  const chosen = choice === 'custom' ? (curve ?? [0.4, 0, 0.6, 1]) : EASING_PRESETS[choice].curve;
  return { timeMs, value, easing: 'bezier', curve: chosen };
}

/** What a layer can animate now: measures its primitive does not use are left out. */
export function animatedFields(layer: Layer): readonly AnimatedField[] {
  const common = Object.keys(ANIMATED_LAYER_FIELDS) as AnimatedField[];
  if (layer.type !== 'shape') return common;
  const { primitive, fill, strokeEnabled } = layer.properties;
  const used: readonly string[] = [
    ...PRIMITIVE_FIELDS[primitive],
    ...(fill === 'none' ? [] : ['fillOpacity']),
    ...(strokeEnabled ? ['strokeWidthPx', 'strokeOpacity'] : []),
  ];
  return [...common, ...(Object.keys(ANIMATED_SHAPE_FIELDS) as AnimatedField[]).filter((field) => used.includes(field))];
}

/** Value of a property at a time of its layer, animated or not. */
export function valueAt(layer: Layer, property: AnimatedField, timeMs: number): number {
  const track = layer.animation.find((item) => item.property === property);
  if (track) return trackValue(track, timeMs, animatedSpec(layer.type, property)!);
  return (property in layer ? layer : layer.properties)[property as never];
}

/** Time that the layer's keyframes see at a step of the project. */
export function keyTimeAt(layer: Layer, step: number): number {
  return round(animationTimeMs(layer.startMs, step, SIMULATION_HZ));
}

/** The step that shows a keyframe. */
export function stepOfKey(layer: Layer, { timeMs }: Keyframe): number {
  return msToSteps(layer.startMs, SIMULATION_HZ) + Math.round((timeMs * SIMULATION_HZ) / 1000) + 1;
}

/** Keyframes with one more at `timeMs`, which keeps the value the property has there. */
export function withKeyAt(layer: Layer, property: AnimatedField, timeMs: number): readonly Keyframe[] {
  const keys = layer.animation.find((track) => track.property === property)?.keys ?? [];
  const same = keys.find((key) => Math.abs(key.timeMs - timeMs) < 0.01);
  if (same) return keys;
  const before = keys.findLast((key) => key.timeMs < timeMs);
  const value = round(valueAt(layer, property, timeMs), 4);
  const key: Keyframe = before ? { ...before, timeMs, value } : { timeMs, value, easing: 'linear' };
  return [...keys, key].sort((a, b) => a.timeMs - b.timeMs);
}

/** A keyframe moved in time, always strictly between its neighbours. */
export function movedKey(keys: readonly Keyframe[], index: number, timeMs: number): readonly Keyframe[] {
  const low = index === 0 ? 0 : keys[index - 1]!.timeMs + 1;
  const high = index === keys.length - 1 ? 30_000 : keys[index + 1]!.timeMs - 1;
  const to = round(Math.min(high, Math.max(low, timeMs)));
  return high < low ? keys : keys.map((key, i) => (i === index ? { ...key, timeMs: to } : key));
}
