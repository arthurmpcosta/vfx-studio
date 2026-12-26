import { FixedStepClock } from '../core/simulation/clock';
import { Simulation } from '../core/simulation/simulation';
import type { Snapshot } from '../core/simulation/snapshot';
import type { Project } from '../model/project';

export const PLAYBACK_RATES = [1, 0.5, 0.25] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];
/** Rates to step frame by frame; all divide the simulation rate. */
export const FRAME_RATES = [60, 30, 24, 12] as const;

export interface PlaybackState {
  readonly playing: boolean;
  readonly step: number;
  readonly durationSteps: number;
  readonly timeMs: number;
  readonly durationMs: number;
  readonly alive: number;
  readonly discarded: number;
  /** Speed of the preview; exports and the project never see it. */
  readonly rate: PlaybackRate;
}

/** The part of the preview renderer that playback needs. */
export interface SnapshotSink {
  /** Called before every `render` with the project the snapshot belongs to. */
  setProject(project: Project): void;
  render(snapshot: Snapshot): void;
  /** Called before `render` with a second effect at the same instant, or `null`. */
  setCompanion?(companion: { readonly project: Project; readonly snapshot: Snapshot } | null): void;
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
  private pendingStep: number | null = null;
  /** Step to return to after showing a project that ends before it. */
  private heldStep: number | null = null;
  private playing = false;
  private rate: PlaybackRate = 1;
  /** Follows the main simulation step by step, to compare both side by side. */
  private companion: Simulation | null = null;
  private frameHandle: number | null = null;
  private lastFrame: number | null = null;
  private lastPublish = 0;
  private previousLoopDiscarded = 0;
  private state: PlaybackState;
  private readonly listeners = new Set<() => void>();
  private readonly timeListeners = new Set<(timeMs: number) => void>();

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

  /**
   * Follows the playhead at frame rate, for elements moved directly instead of through
   * React. Also called once immediately.
   */
  readonly followTime = (listener: (timeMs: number) => void): (() => void) => {
    this.timeListeners.add(listener);
    listener(this.simulation.timeMs);
    return () => this.timeListeners.delete(listener);
  };

  /** Connects a renderer, or disconnects it with `null`. The controller does not own it. */
  setSink(sink: SnapshotSink | null): void {
    this.sink = sink;
    if (sink) this.invalidate();
  }

  /** Switches to another project from step 0. */
  load(project: Project, autoplay: boolean): void {
    this.pending = null;
    this.pendingStep = null;
    this.heldStep = null;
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
    this.heldStep = null;
    this.simulation.reset();
    this.previousLoopDiscarded = 0;
    this.restartClock();
    this.afterControl();
  }

  /**
   * Pauses and moves exactly `count` steps. Forwards it wraps when the project loops;
   * backwards it stops at the start.
   */
  stepBy(count: number): void {
    this.applyPending();
    this.playing = false;
    this.heldStep = null;
    if (count >= 0) this.advance(count);
    else this.simulation.seek(this.simulation.stepIndex + count);
    this.afterControl();
  }

  /**
   * Pauses on the next or previous frame at `fps`: the same steps an export at that rate
   * draws from the start of the project.
   */
  stepFrames(direction: 1 | -1, fps: (typeof FRAME_RATES)[number]): void {
    this.applyPending();
    const size = this.simulation.project.simulationHz / fps;
    // Frame i is drawn at step i × size + 1; step 0 is the empty state before the first.
    const at = (this.simulation.stepIndex - 1) / size;
    const frame = direction > 0 ? Math.floor(at) + 1 : Math.max(0, Math.ceil(at) - 1);
    const target = direction > 0 ? frame * size + 1 : Math.min(this.simulation.stepIndex, frame * size + 1);
    if (target <= this.simulation.durationSteps) this.stepBy(target - this.simulation.stepIndex);
    else if (this.simulation.project.loop) this.stepBy(this.simulation.durationSteps - this.simulation.stepIndex + 1);
    else this.stepBy(this.simulation.durationSteps - this.simulation.stepIndex);
  }

  setRate(rate: PlaybackRate): void {
    this.rate = rate;
    this.restartClock();
    this.afterControl();
  }

  /** Another effect to show at the same instants, or `null`. It has no playback of its own. */
  setCompanion(project: Project | null): void {
    this.companion = project && new Simulation(project);
    this.invalidate();
  }

  /**
   * Moves the playhead, keeping playback as it is. Dragging can ask for many positions
   * per frame; only the last one is simulated.
   */
  seekTo(step: number): void {
    this.pendingStep = step;
    this.invalidate();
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
    this.timeListeners.clear();
  }

  private readonly frame = (now: number): void => {
    this.frameHandle = null;
    const frameMs = this.lastFrame === null ? 0 : now - this.lastFrame;
    const started = performance.now();
    this.applyPending();
    if (this.playing) {
      this.lastFrame = now;
      this.advance(this.clock.advance(frameMs * this.rate));
    }
    const simulated = performance.now();
    if (this.sink) {
      const { companion } = this;
      // Past its own end it keeps showing its last instant.
      companion?.seek(Math.min(this.simulation.stepIndex, companion.durationSteps));
      this.sink.setCompanion?.(companion && { project: companion.project, snapshot: companion.snapshot() });
      this.sink.setProject(this.simulation.project);
      this.sink.render(this.simulation.snapshot());
    }
    this.onFrame?.({
      frameMs,
      simulationMs: simulated - started,
      renderMs: performance.now() - simulated,
      alive: this.simulation.aliveCount,
    });
    for (const listener of this.timeListeners) listener(this.simulation.timeMs);
    if (!this.playing || now - this.lastPublish >= PUBLISH_INTERVAL_MS) {
      this.lastPublish = now;
      this.publish();
    }
    if (this.playing) this.invalidate();
  };

  private advance(steps: number): void {
    if (steps > 0) this.heldStep = null;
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
    if (this.pending) {
      const step = this.heldStep ?? this.simulation.stepIndex;
      this.rebuild(this.pending);
      this.pending = null;
      this.simulation.seek(step);
      this.heldStep = step > this.simulation.durationSteps ? step : null;
    }
    if (this.pendingStep !== null) {
      this.simulation.seek(this.pendingStep);
      this.pendingStep = null;
      this.heldStep = null;
      this.restartClock();
    }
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
      rate: this.rate,
    };
  }

  private publish(): void {
    this.state = this.readState();
    for (const listener of this.listeners) listener();
  }
}
