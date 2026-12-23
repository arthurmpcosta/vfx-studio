import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { LIMITS, type Project } from '../model/project';
import { saveTextFile } from '../persistence/projectFiles';
import { parseProject, projectFileName, serializeProject } from '../persistence/projectJson';
import { PRESETS } from '../presets/presets';
import type { PreviewRenderer } from '../renderer/previewRenderer';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Inspector } from './components/Inspector';
import { PreviewPanel } from './components/PreviewPanel';
import { TransportBar } from './components/TransportBar';
import type { PlaybackController } from './playback';
import { shortcutFor } from './shortcuts';
import type { EditorStore } from './store';
import { t } from './strings';

const SHOWN_ISSUES = 5;

interface Notice {
  readonly tone: 'info' | 'error';
  readonly message: string;
  readonly details?: readonly string[];
}

export function App(props: {
  store: EditorStore;
  playback: PlaybackController;
  reducedMotion: boolean;
  onRenderer?: (renderer: PreviewRenderer | null) => void;
}) {
  const { store, playback, reducedMotion } = props;
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const fileInput = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<Notice | null>(
    reducedMotion ? { tone: 'info', message: t.reducedMotion } : null,
  );
  const [replacement, setReplacement] = useState<Project | null>(null);

  const load = (project: Project) => {
    setReplacement(null);
    setNotice(null);
    store.load(project);
  };

  /** Asks first when the current project has unsaved changes. */
  const requestLoad = (project: Project) => {
    if (store.getState().dirty) setReplacement(project);
    else load(project);
  };

  const openFile = async (file: File) => {
    let text: string;
    try {
      // UTF-8 never has fewer bytes than UTF-16 code units: skip reading hopeless files.
      text = file.size > LIMITS.documentLength * 3 ? ' '.repeat(LIMITS.documentLength + 1) : await file.text();
    } catch {
      setNotice({ tone: 'error', message: t.readFailed });
      return;
    }
    const result = parseProject(text);
    if (result.ok) {
      requestLoad(result.project);
      return;
    }
    const details = result.issues
      .slice(0, SHOWN_ISSUES)
      .map((issue) => (issue.path ? `${issue.path}: ${issue.message}` : issue.message));
    const hidden = result.issues.length - details.length;
    if (hidden > 0) details.push(t.moreIssues(hidden));
    setNotice({ tone: 'error', message: t.rejected(file.name), details });
  };

  const save = async () => {
    store.endGesture();
    const { project } = store.getState();
    const text = serializeProject(project);
    const name = projectFileName(project);
    try {
      const outcome = await saveTextFile(name, text);
      if (outcome === 'cancelled') return;
      store.markSaved(text);
      setNotice({ tone: 'info', message: outcome === 'written' ? t.saved(name) : t.downloaded(name) });
    } catch (error) {
      console.error('Falha ao salvar', error);
      setNotice({ tone: 'error', message: t.saveFailed });
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = replacement ? null : shortcutFor(event);
      if (!shortcut) return;
      event.preventDefault();
      switch (shortcut) {
        case 'undo':
          return store.undo();
        case 'redo':
          return store.redo();
        case 'toggle':
          return playback.toggle();
        case 'save':
          // Applies a value still being typed before saving.
          if (document.activeElement instanceof HTMLInputElement) {
            const focused = document.activeElement;
            focused.blur();
            focused.focus();
          }
          return void save();
        case 'open':
          return fileInput.current?.click();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (!state.dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [state.dirty]);

  const { project } = state;
  return (
    <div className="app">
      <header className="topbar">
        <h1>{t.appName}</h1>
        <div className="group">
          <button type="button" onClick={() => fileInput.current?.click()}>
            {t.open}
          </button>
          <button type="button" onClick={() => void save()}>
            {t.save}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            data-testid="file-input"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = ''; // allows choosing the same file again
              if (file) void openFile(file);
            }}
          />
        </div>
        <div className="group">
          <button type="button" disabled={!state.canUndo} onClick={() => store.undo()} title="Ctrl+Z">
            {t.undo}
          </button>
          <button type="button" disabled={!state.canRedo} onClick={() => store.redo()} title="Ctrl+Shift+Z">
            {t.redo}
          </button>
        </div>
        <p className="project-status">
          <strong data-testid="project-name">{project.metadata.name}</strong>
          <span className={state.dirty ? 'dirty' : 'muted'} data-testid="dirty">
            {state.dirty ? `● ${t.dirty}` : t.clean}
          </span>
        </p>
      </header>

      <aside className="panel sidebar">
        <details open>
          <summary>{t.presets}</summary>
          <ul className="presets">
            {PRESETS.map((preset) => (
              <li key={preset.id}>
                <button
                  type="button"
                  onClick={() => requestLoad({ ...preset.project, projectId: crypto.randomUUID() })}
                >
                  <strong>{preset.name}</strong>
                  <span>{preset.description}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
        <details open>
          <summary>{t.layers}</summary>
          <p className="hint">{t.layersHint}</p>
          <ul className="layers" aria-label={t.layers}>
            {project.layers.toReversed().map((layer) => (
              <li key={layer.id}>
                <button
                  type="button"
                  aria-pressed={layer.id === state.selectedLayerId}
                  onClick={() => store.selectLayer(layer.id)}
                >
                  <strong>{layer.name}</strong>
                  <span>{t.layerTypes[layer.type]}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      </aside>

      <PreviewPanel playback={playback} canvas={project.canvas} onRenderer={props.onRenderer} />
      <Inspector state={state} store={store} />
      <TransportBar playback={playback} />

      {notice && (
        <div className={`notice ${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          <div>
            <p>{notice.message}</p>
            {notice.details && (
              <ul>
                {notice.details.map((detail) => (
                  <li key={detail}>{detail}</li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" aria-label={t.dismiss} title={t.dismiss} onClick={() => setNotice(null)}>
            ×
          </button>
        </div>
      )}
      {replacement && (
        <ConfirmDialog
          projectName={replacement.metadata.name}
          onConfirm={() => load(replacement)}
          onCancel={() => setReplacement(null)}
        />
      )}
    </div>
  );
}
