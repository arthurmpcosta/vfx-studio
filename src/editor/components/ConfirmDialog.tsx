import { useEffect, useRef } from 'react';
import { t } from '../strings';

export function ConfirmDialog(props: { projectName: string; onConfirm: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        props.onCancel();
      }}
    >
      <h2 id="confirm-title">{t.discardTitle}</h2>
      <p>{t.discardBody(props.projectName)}</p>
      <div className="dialog-actions">
        <button type="button" autoFocus onClick={props.onCancel}>
          {t.discardCancel}
        </button>
        <button type="button" className="danger" onClick={props.onConfirm}>
          {t.discardConfirm}
        </button>
      </div>
    </dialog>
  );
}
