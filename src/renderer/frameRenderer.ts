import { Container, RenderTexture, Sprite, type WebGLRenderer } from 'pixi.js';
import type { Snapshot } from '../core/simulation/snapshot';
import type { HexColor } from '../model/fields';
import type { Project } from '../model/project';
import type { DecodedImages } from './assetTextures';
import { createWebGLRenderer, EffectScene } from './effectScene';

export interface FrameFormat {
  readonly width: number;
  readonly height: number;
  readonly smoothing: boolean;
  /** `null` for transparent. */
  readonly background: HexColor | null;
}

/** One resize: draws the previous texture into `target`. */
interface ScalePass {
  readonly stage: Container;
  readonly target: RenderTexture;
}

/**
 * Draws frames for export with the scene of the preview, without anything the preview
 * adds around it. It has a WebGL context of its own, so exporting never disturbs what is
 * on screen. Enlarging works like the zoom: on the finished composition.
 */
export class FrameRenderer {
  private readonly scene: EffectScene;
  private passes: readonly ScalePass[] = [];
  private passKey = '';

  private constructor(
    private readonly renderer: WebGLRenderer,
    images: DecodedImages,
  ) {
    this.scene = new EffectScene(renderer, images);
  }

  /** Rejects when WebGL is unavailable. */
  static async create(images: DecodedImages): Promise<FrameRenderer> {
    return new FrameRenderer(await createWebGLRenderer(), images);
  }

  setProject(project: Pick<Project, 'canvas' | 'assets' | 'layers'>): void {
    this.scene.setProject(project, () => this.clearPasses());
  }

  /** RGBA pixels, top row first, with colour multiplied by alpha. */
  draw(snapshot: Snapshot, format: FrameFormat): { width: number; height: number; pixels: Uint8ClampedArray } {
    this.scene.render(snapshot, format.background ?? [0, 0, 0, 0]);
    this.preparePasses(format);
    for (const { stage, target } of this.passes) {
      this.renderer.render({ container: stage, target, clear: true, clearColor: [0, 0, 0, 0] });
    }
    const { pixels, width, height } = this.renderer.extract.pixels(this.passes.at(-1)?.target ?? this.scene.target!);
    // A lost context reads as empty images instead of failing.
    if (this.renderer.gl.isContextLost()) throw new Error('o navegador interrompeu o WebGL durante a exportação');
    return { width, height, pixels };
  }

  private preparePasses({ width, height, smoothing }: FrameFormat): void {
    const key = `${width}x${height}:${smoothing}`;
    if (key === this.passKey) return;
    this.clearPasses();
    this.passKey = key;
    const limit = this.renderer.gl.getParameter(this.renderer.gl.MAX_TEXTURE_SIZE) as number;
    if (Math.max(width, height) > limit) throw new Error(`a placa de vídeo aceita no máximo ${limit} px de lado`);
    const passes: ScalePass[] = [];
    let source = this.scene.target!;
    while (source.width !== width || source.height !== height) {
      // Linear sampling reads 2 × 2 pixels: larger reductions go by halves to miss none.
      const next = (from: number, to: number) => (smoothing ? Math.max(to, Math.ceil(from / 2)) : to);
      const target = RenderTexture.create({
        width: next(source.width, width),
        height: next(source.height, height),
        resolution: 1,
        antialias: false,
      });
      source.source.style.scaleMode = smoothing ? 'linear' : 'nearest';
      source.source.style.update();
      const sprite = new Sprite(source);
      sprite.setSize(target.width, target.height);
      passes.push({ stage: new Container({ children: [sprite] }), target });
      source = target;
    }
    this.passes = passes;
  }

  private clearPasses(): void {
    for (const { stage } of this.passes) stage.destroy({ children: true });
    for (const { target } of this.passes) target.destroy(true);
    this.passes = [];
    this.passKey = '';
  }

  /** Releases every GPU object and the WebGL context itself. */
  destroy(): void {
    this.clearPasses();
    this.scene.destroy();
    this.renderer.destroy({ removeView: true });
  }
}
