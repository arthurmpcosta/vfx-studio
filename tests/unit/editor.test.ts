import { describe, expect, it, vi } from 'vitest';
import { PlaybackController, type FrameScheduler } from '../../src/editor/playback';
import { EditorStore } from '../../src/editor/store';
import type { Project } from '../../src/model/project';
import { serializeProject } from '../../src/persistence/projectJson';
import { emitterLayer, haloLayer, project } from '../fixtures/projects';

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
    const written = serializeProject(store.getState().project);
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
  const sink = { setLogicalSize: vi.fn(), render: vi.fn() };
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
