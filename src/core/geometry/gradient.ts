import type { Gradient } from '../../model/fields';
import { createCurve, createRamp } from '../curves/curve';

/**
 * A gradient as one row of RGBA pixels, from position 0 at the first to 1 at the last, with
 * colour multiplied by alpha. Colour and opacity change separately between the stops.
 */
export function gradientPixels({ interpolation, keys }: Gradient, size = 256): Uint8Array {
  const color = createRamp({ interpolation, keys });
  const opacity = createCurve({ interpolation, keys: keys.map((key) => ({ t: key.t, value: key.opacity })) });
  const pixels = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const t = i / (size - 1);
    const [rgb, alpha] = [color(t), opacity(t)];
    pixels.set(
      [((rgb >> 16) & 0xff) * alpha, ((rgb >> 8) & 0xff) * alpha, (rgb & 0xff) * alpha, 255 * alpha].map(Math.round),
      i * 4,
    );
  }
  return pixels;
}
