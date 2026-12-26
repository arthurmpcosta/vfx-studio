import { describe, expect, it, vi } from 'vitest';
import { PlaybackController, type FrameScheduler } from '../../src/editor/playback';
import { assetUsers } from '../../src/editor/commands';
import { moveWindow } from '../../src/editor/components/Timeline';
import { createLayer, duplicateCommand } from '../../src/editor/composition';
import { EditorStore } from '../../src/editor/store';
import { gridOf, sliceGrid } from '../../src/model/frames';
import type { Project } from '../../src/model/project';
import { serializeProject } from '../../src/persistence/projectJson';
import { emitterLayer, haloLayer, project, sheetAsset, spriteLayer } from '../fixtures/projects';

const setLife = (lifeMs: number) =>
  ({ type: 'layerProperties', layerId: 'emissor', patch: { lifeMs } }) as const;

function life(store: EditorStore): number {
  const layer = store.getState().project.layers[0]!;
  return layer.type === 'emitter' ? layer.properties.lifeMs : Number.NaN;
}

describe('EditorStore', () => {
  it('undoes and redoes edits, tracking dirty against the saved content', () => {
    const store = new EditorStore(project());
    expect(store.getState()).toMatchObject({ dirty: false, canUndo: false, canRedo: false });
    store.dispatch(setLife(600));
    store.dispatch(setLife(700));
    expect(store.getState()).toMatchObject({ dirty: true, canUndo: true });
    store.undo();
    expect(life(store)).toBe(600);
    store.undo();
    expect(life(store)).toBe(500);
    expect(store.getState()).toMatchObject({ dirty: false, canUndo: false, canRedo: true });
    store.redo();
    expect(life(store)).toBe(600);
    store.dispatch(setLife(500));
    expect(store.getState()).toMatchObject({ dirty: false, canRedo: false });
  });

  it('does not modify the original project', () => {
    const original = project();
    const before = serializeProject(original);
    const store = new EditorStore(original);
    store.dispatch(setLife(900));
    store.dispatch({ type: 'canvas', patch: { width: 256 } });
    expect(serializeProject(original)).toBe(before);
  });

  it('groups a gesture into one history entry', () => {
    const store = new EditorStore(project());
    store.beginGesture();
    for (const value of [510, 520, 530]) {
      store.beginGesture(); // repeated by every input event
      store.dispatch(setLife(value));
    }
    store.endGesture();
    store.undo();
    expect(life(store)).toBe(500);
    expect(store.getState().canUndo).toBe(false);
    store.redo();
    expect(life(store)).toBe(530);
  });

  it('leaves the history untouched when a gesture returns to its start', () => {
    const store = new EditorStore(project());
    store.dispatch(setLife(600));
    store.undo();
    store.beginGesture();
    store.dispatch(setLife(800));
    store.dispatch(setLife(500));
    store.endGesture();
    expect(store.getState()).toMatchObject({ canUndo: false, canRedo: true, dirty: false });
    store.redo();
    expect(life(store)).toBe(600);
  });

  it('rejects invalid edits without changing anything', () => {
    const store = new EditorStore(project());
    const before = store.getState();
    expect(store.dispatch(setLife(Number.NaN))).toHaveLength(1);
    expect(store.dispatch(setLife(-1))).toHaveLength(1);
    expect(store.getState()).toBe(before);
  });

  it('stays dirty when edited while an older version was being saved', () => {
    const store = new EditorStore(project());
    store.dispatch(setLife(600));
    const written = store.getState().project;
    store.dispatch(setLife(700));
    store.markSaved(written);
    expect(store.getState().dirty).toBe(true);
    store.undo();
    expect(store.getState().dirty).toBe(false);
  });

  it('resets history and selection when loading', () => {
    const store = new EditorStore(project());
    store.dispatch(setLife(600));
    store.load(project({ layers: [haloLayer({}, { id: 'novo' })] }));
    expect(store.getState()).toMatchObject({
      canUndo: false,
      dirty: false,
      loadCount: 1,
      selectedLayerId: 'novo',
    });
  });
});

const trio = () =>
  project({
    layers: [emitterLayer({}, { id: 'a', name: 'A' }), emitterLayer({}, { id: 'b', name: 'B' }), haloLayer({}, { id: 'c', name: 'C' })],
  });
