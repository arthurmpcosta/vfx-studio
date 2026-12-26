import { STRAND_PROFILES, type TrailStrand } from '../../model/fields';
import { FIELD_OPTIONS, t, type FieldText } from '../strings';
import { ColorField, NumberField, SelectField, type Apply, type GestureHandlers } from './fields';

/** Bands of a trail, from back to front. */
export function StrandsField(props: {
  text: FieldText;
  value: readonly TrailStrand[];
  max: number;
  gesture: GestureHandlers;
  onApply: Apply<readonly TrailStrand[]>;
}) {
  const { text, value, max, gesture, onApply } = props;
  const labels = t.strandFields;
  return (
    <fieldset className="curve">
      <legend>{text.label}</legend>
      <p className="hint">{t.strandsHint}</p>
      {value.map((strand, index) => {
        const change = (patch: Partial<TrailStrand>) =>
          onApply(value.map((item, i) => (i === index ? { ...item, ...patch } : item)));
        return (
          <fieldset key={`${value.length}-${index}`} className="strand">
            <legend>{t.strand(index + 1)}</legend>
            <NumberField
              text={labels.width}
              value={strand.width}
              spec={{ kind: 'number', min: 0, max: 8 }}
              slider={{ min: 0, max: 4, step: 0.05 }}
              gesture={gesture}
              onApply={(width) => change({ width })}
            />
            <NumberField
              text={labels.opacity}
              value={strand.opacity}
              spec={{ kind: 'number', min: 0, max: 1 }}
              slider={{ min: 0, max: 1, step: 0.01 }}
              gesture={gesture}
              onApply={(opacity) => change({ opacity })}
            />
            <ColorField text={labels.color} value={strand.color} gesture={gesture} onApply={(color) => change({ color })} />
            <SelectField
              text={labels.profile}
              value={strand.profile}
              options={STRAND_PROFILES}
              labels={FIELD_OPTIONS.profile}
              onApply={(profile) => change({ profile })}
            />
            <div className="group">
              <button
                type="button"
                disabled={index === value.length - 1}
                aria-label={t.strandForward(index + 1)}
                title={t.strandForward(index + 1)}
                onClick={() => onApply(value.toSpliced(index, 2, value[index + 1]!, strand))}
              >
                ↓
              </button>
              <button
                type="button"
                disabled={value.length === 1}
                aria-label={t.removeStrand(index + 1)}
                onClick={() => onApply(value.toSpliced(index, 1))}
              >
                {t.removeLayer}
              </button>
            </div>
          </fieldset>
        );
      })}
      <button
        type="button"
        disabled={value.length >= max}
        onClick={() => {
          // A narrower and brighter core, the usual reason to want one more.
          const last = value.at(-1)!;
          return onApply([...value, { ...last, width: Number((last.width / 2).toFixed(3)), color: '#ffffff' }]);
        }}
      >
        {t.addStrand}
      </button>
    </fieldset>
  );
}
