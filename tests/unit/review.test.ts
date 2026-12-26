import { describe, expect, it, vi } from 'vitest';
import { representativeSteps } from '../../src/editor/components/FramesDialog';
import { FRAME_RATES, PlaybackController } from '../../src/editor/playback';
import { forget, nextDraft, recall, remember, type MemoryStorage } from '../../src/editor/publicationMemory';
import { EditorStore } from '../../src/editor/store';
import { sampleFrames } from '../../src/export/plan';
import type { Project } from '../../src/model/project';
import { paneGrid } from '../../src/renderer/previewRenderer';
import { haloLayer, project } from '../fixtures/projects';

function controller(source: Project = project()) {
  let callback: ((now: number) => void) | null = null;
  let now = 0;
  const playback = new PlaybackController(source, { request: (next) => ((callback = next), 1), cancel: () => (callback = null) });
  const sink = { setProject: vi.fn(), render: vi.fn(), setCompanion: vi.fn() };
  playback.setSink(sink);
  const run = (count: number, ms = 1000 / 60) => {
    for (let i = 0; i < count; i++) {
      now += ms;
      const current = callback;
      callback = null;
      current?.(now);
    }
  };
  return { playback, sink, run };
}

describe('review of the motion', () => {
  it('plays slower without skipping any step', () => {
    for (const [rate, steps] of [[1, 120], [0.5, 60], [0.25, 30]] as const) {
      const { playback, run } = controller();
      playback.setRate(rate);
      playback.play();
      run(61);
      playback.pause();
      expect(Math.abs(playback.getState().step - steps)).toBeLessThanOrEqual(1);
      expect(playback.getState().rate).toBe(rate);
    }
  });

  it.each(FRAME_RATES)('steps through the frames an export at %i fps would draw', (fps) => {
    const source = project({ durationMs: 1000 });
    const expected = sampleFrames(source, { fps, startMs: 0, endMs: 1000 }).map((sample) => sample.step);
    const { playback } = controller(source);
    const forwards: number[] = [];
    for (let i = 0; i < expected.length; i++) {
      playback.stepFrames(1, fps);
      forwards.push(playback.getState().step);
    }
    expect(forwards).toEqual(expected);
    const backwards = [playback.getState().step];
    for (let i = 1; i < expected.length; i++) {
      playback.stepFrames(-1, fps);
      backwards.unshift(playback.getState().step);
    }
    expect(backwards).toEqual(expected);
    playback.stepFrames(-1, fps);
    expect(playback.getState().step).toBe(1);
  });

  it('reaches the end and, when repeating, goes on from the first frame', () => {
    const once = controller(project({ durationMs: 100 }));
    once.playback.stepBy(11);
    once.playback.stepFrames(1, 12);
    expect(once.playback.getState().step).toBe(12);
    const loop = controller(project({ durationMs: 100, loop: true }));
    loop.playback.stepBy(11);
    loop.playback.stepFrames(1, 12);
    expect(loop.playback.getState().step).toBe(1);
  });

  it('chooses instants inside the range, never the empty start', () => {
    const steps = representativeSteps(project({ durationMs: 1000 }), 0, 1000, 4);
    expect(steps).toEqual([15, 45, 75, 105]);
    expect(representativeSteps(project(), 0, 10, 8)).toEqual([1]);
  });
});

