import { useRef, useState } from 'react';
import { createRamp } from '../../core/curves/curve';
import { CURVE_INTERPOLATIONS, CURVE_KEYS, type ColorKey, type ColorRamp, type HexColor } from '../../model/fields';
import { INTERPOLATION_LABELS, t, type FieldText } from '../strings';
import { keyRange, KeyPosition, RemoveKey, widestGap } from './CurveField';
import { applyPendingText, ColorField, SelectField, type Apply, type GestureHandlers } from './fields';

const SAMPLES = 32;

function hex(rgb: number): HexColor {
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

/** The colours the simulation itself computes, not the browser's own interpolation. */
function gradient(ramp: ColorRamp): string {
  const sample = createRamp(ramp);
  const stops = Array.from({ length: SAMPLES }, (_, i) => {
    const from = (i / SAMPLES) * 100;
    return `${hex(sample((i + 0.5) / SAMPLES))} ${from}% ${from + 100 / SAMPLES}%`;
  });
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

export function RampField(props: {
  text: FieldText;
  value: ColorRamp;
  gesture: GestureHandlers;
  onApply: Apply<ColorRamp>;
}) {
  const { text, value, gesture, onApply } = props;
  const { keys, interpolation } = value;
  const bar = useRef<HTMLDivElement>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const change = (index: number, patch: Partial<ColorKey>) =>
    onApply({ interpolation, keys: keys.map((key, i) => (i === index ? { ...key, ...patch } : key)) });
  const add = () => {
    const at = widestGap(keys);
    const key = { t: at, color: hex(createRamp(value)(at)) };
    return onApply({ interpolation, keys: [...keys, key].sort((a, b) => a.t - b.t) });
  };
  const finish = () => {
    setDragged(null);
    gesture.end();
  };

  return (
    <fieldset className="curve">
      <legend>{text.label}</legend>
      <div
        ref={bar}
        className="ramp"
        style={{ backgroundImage: gradient(value) }}
        role="img"
        aria-label={t.curveOf(text.label)}
        onPointerMove={(event) => {
          if (dragged === null) return;
          const box = bar.current!.getBoundingClientRect();
          const [low, high] = keyRange(keys, dragged);
          const at = Math.min(high, Math.max(low, (event.clientX - box.left) / box.width));
          change(dragged, { t: Number(at.toFixed(3)) });
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        {keys.map((key, index) => (
          <span
            key={index}
            className="ramp-key"
            style={{ left: `${key.t * 100}%`, background: key.color }}
            onPointerDown={(event) => {
              event.preventDefault();
              bar.current!.setPointerCapture(event.pointerId);
              applyPendingText();
              gesture.begin();
              setDragged(index);
            }}
          />
        ))}
      </div>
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
            <ColorField
              compact
              text={{ label: t.pointColor(index + 1) }}
              value={key.color}
              gesture={gesture}
              onApply={(color) => change(index, { color })}
            />
            <RemoveKey
              keys={keys}
              index={index}
              onRemove={() => onApply({ interpolation, keys: keys.toSpliced(index, 1) })}
            />
          </li>
        ))}
      </ul>
      <button type="button" disabled={keys.length >= CURVE_KEYS.max} onClick={add}>
        {t.addColor}
      </button>
    </fieldset>
  );
}
