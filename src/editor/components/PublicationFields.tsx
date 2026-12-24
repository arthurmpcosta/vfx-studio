import { useId } from 'react';
import { readIdentity, type PublicationDraft } from '../../export/plan';
import { t } from '../strings';

const text = t.export.publication;

/**
 * Applies every keystroke, unlike the other fields: what is on screen is always what gets
 * published, and an invalid value blocks the export instead of leaving the previous one.
 */
export function PublicationFields(props: { value: PublicationDraft; onChange: (value: PublicationDraft) => void }) {
  const { value, onChange } = props;
  const id = useId();
  const invalid = new Set(readIdentity(value).issues.map(({ path }) => path));

  const change = (field: keyof PublicationDraft, typed: string) => {
    const next = { ...value, [field]: typed };
    if (field === 'baseRevision' && /^\d+$/.test(typed)) {
      const suggested = String(Number(value.baseRevision) + 1);
      // Follows the base until someone types another number, which is then only raised.
      if (value.revision === suggested || !(Number(value.revision) > Number(typed))) next.revision = String(Number(typed) + 1);
    }
    onChange(next);
  };

  const field = (name: keyof PublicationDraft) => {
    const problem = value[name] !== '' && invalid.has(name);
    return (
      <div className="field">
        <label htmlFor={`${id}-${name}`}>{text.fields[name]}</label>
        <input
          id={`${id}-${name}`}
          type="text"
          inputMode={name === 'revision' || name === 'baseRevision' ? 'numeric' : undefined}
          autoComplete="off"
          spellCheck={false}
          value={value[name]}
          aria-invalid={problem}
          aria-describedby={problem ? `${id}-${name}-error` : undefined}
          onChange={(event) => change(name, event.target.value.trim())}
        />
        {problem && (
          <p className="field-error" id={`${id}-${name}-error`} role="alert">
            {text.problems[name]}
          </p>
        )}
      </div>
    );
  };

  return (
    <>
      {field('effectId')}
      <p className="hint">{text.effectIdHint}</p>
      {field('consumer')}
      <div className="pair">
        {field('baseRevision')}
        {field('revision')}
      </div>
      <p className="hint">{text.revisionHint}</p>
      <p className="hint">{text.playbackHint}</p>
    </>
  );
}
