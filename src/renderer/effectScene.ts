import { Container, RenderTexture, Texture, WebGLRenderer, type ColorSource } from 'pixi.js';
import type { LayerSnapshot, ShapeSnapshot, Snapshot } from '../core/simulation/snapshot';
import type { Project } from '../model/project';
import { AssetTextures, type DecodedImages } from './assetTextures';
import { GradientTexture } from './gradientTexture';
import { createLayerView, type LayerView } from './layerViews';
import { ShapeMesh } from './shapeMesh';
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
 * What each draw covers: one layer, or consecutive shapes that share the blend and the
 * composition point. Nothing is ever reordered to save a draw call.
 */
function drawRuns(layers: readonly LayerSnapshot[]): (Exclude<LayerSnapshot, ShapeSnapshot> | ShapeSnapshot[])[] {
  const runs: (Exclude<LayerSnapshot, ShapeSnapshot> | ShapeSnapshot[])[] = [];
  for (const layer of layers) {
    const run = runs.at(-1);
    if (layer.kind !== 'shape') runs.push(layer);
    else if (Array.isArray(run) && run[0]!.blend === layer.blend && run[0]!.slot === layer.slot) run.push(layer);
    else runs.push([layer]);
  }
  return runs;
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
  /** One for each run of shapes, in order. They hold nothing of the layers they drew. */
  private readonly shapeMeshes: ShapeMesh[] = [];
  private shapeLayers = 0;
  private gradients: GradientTexture | null = null;
  private texture: RenderTexture | null = null;
  private antialias = false;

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
   *
   * Only the edges of shapes need antialiasing: everything else has soft textures, and
   * projects without shapes keep exactly the pixels they always had.
   */
  setProject(
    { canvas, assets, layers }: Pick<Project, 'canvas' | 'assets' | 'layers'>,
    onTarget?: (target: RenderTexture) => void,
  ): void {
    if (this.assets.isStale(assets)) {
      this.clearViews();
      this.unbindImages();
    }
    this.assets.sync(assets);
    const { width, height } = canvas;
    const antialias = layers.some((layer) => layer.type === 'shape');
    if (this.texture?.width === width && this.texture.height === height && this.antialias === antialias) return;
    const previous = this.texture;
    this.antialias = antialias;
    this.texture = RenderTexture.create({ width, height, resolution: 1, antialias });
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
    this.shapeLayers = layers.filter((layer) => layer.kind === 'shape').length;
    this.gradients?.reserve(this.shapeLayers);
    let meshes = 0;
    drawRuns(layers).forEach((run, index) => {
      let node: Container;
      if (Array.isArray(run)) node = this.updateShapes(run, meshes++);
      else {
        let view = previous.get(run.layerId);
        if (view?.accepts(run)) previous.delete(run.layerId);
        else {
          view = createLayerView(run, textures);
          this.effect.addChild(view.node);
        }
        view.update(run);
        this.views.set(run.layerId, view);
        ({ node } = view);
      }
      if (this.effect.children[index] !== node) this.effect.setChildIndex(node, index);
    });
    for (const view of previous.values()) view.destroy();
    for (const mesh of this.shapeMeshes.splice(meshes)) mesh.destroy();
  }

  private updateShapes(layers: readonly ShapeSnapshot[], index: number): Container {
    this.gradients ??= new GradientTexture();
    let mesh = this.shapeMeshes[index];
    if (!mesh) {
      mesh = new ShapeMesh(this.gradients);
      this.shapeMeshes.push(mesh);
      this.effect.addChild(mesh.node);
    }
    mesh.update(layers);
    return mesh.node;
  }

  private clearViews(): void {
    for (const view of this.views.values()) view.destroy();
    this.views.clear();
    for (const mesh of this.shapeMeshes.splice(0)) mesh.destroy();
    this.shapeLayers = 0;
  }

  /** PixiJS's shared particle shader keeps the last texture drawn, which may be an image about to go. */
  private unbindImages(): void {
    this.renderer.renderPipes.particle.defaultShader.resources.uTexture = Texture.EMPTY.source;
  }

  stats() {
    return {
      layerViews: this.views.size + this.shapeLayers,
      /** Draw calls shared by the shape layers. */
      shapeMeshes: this.shapeMeshes.length,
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
    this.gradients?.destroy();
    this.gradients = null;
    this.shapes.destroy();
    this.assets.destroy();
  }
}
