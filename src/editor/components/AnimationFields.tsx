import { useRef, useState, type PointerEvent } from 'react';
import { bezierEase } from '../../core/animation/easing';
import {
  animatedSpec,
  EASING_CURVE,
  KEYFRAME_FIELDS,
  LIMITS,
  type AnimatedField,
  type EasingCurve,
  type Keyframe,
  type Layer,
  type Track,
} from '../../model/project';
import {
  animatedFields,
  easingChoice,
  EASING_PRESETS,
  keyTimeAt,
  stepOfKey,
  withEasing,
  withKeyAt,
  type EasingChoice,
} from '../keyframes';
import type { PlaybackController } from '../playback';
import type { EditorStore } from '../store';
import { ANIMATED_TEXT, EASING_LABELS, t } from '../strings';
import { applyPendingText, NumberField, SelectField, type Apply, type GestureHandlers } from './fields';

const CHOICES: readonly EasingChoice[] = ['linear', 'hold', ...(Object.keys(EASING_PRESETS) as EasingChoice[]), 'custom'];
const CHOICE_LABELS: Readonly<Record<string, string>> = {
  linear: EASING_LABELS.linear,
  hold: EASING_LABELS.hold,
  ...Object.fromEntries(Object.entries(EASING_PRESETS).map(([name, { label }]) => [name, label])),
  custom: 'Personalizada',
};

/** Keyframes of the selected layer, property by property. */
export function AnimationFields(props: {
  layer: Layer;
  store: EditorStore;
  playback: PlaybackController;
  gesture: GestureHandlers;
}) {
  const { layer, store, playback, gesture } = props;
  const free = animatedFields(layer).filter((field) => !layer.animation.some((track) => track.property === field));
  const [chosen, setChosen] = useState<AnimatedField>('opacity');
  const field = free.includes(chosen) ? chosen : free[0];
  const apply = (property: AnimatedField, keys: readonly Keyframe[]) =>
    store.dispatch({ type: 'track', layerId: layer.id, property, keys });
  const addKey = (property: AnimatedField) =>
    apply(property, withKeyAt(layer, property, keyTimeAt(layer, playback.getState().step)));

  return (
    <div className="fields">
      <p className="hint">{t.animateHint}</p>
      {field && (
        <div className="field-inline field">
          <SelectField
            text={{ label: t.animate }}
            value={field}
            options={free}
            labels={Object.fromEntries(free.map((item) => [item, ANIMATED_TEXT[item].label]))}
            onApply={(value) => {
              setChosen(value);
              return [];
            }}
          />
          <button type="button" onClick={() => addKey(field)}>
            {t.animateAdd}
          </button>
        </div>
      )}
      {layer.animation.length === 0 && <p className="muted">{t.nothingAnimated}</p>}
      {layer.animation.map((track) => (
        <TrackFields
          key={track.property}
          layer={layer}
          track={track}
          gesture={gesture}
          onApply={(keys) => apply(track.property, keys)}
          onAdd={() => addKey(track.property)}
          onGo={(key) => {
            playback.pause();
            playback.seekTo(stepOfKey(layer, key));
          }}
        />
      ))}
    </div>
  );
}

function TrackFields(props: {
  layer: Layer;
  track: Track;
  gesture: GestureHandlers;
  onApply: Apply<readonly Keyframe[]>;
  onAdd: () => void;
  onGo: (key: Keyframe) => void;
}) {
  const { layer, track, gesture, onApply, onAdd, onGo } = props;
  const { keys } = track;
  const text = ANIMATED_TEXT[track.property];
  const spec = { kind: 'number', ...animatedSpec(layer.type, track.property)! } as const;
  const change = (index: number, key: Keyframe) =>
    onApply(keys.map((item, i) => (i === index ? key : item)).sort((a, b) => a.timeMs - b.timeMs));
  return (
    <fieldset className="curve keyframes">
      <legend>
        {text.label}
        {text.unit && <span className="unit"> {text.unit}</span>}
      </legend>
      <ol>
        {keys.map((key, index) => {
          const choice = easingChoice(key);
          return (
            <li key={`${keys.length}-${index}`}>
              <div className="keyframe">
                <button
                  type="button"
                  className="icon"
                  aria-label={t.goToKey(index + 1)}
                  title={t.goToKey(index + 1)}
                  onClick={() => onGo(key)}
                >
                  ◆
                </button>
                <NumberField
                  compact
                  text={{ label: t.keyTime(index + 1), unit: 'ms' }}
                  value={key.timeMs}
                  spec={KEYFRAME_FIELDS.timeMs}
                  gesture={gesture}
                  onApply={(timeMs) => change(index, { ...key, timeMs })}
                />
                <NumberField
                  compact
                  text={{ label: t.keyValue(index + 1), unit: text.unit }}
                  value={key.value}
                  spec={spec}
                  gesture={gesture}
                  onApply={(value) => change(index, { ...key, value })}
                />
                <button
                  type="button"
                  className="icon"
                  aria-label={t.removeKey(index + 1)}
                  title={t.removeKey(index + 1)}
                  onClick={() => onApply(keys.toSpliced(index, 1))}
                >
                  ×
                </button>
              </div>
              {index < keys.length - 1 && (
                <>
                  <SelectField
                    text={{ label: t.keyEasing(index + 1) }}
                    compact
                    value={choice}
                    options={CHOICES}
                    labels={CHOICE_LABELS}
                    onApply={(next) => change(index, withEasing(key, next))}
                  />
                  {choice === 'custom' && (
                    <EasingField
                      label={text.label}
                      value={key.curve!}
                      gesture={gesture}
                      onApply={(curve) => change(index, { ...key, curve })}
                    />
                  )}
                </>
              )}
            </li>
          );
        })}
      </ol>
      <div className="group wrap">
        <button
          type="button"
          disabled={keys.length >= LIMITS.keysPerTrack}
          title={keys.length >= LIMITS.keysPerTrack ? t.tooManyKeys(LIMITS.keysPerTrack) : undefined}
          onClick={onAdd}
        >
          {t.keyAtCursor}
        </button>
        <button type="button" onClick={() => onApply([])}>
          {t.removeTrack}
        </button>
      </div>
    </fieldset>
  );
}

