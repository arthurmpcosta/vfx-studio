import { describe, expect, it } from 'vitest';
import { gradientPixels } from '../../src/core/geometry/gradient';
import { polygonMesh, strokeMesh, type TriangleMesh } from '../../src/core/geometry/mesh';
import { curveSegments, shapeGeometry } from '../../src/core/geometry/shape';
import { Simulation } from '../../src/core/simulation/simulation';
import type { ShapeSnapshot } from '../../src/core/simulation/snapshot';
import { SHAPE_DEFAULTS } from '../../src/model/defaults';
import { LIMITS, PRIMITIVES, shapeTriangles, type ShapeProperties } from '../../src/model/project';
import { validateProject } from '../../src/model/validate';
import { project, shapeLayer } from '../fixtures/projects';

const shape = (overrides: Partial<ShapeProperties>): ShapeProperties => ({ ...SHAPE_DEFAULTS, ...overrides });

/** Sum of the triangles' areas: more than the shape's if any overlap. */
function area({ vertices, indices }: TriangleMesh): number {
  let total = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((k) => [
      vertices[indices[i + k]! * 2]!,
      vertices[indices[i + k]! * 2 + 1]!,
    ]) as [number, number, number, number, number, number];
    total += Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
  }
  return total;
}

const regular = (sides: number, r: number) => (sides / 2) * r * r * Math.sin((2 * Math.PI) / sides);

describe('primitives', () => {
  it.each<[string, Partial<ShapeProperties>, number]>([
    ['rectangle', { primitive: 'rectangle', widthPx: 40, heightPx: 20 }, 800],
    ['circle', { primitive: 'circle', radiusPx: 32 }, regular(curveSegments(32), 32)],
    ['ellipse', { primitive: 'ellipse', widthPx: 60, heightPx: 20 }, (regular(curveSegments(30), 1)) * 300],
    ['polygon', { primitive: 'polygon', sides: 6, radiusPx: 10 }, regular(6, 10)],
    ['star', { primitive: 'star', sides: 5, radiusPx: 20, innerRadiusPx: 8 }, 5 * 20 * 8 * Math.sin(Math.PI / 5)],
    ['ring', { primitive: 'ring', radiusPx: 30, innerRadiusPx: 20 }, regular(curveSegments(30), 30) - regular(curveSegments(30), 20)],
    ['segment', { primitive: 'segment', lengthPx: 50, thicknessPx: 10, endThicknessPx: 2 }, 300],
    ['path', { primitive: 'path', vertices: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 10 }, { x: 10, y: 10 }, { x: 10, y: 30 }, { x: 0, y: 30 }] }, 500],
  ])('fills the exact area of a %s, without overlaps', (_, properties, expected) => {
    expect(area(shapeGeometry(shape(properties)).fill)).toBeCloseTo(expected, 2);
  });

  it('approaches the true circle and gives larger ones more sides', () => {
    for (const r of [2, 20, 100]) {
      const sides = curveSegments(r);
      expect(sides % 4).toBe(0);
      expect(r * (1 - Math.cos(Math.PI / sides))).toBeLessThan(0.15);
    }
    expect(curveSegments(100_000)).toBe(LIMITS.curveSegments);
    expect(curveSegments(0)).toBe(12);
  });

  it('puts the anchor on the origin of the layer', () => {
    const { fill } = shapeGeometry(shape({ primitive: 'rectangle', widthPx: 40, heightPx: 20, anchorX: 0, anchorY: 1 }));
    const xs = fill.vertices.filter((_, i) => i % 2 === 0);
    const ys = fill.vertices.filter((_, i) => i % 2 === 1);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map((value) => value + 0)).toEqual([0, 40, -20, 0]);
  });

  it('points the first corner of polygons and stars up', () => {
    for (const primitive of ['polygon', 'star'] as const) {
      const [first] = shapeGeometry(shape({ primitive, radiusPx: 10 })).outlines[0]!;
      expect(first!.x).toBeCloseTo(0, 9);
      expect(first!.y).toBeCloseTo(-10, 9);
    }
  });

  it('opens arcs clockwise or the other way', () => {
    const arc = (sweepDeg: number) =>
      shapeGeometry(shape({ primitive: 'arc', radiusPx: 10, innerRadiusPx: 0, startDeg: 0, sweepDeg })).fill.vertices;
    const ys = (vertices: Float32Array) => vertices.filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys(arc(90)))).toBeGreaterThanOrEqual(-1e-6);
    expect(Math.max(...ys(arc(-90)))).toBeLessThanOrEqual(1e-6);
  });
});

describe('free shapes', () => {
  const comb = Array.from({ length: 64 }, (_, i) => (i < 62 ? { x: i * 4, y: i % 2 ? 40 : 4 } : { x: i === 62 ? 244 : 0, y: -10 }));

  it('triangulates concave outlines given in either direction', () => {
    const expected = Math.abs(
      comb.reduce((sum, p, i) => {
        const next = comb[(i + 1) % comb.length]!;
        return sum + p.x * next.y - next.x * p.y;
      }, 0) / 2,
    );
    expect(area(polygonMesh(comb))).toBeCloseTo(expected, 3);
    expect(area(polygonMesh(comb.toReversed()))).toBeCloseTo(expected, 3);
  });

  it.each([
    ['an outline that crosses itself', [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }]],
    ['a corner lying on another side', [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 5, y: 0 }]],
    ['repeated corners', [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 10 }]],
    ['no area', [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }]],
    ['two corners', [{ x: 0, y: 0 }, { x: 10, y: 0 }]],
    ['coordinates too far', [{ x: 0, y: 0 }, { x: 5000, y: 0 }, { x: 0, y: 10 }]],
    ['more corners than allowed', Array.from({ length: 65 }, (_, i) => ({ x: i, y: i * i / 100 }))],
  ])('refuses %s', (_, vertices) => {
    expect(validateProject(project({ layers: [shapeLayer({ primitive: 'path', vertices })] })).ok).toBe(false);
  });
});

