import { describe, expect, it } from 'vitest';
import { createCurve, createRamp } from '../../src/core/curves/curve';
import { TRAIL_POINTS } from '../../src/core/emitters/trails';
import { Simulation } from '../../src/core/simulation/simulation';
import { spriteFrame } from '../../src/core/simulation/sprite';
import type { LayerSnapshot, ParticlesSnapshot } from '../../src/core/simulation/snapshot';
import type { Layer, Project } from '../../src/model/project';
import { PRESETS } from '../../src/presets/presets';
import { emitterLayer, haloLayer, line, project, sheetAsset, spriteLayer } from '../fixtures/projects';

function at(source: Project, step: number): Simulation {
  const simulation = new Simulation(source);
  simulation.seek(step);
  return simulation;
}

/** Deep copy: the simulation reuses its buffers. */
const layersAt = (source: Project, step: number): LayerSnapshot[] => structuredClone([...at(source, step).snapshot().layers]);
const particlesAt = (layers: readonly Layer[], step: number, extra: Partial<Project> = {}) =>
  layersAt(project({ layers, ...extra }), step)[0] as ParticlesSnapshot;

describe('curves over life', () => {
  const keys = [{ t: 0, value: 0 }, { t: 0.25, value: 8 }, { t: 1, value: 2 }];
  it('interpolates between any number of keys', () => {
    const curve = createCurve({ interpolation: 'linear', keys });
    expect([0, 0.125, 0.25, 0.625, 1].map(curve)).toEqual([0, 4, 8, 5, 2]);
  });
  it('eases smoothly and holds in steps', () => {
    const smooth = createCurve({ interpolation: 'smooth', keys });
    expect(smooth(0.125)).toBeCloseTo(4);
    expect(smooth(0.05)).toBeLessThan(createCurve({ interpolation: 'linear', keys })(0.05));
    const hold = createCurve({ interpolation: 'hold', keys });
    expect([0, 0.2, 0.25, 0.99, 1].map(hold)).toEqual([0, 0, 8, 8, 2]);
  });
  it('runs colours through every stop', () => {
    const ramp = createRamp({
      interpolation: 'linear',
      keys: [{ t: 0, color: '#ff0000' }, { t: 0.5, color: '#00ff00' }, { t: 1, color: '#0000ff' }],
    });
    expect([0, 0.25, 0.5, 1].map(ramp)).toEqual([0xff0000, 0x808000, 0x00ff00, 0x0000ff]);
  });
});

describe('independent layers', () => {
  const observed = emitterLayer({ spreadDeg: 360, rotationVariationDeg: 360 }, { id: 'observada' });
  const other = emitterLayer({ spreadDeg: 360 }, { id: 'outra' });
  const halo = haloLayer();
  const find = (layers: readonly Layer[]) =>
    layersAt(project({ layers }), 90).find((layer) => layer.layerId === 'observada');

  it('are unaffected when others are removed, reordered, hidden or copied', () => {
    const expected = find([other, halo, observed]);
    expect(expected).toBeDefined();
    expect(find([observed])).toEqual(expected);
    expect(find([observed, halo, other])).toEqual(expected);
    expect(find([{ ...other, visible: false }, halo, observed])).toEqual(expected);
    expect(find([other, { ...other, id: 'copia' }, halo, observed])).toEqual(expected);
  });

  it('skips hidden layers entirely', () => {
    const simulation = at(project({ layers: [{ ...observed, visible: false }, halo] }), 60);
    expect(simulation.snapshot().layers.map((layer) => layer.layerId)).toEqual(['halo']);
    expect(simulation.aliveCount).toBe(0);
  });

  it('do not change their motion when rotation, frames or trails are switched on', () => {
    const motion = (p: ParticlesSnapshot) => [p.count, p.x, p.y];
    const plain = particlesAt([observed], 50);
    const fancy = emitterLayer(
      { spreadDeg: 360, shape: 'image', assetId: 'folha', frameMode: 'random', spinDegPerS: 90, spinVariation: 2 },
      { id: 'observada' },
    );
    expect(motion(particlesAt([fancy], 50, { assets: [sheetAsset()] }))).toEqual(motion(plain));
  });

  it('carries the whole transform', () => {
    const layer = haloLayer({}, { x: 3, y: -4, rotationDeg: 90, scaleX: 2, scaleY: -0.5 });
    expect(layersAt(project({ layers: [layer] }), 10)[0]!.transform).toEqual({
      x: 3, y: -4, rotation: Math.PI / 2, scaleX: 2, scaleY: -0.5,
    });
  });
});

