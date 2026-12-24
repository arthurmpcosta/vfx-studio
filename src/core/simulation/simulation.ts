import { layerAssetId, type Asset, type Layer, type Project } from '../../model/project';
import { Emitter } from '../emitters/emitter';
import { haloSnapshot } from './halo';
import type { LayerSnapshot, Snapshot } from './snapshot';
import { spriteSnapshot } from './sprite';
import { msToSteps } from './window';

/** The part of a project that decides the state. Effects read from a recipe have only this. */
export interface SimulationInput extends Pick<Project, 'durationMs' | 'simulationHz' | 'seed' | 'layers'> {
  readonly assets: readonly Pick<Asset, 'id' | 'frames'>[];
}

/**
 * Fixed-step simulation of a validated project. Its state is a function of
 * (project, step) only: replaying to a step always yields the same snapshot in
 * the same JavaScript environment.
 */
export class Simulation<P extends SimulationInput = Project> {
  readonly durationSteps: number;
  private readonly layers: readonly Layer[];
  private readonly emitters: ReadonlyMap<string, Emitter>;
  private readonly frameCounts: ReadonlyMap<string, number>;
  private current = 0;

  constructor(readonly project: P) {
    this.durationSteps = Math.max(1, msToSteps(project.durationMs, project.simulationHz));
    this.layers = project.layers.filter((layer) => layer.visible);
    this.frameCounts = new Map(project.assets.map((asset) => [asset.id, asset.frames.length]));
    this.emitters = new Map(
      this.layers
        .filter((layer) => layer.type === 'emitter')
        .map((layer) => [
          layer.id,
          new Emitter(layer, project.seed, project.simulationHz, this.assetFrames(layer)),
        ]),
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
    for (const emitter of this.emitters.values()) total += emitter.alive;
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

  /** Number of frames of the image a layer draws; 1 when it draws none. */
  private assetFrames(layer: Layer): number {
    return this.frameCounts.get(layerAssetId(layer) ?? '') ?? 1;
  }

  private layerSnapshot(layer: Layer): LayerSnapshot {
    const { simulationHz } = this.project;
    switch (layer.type) {
      case 'emitter':
        return this.emitters.get(layer.id)!.snapshot();
      case 'halo':
        return haloSnapshot(layer, this.current, simulationHz);
      case 'sprite':
        return spriteSnapshot(layer, this.current, simulationHz, this.assetFrames(layer));
    }
  }

  snapshot(): Snapshot {
    return {
      step: this.current,
      timeMs: this.timeMs,
      layers: this.layers.map((layer) => this.layerSnapshot(layer)),
    };
  }
}
