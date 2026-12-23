import type { Project } from '../../model/project';
import { Emitter } from '../emitters/emitter';
import { haloSnapshot } from './halo';
import type { Snapshot } from './snapshot';
import { msToSteps } from './window';

/**
 * Fixed-step simulation of a validated project. Its state is a function of
 * (project, step) only: replaying to a step always yields the same snapshot in
 * the same JavaScript environment.
 */
export class Simulation {
  readonly durationSteps: number;
  private readonly emitters: ReadonlyMap<string, Emitter>;
  private current = 0;

  constructor(readonly project: Project) {
    this.durationSteps = Math.max(1, msToSteps(project.durationMs, project.simulationHz));
    this.emitters = new Map(
      project.layers
        .filter((layer) => layer.type === 'emitter')
        .map((layer) => [layer.id, new Emitter(layer, project.seed, project.simulationHz)]),
    );
  }

  get stepIndex(): number {
    return this.current;
  }

  get timeMs(): number {
    return (this.current * 1000) / this.project.simulationHz;
  }

  get atEnd(): boolean {
    return this.current >= this.durationSteps;
  }

  get aliveCount(): number {
    let total = 0;
    for (const emitter of this.emitters.values()) total += emitter.count;
    return total;
  }

  get discardedCount(): number {
    let total = 0;
    for (const emitter of this.emitters.values()) total += emitter.discarded;
    return total;
  }

  /** Back to step 0, which is always empty. */
  reset(): void {
    this.current = 0;
    for (const emitter of this.emitters.values()) emitter.reset();
  }

  /** Advances one step; returns false, without changes, at the end of the project. */
  step(): boolean {
    if (this.atEnd) return false;
    this.current++;
    for (const emitter of this.emitters.values()) emitter.advance(this.current);
    return true;
  }

  /** Moves to an absolute step, replaying from the start when going backwards. */
  seek(target: number): void {
    const goal = Math.min(Math.max(0, Math.trunc(target)), this.durationSteps);
    if (goal < this.current) this.reset();
    while (this.current < goal) this.step();
  }

  snapshot(): Snapshot {
    const { layers, simulationHz } = this.project;
    return {
      step: this.current,
      timeMs: this.timeMs,
      layers: layers.map((layer) =>
        layer.type === 'emitter'
          ? this.emitters.get(layer.id)!.snapshot()
          : haloSnapshot(layer, this.current, simulationHz),
      ),
    };
  }
}
