import { Container, RenderTexture, Texture, WebGLRenderer, type ColorSource } from 'pixi.js';
import type { Snapshot } from '../core/simulation/snapshot';
import type { Project } from '../model/project';
import { AssetTextures, type DecodedImages } from './assetTextures';
import { createLayerView, type LayerView } from './layerViews';
import { ShapeTextures } from './shapeTextures';

export async function createWebGLRenderer(background = 0): Promise<WebGLRenderer> {
  const renderer = new WebGLRenderer();
  await renderer.init({
    width: 1,
    height: 1,
    background,
    antialias: false,
    autoDensity: true,
    resolution: 1,
    powerPreference: 'high-performance',
  });
  return renderer;
}

/**
 * Draws a project's snapshots at logical resolution into a texture. The preview and the
 * exports both use it, so they cannot drift apart. Anything in `backdrop` is drawn below
 * the effect: additive layers blend with it exactly as they would over a game scene.
 */
export class EffectScene {
  private readonly shapes = new ShapeTextures();
  private readonly assets: AssetTextures;
  private readonly effect = new Container();
  private readonly scene: Container;
  private views = new Map<string, LayerView>();
  private texture: RenderTexture | null = null;

  constructor(
    private readonly renderer: WebGLRenderer,
    images: DecodedImages,
    backdrop: readonly Container[] = [],
  ) {
    this.assets = new AssetTextures(images);
    this.scene = new Container({ children: [...backdrop, this.effect] });
  }

  /** The finished composition; `null` before the first project. */
  get target(): RenderTexture | null {
    return this.texture;
  }

  /**
   * Prepares for snapshots of this project; does nothing if its canvas and images are the
   * same. `onTarget` receives a new target before the previous one is destroyed.
   */
  setProject({ canvas, assets }: Pick<Project, 'canvas' | 'assets'>, onTarget?: (target: RenderTexture) => void): void {
    if (this.assets.isStale(assets)) {
      this.clearViews();
      this.unbindImages();
    }
    this.assets.sync(assets);
    const { width, height } = canvas;
    if (this.texture?.width === width && this.texture.height === height) return;
    const previous = this.texture;
    this.texture = RenderTexture.create({ width, height, resolution: 1, antialias: false });
    this.effect.position.set(width / 2, height / 2);
    onTarget?.(this.texture);
    previous?.destroy(true);
  }

  render(snapshot: Snapshot, clearColor: ColorSource): void {
    if (!this.texture) return;
    this.syncViews(snapshot);
    this.renderer.render({ container: this.scene, target: this.texture, clear: true, clearColor });
  }

  /** Keeps the views of unchanged layers, also when layers are reordered. */
  private syncViews({ layers }: Snapshot): void {
    const textures = { shapes: this.shapes, assets: this.assets };
    const previous = this.views;
    this.views = new Map();
    layers.forEach((layer, index) => {
      let view = previous.get(layer.layerId);
      if (view?.accepts(layer)) previous.delete(layer.layerId);
      else {
        view = createLayerView(layer, textures);
        this.effect.addChild(view.node);
      }
      view.update(layer);
      if (this.effect.children[index] !== view.node) this.effect.setChildIndex(view.node, index);
      this.views.set(layer.layerId, view);
    });
    for (const view of previous.values()) view.destroy();
  }

  private clearViews(): void {
    for (const view of this.views.values()) view.destroy();
    this.views.clear();
  }

  /** PixiJS's shared particle shader keeps the last texture drawn, which may be an image about to go. */
  private unbindImages(): void {
    this.renderer.renderPipes.particle.defaultShader.resources.uTexture = Texture.EMPTY.source;
  }

  stats() {
    return {
      layerViews: this.views.size,
      particles: [...this.views.values()].reduce((total, view) => total + view.particleCount, 0),
      shapeTextures: this.shapes.size,
      assetTextures: this.assets.size,
    };
  }

  /** Releases every GPU object of the scene; the renderer belongs to the caller. */
  destroy(): void {
    this.clearViews();
    this.unbindImages();
    this.scene.destroy({ children: true });
    this.texture?.destroy(true);
    this.texture = null;
    this.shapes.destroy();
    this.assets.destroy();
  }
}
