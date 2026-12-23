import { ImageSource, Rectangle, Texture } from 'pixi.js';
import type { Asset } from '../model/project';

/** Gives access to images that were already decoded. */
export interface DecodedImages {
  get(asset: Asset): ImageBitmap | undefined;
}

interface Entry {
  readonly asset: Asset;
  readonly source: ImageSource;
  readonly frames: readonly Texture[];
}

/**
 * GPU textures of the project's images, created when first drawn. The frames of an
 * asset are views of a single texture. The decoded images are borrowed, not owned.
 */
export class AssetTextures {
  private assets: readonly Asset[] = [];
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly images: DecodedImages) {}

  /** True when textures in use would change: views must be dropped before `sync`. */
  isStale(assets: readonly Asset[]): boolean {
    return assets !== this.assets && [...this.entries.values()].some(({ asset }) => !assets.includes(asset));
  }

  /** Assets are immutable: another object means another texture. */
  sync(assets: readonly Asset[]): void {
    this.assets = assets;
    for (const [id, entry] of this.entries) {
      if (assets.includes(entry.asset)) continue;
      this.release(entry);
      this.entries.delete(id);
    }
  }

  frames(assetId: string): readonly Texture[] {
    const known = this.entries.get(assetId);
    if (known) return known.frames;
    const asset = this.assets.find((item) => item.id === assetId);
    const image = asset && this.images.get(asset);
    if (!image) throw new Error(`Imagem do recurso "${assetId}" não foi carregada`);
    const source = new ImageSource({
      resource: image,
      alphaMode: 'premultiplied-alpha',
      scaleMode: asset.filter,
      label: `asset-${assetId}`,
    });
    const frames = asset.frames.map(
      ({ x, y, width, height }) => new Texture({ source, frame: new Rectangle(x, y, width, height) }),
    );
    this.entries.set(assetId, { asset, source, frames });
    return frames;
  }

  get size(): number {
    return this.entries.size;
  }

  destroy(): void {
    for (const entry of this.entries.values()) this.release(entry);
    this.entries.clear();
  }

  private release({ frames, source }: Entry): void {
    for (const frame of frames) frame.destroy();
    source.destroy();
  }
}
