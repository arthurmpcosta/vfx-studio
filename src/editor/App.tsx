import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { LIMITS, type Project } from '../model/project';
import { saveFile } from '../persistence/projectFiles';
import { parseProject, projectFileName, serializeProject } from '../persistence/projectJson';
import { packProject, PACKAGE_FILE_BYTES, unpackProject } from '../persistence/projectPackage';
import { looksLikeZip } from '../persistence/zip';
import type { ValidationIssue } from '../model/fields';
import type { OpenResult } from '../model/migrate';
import type { AssetImages } from '../persistence/assetImages';
import type { Preset } from '../presets/catalog';
import { BLANK } from '../presets/first';
import type { ExportSettings } from '../export/plan';
import type { PreviewRenderer } from '../renderer/previewRenderer';
import { AssetsPanel } from './components/AssetsPanel';
import { CompareBar } from './components/CompareBar';
import { ConfirmDialog } from './components/ConfirmDialog';
import { defaultSettings, ExportDialog } from './components/ExportDialog';
import { applyPendingText } from './components/fields';
import { FramesDialog } from './components/FramesDialog';
import { Inspector } from './components/Inspector';
import { LayersPanel } from './components/LayersPanel';
import type { LibraryDialog } from './components/LibraryDialog';
import { PreviewPanel } from './components/PreviewPanel';
import { Timeline } from './components/Timeline';
import { TransportBar } from './components/TransportBar';
import { addEffectCommand, createLayer } from './composition';
import { importImage } from './importImage';
import type { PlaybackController } from './playback';
import { nextDraft, recall } from './publicationMemory';
import { shortcutFor } from './shortcuts';
import { referenceView, type EditorStore } from './store';
import { t } from './strings';

const SHOWN_ISSUES = 5;

interface Notice {
  readonly tone: 'info' | 'error';
  readonly message: string;
  readonly details?: readonly string[];
}

/** An open export dialog, about the project and instant it was opened with. */
interface Exporting {
  readonly project: Project;
  readonly step: number;
  readonly resume: boolean;
  readonly settings: ExportSettings;
}

/** The open library. Its code comes with the images of the presets, so it loads on demand. */
interface Browsing {
  readonly Dialog: typeof LibraryDialog;
  readonly resume: boolean;
}

/** A project ready to be shown, with an optional remark for the user. */
interface Opened {
  readonly project: Project;
  readonly note?: string;
}

type ProjectFormat = 'vfxproj' | 'vfx.json';

const PROJECT_TYPES = '.vfxproj,.json,application/json';

/** Tells packages from JSON by their content: the extension may be wrong. */
async function parseFile(file: File): Promise<OpenResult> {
  if (looksLikeZip(new Uint8Array(await file.slice(0, 2).arrayBuffer()))) {
    if (file.size > PACKAGE_FILE_BYTES) return { ok: false, issues: [{ path: '', message: t.packageTooLarge }] };
    return unpackProject(new Uint8Array(await file.arrayBuffer()));
  }
  // UTF-8 never has fewer bytes than UTF-16 code units: skip reading hopeless files.
  const hopeless = file.size > LIMITS.documentLength * 3;
  return parseProject(hopeless ? ' '.repeat(LIMITS.documentLength + 1) : await file.text());
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function FilePicker(props: {
  inputRef: RefObject<HTMLInputElement | null>;
  accept: string;
  testId: string;
  onFile: (file: File) => Promise<void>;
}) {
  return (
    <input
      ref={props.inputRef}
      type="file"
      accept={props.accept}
      hidden
      data-testid={props.testId}
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = ''; // allows choosing the same file again
        if (file) void props.onFile(file);
      }}
    />
  );
}