const ids = (store: EditorStore) => store.getState().project.layers.map((layer) => layer.id);

describe('layers', () => {
  it('are added above the selected one and selected', () => {
    const store = new EditorStore(trio());
    const layer = createLayer(store.getState().project, { type: 'halo' });
    store.dispatch({ type: 'addLayer', layer, aboveId: 'a' });
    expect(ids(store)).toEqual(['a', layer.id, 'b', 'c']);
    expect(store.getState().selectedLayerId).toBe(layer.id);
    store.undo();
    expect(ids(store)).toEqual(['a', 'b', 'c']);
    expect(ids(store)).toContain(store.getState().selectedLayerId);
  });

  it('move in drawing order and stop at the ends', () => {
    const store = new EditorStore(trio());
    store.dispatch({ type: 'moveLayer', layerId: 'a', by: 1 });
    expect(ids(store)).toEqual(['b', 'a', 'c']);
    store.dispatch({ type: 'moveLayer', layerId: 'a', by: 5 });
    expect(ids(store)).toEqual(['b', 'c', 'a']);
    store.dispatch({ type: 'moveLayer', layerId: 'a', by: 1 });
    store.undo();
    store.undo();
    expect(ids(store)).toEqual(['a', 'b', 'c']);
    expect(store.getState()).toMatchObject({ canUndo: false, dirty: false });
  });

  it('are copied with their own ID and name, leaving the source untouched', () => {
    const store = new EditorStore(trio());
    const { project: before } = store.getState();
    const source = before.layers[1]!;
    const command = duplicateCommand(before, source);
    const copy = command.copies[0]!;
    expect(command.copies).toEqual([{ ...source, id: copy.id, name: 'B cópia' }]);
    expect(['a', 'b', 'c']).not.toContain(copy.id);
    store.dispatch(command);
    expect(ids(store)).toEqual(['a', 'b', copy.id, 'c']);
    expect(store.getState().selectedLayerId).toBe(copy.id);
    expect(duplicateCommand(store.getState().project, copy).copies[0]!.name).toBe('B cópia 2');
    store.dispatch({ type: 'layerProperties', layerId: copy.id, patch: { lifeMs: 900 } });
    expect(store.getState().project.layers[1]).toEqual(source);
  });

  it('can be removed down to one, keeping a valid selection', () => {
    const store = new EditorStore(trio());
    store.selectLayer('b');
    store.dispatch({ type: 'removeLayer', layerId: 'b' });
    expect(store.getState().selectedLayerId).toBe('c');
    store.dispatch({ type: 'removeLayer', layerId: 'c' });
    expect(store.getState().selectedLayerId).toBe('a');
    expect(store.dispatch({ type: 'removeLayer', layerId: 'a' })).toHaveLength(1);
    expect(ids(store)).toEqual(['a']);
  });
});

describe('assets', () => {
  const composed = () => project({ assets: [sheetAsset()], layers: [spriteLayer(), haloLayer()] });

  it('cannot be removed while a layer uses them', () => {
    const store = new EditorStore(composed());
    expect(assetUsers(store.getState().project, 'folha')).toHaveLength(1);
    expect(store.dispatch({ type: 'removeAsset', assetId: 'folha' })[0]!.message).toContain('Sprite');
    store.dispatch({ type: 'removeLayer', layerId: 'sprite' });
    expect(store.dispatch({ type: 'removeAsset', assetId: 'folha' })).toEqual([]);
    store.undo();
    store.undo();
    expect(store.getState()).toMatchObject({ project: composed(), dirty: false });
  });

  it('keep sprites playing to the last frame when sliced again', () => {
    const store = new EditorStore(composed());
    const slice = (columns: number) =>
      store.dispatch({
        type: 'asset',
        assetId: 'folha',
        patch: { frames: sliceGrid(32, 8, { columns, rows: 1, margin: 0, spacing: 0 }) },
      });
    const last = () => {
      const layer = store.getState().project.layers[0]!;
      return layer.type === 'sprite' ? layer.properties.lastFrame : -1;
    };
    expect(slice(8)).toEqual([]);
    expect(last()).toBe(7);
    expect(slice(2)).toEqual([]);
    expect(last()).toBe(1);
    // A stop chosen by hand is never changed; the simulation keeps it inside the frames.
    slice(8);
    store.dispatch({ type: 'layerProperties', layerId: 'sprite', patch: { lastFrame: 5 } });
    slice(2);
    expect(last()).toBe(5);
  });

  it('are sliced by a grid that can be read back', () => {
    for (const grid of [
      { columns: 4, rows: 2, margin: 0, spacing: 0 },
      { columns: 3, rows: 2, margin: 2, spacing: 1 },
      { columns: 1, rows: 1, margin: 0, spacing: 0 },
    ]) {
      const frames = sliceGrid(64, 32, grid);
      expect(frames).toHaveLength(grid.columns * grid.rows);
      expect(gridOf({ width: 64, height: 32, frames })).toEqual(grid);
    }
    const partial = sliceGrid(64, 64, { columns: 4, rows: 4, margin: 0, spacing: 0 }, 6);
    expect(gridOf({ width: 64, height: 64, frames: partial })).toMatchObject({ columns: 4, rows: 4 });
    expect(sliceGrid(8, 8, { columns: 9, rows: 1, margin: 0, spacing: 0 })).toEqual([]);
  });
});

