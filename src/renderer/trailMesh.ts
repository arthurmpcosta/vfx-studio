import { Buffer, BufferUsage, Geometry, GlProgram, Mesh, Shader } from 'pixi.js';
import type { BlendMode } from '../model/project';
import type { TrailsSnapshot } from '../core/simulation/snapshot';

/** Bytes per vertex: position (2 × float32) and colour (4 × uint8, premultiplied). */
const STRIDE = 12;

const VERTEX = `
in vec2 aPosition;
in vec4 aColor;
in float aSide;
out vec4 vColor;
out float vSide;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 matrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((matrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vColor = aColor;
  vSide = aSide;
}`;

/** Bright along the middle, fading to nothing at both edges. */
const FRAGMENT = `
in vec4 vColor;
in float vSide;
out vec4 finalColor;
void main() {
  float edge = 1.0 - vSide * vSide;
  finalColor = vColor * edge * edge;
}`;

/**
 * One ribbon per particle in a single draw call. Buffers have the size of the
 * particle limit and are reused every frame; unused ribbons collapse to a point.
 */
export class TrailMesh {
  readonly node: Mesh<Geometry, Shader>;
  private readonly floats: Float32Array;
  private readonly colors: Uint32Array;
  private readonly vertices: Buffer;
  /** Ribbons written by the previous update. */
  private drawn = 0;

  constructor(
    capacity: number,
    private readonly points: number,
  ) {
    const vertexCount = capacity * points * 2;
    const data = new ArrayBuffer(vertexCount * STRIDE);
    this.floats = new Float32Array(data);
    this.colors = new Uint32Array(data);
    this.vertices = new Buffer({ data: this.floats, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, label: 'trails' });

    const sides = new Float32Array(vertexCount);
    for (let i = 0; i < vertexCount; i++) sides[i] = i % 2 === 0 ? -1 : 1;
    const indices = new Uint32Array(capacity * (points - 1) * 6);
    let at = 0;
    for (let ribbon = 0; ribbon < capacity; ribbon++) {
      for (let point = 0; point < points - 1; point++) {
        const v = (ribbon * points + point) * 2;
        indices.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], at);
        at += 6;
      }
    }
    const geometry = new Geometry({
      attributes: {
        aPosition: { buffer: this.vertices, format: 'float32x2', stride: STRIDE, offset: 0 },
        aColor: { buffer: this.vertices, format: 'unorm8x4', stride: STRIDE, offset: 8 },
        aSide: { buffer: sides, format: 'float32' },
      },
      indexBuffer: indices,
    });
    const glProgram = GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'trails' });
    this.node = new Mesh({ geometry, shader: new Shader({ glProgram, resources: {} }) });
  }

  update(trails: TrailsSnapshot, count: number, blend: BlendMode): void {
    this.node.blendMode = blend;
    this.node.visible = count > 0;
    const { points, floats, colors } = this;
    for (let ribbon = 0; ribbon < count; ribbon++) {
      const first = ribbon * points;
      let normalX = 0;
      let normalY = 0;
      for (let point = 0; point < points; point++) {
        const at = first + point;
        const before = point === 0 ? at : at - 1;
        const after = point === points - 1 ? at : at + 1;
        const dx = trails.x[after]! - trails.x[before]!;
        const dy = trails.y[after]! - trails.y[before]!;
        const length = Math.hypot(dx, dy);
        // Collapsed points keep the direction of the previous ones.
        if (length > 1e-6) {
          normalX = -dy / length;
          normalY = dx / length;
        }
        const half = trails.width[at]! / 2;
        const color = premultiply(trails.color[at]!, trails.alpha[at]!);
        const v = at * 2 * 3; // two vertices of three 32-bit values
        floats[v] = trails.x[at]! - normalX * half;
        floats[v + 1] = trails.y[at]! - normalY * half;
        colors[v + 2] = color;
        floats[v + 3] = trails.x[at]! + normalX * half;
        floats[v + 4] = trails.y[at]! + normalY * half;
        colors[v + 5] = color;
      }
    }
    const perRibbon = points * 2 * 3;
    const used = Math.max(count, this.drawn);
    if (count < this.drawn) floats.fill(0, count * perRibbon, this.drawn * perRibbon);
    this.drawn = count;
    if (used > 0) this.vertices.update(used * perRibbon * 4);
  }

  destroy(): void {
    const { geometry, shader } = this.node;
    this.node.destroy();
    geometry.destroy(true);
    shader?.destroy();
  }
}

/** 0xRRGGBB and opacity to little-endian RGBA bytes. */
export function premultiply(rgb: number, alpha: number): number {
  const channel = (shift: number) => Math.round(((rgb >> shift) & 0xff) * alpha);
  return ((Math.round(alpha * 255) << 24) | (channel(0) << 16) | (channel(8) << 8) | channel(16)) >>> 0;
}
