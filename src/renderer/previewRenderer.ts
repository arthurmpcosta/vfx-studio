import {
  BufferImageSource,
  Container,
  Graphics,
  Rectangle,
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
  /** One view of the effect over each, at the same instant. */
  readonly backgrounds: readonly PreviewBackground[];
  readonly showOrigin: boolean;
  /** Offset of the effect from the middle of its view, in screen pixels. */
  readonly pan: { readonly x: number; readonly y: number };
}

/** How the views share the screen: effects side by side; backgrounds too, or below when there are both. */
export function paneGrid(effects: number, backgrounds: number): { readonly columns: number; readonly rows: number } {
  return effects > 1 && backgrounds > 1
    ? { columns: effects, rows: backgrounds }
    : { columns: effects * backgrounds, rows: 1 };
}

export interface RendererStats {
  readonly backend: string;
  readonly gpu: string;
  readonly layerViews: number;
  readonly shapeMeshes: number;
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

type SceneProject = Pick<Project, 'canvas' | 'assets' | 'layers'>;

/** One effect over one background, with its own scene. */
class Pane {
  readonly node = new Container();
  readonly scene: EffectScene;
  private readonly checker: TilingSprite;
  private readonly output = new Sprite();
  private readonly origin = new Graphics();
  private readonly clip = new Graphics();
  private background: PreviewBackground = 'checker';

  constructor(renderer: WebGLRenderer, images: DecodedImages, checkerTexture: Texture) {
    this.checker = new TilingSprite({ texture: checkerTexture });
    this.scene = new EffectScene(renderer, images, [this.checker]);
    this.output.anchor.set(0.5);
    this.origin
      .moveTo(-12, 0.5)
      .lineTo(12, 0.5)
      .moveTo(0.5, -12)
      .lineTo(0.5, 12)
      .stroke({ width: 1, color: 0xffd166 });
    this.node.addChild(this.output, this.origin, this.clip);
  }

  setProject(project: SceneProject): boolean {
    let changed = false;
    this.scene.setProject(project, (target) => {
      this.output.texture = target;
      this.checker.setSize(target.width, target.height);
      changed = true;
    });
    return changed;
  }

  /** `cell` is the part of the screen this view may use; `clipped` when it is not all of it. */
  place(view: PreviewView, background: PreviewBackground, cell: Rectangle, clipped: boolean): void {
    this.background = background;
    this.checker.visible = background === 'checker';
    this.origin.visible = view.showOrigin;
    this.clip.clear();
    if (clipped) this.clip.rect(cell.x, cell.y, cell.width, cell.height).fill(0xffffff);
    this.clip.visible = clipped;
    this.node.mask = clipped ? this.clip : null;
    const { target } = this.scene;
    if (!target) return;
    const { style } = target.source;
    style.scaleMode = view.smoothing ? 'linear' : 'nearest';
    style.update();
    this.output.scale.set(view.zoom);
    // Whole-pixel corner: keeps nearest neighbour cells uniform.
    const middle = (from: number, screen: number, logical: number, pan: number) =>
      Math.round(from + (screen - logical * view.zoom) / 2 + pan) + (logical * view.zoom) / 2;
    this.output.position.set(
      middle(cell.x, cell.width, target.width, view.pan.x),
      middle(cell.y, cell.height, target.height, view.pan.y),
    );
    this.origin.position.copyFrom(this.output.position);
  }

  render(snapshot: Snapshot): void {
    this.scene.render(snapshot, SOLID_BACKGROUND[this.background]);
  }

  destroy(): void {
    this.node.mask = null;
    this.node.destroy({ children: true });
    this.scene.destroy();
  }
}

/**
 * Draws snapshots with PixiJS/WebGL in two passes: the effect at logical
 * resolution into a texture, then that texture on screen at the chosen zoom.
 * Zoom therefore never changes the logical resolution, and nearest neighbour
 * applies to the finished composition. The first pass is the one exports use.
 */
export class PreviewRenderer {
  private readonly checkerTexture = createCheckerTexture();
  private readonly stage = new Container();
  /** For each effect, the project first, one view per background. */
  private panes: Pane[] = [];
  private project: SceneProject | null = null;
  private companion: { readonly project: SceneProject; readonly snapshot: Snapshot } | null = null;
  private stale = true;
  private view: PreviewView = {
    zoom: 1,
    smoothing: false,
    backgrounds: ['checker'],
    showOrigin: false,
    pan: { x: 0, y: 0 },
  };

