import { describe, expect, it } from 'vitest';
import { createStream } from '../../src/core/random/prng';
import { FixedStepClock } from '../../src/core/simulation/clock';
import { Simulation } from '../../src/core/simulation/simulation';
import type { ParticlesSnapshot } from '../../src/core/simulation/snapshot';
import type { Project } from '../../src/model/project';
import { PRESETS } from '../../src/presets/presets';
import { emitterLayer, haloLayer, project } from '../fixtures/projects';

/** Copies only the meaningful part of the reused buffers. */
function capture(simulation: Simulation) {
  return simulation.snapshot().layers.map((layer) => {
    if (layer.kind !== 'particles') return layer;
    const { count, trails } = layer;
    const copy = (buffers: object, used: number) =>
      Object.fromEntries(
        Object.entries(buffers).map(([key, value]) => [key, ArrayBuffer.isView(value) ? Array.from(value as Float64Array).slice(0, used) : value]),
      );
    return { ...copy(layer, count), kind: layer.kind, count, trails: trails && copy(trails, count * trails.points) };
  });
}

function at(source: Project, step: number): Simulation {
  const simulation = new Simulation(source);
  simulation.seek(step);
  return simulation;
}

function particles(simulation: Simulation, index = 0): ParticlesSnapshot {
  return simulation.snapshot().layers[index] as ParticlesSnapshot;
}

describe('PRNG', () => {
  const take = (seed: number, id: string, n = 6) => {
    const stream = createStream(seed, id);
    return Array.from({ length: n }, () => stream.next());
  };

  it('repeats for the same seed and id, and differs otherwise', () => {
    expect(take(1, 'a')).toEqual(take(1, 'a'));
    expect(take(1, 'a')).not.toEqual(take(2, 'a'));
    expect(take(1, 'a')).not.toEqual(take(1, 'b'));
  });

  it('is uniform enough over [0, 1)', () => {
    const values = take(99, 'uniforme', 20_000);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    const buckets = new Array<number>(10).fill(0);
    for (const v of values) buckets[Math.floor(v * 10)]!++;
    for (const count of buckets) expect(Math.abs(count - 2000)).toBeLessThan(200);
  });
});

describe('determinism', () => {
  it.each(PRESETS)('replays preset $name identically, also through seek and reset', ({ project: preset }) => {
    const stepped = new Simulation(preset);
    const target = Math.min(70, Math.floor(stepped.durationSteps * 0.4)); // the shortest are over by step 70
    for (let i = 0; i < target; i++) stepped.step();
    const expected = capture(stepped);
    expect(particlesAlive(expected)).toBeGreaterThan(0);

    expect(capture(at(preset, target))).toEqual(expected);
    stepped.seek(preset.durationMs);
    stepped.seek(target); // backwards: replays
    expect(capture(stepped)).toEqual(expected);
    stepped.reset();
    expect(stepped.aliveCount).toBe(0);
    stepped.seek(target);
    expect(capture(stepped)).toEqual(expected);
  });

  it('changes the dispersion with another seed', () => {
    const base = project({ layers: [emitterLayer({ spreadDeg: 360 })] });
    expect(capture(at(base, 60))).not.toEqual(capture(at({ ...base, seed: 8 }, 60)));
  });

  it('isolates the random stream of each emitter', () => {
    const observed = emitterLayer({ spreadDeg: 360 }, { id: 'observado' });
    const other = emitterLayer({ spreadDeg: 360, ratePerSecond: 30 }, { id: 'outro' });
    const busier = emitterLayer({ spreadDeg: 360, ratePerSecond: 400 }, { id: 'outro' });
    const a = capture(at(project({ layers: [other, observed] }), 90));
    const b = capture(at(project({ layers: [busier, observed] }), 90));
    expect(a[0]).not.toEqual(b[0]);
    expect(a[1]).toEqual(b[1]);
  });
});

function particlesAlive(layers: ReturnType<typeof capture>): number {
  return layers.reduce((sum, layer) => sum + (layer.kind === 'particles' ? layer.count : 0), 0);
}