describe('both versions side by side', () => {
  it('shows them at the same instant, each until its own end', () => {
    const { playback, sink, run } = controller(project({ durationMs: 1000 }));
    playback.setCompanion(project({ durationMs: 300 }));
    for (const [step, expected] of [[20, 20], [60, 36], [10, 10]]) {
      playback.seekTo(step!);
      run(1);
      expect(sink.render.mock.lastCall![0].step).toBe(step);
      expect(sink.setCompanion.mock.lastCall![0].snapshot.step).toBe(expected);
    }
    playback.setCompanion(null);
    run(1);
    expect(sink.setCompanion.mock.lastCall).toEqual([null]);
  });

  it('is only a way of looking: project, history and dirty stay as they were', () => {
    const source = project({ seed: 1 });
    const store = new EditorStore(source);
    store.setReference(project({ seed: 2, metadata: { name: 'B', author: '' } }));
    store.compareSideBySide();
    expect(store.getState()).toMatchObject({ sideBySide: true, comparing: false, shown: source, dirty: false, canUndo: false });
    expect(store.getState().companion).toMatchObject({ seed: 1, metadata: { name: 'B' } });
    const { companion } = store.getState();
    store.dispatch({ type: 'layer', layerId: 'emissor', patch: { x: 3 } });
    // Editing goes on next to the reference, which is not simulated again.
    expect(store.getState()).toMatchObject({ sideBySide: true, dirty: true });
    expect(store.getState().companion).toBe(companion);
    store.compare(true);
    expect(store.getState()).toMatchObject({ sideBySide: false, companion: null, comparing: true });
    store.compareSideBySide();
    store.setReference(null);
    expect(store.getState()).toMatchObject({ sideBySide: false, companion: null });
  });

  it('arranges the views without empty places', () => {
    expect(paneGrid(1, 1)).toEqual({ columns: 1, rows: 1 });
    expect(paneGrid(1, 2)).toEqual({ columns: 2, rows: 1 });
    expect(paneGrid(2, 1)).toEqual({ columns: 2, rows: 1 });
    expect(paneGrid(2, 2)).toEqual({ columns: 2, rows: 2 });
  });
});

describe('memory of publications', () => {
  const storage = (initial: Record<string, string> = {}): MemoryStorage & { data: Record<string, string> } => ({
    data: initial,
    getItem(key) {
      return this.data[key] ?? null;
    },
    setItem(key, value) {
      this.data[key] = value;
    },
  });
  const identity = { effectId: 'clarao', consumer: 'exemplo', revision: 4, baseRevision: 2 };
  const date = '2026-12-26T00:00:00.000Z';

  it('suggests the revision after the last one of each project, until told to forget', () => {
    const memory = storage();
    remember(memory, 'a', identity, date);
    remember(memory, 'b', { ...identity, revision: 9 }, date);
    expect(recall(memory, 'a')).toEqual({ ...identity, publishedAt: date });
    expect(nextDraft(recall(memory, 'a')!)).toEqual({ effectId: 'clarao', consumer: 'exemplo', baseRevision: '4', revision: '5' });
    forget(memory, 'a');
    expect(recall(memory, 'a')).toBeNull();
    expect(recall(memory, 'b')?.revision).toBe(9);
  });

  it('ignores what is not its own and works without storage', () => {
    for (const text of ['', '{', '[]', 'null', '{"a":{"effectId":"X","consumer":"y","revision":1,"baseRevision":0,"publishedAt":"z"}}', '{"a":3}']) {
      expect(recall(storage({ 'vfx-studio.publications': text }), 'a')).toBeNull();
    }
    const blocked: MemoryStorage = {
      getItem: () => { throw new Error('bloqueado'); },
      setItem: () => { throw new Error('bloqueado'); },
    };
    vi.spyOn(console, 'info').mockImplementation(() => {});
    expect(recall(blocked, 'a')).toBeNull();
    expect(() => remember(blocked, 'a', identity, date)).not.toThrow();
  });

  it('never grows without limit', () => {
    const memory = storage();
    for (let i = 0; i < 210; i++) remember(memory, `p-${i}`, identity, date);
    expect(Object.keys(JSON.parse(memory.data['vfx-studio.publications']!) as object)).toHaveLength(200);
    expect(recall(memory, 'p-0')).toBeNull();
    expect(recall(memory, 'p-209')).not.toBeNull();
  });
});

it('keeps haloes of the reference when only the seed differs', () => {
  const store = new EditorStore(project({ layers: [haloLayer()] }));
  store.setReference(store.getState().project);
  store.compareSideBySide();
  expect(store.getState().companion).toBe(store.getState().reference!.project);
});
