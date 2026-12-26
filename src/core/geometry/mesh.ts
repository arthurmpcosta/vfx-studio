import { side, type Vertex } from '../../model/fields';

export interface TriangleMesh {
  readonly vertices: Float32Array;
  readonly indices: Uint16Array;
}

/** Joins sharper than this keep a cut corner instead of a long tip, as in SVG. */
const MITER_LIMIT = 4;

function mesh(points: readonly Vertex[], indices: readonly number[]): TriangleMesh {
  const vertices = new Float32Array(points.length * 2);
  points.forEach(({ x, y }, i) => vertices.set([x, y], i * 2));
  return { vertices, indices: Uint16Array.from(indices) };
}

/** For outlines whose every point can be seen from the centre. */
export function fanMesh(outline: readonly Vertex[], centre: Vertex): TriangleMesh {
  const count = outline.length;
  return mesh([centre, ...outline], outline.flatMap((_, i) => [0, i + 1, ((i + 1) % count) + 1]));
}

/** Fills between two lines with the same number of points. */
export function stripMesh(outer: readonly Vertex[], inner: readonly Vertex[], closed: boolean): TriangleMesh {
  const count = outer.length;
  const indices: number[] = [];
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const next = (i + 1) % count;
    indices.push(i, next, count + i, next, count + next, count + i);
  }
  return mesh([...outer, ...inner], indices);
}

/** Ear clipping, for a closed outline that does not cross itself. */
export function polygonMesh(outline: readonly Vertex[]): TriangleMesh {
  const area = outline.reduce((sum, p, i) => {
    const next = outline[(i + 1) % outline.length]!;
    return sum + p.x * next.y - next.x * p.y;
  }, 0);
  const left = outline.map((_, i) => i);
  if (area < 0) left.reverse();
  const at = (i: number) => outline[left[(i + left.length) % left.length]!]!;
  const isEar = (i: number) => {
    const [a, b, c] = [at(i - 1), at(i), at(i + 1)];
    if (side(a, b, c) <= 0) return false;
    return left.every((index) => {
      const p = outline[index]!;
      return p === a || p === b || p === c || side(a, b, p) < 0 || side(b, c, p) < 0 || side(c, a, p) < 0;
    });
  };
  const indices: number[] = [];
  while (left.length > 3) {
    // Points in the middle of a straight side add nothing.
    let ear = left.findIndex((_, i) => side(at(i - 1), at(i), at(i + 1)) === 0);
    if (ear < 0) {
      ear = left.findIndex((_, i) => isEar(i));
      // Only rounding can hide every ear; any corner keeps the loop finite.
      if (ear < 0) ear = 0;
      indices.push(...[ear - 1, ear, ear + 1].map((i) => left[(i + left.length) % left.length]!));
    }
    left.splice(ear, 1);
  }
  return mesh(outline, [...indices, ...left]);
}

/** A band of even width centred on closed outlines, with mitred joins and no overlaps. */
export function strokeMesh(outlines: readonly (readonly Vertex[])[], width: number): TriangleMesh {
  const points: Vertex[] = [];
  const indices: number[] = [];
  for (const outline of outlines) strokeOutline(withoutRepeats(outline), width / 2, points, indices);
  return mesh(points, indices);
}

function withoutRepeats(outline: readonly Vertex[]): readonly Vertex[] {
  return outline.filter((p, i) => {
    const previous = outline[(i + outline.length - 1) % outline.length]!;
    return Math.abs(p.x - previous.x) > 1e-6 || Math.abs(p.y - previous.y) > 1e-6;
  });
}

/**
 * Four points per corner: the band's two sides (+ and −) where the edge arrives and where
 * the next one leaves. On the inside of the turn both are the same point.
 */
function strokeOutline(outline: readonly Vertex[], half: number, points: Vertex[], indices: number[]): void {
  const count = outline.length;
  if (count < 2) return;
  const edges = outline.map((p, i) => {
    const next = outline[(i + 1) % count]!;
    const [dx, dy] = [next.x - p.x, next.y - p.y];
    const length = Math.sqrt(dx * dx + dy * dy);
    return { length, nx: -dy / length, ny: dx / length };
  });
  const first = points.length;
  outline.forEach((p, i) => {
    const before = edges[(i + count - 1) % count]!;
    const after = edges[i]!;
    const base = first + 4 * i;
    const next = first + 4 * ((i + 1) % count);
    const offset = (x: number, y: number): Vertex => ({ x: p.x + x, y: p.y + y });
    const [plusIn, minusIn] = [offset(before.nx * half, before.ny * half), offset(-before.nx * half, -before.ny * half)];
    const [plusOut, minusOut] = [offset(after.nx * half, after.ny * half), offset(-after.nx * half, -after.ny * half)];
    const [sumX, sumY] = [before.nx + after.nx, before.ny + after.ny];
    const squared = sumX * sumX + sumY * sumY;
    // Each edge becomes two triangles, from where it leaves this corner to where it arrives.
    indices.push(base + 2, base + 3, next, base + 3, next + 1, next);
    if (squared < 1e-12) {
      points.push(plusIn, minusIn, plusOut, minusOut);
      return;
    }
    const scale = (2 * half) / squared;
    const miter = scale * Math.sqrt(squared);
    const shorter = Math.min(before.length, after.length);
    const inward = scale * Math.min(1, Math.sqrt(shorter * shorter + half * half) / miter);
    const sharp = miter > MITER_LIMIT * half;
    if (before.nx * after.ny - before.ny * after.nx >= 0) {
      const inner = offset(sumX * inward, sumY * inward);
      const tip = offset(-sumX * scale, -sumY * scale);
      points.push(inner, sharp ? minusIn : tip, inner, sharp ? minusOut : tip);
      if (sharp) indices.push(base, base + 1, base + 3);
    } else {
      const inner = offset(-sumX * inward, -sumY * inward);
      const tip = offset(sumX * scale, sumY * scale);
      points.push(sharp ? plusIn : tip, inner, sharp ? plusOut : tip, inner);
      if (sharp) indices.push(base + 1, base, base + 2);
    }
  });
}