describe('emission', () => {
  it('starts empty at step 0', () => {
    expect(new Simulation(project()).aliveCount).toBe(0);
  });

  it('emits the continuous rate exactly, including fractional steps', () => {
    for (const ratePerSecond of [1, 7, 37.5, 60, 500]) {
      const layer = emitterLayer({ ratePerSecond, lifeMs: 10_000, maxParticles: 5000 });
      expect(at(project({ layers: [layer] }), 120).aliveCount).toBe(Math.floor(ratePerSecond));
    }
  });

  it('stops emitting after its window and lets the tail live on', () => {
    const layer = emitterLayer({ ratePerSecond: 120, lifeMs: 500 }, { durationMs: 500 });
    const source = project({ layers: [layer] });
    expect(at(source, 60).aliveCount).toBe(60);
    const tail = at(source, 90).aliveCount;
    expect(tail).toBeGreaterThan(0);
    expect(tail).toBeLessThan(60);
    expect(at(source, 121).aliveCount).toBe(0);
  });

  it('emits a burst once, at the first step of its window', () => {
    const layer = emitterLayer({ emissionMode: 'burst', burstCount: 25 }, { startMs: 250 });
    const source = project({ layers: [layer] });
    expect(at(source, 30).aliveCount).toBe(0);
    expect(at(source, 31).aliveCount).toBe(25);
    expect(at(source, 80).aliveCount).toBe(25);
    expect(at(source, 91).aliveCount).toBe(0); // 500 ms of life = 60 steps
  });

  it('drops the newest particles at the limit and reports how many', () => {
    const layer = emitterLayer({ emissionMode: 'burst', burstCount: 30, maxParticles: 12 });
    const simulation = at(project({ layers: [layer] }), 1);
    expect(simulation.aliveCount).toBe(12);
    expect(simulation.discardedCount).toBe(18);
    simulation.reset();
    expect(simulation.discardedCount).toBe(0);
  });
});

describe('motion and life', () => {
  const single = (properties: Parameters<typeof emitterLayer>[0], common = {}) =>
    project({ layers: [emitterLayer({ emissionMode: 'burst', burstCount: 1, lifeMs: 2000, ...properties }, common)] });

  it('uses px/s, +y down and clockwise degrees', () => {
    const simulation = at(single({ directionDeg: 90 }, { x: 5, y: 10 }), 61);
    const p = particles(simulation);
    expect(p.x[0]).toBeCloseTo(0, 9);
    expect(p.y[0]).toBeCloseTo(50, 9); // 100 px/s × 0.5 s, local to the layer
    expect(p.transform).toMatchObject({ x: 5, y: 10, scaleX: 1 });
  });

  it('integrates acceleration as semi-implicit Euler', () => {
    const p = particles(at(single({ speedPxPerS: 0, accelYPxPerS2: 240 }), 121));
    // Σ a·k·dt² for k = 1…120
    expect(p.y[0]).toBeCloseTo((240 * 120 * 121) / 2 / 120 ** 2, 9);
  });

  it('interpolates size, colour and opacity over normalised life', () => {
    const p = particles(at(single({ lifeMs: 1000 }), 61));
    expect(p.size[0]).toBeCloseTo(5, 9);
    expect(p.alpha[0]).toBeCloseTo(0.5, 9);
    expect(p.color[0]).toBe(0x800080);
  });

  it('keeps directions inside the emission cone', () => {
    const layer = emitterLayer({ emissionMode: 'burst', burstCount: 200, orientation: 'velocity', directionDeg: 30, spreadDeg: 40 });
    const p = particles(at(project({ layers: [layer] }), 1));
    const degrees = Array.from(p.rotation.subarray(0, p.count), (r) => (r * 180) / Math.PI);
    expect(Math.min(...degrees)).toBeGreaterThanOrEqual(10);
    expect(Math.max(...degrees)).toBeLessThanOrEqual(50);
    expect(Math.max(...degrees) - Math.min(...degrees)).toBeGreaterThan(30);
  });
});

describe('halo', () => {
  it('is visible only inside its window and follows its fades', () => {
    const halo = haloLayer({ fadeInMs: 500, fadeOutMs: 500 }, { startMs: 500 });
    const source = project({ layers: [halo] });
    const alpha = (step: number) => {
      const layer = at(source, step).snapshot().layers[0]!;
      return layer.kind === 'halo' ? layer.alpha : Number.NaN;
    };
    expect(alpha(60)).toBe(0);
    expect(alpha(90)).toBeCloseTo(0.5);
    expect(alpha(120)).toBeCloseTo(1);
    expect(alpha(150)).toBeCloseTo(0.5);
    expect(alpha(181)).toBe(0);
  });
});

describe('timeline and clock', () => {
  it('stops at the project end', () => {
    const simulation = at(project({ durationMs: 100 }), 9999);
    expect(simulation.stepIndex).toBe(12);
    expect(simulation.atEnd).toBe(true);
    expect(simulation.step()).toBe(false);
    expect(simulation.stepIndex).toBe(12);
  });

  it('yields the same number of steps for different frame rates', () => {
    for (const fps of [30, 60, 75, 144]) {
      const clock = new FixedStepClock(120);
      let steps = 0;
      for (let i = 0; i < fps * 10; i++) steps += clock.advance(1000 / fps);
      expect(Math.abs(steps - 1200)).toBeLessThanOrEqual(1);
    }
  });

  it('drops time after a long stall instead of catching up', () => {
    const clock = new FixedStepClock(120, 100);
    expect(clock.advance(60_000)).toBe(12);
    expect(clock.advance(-5)).toBe(0);
  });
});
