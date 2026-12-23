import { FixedStepClock } from '../core/simulation/clock';
import { Simulation } from '../core/simulation/simulation';
import type { Snapshot } from '../core/simulation/snapshot';
import type { Project } from '../model/project';

export interface PlaybackState {
  readonly playing: boolean;
  readonly step: number;
  readonly durationSteps: number;
  readonly timeMs: number;
  readonly durationMs: number;
  readonly alive: number;
  readonly discarded: number;
}

/** The part of the preview renderer that playback needs. */
export interface SnapshotSink {
  setLogicalSize(width: number, height: number): void;
  render(snapshot: Snapshot): void;
}

export interface FrameScheduler {
  request(callback: (now: number) => void): number;
  cancel(handle: number): void;
}

export interface FrameTiming {
  /** Time since the previous animation frame. */
  readonly frameMs: number;
  readonly simulationMs: number;
  /** CPU time spent building and submitting draw calls, not GPU time. */
  readonly renderMs: number;
  readonly alive: number;
}

const PUBLISH_INTERVAL_MS = 100;

/**
 * Drives simulation and renderer from animation frames. React only sees
 * `PlaybackState`, published at most ten times per second during playback.
 */
export class PlaybackController {
  /** Optional probe used for performance measurements. */
  onFrame: ((timing: FrameTiming) => void) | null = null;

  private simulation: Simulation;
  private clock: FixedStepClock;
  private sink: SnapshotSink | null = null;
  private pending: Project | null = null;
  private playing = false;
  private frameHandle: number | null = null;
  private lastFrame: number | null = null;
  private lastPublish = 0;
  private previousLoopDiscarded = 0;
  private state: PlaybackState;
  private readonly listeners = new Set<() => void>();

  constructor(
    project: Project,
    private readonly scheduler: FrameScheduler,
  ) {
    this.simulation = new Simulation(project);
    this.clock = new FixedStepClock(project.simulationHz);
    this.state = this.readState();
  }

  readonly getState = (): PlaybackState => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Connects a renderer, or disconnects it with `null`. The controller does not own it. */
  setSink(sink: SnapshotSink | null): void {
    this.sink = sink;
    if (sink) this.invalidate();
  }

  /** Switches to another project from step 0. */
  load(project: Project, autoplay: boolean): void {
    this.pending = null;
    this.rebuild(project);
    this.playing = autoplay;
    this.restartClock();
    this.afterControl();
  }

  /**
   * Applies an edit while keeping the playhead: the new project is replayed to the
   * current step. Several edits within one frame are replayed only once.
   */
  edit(project: Project): void {
    this.pending = project;
    this.invalidate();
  }

  play(): void {
    this.applyPending();
    if (this.playing) return;
    if (this.simulation.atEnd) this.simulation.reset();
    this.playing = true;
    this.restartClock();
    this.afterControl();
  }

  pause(): void {
    this.applyPending();
    this.playing = false;
    this.afterControl();
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  /** Back to step 0; keeps playing if it was playing. */
  reset(): void {
    this.applyPending();
    this.simulation.reset();
    this.previousLoopDiscarded = 0;
    this.restartClock();
    this.afterControl();
  }

  /** Pauses and advances exactly `count` steps, wrapping only when the project loops. */
  stepBy(count: number): void {
    this.applyPending();
    this.playing = false;
    this.advance(count);
    this.afterControl();
  }

  /** Requests one redraw, for example after a view change. */
  invalidate(): void {
    this.frameHandle ??= this.scheduler.request(this.frame);
  }

  dispose(): void {
    if (this.frameHandle !== null) this.scheduler.cancel(this.frameHandle);
    this.frameHandle = null;
    this.playing = false;
    this.sink = null;
    this.listeners.clear();
  }

  private readonly frame = (now: number): void => {
    this.frameHandle = null;
    const frameMs = this.lastFrame === null ? 0 : now - this.lastFrame;
    const started = performance.now();
    this.applyPending();
    if (this.playing) {
      this.lastFrame = now;
      this.advance(this.clock.advance(frameMs));
    }
    const simulated = performance.now();
    if (this.sink) {
      const { width, height } = this.simulation.project.canvas;
      this.sink.setLogicalSize(width, height);
      this.sink.render(this.simulation.snapshot());
    }
    this.onFrame?.({
      frameMs,
      simulationMs: simulated - started,
      renderMs: performance.now() - simulated,
      alive: this.simulation.aliveCount,
    });
    if (!this.playing || now - this.lastPublish >= PUBLISH_INTERVAL_MS) {
      this.lastPublish = now;
      this.publish();
    }
    if (this.playing) this.invalidate();
  };

  private advance(steps: number): void {
    for (let i = 0; i < steps; i++) {
      if (this.simulation.step()) continue;
      if (!this.simulation.project.loop) {
        this.playing = false;
        return;
      }
      this.previousLoopDiscarded = this.simulation.discardedCount;
      this.simulation.reset();
      this.simulation.step();
    }
  }

  private applyPending(): void {
    if (!this.pending) return;
    const { stepIndex } = this.simulation;
    this.rebuild(this.pending);
    this.pending = null;
    this.simulation.seek(stepIndex);
  }

  private rebuild(project: Project): void {
    this.simulation = new Simulation(project);
    this.previousLoopDiscarded = 0;
  }

  private restartClock(): void {
    this.clock.reset();
    this.lastFrame = null;
  }

  private afterControl(): void {
    this.publish();
    this.invalidate();
  }

  private readState(): PlaybackState {
    const { simulation } = this;
    return {
      playing: this.playing,
      step: simulation.stepIndex,
      durationSteps: simulation.durationSteps,
      timeMs: simulation.timeMs,
      durationMs: simulation.project.durationMs,
      alive: simulation.aliveCount,
      // Keeps the warning steady instead of blinking at every loop.
      discarded: Math.max(simulation.discardedCount, this.previousLoopDiscarded),
    };
  }

  private publish(): void {
    this.state = this.readState();
    for (const listener of this.listeners) listener();
  }
}