describe('A/B comparison', () => {
  const other = () => project({ projectId: 'outro', seed: 99, layers: [emitterLayer({ lifeMs: 900 })] });

  it('switches what is shown without changing project, history or reference', () => {
    const store = new EditorStore(project());
    const reference = other();
    const before = serializeProject(reference);
    store.compare(true);
    expect(store.getState().comparing).toBe(false); // nothing to compare with yet
    store.setReference(reference);
    store.compare(true);
    const state = store.getState();
    expect(state.shown).toEqual({ ...reference, seed: 7 });
    expect(state).toMatchObject({ comparing: true, dirty: false, canUndo: false });
    store.setMatchSeed(false);
    expect(store.getState().shown).toBe(reference);
    store.compare(false);
    expect(store.getState().shown).toBe(store.getState().project);
    expect(serializeProject(reference)).toBe(before);
  });

  it('returns to the project on any edit and survives loading another', () => {
    const store = new EditorStore(project());
    store.setReference(store.getState().project);
    store.dispatch(setLife(700));
    store.compare(true);
    expect(store.getState().shown).toEqual(project());
    store.dispatch(setLife(800));
    expect(store.getState()).toMatchObject({ comparing: false });
    expect(store.getState().shown).toBe(store.getState().project);
    expect(store.getState().reference!.project).toEqual(project());
    store.load(other());
    expect(store.getState().reference!.project).toEqual(project());
    store.setReference(null);
    store.compare(true);
    expect(store.getState().comparing).toBe(false);
  });
});

describe('timeline bars', () => {
  const window = { startMs: 200, durationMs: 500 };

  it('move and resize in round steps', () => {
    expect(moveWindow(window, 'move', 104, 2000)).toEqual({ startMs: 300, durationMs: 500 });
    expect(moveWindow(window, 'start', 104, 2000)).toEqual({ startMs: 300, durationMs: 400 });
    expect(moveWindow(window, 'end', 104, 2000)).toEqual({ startMs: 200, durationMs: 600 });
  });

  it('stay valid and reachable at the limits', () => {
    expect(moveWindow(window, 'move', -900, 2000)).toEqual({ startMs: 0, durationMs: 500 });
    expect(moveWindow(window, 'move', 9000, 2000)).toEqual({ startMs: 1990, durationMs: 500 });
    expect(moveWindow(window, 'start', 9000, 2000)).toEqual({ startMs: 690, durationMs: 10 });
    expect(moveWindow(window, 'end', -9000, 2000)).toEqual({ startMs: 200, durationMs: 10 });
  });
});

/** Runs animation frames on demand. */
class ManualFrames implements FrameScheduler {
  now = 0;
  private callback: ((now: number) => void) | null = null;
  request(callback: (now: number) => void): number {
    this.callback = callback;
    return 1;
  }
  cancel(): void {
    this.callback = null;
  }
  get pending(): boolean {
    return this.callback !== null;
  }
  run(count: number, frameMs = 1000 / 60): void {
    for (let i = 0; i < count; i++) {
      this.now += frameMs;
      const { callback } = this;
      this.callback = null;
      callback?.(this.now);
    }
  }
}

