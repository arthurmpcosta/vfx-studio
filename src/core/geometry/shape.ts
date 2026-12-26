import type { Vertex } from '../../model/fields';
import { ANIMATED_SHAPE_FIELDS, LIMITS, type AnimatedField, type ShapeLayer, type ShapeProperties } from '../../model/project';
import { createAnimation } from '../animation/tracks';
import { lerpColor, parseColor } from '../curves/interpolate';
import type { LayerPose } from '../simulation/pose';
import { DEG_TO_RAD, type Matrix, type Paint, type ShapePart, type ShapeSnapshot } from '../simulation/snapshot';
import { createWindow, localStep, type StepWindow } from '../simulation/window';
import { fanMesh, polygonMesh, stripMesh, strokeMesh, type TriangleMesh } from './mesh';

/**
 * Sides of the polygon for a whole circle: about a tenth of a pixel away from the curve at
 * the scale the layer is drawn, up to the limit. Always a multiple of four.
 */
export function curveSegments(radiusPx: number): number {
  const sides = 4 * Math.ceil((Math.PI * Math.sqrt(5 * radiusPx)) / 4);
  return Math.min(LIMITS.curveSegments, Math.max(12, sides));
}

/** Nominal limits of a shape: what the anchor and the gradients refer to. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ShapeGeometry {
  readonly box: Box;
  readonly fill: TriangleMesh;
  /** Closed lines followed by the stroke. */
  readonly outlines: readonly (readonly Vertex[])[];
}

/** Points on an ellipse, clockwise on screen from `from`, both ends included if `open`. */
function curve(centre: Vertex, radiusX: number, radiusY: number, from: number, sweep: number, sides: number, open: boolean): Vertex[] {
  return Array.from({ length: open ? sides + 1 : sides }, (_, i) => {
    const angle = from + (sweep * i) / sides;
    return { x: centre.x + Math.cos(angle) * radiusX, y: centre.y + Math.sin(angle) * radiusY };
  });
}

/** Geometry of a primitive. `scale` is how much its transform enlarges it. */
export function shapeGeometry(p: ShapeProperties, scale = 1): ShapeGeometry {
  const box = shapeBox(p);
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const turn = 2 * Math.PI;
  const { radiusPx: radius } = p;
  const fan = (outline: readonly Vertex[]) => ({ box, fill: fanMesh(outline, centre), outlines: [outline] });
  switch (p.primitive) {
    case 'rectangle': {
      const [right, bottom] = [box.x + box.width, box.y + box.height];
      return fan([{ x: box.x, y: box.y }, { x: right, y: box.y }, { x: right, y: bottom }, { x: box.x, y: bottom }]);
    }
    case 'ellipse':
    case 'circle': {
      const sides = curveSegments((scale * Math.max(box.width, box.height)) / 2);
      return fan(curve(centre, box.width / 2, box.height / 2, 0, turn, sides, false));
    }
    // The first corner points up.
    case 'polygon':
      return fan(curve(centre, radius, radius, -turn / 4, turn, p.sides, false));
    case 'star': {
      const outer = curve(centre, radius, radius, -turn / 4, turn, p.sides, false);
      const inset = Math.min(p.innerRadiusPx, radius);
      const inner = curve(centre, inset, inset, -turn / 4 + turn / (2 * p.sides), turn, p.sides, false);
      return fan(outer.flatMap((point, i) => [point, inner[i]!]));
    }
    case 'ring':
    case 'arc': {
      const sweepDeg = p.primitive === 'ring' ? 360 : p.sweepDeg;
      const closed = Math.abs(sweepDeg) >= 360;
      const sides = Math.max(1, Math.ceil((curveSegments(scale * radius) * Math.abs(sweepDeg)) / 360));
      const from = p.primitive === 'ring' ? 0 : p.startDeg * DEG_TO_RAD;
      const line = (r: number) => curve(centre, r, r, from, sweepDeg * DEG_TO_RAD, sides, !closed);
      const [outer, inner] = [line(radius), line(Math.min(p.innerRadiusPx, radius))];
      return {
        box,
        fill: stripMesh(outer, inner, closed),
        outlines: closed ? [outer, inner] : [[...outer, ...[...inner].reverse()]],
      };
    }
    case 'segment': {
      const [startHalf, endHalf] = [p.thicknessPx / 2, p.endThicknessPx / 2];
      const [start, end] = [{ x: box.x, y: centre.y }, { x: box.x + box.width, y: centre.y }];
      if (p.cap === 'flat') {
        return fan([
          { x: start.x, y: start.y - startHalf },
          { x: end.x, y: end.y - endHalf },
          { x: end.x, y: end.y + endHalf },
          { x: start.x, y: start.y + startHalf },
        ]);
      }
      const sides = curveSegments(scale * Math.max(startHalf, endHalf)) / 2;
      return fan([
        ...curve(end, endHalf, endHalf, -turn / 4, turn / 2, sides, true),
        ...curve(start, startHalf, startHalf, turn / 4, turn / 2, sides, true),
      ]);
    }
    case 'path':
      return { box, fill: polygonMesh(p.vertices), outlines: [p.vertices] };
  }
}

