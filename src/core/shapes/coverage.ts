import type { ParticleShape } from '../../model/project';

export interface ShapeDefinition {
  readonly width: number;
  readonly height: number;
  /** Coverage 0–1 at normalised coordinates in [-1, 1]; `texel` is one texel in those units. */
  readonly coverage: (x: number, y: number, texel: number) => number;
}

const SIZE = 256;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Smooth falloff that reaches zero, with zero slope, exactly at the radius. */
function radialGlow(x: number, y: number): number {
  return clamp01(1 - x * x - y * y) ** 3;
}

/** Halos are drawn with `glow`. */
export const SHAPES: Readonly<Record<ParticleShape, ShapeDefinition>> = {
  circle: {
    width: SIZE,
    height: SIZE,
    coverage: (x, y, texel) => clamp01((1 - Math.hypot(x, y)) / (2 * texel)),
  },
  square: { width: SIZE, height: SIZE, coverage: () => 1 },
  diamond: {
    width: SIZE,
    height: SIZE,
    coverage: (x, y, texel) => clamp01((1 - Math.abs(x) - Math.abs(y)) / (2 * texel)),
  },
  // Four times longer than thick; tapers to the tail (−x) and is brightest near the head.
  spark: {
    width: SIZE,
    height: SIZE / 4,
    coverage: (x, y) => clamp01(1 - (y * y) / clamp01((1 - x * x) * (0.55 + 0.45 * x))) * (0.5 + 0.5 * x),
  },
  ring: {
    width: SIZE,
    height: SIZE,
    coverage: (x, y) => clamp01(1 - ((Math.hypot(x, y) - 0.88) / 0.12) ** 2) ** 2,
  },
  glow: { width: SIZE, height: SIZE, coverage: radialGlow },
};

export interface ShapePixels {
  readonly width: number;
  readonly height: number;
  /** RGBA rows from the top: white, with colour already multiplied by alpha. */
  readonly pixels: Uint8Array;
}

/** Colour comes later, from the tint. Independent of any renderer. */
export function shapePixels(shape: ParticleShape): ShapePixels {
  const { width, height, coverage } = SHAPES[shape];
  const pixels = new Uint8Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const x = ((column + 0.5) / width) * 2 - 1;
      const y = ((row + 0.5) / height) * 2 - 1;
      const value = Math.round(coverage(x, y, 2 / width) * 255);
      pixels.fill(value, (row * width + column) * 4, (row * width + column + 1) * 4);
    }
  }
  return { width, height, pixels };
}
