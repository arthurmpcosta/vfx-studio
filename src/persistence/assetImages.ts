import type { Asset } from '../model/project';
import { bytesFromBase64 } from './base64';

/**
 * Decoded pixels of the project's images. Decoding is asynchronous and can fail, so
 * it happens before a project or an image enters the editor, never while drawing.
 */
export class AssetImages {
  /** Keyed by the PNG itself: equal files share one image, whatever their asset ID. */
  private readonly images = new Map<string, ImageBitmap>();

  /** Decodes what is missing; rejects, naming the image, if any file is corrupt. */
  async load(assets: readonly Asset[]): Promise<void> {
    await Promise.all(
      assets.map(async ({ name, data }) => {
        if (this.images.has(data)) return;
        try {
          const file = new Blob([bytesFromBase64(data)], { type: 'image/png' });
          // Keep the exact values of the file: no colour profile conversion.
          const image = await createImageBitmap(file, {
            premultiplyAlpha: 'premultiply',
            colorSpaceConversion: 'none',
          });
          // Another request may have decoded the same file meanwhile.
          if (this.images.has(data)) image.close();
          else this.images.set(data, image);
        } catch (cause) {
          throw new Error(`a imagem “${name}” está corrompida`, { cause });
        }
      }),
    );
  }

  get(asset: Asset): ImageBitmap | undefined {
    return this.images.get(asset.data);
  }

  /** Forgets images used by none of the given projects' assets. */
  keepOnly(assets: readonly Asset[]): void {
    const used = new Set(assets.map((asset) => asset.data));
    for (const [data, image] of this.images) {
      if (used.has(data)) continue;
      image.close();
      this.images.delete(data);
    }
  }
}
