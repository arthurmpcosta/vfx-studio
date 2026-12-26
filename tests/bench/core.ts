import { Simulation } from '../../src/core/simulation/simulation';
import { applyCommand } from '../../src/editor/commands';
import type { Project } from '../../src/model/project';
import { sharedScenarios } from './scenarios';

const round = (ms: number) => Number(ms.toFixed(4));

function summary(samples: number[]) {
  const sorted = samples.toSorted((a, b) => a - b);
  const at = (q: number) => round(sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!);
  return { p50: at(0.5), p95: at(0.95), max: at(1) };
}

function time(run: () => void): number {
  const started = performance.now();
  run();
  return performance.now() - started;
}

const repeat = (count: number, run: () => void) => summary(Array.from({ length: count }, () => time(run)));

/** CPU costs in Node, in ms, without drawing. */
export function measure(source: Project) {
  const simulation = new Simulation(source);
  const end = simulation.durationSteps;
  const steps: number[] = [];
  const snapshots: number[] = [];
  const limit = Math.min(end, 600);
  for (let pass = 0; pass < 3; pass++) {
    simulation.reset();
    for (let i = 0; i < limit; i++) {
      const [step, snapshot] = [time(() => simulation.step()), time(() => simulation.snapshot())];
      if (pass > 0) {
        steps.push(step);
        snapshots.push(snapshot);
      }
    }
  }
  const layer = source.layers[0]!;
  let x = 0;
  return {
    layers: source.layers.length,
    stepMs: summary(steps),
    snapshotMs: summary(snapshots),
    /** What an edit at the very end costs: a new simulation replayed from the start. */
    replayToEndMs: repeat(5, () => new Simulation(source).seek(end)),
    seekBackOneStepMs: repeat(5, () => {
      simulation.seek(end);
      simulation.seek(end - 1);
    }),
    editCommandMs: repeat(200, () => {
      if (!applyCommand(source, { type: 'layer', layerId: layer.id, patch: { x: ++x % 100 } }).ok) throw new Error('refused');
    }),
  };
}

export function measureAll(more: Record<string, Project> = {}) {
  return Object.fromEntries(
    Object.entries({ ...sharedScenarios(), ...more }).map(([name, source]) => [name, measure(source)]),
  );
}