const SIZE = 120;
const MARGIN = 34;
const toX = (x: number) => MARGIN + x * SIZE;
const toY = (y: number) => MARGIN + (1 - y) * SIZE;
const round = (value: number) => Number(value.toFixed(3));

/** The two handles of a Bézier, dragged or typed. */
function EasingField(props: { label: string; value: EasingCurve; gesture: GestureHandlers; onApply: Apply<EasingCurve> }) {
  const { label, value, gesture, onApply } = props;
  const svg = useRef<SVGSVGElement>(null);
  const [dragged, setDragged] = useState<0 | 2 | null>(null);
  const change = (index: number, next: number) =>
    onApply(value.map((old, i) => (i === index ? next : old)) as unknown as EasingCurve);
  const move = (event: PointerEvent) => {
    if (dragged === null) return;
    const box = svg.current!.getBoundingClientRect();
    const scale = (SIZE + 2 * MARGIN) / box.width;
    const x = ((event.clientX - box.left) * scale - MARGIN) / SIZE;
    const y = 1 - ((event.clientY - box.top) * scale - MARGIN) / SIZE;
    const next = [...value];
    next[dragged] = round(Math.min(1, Math.max(0, x)));
    next[dragged + 1] = round(Math.min(1.28, Math.max(-0.28, y)));
    onApply(next as unknown as EasingCurve);
  };
  const finish = () => {
    if (dragged === null) return;
    setDragged(null);
    gesture.end();
  };
  const path = Array.from({ length: 41 }, (_, i) => i / 40)
    .map((x) => `${toX(x).toFixed(1)},${toY(bezierEase(value, x)).toFixed(1)}`)
    .join(' ');
  const side = SIZE + 2 * MARGIN;
  return (
    <div className="easing">
      <svg
        ref={svg}
        viewBox={`0 0 ${side} ${side}`}
        role="img"
        aria-label={t.easingShape(label)}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        <rect className="curve-axis" x={MARGIN} y={MARGIN} width={SIZE} height={SIZE} fill="none" />
        <polyline className="curve-line" points={path} />
        {([0, 2] as const).map((index) => (
          <g key={index}>
            <line
              className="easing-arm"
              x1={toX(index === 0 ? 0 : 1)}
              y1={toY(index === 0 ? 0 : 1)}
              x2={toX(value[index])}
              y2={toY(value[index === 0 ? 1 : 3])}
            />
            <circle
              className="curve-key"
              cx={toX(value[index])}
              cy={toY(value[index === 0 ? 1 : 3])}
              r={6}
              onPointerDown={(event) => {
                event.preventDefault();
                svg.current!.setPointerCapture(event.pointerId);
                applyPendingText();
                gesture.begin();
                setDragged(index);
              }}
            />
          </g>
        ))}
      </svg>
      <div className="pair">
        {value.map((shown, index) => (
          <NumberField
            key={index}
            text={{ label: t.easingPoint[index]! }}
            value={shown}
            spec={index % 2 === 0 ? EASING_CURVE.x : EASING_CURVE.y}
            gesture={gesture}
            onApply={(next) => change(index, next)}
          />
        ))}
      </div>
    </div>
  );
}
