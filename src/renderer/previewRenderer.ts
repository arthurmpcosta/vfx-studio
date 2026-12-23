import {
  BufferImageSource,
  Container,
  Graphics,
  Sprite,
  Texture,
  TilingSprite,
  type WebGLRenderer,
} from 'pixi.js';
import type { Snapshot } from '../core/simulation/snapshot';
import type { Project } from '../model/project';
import type { DecodedImages } from './assetTextures';
import { createWebGLRenderer, EffectScene } from './effectScene';

export type PreviewBackground = 'checker' | 'dark' | 'light';

/** Presentation only: none of this belongs to the project or marks it dirty. */
export interface PreviewView {
  /** Screen (CSS) pixels per logical pixel. */
  readonly zoom: number;
  readonly smoothing: boolean;
  readonly background: PreviewBackground;
  readonly showOrigin: boolean;
}

export interface RendererStats {
  readonly backend: string;
  readonly gpu: string;
  readonly layerViews: number;
  readonly particles: number;
  readonly shapeTextures: number;
  readonly assetTextures: number;
  readonly managedTextures: number;
}

const SOLID_BACKGROUND: Record<PreviewBackground, number> = {
  checker: 0x23282e,
  dark: 0x07090c,
  light: 0xd9dde2,
};
const CHECKER_CELL = 16;
const CHECKER_COLORS = [0x23282e, 0x2c323a] as const;

function createCheckerTexture(): Texture {
  const size = CHECKER_CELL * 2;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const color = CHECKER_COLORS[(x < CHECKER_CELL) === (y < CHECKER_CELL) ? 0 : 1];
      pixels.set([color >> 16, (color >> 8) & 0xff, color & 0xff, 255], (y * size + x) * 4);
    }
  }
  const source = new BufferImageSource({
    resource: pixels,
    width: size,
    height: size,
    format: 'rgba8unorm',
    alphaMode: 'premultiplied-alpha',
    scaleMode: 'nearest',
    addressMode: 'repeat',
    label: 'checker',
  });
  return new Texture({ source });
}

/**
 * Draws snapshots with PixiJS/WebGL in two passes: the effect at logical
 * resolution into a texture, then that texture on screen at the chosen zoom.
 * Zoom therefore never changes the logical resolution, and nearest neighbour
 * applies to the finished composition. The first pass is the one exports use.
 */
export class PreviewRenderer {
  private readonly checkerTexture = createCheckerTexture();
  private readonly checker = new TilingSprite({ texture: this.checkerTexture });
  private readonly scene: EffectScene;
  private readonly output = new Sprite();
  private readonly origin = new Graphics();
  private readonly stage = new Container({ children: [this.output, this.origin] });
  private view: PreviewView = { zoom: 1, smoothing: false, background: 'checker', showOrigin: false };

  private constructor(
    private readonly renderer: WebGLRenderer,
    images: DecodedImages,
  ) {
    this.scene = new EffectScene(renderer, images, [this.checker]);
    this.output.anchor.set(0.5);
    this.origin
      .moveTo(-12, 0.5)
      .lineTo(12, 0.5)
      .moveTo(0.5, -12)
      .lineTo(0.5, 12)
      .stroke({ width: 1, color: 0xffd166 });
  }

  /** Rejects when WebGL is unavailable. */
  static async create(background: number, images: DecodedImages): Promise<PreviewRenderer> {
    return new PreviewRenderer(await createWebGLRenderer(background), images);
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.canvas;
  }

  /** Size of the on-screen canvas in CSS pixels. */
  resize(width: number, height: number, pixelRatio: number): void {
    this.renderer.resize(Math.max(1, width), Math.max(1, height), pixelRatio);
    this.layoutStage();
  }

  /** Prepares for snapshots of this project; does nothing if its canvas and images are the same. */
  setProject(project: Pick<Project, 'canvas' | 'assets'>): void {
    this.scene.setProject(project, (target) => {
      this.output.texture = target;
      this.checker.setSize(target.width, target.height);
      this.applyView();
    });
  }

  setView(view: PreviewView): void {
    this.view = view;
    this.applyView();
  }

  private applyView(): void {
    const { background, showOrigin, smoothing } = this.view;
    this.checker.visible = background === 'checker';
    this.origin.visible = showOrigin;
    const { target } = this.scene;
    if (target) {
      const { style } = target.source;
      style.scaleMode = smoothing ? 'linear' : 'nearest';
      style.update();
    }
    this.layoutStage();
  }

  private layoutStage(): void {
    const { width, height } = this.renderer.screen;
    this.output.scale.set(this.view.zoom);
    // Whole-pixel corner: keeps nearest neighbour cells uniform.
    const corner = (screen: number, logical: number) => Math.round((screen - logical * this.view.zoom) / 2);
    const { target } = this.scene;
    if (!target) return;
    this.output.position.set(
      corner(width, target.width) + (target.width * this.view.zoom) / 2,
      corner(height, target.height) + (target.height * this.view.zoom) / 2,
    );
    this.origin.position.copyFrom(this.output.position);
  }

  render(snapshot: Snapshot): void {
    if (!this.scene.target) return;
    this.scene.render(snapshot, SOLID_BACKGROUND[this.view.background]);
    this.renderer.render({ container: this.stage });
  }

  /** RGBA pixels of the logical composition, for diagnostics and tests. */
  readPixels(): { width: number; height: number; pixels: Uint8ClampedArray } | null {
    const { target } = this.scene;
    if (!target) return null;
    const { pixels, width, height } = this.renderer.extract.pixels(target);
    return { width, height, pixels };
  }

  stats(): RendererStats {
    const { gl } = this.renderer;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      backend: this.renderer.context.webGLVersion === 2 ? 'WebGL 2' : 'WebGL 1',
      gpu: String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
      ...this.scene.stats(),
      managedTextures: this.renderer.texture.managedTextures.filter(Boolean).length,
    };
  }

  /** Releases every GPU object and the WebGL context itself. */
  destroy(): void {
    this.stage.destroy({ children: true });
    this.scene.destroy();
    this.checkerTexture.destroy(true);
    this.renderer.destroy({ removeView: true });
  }
}