  private constructor(
    private readonly renderer: WebGLRenderer,
    private readonly images: DecodedImages,
  ) {}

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
    this.stale = true;
  }

  /** Prepares for snapshots of this project; does nothing if its canvas and images are the same. */
  setProject(project: SceneProject): void {
    this.project = project;
    this.prepare();
  }

  /** A second effect next to the project's, or `null`. */
  setCompanion(companion: { readonly project: SceneProject; readonly snapshot: Snapshot } | null): void {
    if ((companion === null) !== (this.companion === null)) this.stale = true;
    this.companion = companion;
  }

  setView(view: PreviewView): void {
    this.view = view;
    this.stale = true;
  }

  /** Creates or releases views, gives each its project and, if anything changed, its place. */
  private prepare(): void {
    const { backgrounds } = this.view;
    const effects = [this.project!, ...(this.companion ? [this.companion.project] : [])];
    const count = effects.length * backgrounds.length;
    for (const pane of this.panes.splice(count)) pane.destroy();
    while (this.panes.length < count) {
      const pane = new Pane(this.renderer, this.images, this.checkerTexture);
      this.panes.push(pane);
      this.stage.addChild(pane.node);
      this.stale = true;
    }
    this.panes.forEach((pane, index) => {
      if (pane.setProject(effects[Math.floor(index / backgrounds.length)]!)) this.stale = true;
    });
    if (!this.stale) return;
    this.stale = false;
    const { columns, rows } = paneGrid(effects.length, backgrounds.length);
    const { width, height } = this.renderer.screen;
    const [cellWidth, cellHeight] = [width / columns, height / rows];
    this.panes.forEach((pane, index) => {
      const effect = Math.floor(index / backgrounds.length);
      const background = index % backgrounds.length;
      const [column, row] = rows > 1 ? [effect, background] : [index, 0];
      const cell = new Rectangle(column * cellWidth, row * cellHeight, cellWidth, cellHeight);
      pane.place(this.view, backgrounds[background]!, cell, count > 1);
    });
  }

  render(snapshot: Snapshot): void {
    if (!this.project) return;
    this.prepare();
    const { backgrounds } = this.view;
    this.panes.forEach((pane, index) => pane.render(index < backgrounds.length ? snapshot : this.companion!.snapshot));
    this.renderer.render({ container: this.stage });
  }

  /** RGBA pixels of one view's logical composition, for diagnostics and tests. */
  readPixels(pane = 0): { width: number; height: number; pixels: Uint8ClampedArray } | null {
    const target = this.panes[pane]?.scene.target;
    if (!target) return null;
    const { pixels, width, height } = this.renderer.extract.pixels(target);
    return { width, height, pixels };
  }

  stats(): RendererStats {
    const { gl } = this.renderer;
    const scenes = this.panes.map((pane) => pane.scene.stats());
    const total = (name: keyof (typeof scenes)[number]) => scenes.reduce((sum, scene) => sum + scene[name], 0);
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      backend: this.renderer.context.webGLVersion === 2 ? 'WebGL 2' : 'WebGL 1',
      gpu: String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
      layerViews: total('layerViews'),
      shapeMeshes: total('shapeMeshes'),
      particles: total('particles'),
      shapeTextures: total('shapeTextures'),
      assetTextures: total('assetTextures'),
      managedTextures: this.renderer.texture.managedTextures.filter(Boolean).length,
    };
  }

  /** Releases every GPU object and the WebGL context itself. */
  destroy(): void {
    for (const pane of this.panes.splice(0)) pane.destroy();
    this.stage.destroy();
    this.checkerTexture.destroy(true);
    this.renderer.destroy({ removeView: true });
  }
}
