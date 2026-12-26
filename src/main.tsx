import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './editor/App';
import { PlaybackController } from './editor/playback';
import { EditorStore } from './editor/store';
import './editor/styles.css';
import { AssetImages } from './persistence/assetImages';
import { FIRST_PRESETS } from './presets/first';
import type { PreviewRenderer } from './renderer/previewRenderer';

const root = document.getElementById('root');
if (!root) throw new Error('Elemento root ausente.');

const initial = { ...FIRST_PRESETS[0]!.project, projectId: crypto.randomUUID() };
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const images = new AssetImages(); // the first preset has none to decode
const store = new EditorStore(initial);
const playback = new PlaybackController(initial, {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
});

let { shown: played, companion: accompanied, loadCount: loaded } = store.getState();
store.subscribe(() => {
  const { shown, companion, loadCount } = store.getState();
  if (loadCount !== loaded) playback.load(shown, !reducedMotion);
  // Edits and the A/B switch keep the playhead where it is.
  else if (shown !== played) playback.edit(shown);
  if (companion !== accompanied) playback.setCompanion(companion);
  played = shown;
  accompanied = companion;
  loaded = loadCount;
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
    <App store={store} playback={playback} images={images} reducedMotion={reducedMotion} onRenderer={onRenderer} />
  </StrictMode>,
);
if (!reducedMotion) playback.play();
