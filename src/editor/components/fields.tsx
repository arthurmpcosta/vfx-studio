import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { checkField, type FieldSpec, type HexColor, type ValidationIssue } from '../../model/fields';
import { OPTION_LABELS, t, type FieldText } from '../strings';

export type NumberSpec = Extract<FieldSpec, { kind: 'number' }>;

/** Comfortable slider range; the number box still accepts the full valid range. */
export interface SliderRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

export interface GestureHandlers {
  begin(): void;
  end(): void;
}

export type Apply<T> = (value: T) => readonly ValidationIssue[];

function formatNumber(value: number): string {
  return String(Number(value.toFixed(3))).replace('.', ',');
}

function parseNumber(text: string): number {
  const normalized = text.trim().replace(',', '.');
  return normalized === '' ? Number.NaN : Number(normalized);
}

/**
 * React's `onChange` follows the native `input` event, fired throughout a drag.
 * The native `change` event marks its end (release, picker closed, key press).
 * A field only ends the gesture it began: another control may have started its own.
 */
function useInputGesture(gesture: GestureHandlers) {
  const ref = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const end = useRef(gesture.end);
  useEffect(() => {
    end.current = gesture.end;
  });
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const finish = () => {
      if (active.current) end.current();
      active.current = false;
    };
    input.addEventListener('change', finish);
    input.addEventListener('blur', finish);
    return () => {
      input.removeEventListener('change', finish);
      input.removeEventListener('blur', finish);
      finish();
    };
  }, []);
  const begin = () => {
    active.current = true;
    gesture.begin();
  };
  return { ref, begin };
}

/** Applies text still being typed elsewhere, so that a drag does not swallow it. */
export function applyPendingText(): void {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
}

interface DraftOptions {
  readonly shown: string;
  /** Returns a problem to display, or null once applied. */
  readonly commit: (draft: string) => string | null;
}

/** Text being typed stays local and is applied on Enter or blur; Escape reverts it. */
function useDraft({ shown, commit }: DraftOptions) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = () => {
    if (draft === null) return;
    const problem = commit(draft);
    setError(problem);
    if (!problem) setDraft(null);
  };
  return {
    error,
    clear: () => {
      setDraft(null);
      setError(null);
    },
    inputProps: {
      value: draft ?? shown,
      // Read by the global shortcuts: while true, Ctrl+Z belongs to the text box.
      'data-draft': draft !== null,
      onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
      onBlur: apply,
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') apply();
        if (event.key === 'Escape') {
          setDraft(null);
          setError(null);
        }
      },
    },
  };
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  return message ? (
    <p className="field-error" id={id} role="alert">
      {message}
    </p>
  ) : null;
}

export function NumberField(props: {
  text: FieldText;
  value: number;
  spec: NumberSpec;
  slider?: SliderRange;
  gesture: GestureHandlers;
  onApply: Apply<number>;
  /** Only the box, for lists; the label stays available to assistive technology. */
  compact?: boolean;
}) {
  const { text, value, spec, slider, gesture, onApply, compact } = props;
  const id = useId();
  const sliding = useInputGesture(gesture);
  const draft = useDraft({
    shown: formatNumber(value),
    commit: (typed) => {
      const parsed = parseNumber(typed);
      if (checkField(parsed, spec)) {
        return spec.integer ? t.integerRange(spec.min, spec.max) : t.range(spec.min, spec.max);
      }
      return onApply(parsed)[0]?.message ?? null;
    },
  });

  return (
    <div className="field">
      <label htmlFor={id} className={compact ? 'visually-hidden' : undefined}>
        {text.label}
        {text.unit && <span className="unit"> {text.unit}</span>}
      </label>
      <div className="field-row">
        {slider && (
          <input
            ref={sliding.ref}
            type="range"
            aria-label={`${text.label} (controle deslizante)`}
            min={slider.min}
            max={slider.max}
            step={slider.step}
            value={value}
            onChange={(event) => {
              draft.clear();
              sliding.begin();
              onApply(Number(event.target.value));
            }}
          />
        )}
        <input
          id={id}
          type="text"
          inputMode="decimal"
          className="number"
          autoComplete="off"
          aria-invalid={draft.error !== null}
          aria-describedby={draft.error ? `${id}-error` : undefined}
          {...draft.inputProps}
        />
      </div>
      <FieldError id={`${id}-error`} message={draft.error} />
    </div>
  );
}

export function TextField(props: { label: string; value: string; onApply: Apply<string> }) {
  const id = useId();
  const draft = useDraft({
    shown: props.value,
    commit: (typed) => {
      const problem = props.onApply(typed.trim())[0]?.message;
      return problem ? `O texto ${problem}.` : null;
    },
  });
  return (
    <div className="field">
      <label htmlFor={id}>{props.label}</label>
      <input
        id={id}
        type="text"
        autoComplete="off"
        aria-invalid={draft.error !== null}
        aria-describedby={draft.error ? `${id}-error` : undefined}
        {...draft.inputProps}
      />
      <FieldError id={`${id}-error`} message={draft.error} />
    </div>
  );
}

export function ColorField(props: {
  text: FieldText;
  value: HexColor;
  gesture: GestureHandlers;
  onApply: Apply<HexColor>;
  compact?: boolean;
}) {
  const id = useId();
  const picking = useInputGesture(props.gesture);
  return (
    <div className="field field-inline">
      <label htmlFor={id} className={props.compact ? 'visually-hidden' : undefined}>{props.text.label}</label>
      <span className="color">
        <code>{props.value}</code>
        <input
          ref={picking.ref}
          id={id}
          type="color"
          value={props.value}
          onChange={(event) => {
            picking.begin();
            props.onApply(event.target.value.toLowerCase() as HexColor);
          }}
        />
      </span>
    </div>
  );
}

export function SelectField<T extends string>(props: {
  text: FieldText;
  value: T;
  options: readonly T[];
  labels?: Readonly<Record<string, string>>;
  /** Shown, but not selectable yet. */
  unavailable?: readonly T[];
  onApply: Apply<T>;
  /** The label stays available to assistive technology. */
  compact?: boolean;
}) {
  const id = useId();
  return (
    <div className="field field-inline">
      <label htmlFor={id} className={props.compact ? 'visually-hidden' : undefined}>
        {props.text.label}
      </label>
      <select id={id} value={props.value} onChange={(event) => props.onApply(event.target.value as T)}>
        {props.options.map((option) => (
          <option key={option} value={option} disabled={props.unavailable?.includes(option)}>
            {props.labels?.[option] ?? OPTION_LABELS[option] ?? option}
          </option>
        ))}
      </select>
    </div>
  );
}

export function CheckField(props: { label: string; checked: boolean; onApply: (checked: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={props.checked} onChange={(event) => props.onApply(event.target.checked)} />
      {props.label}
    </label>
  );
}
