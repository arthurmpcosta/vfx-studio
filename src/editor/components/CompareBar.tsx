import type { EditorState, EditorStore } from '../store';
import { t } from '../strings';
import { CheckField } from './fields';

/** Alternates the preview between the project (A) and a fixed reference (B). */
export function CompareBar(props: {
  state: EditorState;
  store: EditorStore;
  onPin: () => void;
  onOpenReference: () => void;
}) {
  const { state, store } = props;
  const { reference, comparing, sideBySide } = state;
  return (
    <div className="group compare" role="group" aria-label={t.compare}>
      {!reference && (
        <>
          <button type="button" onClick={props.onPin}>
            {t.pinReference}
          </button>
          <button type="button" onClick={props.onOpenReference}>
            {t.openReference}
          </button>
        </>
      )}
      {reference && (
        <>
          <button type="button" aria-pressed={!comparing && !sideBySide} onClick={() => store.compare(false)}>
            {t.showCurrent}
          </button>
          <button
            type="button"
            aria-pressed={comparing}
            title={reference.project.metadata.name}
            onClick={() => store.compare(true)}
          >
            {t.showReference}
          </button>
          <button type="button" aria-pressed={sideBySide} onClick={() => store.compareSideBySide()}>
            {t.sideBySide}
          </button>
          <CheckField
            label={t.matchSeed}
            checked={reference.matchSeed}
            onApply={(matchSeed) => store.setMatchSeed(matchSeed)}
          />
          <button
            type="button"
            className="icon"
            aria-label={t.clearReference}
            title={t.clearReference}
            onClick={() => store.setReference(null)}
          >
            ×
          </button>
        </>
      )}
    </div>
  );
}
