import { useRef, useState, type PointerEvent } from 'react';
import { createCurve } from '../../core/curves/curve';
import { CURVE_INTERPOLATIONS, CURVE_KEYS, type CurveKey, type ValueCurve } from '../../model/fields';
import { INTERPOLATION_LABELS, t, type FieldText } from '../strings';
import { applyPendingText, NumberField, SelectField, type Apply, type GestureHandlers } from './fields';

const WIDTH = 240;
const HEIGHT = 84;
const PAD = 8;
const SAMPLES = 48;

const round = (value: number, digits: number) => Number(value.toFixed(digits));

/** Middle of the widest gap between keys, where a new one is most useful. */
export function widestGap(keys: readonly { readonly t: number }[]): number {
  let best = 0;
  for (let i = 1; i < keys.length - 1; i++) {
    if (keys[i + 1]!.t - keys[i]!.t > keys[best + 1]!.t - keys[best]!.t) best = i;
  }
  return round((keys[best]!.t + keys[best + 1]!.t) / 2, 3);
}

/** Limits of a key's position: strictly between its neighbours; the ends do not move. */
export function keyRange(keys: readonly { readonly t: number }[], index: number): readonly [number, number] {
  if (index === 0) return [0, 0];
  if (index === keys.length - 1) return [1, 1];
  return [keys[index - 1]!.t + 0.005, keys[index + 1]!.t - 0.005];
}

export function CurveField(props: {
  text: FieldText;
  value: ValueCurve;
  min: number;
  max: number;
  gesture: GestureHandlers;
  onApply: Apply<ValueCurve>;
}) {
  const { text, value, min, max, gesture, onApply } = props;
  const { keys, interpolation } = value;
  const svg = useRef<SVGSVGElement>(null);
  /** Vertical range and dragged key; the range stays still during a drag. */
  const [drag, setDrag] = useState<{ index: number; top: number } | null>(null);

  const peak = Math.max(...keys.map((key) => key.value));
  const top = drag?.top ?? (max <= 1 ? max : Math.min(max, Math.max(1, peak * 1.25)));
  const toX = (at: number) => PAD + at * (WIDTH - 2 * PAD);
  const toY = (level: number) => HEIGHT - PAD - (level / top) * (HEIGHT - 2 * PAD);

  const sample = createCurve(value);
  const path = Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES)
    .concat(interpolation === 'hold' ? keys.flatMap((key) => [Math.max(0, key.t - 1e-6), key.t]) : [])
    .sort((a, b) => a - b)
    .map((at) => `${toX(at).toFixed(2)},${toY(sample(at)).toFixed(2)}`)
    .join(' ');

  const change = (index: number, patch: Partial<CurveKey>) =>
    onApply({ interpolation, keys: keys.map((key, i) => (i === index ? { ...key, ...patch } : key)) });
  const add = (at: number) =>
    onApply({
      interpolation,
      keys: [...keys, { t: at, value: round(sample(at), 3) }].sort((a, b) => a.t - b.t),
    });

  const move = (event: PointerEvent) => {
    if (!drag) return;
    const box = svg.current!.getBoundingClientRect();
    const x = (((event.clientX - box.left) / box.width) * WIDTH - PAD) / (WIDTH - 2 * PAD);
    const y = (HEIGHT - PAD - ((event.clientY - box.top) / box.height) * HEIGHT) / (HEIGHT - 2 * PAD);
    const [low, high] = keyRange(keys, drag.index);
    change(drag.index, {
      t: round(Math.min(high, Math.max(low, x)), 3),
      value: round(Math.min(Math.max(min, y * top), top), max <= 1 ? 2 : 1),
    });
  };

  return (
    <fieldset className="curve">
      <legend>
        {text.label}
        {text.unit && <span className="unit"> {text.unit}</span>}
      </legend>
      <svg
        ref={svg}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={t.curveOf(text.label)}
        onPointerMove={move}
        onPointerUp={() => {
          setDrag(null);
          gesture.end();
        }}
        onPointerCancel={() => {
          setDrag(null);
          gesture.end();
        }}
      >
        <line className="curve-axis" x1={PAD} x2={WIDTH - PAD} y1={toY(0)} y2={toY(0)} />
        <polyline className="curve-line" points={path} />
        {keys.map((key, index) => (
          <circle
            key={index}
            className="curve-key"
            cx={toX(key.t)}
            cy={toY(Math.min(top, key.value))}
            r={5}
            onPointerDown={(event) => {
              event.preventDefault();
              svg.current!.setPointerCapture(event.pointerId);
              applyPendingText();
              gesture.begin();
              setDrag({ index, top });
            }}
          />
        ))}
      </svg>
      <SelectField
        text={{ label: t.interpolation }}
        value={interpolation}
        options={CURVE_INTERPOLATIONS}
        labels={INTERPOLATION_LABELS}
        onApply={(next) => onApply({ interpolation: next, keys })}
      />
      <ul className="keys">
        {keys.map((key, index) => (
          <li key={`${keys.length}-${index}`}>
            <KeyPosition keys={keys} index={index} gesture={gesture} onApply={(at) => change(index, { t: at })} />
            <NumberField
              compact
              text={{ label: t.pointValue(index + 1) }}
              value={key.value}
              spec={{ kind: 'number', min, max }}
              gesture={gesture}
              onApply={(level) => change(index, { value: level })}
            />
            <RemoveKey
              keys={keys}
              index={index}
              onRemove={() => onApply({ interpolation, keys: keys.toSpliced(index, 1) })}
            />
          </li>
        ))}
      </ul>
      <button type="button" disabled={keys.length >= CURVE_KEYS.max} onClick={() => add(widestGap(keys))}>
        {t.addPoint}
      </button>
    </fieldset>
  );
}

/** Position of a key in percent of life; fixed for the first and the last. */
export function KeyPosition(props: {
  keys: readonly { readonly t: number }[];
  index: number;
  gesture: GestureHandlers;
  onApply: Apply<number>;
}) {
  const { keys, index } = props;
  const [low, high] = keyRange(keys, index);
  if (low === high) return <span className="key-end">{low * 100}%</span>;
  return (
    <NumberField
      compact
      text={{ label: t.pointPosition(index + 1), unit: '%' }}
      value={keys[index]!.t * 100}
      spec={{ kind: 'number', min: round(low * 100, 1), max: round(high * 100, 1) }}
      gesture={props.gesture}
      onApply={(percent) => props.onApply(percent / 100)}
    />
  );
}

export function RemoveKey(props: { keys: readonly unknown[]; index: number; onRemove: () => void }) {
  const { keys, index } = props;
  const removable = index > 0 && index < keys.length - 1;
  return (
    <button
      type="button"
      className="icon"
      disabled={!removable}
      aria-label={t.removePoint(index + 1)}
      title={t.removePoint(index + 1)}
      onClick={props.onRemove}
    >
      ×
    </button>
  );
}
