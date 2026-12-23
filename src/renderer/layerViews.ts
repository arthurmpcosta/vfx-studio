import { Particle, ParticleContainer, Sprite, type Container } from 'pixi.js';
import type { HaloSnapshot, LayerSnapshot, ParticlesSnapshot } from '../core/simulation/snapshot';
import type { ShapeTextures } from './shapeTextures';

/** GPU-side counterpart of one layer. Shape textures are borrowed, not owned. */
export interface LayerView {
  readonly node: Container;
  /** False when the layer changed in a way that needs a new view. */
  accepts(layer: LayerSnapshot): boolean;
  update(layer: LayerSnapshot): void;
  readonly particleCount: number;
  destroy(): void;
}

/** PixiJS packs particle colour as 0xAABBGGRR. */
function packColor(rgb: number, alpha: number): number {
  const bgr = ((rgb & 0xff) << 16) | (rgb & 0xff00) | (rgb >> 16);
  return bgr + ((alpha * 255) << 24);
}

class ParticlesView implements LayerView {
  readonly node: ParticleContainer<Particle>;
  private readonly pool: Particle[] = [];

  constructor(
    private readonly source: ParticlesSnapshot,
    private readonly textures: ShapeTextures,
  ) {
    this.node = new ParticleContainer<Particle>({
      texture: textures.get(source.shape),
      dynamicProperties: { position: true, vertex: true, rotation: true, color: true, uvs: false },
    });
  }

  get particleCount(): number {
    return this.node.particleChildren.length;
  }

  accepts(layer: LayerSnapshot): boolean {
    return (
      layer.kind === 'particles' &&
      layer.layerId === this.source.layerId &&
      layer.shape === this.source.shape &&
      layer.capacity === this.source.capacity
    );
  }

  update(layer: ParticlesSnapshot): void {
    const texture = this.textures.get(layer.shape);
    const active = this.node.particleChildren;
    if (active.length !== layer.count) {
      while (this.pool.length < layer.count) {
        this.pool.push(new Particle({ texture, anchorX: 0.5, anchorY: 0.5 }));
      }
      if (active.length > layer.count) active.length = layer.count;
      else for (let i = active.length; i < layer.count; i++) active.push(this.pool[i]!);
      this.node.update();
    }
    this.node.blendMode = layer.blend;
    const unit = 1 / texture.width;
    for (let i = 0; i < layer.count; i++) {
      const particle = this.pool[i]!;
      particle.x = layer.x[i]!;
      particle.y = layer.y[i]!;
      particle.scaleX = particle.scaleY = layer.size[i]! * unit;
      particle.rotation = layer.rotation[i]!;
      particle.color = packColor(layer.color[i]!, layer.alpha[i]!);
    }
  }

  destroy(): void {
    this.node.destroy();
    this.pool.length = 0;
  }
}

class HaloView implements LayerView {
  readonly node: Sprite;
  readonly particleCount = 0;

  constructor(
    private readonly source: HaloSnapshot,
    textures: ShapeTextures,
  ) {
    this.node = new Sprite({ texture: textures.get('glow'), anchor: 0.5 });
  }

  accepts(layer: LayerSnapshot): boolean {
    return layer.kind === 'halo' && layer.layerId === this.source.layerId;
  }

  update(layer: HaloSnapshot): void {
    this.node.visible = layer.alpha > 0 && layer.radius > 0;
    this.node.blendMode = layer.blend;
    this.node.position.set(layer.x, layer.y);
    this.node.scale.set((2 * layer.radius) / this.node.texture.width);
    this.node.tint = layer.color;
    this.node.alpha = layer.alpha;
  }

  destroy(): void {
    this.node.destroy();
  }
}

export function createLayerView(layer: LayerSnapshot, textures: ShapeTextures): LayerView {
  return layer.kind === 'particles' ? new ParticlesView(layer, textures) : new HaloView(layer, textures);
}
