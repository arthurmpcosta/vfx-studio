import { BufferImageSource } from 'pixi.js';
import { gradientPixels } from '../core/geometry/gradient';
import type { Gradient } from '../model/fields';
import { LIMITS } from '../model/project';

export const GRADIENT_SIZE = 256;
/** One for each layer a project can have. */
export const GRADIENT_ROWS = LIMITS.layers;

/** The gradients in use, one per row of a single texture, so shapes share draw calls. */
export class GradientTexture {
  private readonly pixels = new Uint8Array(GRADIENT_SIZE * GRADIENT_ROWS * 4);
  private readonly rows = new Map<string, number>();
  private readonly known = new WeakMap<Gradient, string>();
  readonly source = new BufferImageSource({
    resource: this.pixels,
    width: GRADIENT_SIZE,
    height: GRADIENT_ROWS,
    format: 'rgba8unorm',
    alphaMode: 'premultiplied-alpha',
    scaleMode: 'linear',
    label: 'gradients',
  });

  /** Before a frame that draws up to `needed` gradients: rows handed out in it stay valid. */
  reserve(needed: number): void {
    if (this.rows.size + needed > GRADIENT_ROWS) this.rows.clear();
  }

  row(gradient: Gradient): number {
    let key = this.known.get(gradient);
    if (key === undefined) this.known.set(gradient, (key = JSON.stringify(gradient)));
    let row = this.rows.get(key);
    if (row === undefined) {
      row = this.rows.size;
      this.rows.set(key, row);
      this.pixels.set(gradientPixels(gradient, GRADIENT_SIZE), row * GRADIENT_SIZE * 4);
      this.source.update();
    }
    return row;
  }

  destroy(): void {
    this.source.destroy();
  }
}
