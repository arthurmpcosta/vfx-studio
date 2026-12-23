import { Container, Particle, ParticleContainer, Sprite, type Texture } from 'pixi.js';
import type { HaloSnapshot, LayerSnapshot, LayerTransform, ParticlesSnapshot, SpriteSnapshot } from '../core/simulation/snapshot';
import type { AssetTextures } from './assetTextures';
import type { ShapeTextures } from './shapeTextures';
import { TrailMesh } from './trailMesh';

/** GPU-side counterpart of one layer. Textures are borrowed, not owned. */
export interface LayerView {
  readonly node: Container;
  /** False when the layer changed in a way that needs a new view. */
  accepts(layer: LayerSnapshot): boolean;
  update(layer: LayerSnapshot): void;
  readonly particleCount: number;
  destroy(): void;
}

export interface TextureLibrary {
  readonly shapes: ShapeTextures;
  readonly assets: AssetTextures;
}

/** PixiJS packs particle colour as 0xAABBGGRR. */
function packColor(rgb: number, alpha: number): number {
  const bgr = ((rgb & 0xff) << 16) | (rgb & 0xff00) | (rgb >> 16);
  return bgr + ((alpha * 255) << 24);
}

function applyTransform(node: Container, transform: LayerTransform): void {
  node.position.set(transform.x, transform.y);
  node.rotation = transform.rotation;
  node.scale.set(transform.scaleX, transform.scaleY);
}

class ParticlesView implements LayerView {
  readonly node = new Container();
  private readonly particles: ParticleContainer<Particle>;
  private readonly trails: TrailMesh | null;
  private readonly pool: Particle[] = [];
  private readonly frames: readonly Texture[];
  /** Scale that makes each frame one pixel large. */
  private readonly units: readonly number[];

  constructor(
    private readonly source: ParticlesSnapshot,
    textures: TextureLibrary,
  ) {
    const { shape, assetId, trails } = source;
    this.frames = shape === 'image' ? textures.assets.frames(assetId!) : [textures.shapes.get(shape)];
    this.units = this.frames.map((frame) => 1 / Math.max(frame.width, frame.height));
    this.particles = new ParticleContainer<Particle>({
      texture: this.frames[0],
      dynamicProperties: { position: true, vertex: true, rotation: true, color: true, uvs: this.frames.length > 1 },
    });
    this.trails = trails && new TrailMesh(source.capacity, trails.points);
    if (this.trails) this.node.addChild(this.trails.node);
    this.node.addChild(this.particles);
  }

  get particleCount(): number {
    return this.particles.particleChildren.length;
  }

  accepts(layer: LayerSnapshot): boolean {
    return (
      layer.kind === 'particles' &&
      layer.shape === this.source.shape &&
      layer.assetId === this.source.assetId &&
      layer.capacity === this.source.capacity &&
      (layer.trails === null) === (this.trails === null)
    );
  }

  update(layer: ParticlesSnapshot): void {
    applyTransform(this.node, layer.transform);
    if (layer.trails) this.trails?.update(layer.trails, layer.count, layer.blend);
    const active = this.particles.particleChildren;
    if (active.length !== layer.count) {
      while (this.pool.length < layer.count) {
        this.pool.push(new Particle({ texture: this.frames[0]!, anchorX: 0.5, anchorY: 0.5 }));
      }
      if (active.length > layer.count) active.length = layer.count;
      else for (let i = active.length; i < layer.count; i++) active.push(this.pool[i]!);
      this.particles.update();
    }
    this.particles.blendMode = layer.blend;
    for (let i = 0; i < layer.count; i++) {
      const particle = this.pool[i]!;
      const frame = layer.frame[i]!;
      particle.texture = this.frames[frame]!;
      particle.x = layer.x[i]!;
      particle.y = layer.y[i]!;
      particle.scaleX = particle.scaleY = layer.size[i]! * this.units[frame]!;
      particle.rotation = layer.rotation[i]!;
      particle.color = packColor(layer.color[i]!, layer.alpha[i]!);
    }
  }

  destroy(): void {
    this.trails?.destroy();
    this.particles.destroy();
    this.node.destroy();
    this.pool.length = 0;
  }
}

class HaloView implements LayerView {
  readonly node = new Container();
  readonly particleCount = 0;
  private readonly sprite: Sprite;

  constructor(textures: TextureLibrary) {
    this.sprite = new Sprite({ texture: textures.shapes.get('glow'), anchor: 0.5 });
    this.node.addChild(this.sprite);
  }

  accepts(layer: LayerSnapshot): boolean {
    return layer.kind === 'halo';
  }

  update(layer: HaloSnapshot): void {
    applyTransform(this.node, layer.transform);
    this.node.visible = layer.alpha > 0 && layer.radius > 0;
    this.sprite.blendMode = layer.blend;
    this.sprite.scale.set((2 * layer.radius) / this.sprite.texture.width);
    this.sprite.tint = layer.color;
    this.sprite.alpha = layer.alpha;
  }

  destroy(): void {
    this.node.destroy({ children: true });
  }
}

class SpriteView implements LayerView {
  readonly node = new Container();
  readonly particleCount = 0;
  private readonly sprite: Sprite;
  private readonly frames: readonly Texture[];

  constructor(
    private readonly source: SpriteSnapshot,
    textures: TextureLibrary,
  ) {
    this.frames = textures.assets.frames(source.assetId);
    this.sprite = new Sprite(this.frames[0]);
    this.node.addChild(this.sprite);
  }

  accepts(layer: LayerSnapshot): boolean {
    return layer.kind === 'sprite' && layer.assetId === this.source.assetId;
  }

  update(layer: SpriteSnapshot): void {
    applyTransform(this.node, layer.transform);
    this.node.visible = layer.alpha > 0;
    this.sprite.texture = this.frames[layer.frame]!;
    this.sprite.anchor.set(layer.anchorX, layer.anchorY);
    this.sprite.blendMode = layer.blend;
    this.sprite.tint = layer.color;
    this.sprite.alpha = layer.alpha;
  }

  destroy(): void {
    this.node.destroy({ children: true });
  }
}

export function createLayerView(layer: LayerSnapshot, textures: TextureLibrary): LayerView {
  switch (layer.kind) {
    case 'particles':
      return new ParticlesView(layer, textures);
    case 'halo':
      return new HaloView(textures);
    case 'sprite':
      return new SpriteView(layer, textures);
  }
}
