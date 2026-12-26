import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createCurve, createRamp } from '../../core/curves/curve';
import { gradientPixels } from '../../core/geometry/gradient';
import { CURVE_INTERPOLATIONS, CURVE_KEYS, type ColorRamp, type CurveInterpolation, type Gradient, type HexColor } from '../../model/fields';
import { INTERPOLATION_LABELS, t, type FieldText } from '../strings';
import { keyRange, KeyPosition, RemoveKey, widestGap } from './CurveField';
import { applyPendingText, ColorField, NumberField, SelectField, type Apply, type GestureHandlers } from './fields';

const SAMPLES = 32;

function hex(rgb: number): HexColor {
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

/** Bands of plain colour, so that the browser does not interpolate on its own. */
function bands(colors: readonly string[]): string {
  const width = 100 / colors.length;
  return `linear-gradient(to right, ${colors.map((color, i) => `${color} ${i * width}% ${(i + 1) * width}%`).join(', ')})`;
}

/** The colours the simulation itself computes. */
function rampBackground(ramp: ColorRamp): string {
  const sample = createRamp(ramp);
  return bands(Array.from({ length: SAMPLES }, (_, i) => hex(sample((i + 0.5) / SAMPLES))));
}

/** The pixels shapes are painted with. */
function gradientBackground(gradient: Gradient): string {
  const pixels = gradientPixels(gradient, SAMPLES * 2);
  return bands(
    Array.from({ length: SAMPLES * 2 }, (_, i) => {
      const [r, g, b, a] = pixels.subarray(i * 4, i * 4 + 4) as unknown as [number, number, number, number];
      const straight = (channel: number) => (a === 0 ? 0 : Math.round((channel * 255) / a));
      return `rgb(${straight(r)} ${straight(g)} ${straight(b)} / ${(a / 255).toFixed(3)})`;
    }),
  );
}

export function RampField(props: {
  text: FieldText;
  value: ColorRamp;
  gesture: GestureHandlers;
  onApply: Apply<ColorRamp>;
}) {
  const { value } = props;
  return (
    <StopsField
      {...props}
      background={rampBackground(value)}
      between={(at) => ({ t: at, color: hex(createRamp(value)(at)) })}
    />
  );
}

/** A ramp whose colours also have an opacity. */
export function GradientField(props: {
  text: FieldText;
  value: Gradient;
  gesture: GestureHandlers;
  onApply: Apply<Gradient>;
}) {
  const { value, gesture } = props;
  const opacity = createCurve({ ...value, keys: value.keys.map((key) => ({ t: key.t, value: key.opacity })) });
  return (
    <StopsField
      {...props}
      background={gradientBackground(value)}
      between={(at) => ({ t: at, color: hex(createRamp(value)(at)), opacity: Number(opacity(at).toFixed(3)) })}
      extra={(key, index, apply) => (
        <NumberField
          compact
          text={{ label: t.pointOpacity(index + 1), unit: '0–1' }}
          value={key.opacity}
          spec={{ kind: 'number', min: 0, max: 1 }}
          gesture={gesture}
          onApply={(next) => apply({ ...key, opacity: next })}
        />
      )}
    />
  );
}

function StopsField<K extends { readonly t: number; readonly color: HexColor }>(props: {
  text: FieldText;
  value: { readonly interpolation: CurveInterpolation; readonly keys: readonly K[] };
  /** CSS image of the whole range. */
  background: string;
  /** A new key that changes nothing. */
  between: (at: number) => NoInfer<K>;
  extra?: (key: K, index: number, apply: Apply<K>) => ReactNode;
  gesture: GestureHandlers;
  onApply: Apply<{ readonly interpolation: CurveInterpolation; readonly keys: readonly K[] }>;
}) {
  const { text, value, background, between, extra, gesture, onApply } = props;
  const { keys, interpolation } = value;
  const bar = useRef<HTMLDivElement>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const replace = (index: number) => (key: K) =>
    onApply({ interpolation, keys: keys.map((item, i) => (i === index ? key : item)) });
  const change = (index: number, patch: { readonly t?: number; readonly color?: HexColor }) =>
    replace(index)({ ...keys[index]!, ...patch });
  const add = () => onApply({ interpolation, keys: [...keys, between(widestGap(keys))].sort((a, b) => a.t - b.t) });
  const finish = () => {
    setDragged(null);
    gesture.end();
  };

  return (
    <fieldset className="curve">
      <legend>{text.label}</legend>
      <div
        ref={bar}
        className={extra ? 'ramp transparent' : 'ramp'}
        style={{ '--ramp': background } as CSSProperties}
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
      <ul className={extra ? 'keys with-opacity' : 'keys'}>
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
            {extra?.(key, index, replace(index))}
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
