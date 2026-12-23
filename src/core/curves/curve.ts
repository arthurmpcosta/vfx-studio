import type { ColorRamp, CurveInterpolation, ValueCurve } from '../../model/fields';
import { lerp, lerpColor, parseColor } from './interpolate';

/** Index of the segment that holds `t` and the eased position inside it. */
function createLocator(times: readonly number[], interpolation: CurveInterpolation) {
  const last = times.length - 2;
  const at = { segment: 0, amount: 0 };
  return (t: number) => {
    let segment = 0;
    while (segment < last && t >= times[segment + 1]!) segment++;
    const start = times[segment]!;
    const linear = (t - start) / (times[segment + 1]! - start);
    at.segment = segment;
    if (interpolation === 'linear') at.amount = linear;
    else if (interpolation === 'smooth') at.amount = linear * linear * (3 - 2 * linear);
    // Each key holds until the next one; the last applies only at the very end.
    else at.amount = linear >= 1 ? 1 : 0;
    return at;
  };
}

/** Compiles a validated curve into a sampler for `t` in [0, 1]. */
export function createCurve(curve: ValueCurve): (t: number) => number {
  const locate = createLocator(curve.keys.map((key) => key.t), curve.interpolation);
  const values = curve.keys.map((key) => key.value);
  return (t) => {
    const { segment, amount } = locate(t);
    return lerp(values[segment]!, values[segment + 1]!, amount);
  };
}

/** Like `createCurve`, returning 0xRRGGBB. */
export function createRamp(ramp: ColorRamp): (t: number) => number {
  const locate = createLocator(ramp.keys.map((key) => key.t), ramp.interpolation);
  const colors = ramp.keys.map((key) => parseColor(key.color));
  return (t) => {
    const { segment, amount } = locate(t);
    return lerpColor(colors[segment]!, colors[segment + 1]!, amount);
  };
}
