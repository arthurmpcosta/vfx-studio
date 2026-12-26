import { animatedSpec, type AnimatedField, type Layer, type Track } from '../../model/project';
import { lerp } from '../curves/interpolate';
import { msToSteps } from '../simulation/window';
import { bezierEase } from './easing';

/** Value of a track at `timeMs`, counted from the start of its layer. */
export function trackValue({ keys }: Track, timeMs: number, { min, max }: { readonly min: number; readonly max: number }): number {
  let next = 0;
  while (next < keys.length && keys[next]!.timeMs <= timeMs) next++;
  const from = keys[Math.max(0, next - 1)]!;
  const to = keys[next];
  if (next === 0 || !to || from.easing === 'hold') return from.value;
  const linear = (timeMs - from.timeMs) / (to.timeMs - from.timeMs);
  if (from.easing === 'linear') return lerp(from.value, to.value, linear);
  // A curve may overshoot; the property never leaves its range.
  return Math.min(max, Math.max(min, lerp(from.value, to.value, bezierEase(from.curve!, linear))));
}

/**
 * Time that keyframes see at a step. The first step in which the layer can be visible
 * shows the key at 0; earlier steps show it too.
 */
export function animationTimeMs(startMs: number, step: number, hz: number): number {
  return (Math.max(0, step - msToSteps(startMs, hz) - 1) * 1000) / hz;
}

/**
 * The layer's animated properties at each step: a function of the step alone, so seeking,
 * looping and playing give the same values. `null` when nothing is animated.
 */
export function createAnimation(
  { type, startMs, animation }: Pick<Layer, 'type' | 'startMs' | 'animation'>,
  hz: number,
): ((step: number) => Partial<Record<AnimatedField, number>>) | null {
  if (animation.length === 0) return null;
  const tracks = animation.map((track) => ({ track, range: animatedSpec(type, track.property)! }));
  return (step) => {
    const timeMs = animationTimeMs(startMs, step, hz);
    const values: Partial<Record<AnimatedField, number>> = {};
    for (const { track, range } of tracks) values[track.property] = trackValue(track, timeMs, range);
    return values;
  };
}
