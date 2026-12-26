import type { EasingCurve } from '../../model/project';

/** One coordinate of a cubic Bézier that goes from 0 to 1. */
function coordinate(first: number, second: number, t: number): number {
  const rest = 1 - t;
  return 3 * rest * rest * t * first + 3 * rest * t * t * second + t * t * t;
}

/**
 * Progress of a Bézier easing at `x` in [0, 1]. A fixed number of halvings, made only of
 * additions and multiplications, gives the same number in every JavaScript engine.
 *
 * Several common motions are exact cubics: (0, 1/3, 1/3, 2/3) is √x and (1/3, 1, 2/3, 1)
 * is 1 − (1 − x)³. See docs/model/schema-v3.md.
 */
export function bezierEase([x1, y1, x2, y2]: EasingCurve, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (coordinate(x1, x2, middle) < x) low = middle;
    else high = middle;
  }
  return coordinate(y1, y2, (low + high) / 2);
}