function controller(source: Project = project()) {
  const frames = new ManualFrames();
  const playback = new PlaybackController(source, frames);
  const sink = { setProject: vi.fn(), render: vi.fn() };
  playback.setSink(sink);
  return { frames, playback, sink };
}

describe('PlaybackController', () => {
  it('plays in real time, pauses, resets and steps', () => {
    const { frames, playback } = controller();
    playback.play();
    frames.run(61); // the first frame only sets the time base
    playback.pause();
    const paused = playback.getState();
    expect(Math.abs(paused.step - 120)).toBeLessThanOrEqual(1);
    frames.run(30);
    expect(playback.getState().step).toBe(paused.step);
    expect(frames.pending).toBe(false); // idle while paused

    playback.stepBy(1);
    expect(playback.getState()).toMatchObject({ step: paused.step + 1, playing: false });
    playback.reset();
    expect(playback.getState()).toMatchObject({ step: 0, alive: 0, playing: false });
  });

  it('stops at the end without loop, and starts over on play', () => {
    const { frames, playback } = controller(project({ durationMs: 200 }));
    playback.play();
    frames.run(60);
    expect(playback.getState()).toMatchObject({ step: 24, playing: false });
    playback.play();
    expect(playback.getState()).toMatchObject({ step: 0, playing: true });
  });

  it('wraps to the same states when looping', () => {
    const { playback } = controller(project({ durationMs: 200, loop: true }));
    playback.stepBy(5);
    const first = playback.getState();
    playback.stepBy(24);
    expect(playback.getState()).toEqual(first);
  });

  it('keeps the playhead when edited and replays once per frame', () => {
    const { frames, playback, sink } = controller();
    playback.stepBy(60);
    frames.run(1);
    sink.render.mockClear();
    for (const ratePerSecond of [80, 100, 120]) {
      playback.edit(project({ layers: [emitterLayer({ ratePerSecond })] }));
    }
    frames.run(1);
    expect(sink.render).toHaveBeenCalledTimes(1);
    expect(playback.getState()).toMatchObject({ step: 60, alive: 60, playing: false });
  });

  it('seeks both ways to the same states as playing forwards', () => {
    const { frames, playback, sink } = controller();
    playback.stepBy(90);
    frames.run(1);
    const reached = structuredClone(sink.render.mock.lastCall![0]);
    playback.stepBy(-50);
    expect(playback.getState()).toMatchObject({ step: 40, playing: false });
    sink.render.mockClear();
    for (const step of [10, 200, 90]) playback.seekTo(step); // one drag, several events
    frames.run(1);
    expect(sink.render).toHaveBeenCalledTimes(1);
    expect(structuredClone(sink.render.mock.lastCall![0])).toEqual(reached);
    playback.stepBy(-500);
    expect(playback.getState().step).toBe(0);
  });

  it('keeps the instant when a shorter project is shown in between', () => {
    const { frames, playback } = controller();
    playback.stepBy(150);
    playback.edit(project({ durationMs: 500 }));
    frames.run(1);
    expect(playback.getState().step).toBe(60);
    playback.edit(project());
    frames.run(1);
    expect(playback.getState().step).toBe(150);
  });

  it('reports the playhead on every frame to whoever follows it', () => {
    const { frames, playback } = controller();
    const follower = vi.fn();
    const stop = playback.followTime(follower);
    expect(follower).toHaveBeenLastCalledWith(0);
    playback.play();
    frames.run(30);
    expect(follower.mock.calls.length).toBe(31);
    stop();
    frames.run(5);
    expect(follower.mock.calls.length).toBe(31);
  });

  it('limits state updates to about ten per second during playback', () => {
    const { frames, playback } = controller();
    playback.play();
    const listener = vi.fn();
    playback.subscribe(listener);
    frames.run(60);
    expect(listener.mock.calls.length).toBeLessThanOrEqual(11);
    expect(listener.mock.calls.length).toBeGreaterThanOrEqual(7);
  });

  it('keeps the discard warning steady across loops', () => {
    const layer = emitterLayer({ emissionMode: 'burst', burstCount: 30, maxParticles: 10 }, { startMs: 100 });
    const { playback } = controller(project({ durationMs: 200, loop: true, layers: [layer] }));
    playback.stepBy(26); // second loop, before the burst
    expect(playback.getState()).toMatchObject({ step: 2, discarded: 20 });
  });
});
