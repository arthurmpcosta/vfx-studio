import { BufferImageSource, Texture } from 'pixi.js';
import { shapePixels } from '../core/shapes/coverage';
import type { ParticleShape } from '../model/project';

/** White premultiplied texture computed on the CPU; colour comes from the tint. */
function createShapeTexture(shape: ParticleShape): Texture {
  const { width, height, pixels } = shapePixels(shape);
  return new Texture({
    source: new BufferImageSource({
      resource: pixels,
      width,
      height,
      format: 'rgba8unorm',
      alphaMode: 'premultiplied-alpha',
      scaleMode: 'linear',
      autoGenerateMipmaps: true,
      label: `shape-${shape}`,
    }),
  });
}

/** Lazily created shape textures owned by one renderer. */
export class ShapeTextures {
  private readonly textures = new Map<ParticleShape, Texture>();

  get(shape: ParticleShape): Texture {
    let texture = this.textures.get(shape);
    if (!texture) {
      texture = createShapeTexture(shape);
      this.textures.set(shape, texture);
    }
    return texture;
  }

  get size(): number {
    return this.textures.size;
  }

  destroy(): void {
    for (const texture of this.textures.values()) texture.destroy(true);
    this.textures.clear();
  }
}