describe('particle rotation and frames', () => {
  const burst = { emissionMode: 'burst', burstCount: 200, lifeMs: 1000, maxParticles: 200 } as const;
  it('spins from a random angle inside the requested range', () => {
    const p = particlesAt([emitterLayer({ ...burst, rotationDeg: 10, rotationVariationDeg: 40 })], 1);
    const degrees = Array.from(p.rotation.subarray(0, p.count), (r) => (r * 180) / Math.PI);
    expect(Math.min(...degrees)).toBeGreaterThanOrEqual(-10);
    expect(Math.max(...degrees)).toBeLessThanOrEqual(30);
    const spun = particlesAt([emitterLayer({ ...burst, spinDegPerS: 90 })], 61);
    expect(spun.rotation[0]).toBeCloseTo(Math.PI / 4); // 0.5 s
  });

  it('plays frames over life, at a rate or at random', () => {
    const frames = (properties: Parameters<typeof emitterLayer>[0], step: number) => {
      const layer = emitterLayer({ ...burst, shape: 'image', assetId: 'folha', ...properties });
      const p = particlesAt([layer], step, { assets: [sheetAsset()] });
      return Array.from(p.frame.subarray(0, p.count));
    };
    expect(frames({ frameMode: 'life' }, 1)[0]).toBe(0);
    expect(frames({ frameMode: 'life' }, 61)[0]).toBe(2);
    expect(frames({ frameMode: 'life' }, 120)[0]).toBe(3);
    expect(frames({ frameMode: 'fps', framesPerSecond: 10 }, 61)[0]).toBe(1); // 5 frames later, of 4
    const random = frames({ frameMode: 'random' }, 1);
    expect(new Set(random)).toEqual(new Set([0, 1, 2, 3]));
    expect(frames({ frameMode: 'random' }, 60)).toEqual(random); // a particle keeps its frame
  });
});

describe('sprites', () => {
  const p = (properties: Parameters<typeof spriteLayer>[0]) => spriteLayer(properties).properties;
  const play = (properties: Parameters<typeof spriteLayer>[0], count = 9) =>
    Array.from({ length: count }, (_, i) => spriteFrame(p(properties), i / 10, 4));

  it('loops, stops or swings over the chosen frames', () => {
    expect(play({})).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0]);
    expect(play({ playback: 'once' })).toEqual([0, 1, 2, 3, 3, 3, 3, 3, 3]);
    expect(play({ playback: 'pingpong' })).toEqual([0, 1, 2, 3, 2, 1, 0, 1, 2]);
    expect(play({ firstFrame: 1, lastFrame: 2 })).toEqual([1, 2, 1, 2, 1, 2, 1, 2, 1]);
    expect(play({ framesPerSecond: 0 })).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it('never leaves the frames of the asset', () => {
    expect(new Set(play({ firstFrame: 9, lastFrame: 200 }))).toEqual(new Set([3]));
    expect(play({ lastFrame: 200 }, 5)).toEqual([0, 1, 2, 3, 0]);
    expect(new Set(play({ firstFrame: 3, lastFrame: 1 }))).toEqual(new Set([3]));
  });

  it('starts on its first frame and only shows inside its window', () => {
    const source = project({
      assets: [sheetAsset()],
      layers: [spriteLayer({ fadeOutMs: 500, opacity: 0.8 }, { startMs: 500 })],
    });
    const sprite = (step: number) => {
      const layer = layersAt(source, step)[0]!;
      if (layer.kind !== 'sprite') throw new Error('sprite expected');
      return layer;
    };
    expect(sprite(60).alpha).toBe(0);
    expect(sprite(61)).toMatchObject({ alpha: 0.8, frame: 0 });
    expect(sprite(73)).toMatchObject({ frame: 1 });
    expect(sprite(150).alpha).toBeCloseTo(0.4);
    expect(sprite(181).alpha).toBe(0);
  });
});