export function App(props: {
  store: EditorStore;
  playback: PlaybackController;
  images: AssetImages;
  reducedMotion: boolean;
  onRenderer?: (renderer: PreviewRenderer | null) => void;
}) {
  const { store, playback, images, reducedMotion } = props;
  const state = useSyncExternalStore(store.subscribe, store.getState);
  const fileInput = useRef<HTMLInputElement>(null);
  const referenceInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  /** Whether the next imported image also becomes a layer. */
  const imageAsLayer = useRef(false);
  const [notice, setNotice] = useState<Notice | null>(
    reducedMotion ? { tone: 'info', message: t.reducedMotion } : null,
  );
  const [replacement, setReplacement] = useState<Opened | null>(null);
  const [exporting, setExporting] = useState<Exporting | null>(null);
  const [browsing, setBrowsing] = useState<Browsing | null>(null);
  const [showingFrames, setShowingFrames] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  /** Settings of the last export, offered again for the same project. */
  const lastExport = useRef<Exporting | null>(null);

  const load = ({ project, note }: Opened) => {
    setReplacement(null);
    setBrowsing(null);
    setNotice(note ? { tone: 'info', message: note } : null);
    store.load(project);
    images.keepOnly([...project.assets, ...(store.getState().reference?.project.assets ?? [])]);
  };

  /** Asks first when the current project has unsaved changes. */
  const requestLoad = (opened: Opened) => {
    if (store.getState().dirty) setReplacement(opened);
    else load(opened);
  };

  const openPreset = async (preset: Project) => {
    await images.load(preset.assets);
    requestLoad({ project: { ...preset, projectId: crypto.randomUUID() } });
  };

  const openLibrary = async () => {
    applyPendingText();
    try {
      const { LibraryDialog: Dialog } = await import('./components/LibraryDialog');
      const resume = playback.getState().playing;
      playback.pause();
      setBrowsing({ Dialog, resume });
    } catch (error) {
      console.error('Falha ao carregar a biblioteca', error);
      setNotice({ tone: 'error', message: t.libraryFailed });
    }
  };

  const closeLibrary = () => {
    if (browsing?.resume) playback.play();
    setBrowsing(null);
  };

  /** Adds a preset to the open project as a single edit, or tells why it does not fit. */
  const addPreset = async ({ name, project: preset }: Preset): Promise<string | null> => {
    await images.load(preset.assets);
    const before = store.getState().project;
    const issues = store.dispatch(addEffectCommand(before, preset));
    if (issues.length > 0) return issues.map((issue) => issue.message).join('; ');
    const { canvas, durationMs } = store.getState().project;
    const details: string[] = [];
    if (durationMs > before.durationMs) details.push(t.library.extended(String(durationMs / 1000).replace('.', ',')));
    if (preset.canvas.width > canvas.width || preset.canvas.height > canvas.height) {
      details.push(t.library.cropped(preset.canvas.width, preset.canvas.height));
    }
    setNotice({ tone: 'info', message: t.library.added(name, preset.layers.length), details });
    closeLibrary();
    return null;
  };

  const reject = (name: string, issues: readonly ValidationIssue[]) => {
    const details = issues
      .slice(0, SHOWN_ISSUES)
      .map((issue) => (issue.path ? `${issue.path}: ${issue.message}` : issue.message));
    const hidden = issues.length - details.length;
    if (hidden > 0) details.push(t.moreIssues(hidden));
    setNotice({ tone: 'error', message: t.rejected(name), details });
  };

  /** All or nothing: the project only leaves here valid and with every image decoded. */
  const readProject = async (file: File): Promise<Opened | null> => {
    let result: OpenResult;
    try {
      result = await parseFile(file);
    } catch {
      setNotice({ tone: 'error', message: t.readFailed });
      return null;
    }
    if (!result.ok) {
      reject(file.name, result.issues);
      return null;
    }
    try {
      await images.load(result.project.assets);
    } catch (error) {
      reject(file.name, [{ path: '', message: messageOf(error) }]);
      return null;
    }
    return { project: result.project, note: result.migratedFrom ? t.migrated(file.name, result.migratedFrom) : undefined };
  };

  const openFile = async (file: File) => {
    const opened = await readProject(file);
    if (opened) requestLoad(opened);
  };

  const openReference = async (file: File) => {
    const opened = await readProject(file);
    if (!opened) return;
    store.setReference(opened.project);
    store.compare(true);
    setNotice(null);
  };

  const importFile = async (file: File) => {
    const asLayer = imageAsLayer.current;
    try {
      const asset = await importImage(file, store.getState().project.assets, images);
      // One history entry for the image and the layer that shows it.
      store.beginGesture();
      const issues = [...run({ type: 'addAsset', asset })];
      if (asLayer && issues.length === 0) {
        const { project, selectedLayerId } = store.getState();
        const layer = createLayer(project, { type: 'sprite', asset });
        issues.push(...run({ type: 'addLayer', layer, aboveId: selectedLayerId }));
      }
      store.endGesture();
      if (issues.length === 0) setNotice(null);
    } catch (error) {
      setNotice({ tone: 'error', message: t.importFailed(file.name), details: [messageOf(error)] });
    }
  };

  const chooseImage = (asLayer: boolean) => {
    imageAsLayer.current = asLayer;
    imageInput.current?.click();
  };

  /** For actions without a field of their own to show the problem. */
  const run: EditorStore['dispatch'] = (command) => {
    const issues = store.dispatch(command);
    if (issues.length > 0) {
      setNotice({ tone: 'error', message: t.refused, details: issues.map((issue) => issue.message) });
    }
    return issues;
  };

  const save = async (format: ProjectFormat) => {
    store.endGesture();
    const { project } = store.getState();
    const name = projectFileName(project, format);
    try {
      const data =
        format === 'vfxproj'
          ? await packProject(project)
          : new Blob([serializeProject(project)], { type: 'application/json' });
      const outcome = await saveFile({ name, data, description: t.projectFile });
      if (outcome === 'cancelled') return;
      store.markSaved(project);
      setNotice({ tone: 'info', message: outcome === 'written' ? t.saved(name) : t.downloaded(name) });
    } catch (error) {
      console.error('Falha ao salvar', error);
      setNotice({ tone: 'error', message: t.saveFailed });
    }
  };

  /** Always exports the project (A), at the instant on screen, never the reference. */
  const openExport = () => {
    applyPendingText();
    store.compare(false);
    const resume = playback.getState().playing;
    playback.pause();
    const { project } = store.getState();
    const last = lastExport.current;
    const defaults = defaultSettings(project);
    let settings = defaults;
    if (last?.project.projectId === project.projectId) {
      const { startMs, endMs } = last.project.durationMs === project.durationMs ? last.settings : defaults;
      settings = { ...last.settings, startMs, endMs };
    }
    // Follows the last publication, unless a later revision is already being prepared.
    const published = recall(localStorage, project.projectId);
    if (published && !(Number(settings.publication.revision) > published.revision)) {
      settings = { ...settings, publication: nextDraft(published) };
    }
    setExporting({ project, step: playback.getState().step, resume, settings });
  };

  const openFrames = () => {
    applyPendingText();
    playback.pause();
    setShowingFrames(true);
  };

  const closeExport = () => {
    if (exporting?.resume) playback.play();
    lastExport.current = exporting;
    setExporting(null);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = replacement || exporting || browsing || showingFrames ? null : shortcutFor(event);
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
          return void save('vfxproj');
        case 'open':
          return fileInput.current?.click();
        case 'compare':
          return store.compare(!store.getState().comparing);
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

  // Informative notices would cover the comparison they announce.
  useEffect(() => {
    if (state.comparing) setNotice((shown) => (shown?.tone === 'info' ? null : shown));
  }, [state.comparing]);

  const { project } = state;
  return (
    <div className="app">
      <header className="topbar">
        <h1>{t.appName}</h1>
        <div className="group">
          <button type="button" onClick={() => fileInput.current?.click()}>
            {t.open}
          </button>
          <button type="button" onClick={() => void save('vfxproj')} title={t.saveHint}>
            {t.save}
          </button>
          <button type="button" onClick={() => void save('vfx.json')} title={t.saveJsonHint}>
            {t.saveJson}
          </button>
          <button type="button" onClick={openExport}>
            {t.exportOpen}
          </button>
          <FilePicker inputRef={fileInput} accept={PROJECT_TYPES} testId="file-input" onFile={openFile} />
          <FilePicker
            inputRef={referenceInput}
            accept={PROJECT_TYPES}
            testId="reference-input"
            onFile={openReference}
          />
          <FilePicker inputRef={imageInput} accept=".png,image/png" testId="image-input" onFile={importFile} />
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
          <div className="group presets">
            <button type="button" title={t.libraryOpenHint} onClick={() => void openLibrary()}>
              {t.libraryOpen}
            </button>
            <button type="button" title={BLANK.description} onClick={() => void openPreset(BLANK.project)}>
              {BLANK.name}
            </button>
          </div>
        </details>
        <LayersPanel
          state={state}
          store={store}
          run={run}
          onAddSprite={() => chooseImage(true)}
          collapsed={collapsed}
          onCollapsed={setCollapsed}
        />
        <AssetsPanel state={state} store={store} run={run} onImport={() => chooseImage(false)} />
      </aside>

      <PreviewPanel
        playback={playback}
        effects={[
          { label: t.showCurrent, canvas: project.canvas },
          ...(state.companion ? [{ label: `B · ${state.companion.metadata.name}`, canvas: state.companion.canvas }] : []),
        ]}
        images={images}
        compare={
          <CompareBar
            state={state}
            store={store}
            onPin={() => {
              store.setReference(project);
              setNotice({ tone: 'info', message: t.pinned });
            }}
            onOpenReference={() => referenceInput.current?.click()}
          />
        }
        comparingWith={state.comparing ? state.shown.metadata.name : null}
        onRenderer={props.onRenderer}
      />
      <Inspector state={state} store={store} playback={playback} />
      <footer className="panel bottom">
        <TransportBar playback={playback} onFrames={openFrames} />
        <Timeline state={state} store={store} playback={playback} collapsed={collapsed} />
      </footer>

      {notice && (
        <div className={`notice ${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          <div>
            <p>{notice.message}</p>
            {notice.details && notice.details.length > 0 && (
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
      {exporting && (
        <ExportDialog
          project={exporting.project}
          images={images}
          currentStep={exporting.step}
          settings={exporting.settings}
          onSettings={(settings) => setExporting({ ...exporting, settings })}
          onClose={closeExport}
        />
      )}
      {showingFrames && (
        <FramesDialog
          project={project}
          reference={state.reference && referenceView(state.reference, project.seed)}
          images={images}
          onGo={(step) => {
            setShowingFrames(false);
            playback.seekTo(step);
          }}
          onClose={() => setShowingFrames(false)}
        />
      )}
      {browsing && (
        <browsing.Dialog
          reducedMotion={reducedMotion}
          onOpen={(preset) => void openPreset(preset.project)}
          onAdd={addPreset}
          onClose={closeLibrary}
        />
      )}
      {replacement && (
        <ConfirmDialog
          projectName={replacement.project.metadata.name}
          onConfirm={() => load(replacement)}
          onCancel={() => setReplacement(null)}
        />
      )}
    </div>
  );
}
