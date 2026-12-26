import { Buffer, BufferUsage, Geometry, GlProgram, Mesh, Shader } from 'pixi.js';
import type { ShapeSnapshot } from '../core/simulation/snapshot';
import { GRADIENT_ROWS, GRADIENT_SIZE, type GradientTexture } from './gradientTexture';
import { premultiply } from './trailMesh';

/** Position, colour (4 × uint8, premultiplied), gradient position and row; a row of −1 is plain. */
const WORDS = 7;

const VERTEX = `
in vec2 aPosition;
in vec4 aColor;
in vec4 aPaint;
out vec4 vColor;
out vec4 vPaint;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 matrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((matrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vColor = aColor;
  vPaint = aPaint;
}`;

const FRAGMENT = `
in vec4 vColor;
in vec4 vPaint;
out vec4 finalColor;
uniform sampler2D uGradients;
void main() {
  float position = clamp(mix(vPaint.x, length(vPaint.xy), vPaint.w), 0.0, 1.0);
  vec2 texel = vec2((position * ${GRADIENT_SIZE - 1}.0 + 0.5) / ${GRADIENT_SIZE}.0, (vPaint.z + 0.5) / ${GRADIENT_ROWS}.0);
  vec4 gradient = texture(uGradients, texel);
  finalColor = vPaint.z < -0.5 ? vColor : vColor * gradient;
}`;

/**
 * Consecutive shape layers with the same blend, in one draw call and in their order. Their
 * matrices are applied here, whole, so any shear from the groups is kept.
 */
export class ShapeMesh {
  readonly node: Mesh<Geometry, Shader>;
  private floats = new Float32Array(0);
  private colors = new Uint32Array(0);
  private indices = new Uint32Array(0);
  private readonly vertexBuffer: Buffer;

  constructor(private readonly gradients: GradientTexture) {
    // A buffer grows by replacing its data; PixiJS then allocates it again.
    this.vertexBuffer = new Buffer({ data: new Float32Array(WORDS), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, label: 'shapes' });
    const stride = WORDS * 4;
    const geometry = new Geometry({
      attributes: {
        aPosition: { buffer: this.vertexBuffer, format: 'float32x2', stride, offset: 0 },
        aColor: { buffer: this.vertexBuffer, format: 'unorm8x4', stride, offset: 8 },
        aPaint: { buffer: this.vertexBuffer, format: 'float32x4', stride, offset: 12 },
      },
      indexBuffer: new Uint32Array(3),
    });
    const glProgram = GlProgram.from({ vertex: VERTEX, fragment: FRAGMENT, name: 'shapes' });
    const shader = new Shader({ glProgram, resources: { uGradients: gradients.source, uSampler: gradients.source.style } });
    this.node = new Mesh({ geometry, shader });
  }

  update(layers: readonly ShapeSnapshot[]): void {
    const parts = layers.flatMap((layer) => layer.parts);
    const vertexCount = parts.reduce((total, part) => total + part.vertices.length / 2, 0);
    const indexCount = parts.reduce((total, part) => total + part.indices.length, 0);
    this.node.visible = indexCount > 0;
    if (indexCount === 0) return;
    this.node.blendMode = layers[0]!.blend;
    if (this.floats.length < vertexCount * WORDS) {
      const data = new ArrayBuffer(Math.ceil(vertexCount * 1.5) * WORDS * 4);
      this.floats = new Float32Array(data);
      this.colors = new Uint32Array(data);
      this.vertexBuffer.data = this.floats;
    }
    const { geometry } = this.node;
    if (this.indices.length < indexCount) {
      this.indices = new Uint32Array(Math.ceil(indexCount * 1.5));
      geometry.indexBuffer.data = this.indices;
    }
    geometry.indexCount = indexCount;

    let vertex = 0;
    let index = 0;
    for (const { matrix, parts: own } of layers) {
      const [a, b, c, d, tx, ty] = matrix;
      for (const { vertices, indices, paint, alpha } of own) {
        const plain = paint.kind === 'solid';
        const color = premultiply(plain ? paint.color : 0xffffff, alpha);
        const row = plain ? -1 : this.gradients.row(paint.gradient);
        const radial = paint.kind === 'radial' ? 1 : 0;
        const [ga, gb, gc, gd, gx, gy] = plain ? [0, 0, 0, 0, 0, 0] : paint.matrix;
        for (const i of indices) this.indices[index++] = vertex + i;
        for (let i = 0; i < vertices.length; i += 2) {
          const [x, y] = [vertices[i]!, vertices[i + 1]!];
          const word = vertex++ * WORDS;
          this.floats[word] = a * x + c * y + tx;
          this.floats[word + 1] = b * x + d * y + ty;
          this.colors[word + 2] = color;
          this.floats[word + 3] = ga * x + gc * y + gx;
          this.floats[word + 4] = gb * x + gd * y + gy;
          this.floats[word + 5] = row;
          this.floats[word + 6] = radial;
        }
      }
    }
    this.vertexBuffer.update(vertexCount * WORDS * 4);
    geometry.indexBuffer.update(indexCount * 4);
  }

  destroy(): void {
    const { geometry, shader } = this.node;
    this.node.destroy();
    geometry.destroy(true);
    shader?.destroy();
  }
}