describe('trails', () => {
  const trail = (properties: Parameters<typeof emitterLayer>[0] = {}) =>
    emitterLayer({
      emissionMode: 'burst', burstCount: 1, maxParticles: 3, lifeMs: 500, directionDeg: -60, speedPxPerS: 300,
      accelXPxPerS2: 200, accelYPxPerS2: 900, trailEnabled: true, trailMs: 200, ...properties,
    });
  const head = 0;
  const tail = TRAIL_POINTS - 1;

  it('follow the exact path the particle took, without storing it', () => {
    const now = particlesAt([trail()], 41);
    const trails = now.trails!;
    for (let j = 0; j < TRAIL_POINTS; j++) {
      const ago = (24 * j) / tail; // 200 ms = 24 steps
      if (!Number.isInteger(ago)) continue;
      const past = particlesAt([trail()], 41 - ago);
      expect(trails.x[j]).toBeCloseTo(past.x[0]!, 3);
      expect(trails.y[j]).toBeCloseTo(past.y[0]!, 3);
    }
    expect(trails.x[tail]).toBeCloseTo(particlesAt([trail()], 17).x[0]!, 3);
  });

  it('start at the origin while young and shrink and fade towards the tail', () => {
    const young = particlesAt([trail()], 6).trails!;
    expect(young.x[tail]).toBeCloseTo(0, 3);
    const flat = { sizeOverLife: line(10, 10), opacityOverLife: line(1, 1) };
    const grown = particlesAt([trail({ ...flat, trailTaper: 0.5, trailFade: 1, trailWidth: 0.8, trailOpacity: 0.6 })], 41).trails!;
    expect(grown.width[head]).toBeCloseTo(8);
    expect(grown.width[tail]).toBeCloseTo(4);
    expect(grown.alpha[head]).toBeCloseTo(0.6);
    expect(grown.alpha[tail]).toBeCloseTo(0);
  });

  it('respect the maximum length', () => {
    const { x, y, width } = particlesAt([trail({ trailLengthPx: 20 })], 41).trails!;
    let length = 0;
    for (let j = 1; j < TRAIL_POINTS; j++) length += Math.hypot(x[j]! - x[j - 1]!, y[j]! - y[j - 1]!);
    expect(length).toBeCloseTo(20, 3);
    expect(width[tail]).toBe(0);
  });

  it('dissipate after the particle dies, then free its slot', () => {
    const simulation = new Simulation(project({ layers: [trail()] }));
    simulation.seek(61 + 10); // died at step 61
    const layer = simulation.snapshot().layers[0] as ParticlesSnapshot;
    expect(simulation.aliveCount).toBe(0);
    expect(layer).toMatchObject({ count: 1 });
    expect(layer.size[0]).toBe(0);
    expect(layer.trails!.alpha.some((alpha) => alpha > 0)).toBe(true);
    // Its head stays where the particle died.
    const last = particlesAt([trail()], 60);
    expect(Math.hypot(layer.trails!.x[0]! - last.x[0]!, layer.trails!.y[0]! - last.y[0]!)).toBeLessThan(5);
    simulation.seek(61 + 24);
    expect((simulation.snapshot().layers[0] as ParticlesSnapshot).count).toBe(0);
  });

  it('use buffers of a fixed size and only finite numbers', () => {
    const layer = trail({ emissionMode: 'continuous', ratePerSecond: 400, maxParticles: 50, trailLengthPx: 30 });
    const simulation = new Simulation(project({ layers: [layer] }));
    simulation.seek(5);
    const { trails } = simulation.snapshot().layers[0] as ParticlesSnapshot;
    for (let step = 6; step <= 240; step++) {
      simulation.step();
      const later = (simulation.snapshot().layers[0] as ParticlesSnapshot).trails!;
      expect(later.x).toBe(trails!.x);
      for (const values of [later.x, later.y, later.width, later.alpha]) {
        expect(values.every((value) => Number.isFinite(value))).toBe(true);
      }
    }
    expect(trails!.x).toHaveLength(50 * TRAIL_POINTS);
  });
});

it.each(PRESETS)('preset $name shows something at every quarter second until it fades', ({ project: preset }) => {
  const simulation = new Simulation(preset);
  for (let step = 30; step < simulation.durationSteps * 0.6; step += 30) {
    simulation.seek(step);
    const visible = simulation.snapshot().layers.some((l) => (l.kind === 'particles' ? l.count > 0 : l.kind === 'shape' || l.alpha > 0));
    expect(visible, `step ${step}`).toBe(true);
  }
  expect(simulation.discardedCount).toBe(0);
});
