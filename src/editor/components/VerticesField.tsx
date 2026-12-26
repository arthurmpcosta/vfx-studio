import { useRef, useState, type PointerEvent } from 'react';
import type { Vertex } from '../../model/fields';
import { t, type FieldText } from '../strings';
import { applyPendingText, NumberField, type Apply, type GestureHandlers } from './fields';

const SIZE = 240;

/** Square of the drawing's coordinates that shows every vertex, with room around them. */
interface Frame {
  readonly x: number;
  readonly y: number;
  readonly side: number;
}

function frameOf(vertices: readonly Vertex[]): Frame {
  const xs = vertices.map((vertex) => vertex.x);
  const ys = vertices.map((vertex) => vertex.y);
  const [left, right] = [Math.min(...xs, 0), Math.max(...xs, 0)];
  const [top, bottom] = [Math.min(...ys, 0), Math.max(...ys, 0)];
  const side = Math.max(8, right - left, bottom - top) * 1.3;
  return { x: (left + right - side) / 2, y: (top + bottom - side) / 2, side };
}

/** Free shape: corners dragged in a drawing, or typed. */
export function VerticesField(props: {
  text: FieldText;
  value: readonly Vertex[];
  min: number;
  max: number;
  limit: number;
  gesture: GestureHandlers;
  onApply: Apply<readonly Vertex[]>;
}) {
  const { text, value, min, max, limit, gesture, onApply } = props;
  const svg = useRef<SVGSVGElement>(null);
  /** Dragged corner; the frame stays still during a drag. */
  const [drag, setDrag] = useState<{ index: number; frame: Frame } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const frame = drag?.frame ?? frameOf(value);
  const scale = SIZE / frame.side;
  const place = ({ x, y }: Vertex) => ({ x: (x - frame.x) * scale, y: (y - frame.y) * scale });
  const apply = (vertices: readonly Vertex[]) => {
    const issues = onApply(vertices);
    setProblem(issues[0]?.message ?? null);
    return issues;
  };
  const change = (index: number, patch: Partial<Vertex>) =>
    apply(value.map((vertex, i) => (i === index ? { ...vertex, ...patch } : vertex)));

  const grab = (event: PointerEvent, index: number) => {
    event.preventDefault();
    svg.current!.setPointerCapture(event.pointerId);
    applyPendingText();
    gesture.begin();
    setDrag({ index, frame });
  };
  const move = (event: PointerEvent) => {
    if (!drag) return;
    const box = svg.current!.getBoundingClientRect();
    // Half pixels up close, whole ones in large drawings.
    const grid = frame.side > 200 ? 1 : 0.5;
    const read = (offset: number, origin: number) => {
      const at = origin + (offset / box.width) * frame.side;
      return Math.min(limit, Math.max(-limit, Math.round(at / grid) * grid));
    };
    change(drag.index, { x: read(event.clientX - box.left, frame.x), y: read(event.clientY - box.top, frame.y) });
  };
  const finish = () => {
    if (!drag) return;
    setDrag(null);
    setProblem(null);
    gesture.end();
  };

  const centre = place({ x: 0, y: 0 });
  return (
    <fieldset className="curve">
      <legend>{text.label}</legend>
      <svg
        ref={svg}
        className="vertices"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={text.label}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        <path className="curve-axis" d={`M0 ${centre.y}H${SIZE}M${centre.x} 0V${SIZE}`} />
        <polygon className="vertices-shape" points={value.map(place).map(({ x, y }) => `${x},${y}`).join(' ')} />
        {value.length < max &&
          value.map((vertex, index) => {
            const next = value[(index + 1) % value.length]!;
            const middle = { x: (vertex.x + next.x) / 2, y: (vertex.y + next.y) / 2 };
            const { x, y } = place(middle);
            return (
              <circle
                key={index}
                className="vertices-middle"
                cx={x}
                cy={y}
                r={3.5}
                onPointerDown={(event) => {
                  if (apply(value.toSpliced(index + 1, 0, middle)).length === 0) grab(event, index + 1);
                }}
              />
            );
          })}
        {value.map((vertex, index) => {
          const { x, y } = place(vertex);
          return (
            <circle key={index} className="curve-key" cx={x} cy={y} r={5} onPointerDown={(event) => grab(event, index)} />
          );
        })}
      </svg>
      <p className="hint">{t.verticesHint}</p>
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      <details>
        <summary>
          {t.vertexList} <span className="muted">({t.vertexCount(value.length, max)})</span>
        </summary>
        <ul className="keys vertex-list">
          {value.map((vertex, index) => (
            <li key={`${value.length}-${index}`}>
              {(['x', 'y'] as const).map((axis) => (
                <NumberField
                  key={axis}
                  compact
                  text={{ label: axis === 'x' ? t.vertexX(index + 1) : t.vertexY(index + 1), unit: 'px' }}
                  value={vertex[axis]}
                  spec={{ kind: 'number', min: -limit, max: limit }}
                  gesture={gesture}
                  onApply={(next) => change(index, { [axis]: next })}
                />
              ))}
              <button
                type="button"
                className="icon"
                disabled={value.length <= min}
                aria-label={t.removeVertex(index + 1)}
                title={t.removeVertex(index + 1)}
                onClick={() => apply(value.toSpliced(index, 1))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </details>
    </fieldset>
  );
}