function shapeBox(p: ShapeProperties): Box {
  if (p.primitive === 'path') {
    const xs = p.vertices.map((vertex) => vertex.x);
    const ys = p.vertices.map((vertex) => vertex.y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  }
  let width = 2 * p.radiusPx;
  let height = width;
  if (p.primitive === 'rectangle' || p.primitive === 'ellipse') [width, height] = [p.widthPx, p.heightPx];
  if (p.primitive === 'segment') [width, height] = [p.lengthPx, Math.max(p.thicknessPx, p.endThicknessPx)];
  return { x: -p.anchorX * width, y: -p.anchorY * height, width, height };
}

const solid = (hex: string): Paint => {
  const rgb = parseColor(hex);
  return { kind: 'solid', color: lerpColor(rgb, rgb, 0) };
};

function fillPaint(p: ShapeProperties, box: Box): Paint {
  if (p.fill !== 'linear' && p.fill !== 'radial') return solid(p.fillColor);
  // A flat box has no room for the gradient: everything is at its middle, or centre.
  const divide = (value: number, by: number) => (by > 0 ? value / by : 0);
  if (p.fill === 'radial') {
    const centreX = box.x + p.fillCentreX * box.width;
    const centreY = box.y + p.fillCentreY * box.height;
    const a = divide(2, box.width * p.fillRadius);
    const d = divide(2, box.height * p.fillRadius);
    return { kind: 'radial', gradient: p.fillGradient, matrix: [a, 0, 0, d, -centreX * a, -centreY * d] };
  }
  const angle = p.fillAngleDeg * DEG_TO_RAD;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const extent = Math.abs(box.width * cos) + Math.abs(box.height * sin);
  const [a, c] = [divide(cos, extent), divide(sin, extent)];
  const middle = a * (box.x + box.width / 2) + c * (box.y + box.height / 2);
  return { kind: 'linear', gradient: p.fillGradient, matrix: [a, 0, c, 0, 0.5 - middle, 0] };
}

/** How much a matrix stretches the direction it stretches most, along the two axes. */
function largestScale([a, b, c, d]: Matrix): number {
  return Math.sqrt(Math.max(a * a + b * b, c * c + d * d));
}

/** Turns a shape layer into triangles, again only when something that changes them did. */
export class ShapeBuilder {
  private readonly window: StepWindow;
  private readonly animate: ReturnType<typeof createAnimation>;
  private key = '';
  private meshes: { readonly fill: TriangleMesh; readonly stroke: TriangleMesh; readonly paint: Paint } | null = null;
  private readonly strokePaint: Paint;

  constructor(
    private readonly layer: ShapeLayer,
    hz: number,
  ) {
    this.window = createWindow(layer.startMs, layer.durationMs, hz);
    const animation = layer.animation.filter((track) => Object.hasOwn(ANIMATED_SHAPE_FIELDS, track.property));
    this.animate = createAnimation({ ...layer, animation }, hz);
    this.strokePaint = solid(layer.properties.strokeColor);
  }

  snapshot({ placement, opacity }: LayerPose, step: number): ShapeSnapshot {
    const { id, blend, properties } = this.layer;
    const visible = opacity > 0 && localStep(this.window, step) > 0;
    const values = visible ? this.animate?.(step) : undefined;
    return {
      kind: 'shape',
      layerId: id,
      blend,
      ...placement,
      parts: visible ? this.parts({ ...properties, ...values }, values, largestScale(placement.matrix), opacity) : [],
    };
  }

  private parts(
    p: ShapeProperties,
    values: Partial<Record<AnimatedField, number>> | undefined,
    scale: number,
    opacity: number,
  ): ShapePart[] {
    // Curves only depend on the scale through their number of sides.
    const { fillOpacity: _fill, strokeOpacity: _stroke, ...geometric } = values ?? {};
    const key = JSON.stringify([geometric, sidesAt(p, scale)]);
    if (!this.meshes || key !== this.key) {
      const { box, fill, outlines } = shapeGeometry(p, scale);
      this.key = key;
      this.meshes = { fill, stroke: strokeMesh(p.strokeEnabled ? outlines : [], p.strokeWidthPx), paint: fillPaint(p, box) };
    }
    const { fill, stroke, paint } = this.meshes;
    const parts: ShapePart[] = [];
    if (p.fill !== 'none' && p.fillOpacity > 0) parts.push({ ...fill, paint, alpha: p.fillOpacity * opacity });
    if (p.strokeEnabled && p.strokeWidthPx > 0 && p.strokeOpacity > 0) {
      parts.push({ ...stroke, paint: this.strokePaint, alpha: p.strokeOpacity * opacity });
    }
    return parts;
  }
}

/** Sides of the curves of a shape at a scale; 0 if it has none. */
function sidesAt(p: ShapeProperties, scale: number): number {
  switch (p.primitive) {
    case 'ellipse':
      return curveSegments((scale * Math.max(p.widthPx, p.heightPx)) / 2);
    case 'circle':
    case 'ring':
    case 'arc':
      return curveSegments(scale * p.radiusPx);
    case 'segment':
      return p.cap === 'round' ? curveSegments((scale * Math.max(p.thicknessPx, p.endThicknessPx)) / 2) : 0;
    default:
      return 0;
  }
}
