import { Buffer, BufferUsage, Geometry, GlProgram, Mesh, Shader } from 'pixi.js';
import { multiplyColor } from '../core/curves/interpolate';
import type { TrailsSnapshot } from '../core/simulation/snapshot';
import { premultiply } from './trailMesh';

/** Position, colour (4 × uint8, premultiplied), side, distance past the end, profile. */
const WORDS = 6;

const VERTEX = `
in vec2 aPosition;
in vec4 aColor;
in vec3 aBand;
out vec4 vColor;
out vec3 vBand;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 matrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((matrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vColor = aColor;
  vBand = aBand;
}`;

/**
 * `radius` is 0 along the middle and 1 at the edge, also around a round end. The version
 * line is what makes PixiJS compile it as WebGL 2, where fwidth() exists.
 */
const FRAGMENT = `#version 300 es
in vec4 vColor;
in vec3 vBand;
out vec4 finalColor;
void main() {
  float squared = dot(vBand.xy, vBand.xy);
  float edge = max(0.0, 1.0 - squared);
  float radius = sqrt(squared);
  float solid = clamp((1.0 - radius) / max(fwidth(radius), 1e-4) + 0.5, 0.0, 1.0);
  finalColor = vColor * mix(edge * edge, solid, vBand.z);
}`;

/**
 * Trails with their own material: every strand of every particle in one draw call, in the
 * order they must be painted. Each ribbon has one row of vertices per sample and one more
 * at each end for the round caps; rows that are not needed collapse onto the last one.
 */
export class StrandMesh {
  readonly node: Mesh<Geometry, Shader>;
  private readonly floats: Float32Array;
  private readonly colors: Uint32Array;
  private readonly vertices: Buffer;
  private readonly rows: number;

  constructor(
    capacity: number,
    private readonly points: number,
    readonly strands: number,
  ) {
    this.rows = points + 2;
    const ribbons = capacity * strands;
    const vertexCount = ribbons * this.rows * 2;
    const data = new ArrayBuffer(vertexCount * WORDS * 4);
    this.floats = new Float32Array(data);
    this.colors = new Uint32Array(data);
    this.vertices = new Buffer({ data: this.floats, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, label: 'strands' });
    const indices = new Uint32Array(ribbons * (this.rows - 1) * 6);
    let at = 0;
    for (let ribbon = 0; ribbon < ribbons; ribbon++) {
      for (let row = 0; row < this.rows - 1; row++) {
        const v = (ribbon * this.rows + row) * 2;
        indices.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], at);
        at += 6;
      }
    }
    const stride = WORDS * 4;
    const geometry = new Geometry({
      attributes: {
        aPosition: { buffer: this.vertices, format: 'float32x2', stride, offset: 0 },
        aColor: { buffer: this.vertices, format: 'unorm8x4', stride, offset: 8 },
        aBand: { buffer: this.vertices, format: 'float32x3', stride, offset: 12 },
      },
      indexBuffer: indices,
    });
    const glProgram = GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'strands' });
    this.node = new Mesh({ geometry, shader: new Shader({ glProgram, resources: {} }) });
  }

  update(trails: TrailsSnapshot, count: number): void {
    const { strands, blend } = trails.material!;
    this.node.blendMode = blend;
    this.node.visible = count > 0;
    // Only the ribbons in use are drawn; the rest of the buffer is never read.
    this.node.geometry.indexCount = count * strands.length * (this.rows - 1) * 6;
    let vertex = 0;
    for (let particle = 0; particle < count; particle++) {
      for (let strand = 0; strand < strands.length; strand++) {
        this.writeRibbon(trails, particle, strand, vertex);
        vertex += this.rows * 2;
      }
    }
    if (vertex > 0) this.vertices.update(vertex * WORDS * 4);
  }

  private writeRibbon(trails: TrailsSnapshot, particle: number, strandIndex: number, vertex: number): void {
    const { x, y, width, alpha, color, material } = trails;
    const strand = material!.strands[strandIndex]!;
    const round = material!.cap === 'round';
    const solid = strand.profile === 'solid' ? 1 : 0;
    const first = particle * this.points;
    let last = first + this.points - 1;
    // Samples past the maximum length repeat the end of the ribbon.
    while (last > first && x[last] === x[last - 1] && y[last] === y[last - 1]) last--;

    let normalX = 0;
    let normalY = 0;
    let row = vertex;
    const write = (at: number, along: number) => {
      const half = (width[at]! * strand.width) / 2;
      const packed = premultiply(multiplyColor(color[at]!, strand.color), alpha[at]! * strand.opacity);
      // The direction of the ribbon is the normal turned a quarter.
      const pointX = x[at]! + normalY * half * along;
      const pointY = y[at]! - normalX * half * along;
      for (const side of [-1, 1]) {
        const word = row++ * WORDS;
        this.floats[word] = pointX + normalX * half * side;
        this.floats[word + 1] = pointY + normalY * half * side;
        this.colors[word + 2] = packed;
        this.floats[word + 3] = side;
        this.floats[word + 4] = along;
        this.floats[word + 5] = solid;
      }
    };
    for (let at = first; at <= last; at++) {
      const before = at === first ? at : at - 1;
      const after = at === last ? at : at + 1;
      const dx = x[after]! - x[before]!;
      const dy = y[after]! - y[before]!;
      const length = Math.hypot(dx, dy);
      if (length > 1e-6) {
        normalX = -dy / length;
        normalY = dx / length;
      }
      if (at === first) write(at, round ? -1 : 0);
      write(at, 0);
    }
    const end = vertex + this.rows * 2;
    while (row < end) write(last, round ? 1 : 0);
  }

  destroy(): void {
    const { geometry, shader } = this.node;
    this.node.destroy();
    geometry.destroy(true);
    shader?.destroy();
  }
}
