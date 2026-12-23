import { LIMITS, type Asset, type AssetFrame } from './project';

export interface FrameGrid {
  readonly columns: number;
  readonly rows: number;
  /** Pixels before the first frame, on the left and at the top. */
  readonly margin: number;
  /** Pixels between neighbouring frames. */
  readonly spacing: number;
}

/**
 * Equal frames, left to right and top to bottom, as large as the grid allows. Empty
 * when the grid does not fit in the image.
 */
export function sliceGrid(width: number, height: number, grid: FrameGrid, maxFrames = Infinity): AssetFrame[] {
  const { columns, rows, margin, spacing } = grid;
  const frameWidth = Math.floor((width - margin - spacing * (columns - 1)) / columns);
  const frameHeight = Math.floor((height - margin - spacing * (rows - 1)) / rows);
  if (frameWidth < 1 || frameHeight < 1) return [];
  const count = Math.min(columns * rows, maxFrames, LIMITS.framesPerAsset);
  return Array.from({ length: count }, (_, i) => ({
    x: margin + (i % columns) * (frameWidth + spacing),
    y: margin + Math.floor(i / columns) * (frameHeight + spacing),
    width: frameWidth,
    height: frameHeight,
  }));
}

/**
 * The grid that `sliceGrid` would need for these frames, also when only the first
 * ones of the grid are in use.
 */
export function gridOf({ width, height, frames }: Pick<Asset, 'width' | 'height' | 'frames'>): FrameGrid {
  const first = frames[0]!;
  const xs = [...new Set(frames.map((frame) => frame.x))].sort((a, b) => a - b);
  const ys = [...new Set(frames.map((frame) => frame.y))].sort((a, b) => a - b);
  const gap = (positions: readonly number[], size: number) =>
    positions.length > 1 ? Math.max(0, positions[1]! - positions[0]! - size) : 0;
  const margin = xs[0]!;
  const spacing = gap(xs, first.width) || gap(ys, first.height);
  /** Fewest cells, not below those seen, whose size comes out as `size`. */
  const cells = (length: number, size: number, seen: number) => {
    for (let count = seen; count * size <= length; count++) {
      if (Math.floor((length - margin - spacing * (count - 1)) / count) === size) return count;
    }
    return seen;
  };
  return {
    columns: cells(width, first.width, xs.length),
    rows: cells(height, first.height, ys.length),
    margin,
    spacing,
  };
}
