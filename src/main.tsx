import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './editor/App';
import { PlaybackController } from './editor/playback';
import { EditorStore } from './editor/store';
import './editor/styles.css';
import { PRESETS } from './presets/presets';
import type { PreviewRenderer } from './renderer/previewRenderer';

const root = document.getElementById('root');
if (!root) throw new Error('Elemento root ausente.');

const initial = { ...PRESETS[0]!.project, projectId: crypto.randomUUID() };
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = new EditorStore(initial);
const playback = new PlaybackController(initial, {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
});

let { project: shownProject, loadCount: shownLoad } = store.getState();
store.subscribe(() => {
  const { project, loadCount } = store.getState();
  if (loadCount !== shownLoad) playback.load(project, !reducedMotion);
  else if (project !== shownProject) playback.edit(project);
  shownProject = project;
  shownLoad = loadCount;
});

/** `?debug` exposes read access for the browser tests and performance measurements. */
let onRenderer: ((renderer: PreviewRenderer | null) => void) | undefined;
if (new URLSearchParams(location.search).has('debug')) {
  const debug = { store, playback, renderer: null as PreviewRenderer | null };
  onRenderer = (renderer) => {
    debug.renderer = renderer;
  };
  Object.assign(window, { __VFX_DEBUG__: debug });
}

createRoot(root).render(
  <StrictMode>
    <App store={store} playback={playback} reducedMotion={reducedMotion} onRenderer={onRenderer} />
  </StrictMode>,
);
if (!reducedMotion) playback.play();