describe('outlines', () => {
  const square = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }];

  it('cover a band of the asked width, centred, with sharp corners', () => {
    expect(area(strokeMesh([square], 4))).toBeCloseTo(24 * 24 - 16 * 16, 6);
  });

  it('cut the tip of very sharp corners', () => {
    const { vertices } = strokeMesh([[{ x: 0, y: 0 }, { x: 100, y: 1 }, { x: 0, y: 2 }]], 4);
    expect(Math.max(...vertices)).toBeLessThan(104);
  });

  it('need no more triangles than the limit of each primitive counts', () => {
    for (const primitive of PRIMITIVES) {
      for (const cap of ['flat', 'round'] as const) {
        const p = shape({ primitive, cap, radiusPx: 1024, innerRadiusPx: 900, widthPx: 2048, heightPx: 2048, lengthPx: 2048, thicknessPx: 1024, sides: 32, sweepDeg: 350, strokeEnabled: true });
        const { fill, outlines } = shapeGeometry(p, 100);
        const triangles = (fill.indices.length + strokeMesh(outlines, 3).indices.length) / 3;
        expect(triangles, `${primitive}, ${cap}`).toBeLessThanOrEqual(shapeTriangles(p));
      }
    }
  });
});

describe('degenerate sizes', () => {
  it.each(PRIMITIVES)('%s without any size gives only finite numbers', (primitive) => {
    const zero = { primitive, widthPx: 0, heightPx: 0, radiusPx: 0, innerRadiusPx: 0, lengthPx: 0, thicknessPx: 0, endThicknessPx: 0, sweepDeg: 0 };
    for (const fill of ['solid', 'linear', 'radial'] as const) {
      for (const cap of ['flat', 'round'] as const) {
        const layer = shapeLayer({ ...zero, fill, cap, strokeEnabled: true }, { scaleX: 0 });
        const simulation = new Simulation(project({ layers: [layer] }));
        simulation.seek(5);
        const { parts } = simulation.snapshot().layers[0] as ShapeSnapshot;
        for (const { vertices, paint } of parts) {
          expect(vertices.every(Number.isFinite)).toBe(true);
          if (paint.kind !== 'solid') expect(paint.matrix.every(Number.isFinite)).toBe(true);
        }
      }
    }
  });
});

describe('gradients', () => {
  it('multiply colour by alpha and reach both ends', () => {
    const pixels = gradientPixels(
      { interpolation: 'linear', keys: [{ t: 0, color: '#ff8000', opacity: 1 }, { t: 1, color: '#ff8000', opacity: 0 }] },
      3,
    );
    expect([...pixels.slice(0, 4)]).toEqual([255, 128, 0, 255]);
    expect([...pixels.slice(4, 8)]).toEqual([128, 64, 0, 128]);
    expect([...pixels.slice(8)]).toEqual([0, 0, 0, 0]);
  });

  it('run across the whole box at any angle', () => {
    const position = (properties: Partial<ShapeProperties>, x: number, y: number) => {
      const simulation = new Simulation(project({ layers: [shapeLayer({ widthPx: 40, heightPx: 20, ...properties })] }));
      simulation.seek(1);
      const { paint } = (simulation.snapshot().layers[0] as ShapeSnapshot).parts[0]!;
      if (paint.kind === 'solid') throw new Error('expected a gradient');
      const [a, b, c, d, tx, ty] = paint.matrix;
      const [u, v] = [a * x + c * y + tx, b * x + d * y + ty];
      return paint.kind === 'linear' ? u : Math.hypot(u, v);
    };
    expect(position({ fill: 'linear' }, -20, 7)).toBeCloseTo(0);
    expect(position({ fill: 'linear' }, 20, -3)).toBeCloseTo(1);
    expect(position({ fill: 'linear', fillAngleDeg: 90 }, 3, 10)).toBeCloseTo(1);
    expect(position({ fill: 'linear', fillAngleDeg: 45 }, -20, -10)).toBeCloseTo(0);
    expect(position({ fill: 'radial' }, 0, 0)).toBeCloseTo(0);
    expect(position({ fill: 'radial' }, 0, 10)).toBeCloseTo(1);
    expect(position({ fill: 'radial', fillRadius: 2 }, 20, 0)).toBeCloseTo(0.5);
  });
});

it('refuses projects whose shapes together need too many triangles', () => {
  const heavy = (count: number) =>
    project({
      layers: Array.from({ length: count }, (_, i) => shapeLayer({ primitive: 'ring', strokeEnabled: true }, { id: `f${i}` })),
    });
  expect(shapeTriangles(heavy(1).layers[0]!.properties as ShapeProperties)).toBe(1024);
  expect(validateProject(heavy(64)).ok).toBe(true);
  expect(validateProject(heavy(65)).ok).toBe(false);
});
