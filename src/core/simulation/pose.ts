import type { AnimatedField, Layer } from '../../model/project';
import { createAnimation } from '../animation/tracks';
import { DEG_TO_RAD, type LayerPlacement, type LayerTransform, type Matrix } from './snapshot';

/** Where a layer is and how opaque, with its groups applied. */
export interface LayerPose {
  readonly placement: LayerPlacement;
  readonly opacity: number;
}

export function transformMatrix({ x, y, rotation, scaleX, scaleY }: LayerTransform): Matrix {
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return [cos * scaleX, sin * scaleX, -sin * scaleY, cos * scaleY, x, y];
}

/** `inner` first, then `outer`. */
export function multiply(outer: Matrix, inner: Matrix): Matrix {
  const [a, b, c, d, tx, ty] = outer;
  const [e, f, g, h, x, y] = inner;
  return [a * e + c * f, b * e + d * f, a * g + c * h, b * g + d * h, a * x + c * y + tx, b * x + d * y + ty];
}

interface Node {
  readonly layer: Layer;
  readonly animate: ReturnType<typeof createAnimation>;
  /** Neither this layer nor any of its groups is animated. */
  readonly still: boolean;
}

/** Evaluates keyframes and combines each layer with its groups. */
export class PoseTree {
  private readonly nodes: readonly Node[];
  /** Kept between steps for what never moves. */
  private readonly poses = new Map<string, LayerPose>();

  /** Groups come before their layers, as in the project. */
  constructor(layers: readonly Layer[], hz: number) {
    const moving = new Set<string>();
    this.nodes = layers.map((layer) => {
      const animate = createAnimation(layer, hz);
      const still = !animate && !moving.has(layer.parentId ?? '');
      if (!still) moving.add(layer.id);
      return { layer, animate, still };
    });
  }

  at(step: number): ReadonlyMap<string, LayerPose> {
    for (const { layer, animate, still } of this.nodes) {
      if (still && this.poses.has(layer.id)) continue;
      const group = layer.parentId === null ? null : this.poses.get(layer.parentId)!;
      this.poses.set(layer.id, pose(layer, animate?.(step) ?? {}, group));
    }
    return this.poses;
  }
}

function pose(layer: Layer, animated: Partial<Record<AnimatedField, number>>, group: LayerPose | null): LayerPose {
  const { x, y, rotationDeg, scaleX, scaleY, opacity } = { ...layer, ...animated };
  const transform = { x, y, rotation: rotationDeg * DEG_TO_RAD, scaleX, scaleY };
  const matrix = transformMatrix(transform);
  const slot = layer.type === 'group' ? layer.properties.slot : null;
  return {
    placement: {
      transform,
      matrix: group ? multiply(group.placement.matrix, matrix) : matrix,
      slot: group ? group.placement.slot : slot,
    },
    opacity: group ? group.opacity * opacity : opacity,
  };
}
