import { describe, expect, it } from 'vitest';
import { bezierEase } from '../../src/core/animation/easing';
import { animationTimeMs, trackValue } from '../../src/core/animation/tracks';
import { Simulation } from '../../src/core/simulation/simulation';
import type { HaloSnapshot, ShapeSnapshot } from '../../src/core/simulation/snapshot';
import { simulationState } from '../../src/interop/conformance';
import type { Keyframe, Track } from '../../src/model/project';
import { validateProject } from '../../src/model/validate';
import {
  animatedFields,
  EASING_PRESETS,
  easingChoice,
  keyTimeAt,
  movedKey,
  stepOfKey,
  withEasing,
  withKeyAt,
} from '../../src/editor/keyframes';
import { emitterLayer, groupLayer, haloLayer, project, shapeLayer } from '../fixtures/projects';

const RANGE = { min: -1000, max: 1000 };
const track = (keys: readonly Keyframe[], property: Track['property'] = 'x'): Track => ({ property, keys });
const key = (timeMs: number, value: number, easing: Keyframe['easing'] = 'linear'): Keyframe => ({ timeMs, value, easing });

describe('easing', () => {
  const samples = Array.from({ length: 101 }, (_, i) => i / 100);

  it.each<[keyof typeof EASING_PRESETS, (x: number) => number]>([
    ['root', Math.sqrt],
    ['smooth', (x) => x * x * (3 - 2 * x)],
    ['out', (x) => 1 - (1 - x) ** 2],
    ['outStrong', (x) => 1 - (1 - x) ** 3],
    ['in', (x) => x * x],
    ['inStrong', (x) => x ** 3],
  ])('the %s curve is the exact function it is named after', (name, exact) => {
    for (const x of samples) expect(bezierEase(EASING_PRESETS[name].curve, x)).toBeCloseTo(exact(x), 6);
  });

  it('starts at 0, ends at 1 and may overshoot in between', () => {
    const curve = EASING_PRESETS.overshoot.curve;
    expect([bezierEase(curve, 0), bezierEase(curve, 1)]).toEqual([0, 1]);
    expect(Math.max(...samples.map((x) => bezierEase(curve, x)))).toBeGreaterThan(1.05);
  });
});

describe('tracks', () => {
  it('hold the ends and interpolate between keys', () => {
    const line = track([key(100, 10), key(200, 20)]);
    expect([0, 100, 150, 200, 900].map((ms) => trackValue(line, ms, RANGE))).toEqual([10, 10, 15, 20, 20]);
  });

  it('jump exactly at a key that follows a hold', () => {
    const steps = track([key(0, 1, 'hold'), key(100, 5)]);
    expect([0, 99.999, 100].map((ms) => trackValue(steps, ms, RANGE))).toEqual([1, 1, 5]);
  });

  it('never take an overshooting curve out of the range of the property', () => {
    const jump = track([{ timeMs: 0, value: 0, easing: 'bezier', curve: [0.3, 3, 0.6, 3] }, key(100, 1)], 'opacity');
    const values = Array.from({ length: 50 }, (_, i) => trackValue(jump, i * 2, { min: 0, max: 1 }));
    expect(Math.max(...values)).toBe(1);
  });

  it('count time from the first step in which the layer can be seen', () => {
    // 100 ms is step 12; the layer shows from step 13 on.
    expect([0, 12, 13, 14].map((step) => animationTimeMs(100, step, 120))).toEqual([0, 0, 0, 1000 / 120]);
  });
});

describe('animated layers', () => {
  const halo = (common = {}) =>
    haloLayer({ radiusStartPx: 10, radiusEndPx: 10 }, {
      startMs: 100,
      animation: [track([key(0, 0), key(500, 60)]), track([key(0, 1), key(500, 0)], 'opacity')],
      ...common,
    });
  const at = (simulation: Simulation, step: number) => {
    simulation.seek(step);
    return simulation.snapshot();
  };

  it('show each step the same whether played, sought forwards, backwards or after a reset', () => {
    const source = project({ layers: [halo(), emitterLayer({ trailEnabled: true }, { animation: [track([key(0, -20), key(700, 20)])] })] });
    const played = new Simulation(source);
    // Only what is meant to be read: buffers keep old values past the last particle.
    const state = (simulation: Simulation) => simulationState(simulation, 2);
    const states = [state(played)];
    while (played.step()) states.push(state(played));
    const sought = new Simulation(source);
    for (const step of [90, 13, 14, 60, 12, 119, 0, 45]) {
      sought.seek(step);
      expect(state(sought), `step ${step}`).toEqual(states[step]);
    }
    sought.reset();
    expect(state(sought)).toEqual(states[0]);
  });

  it('keep their keyframes when moved in time', () => {
    const early = new Simulation(project({ layers: [halo()] }));
    const late = new Simulation(project({ layers: [halo({ startMs: 300 })] }));
    const before = at(early, 12 + 30).layers[0] as HaloSnapshot;
    const moved = at(late, 36 + 30).layers[0] as HaloSnapshot;
    expect(moved.transform.x).toBeCloseTo(before.transform.x, 9);
    expect(moved.alpha).toBeCloseTo(before.alpha, 9);
  });

  it('expand a ring exactly with the square root of time', () => {
    const expansion: Keyframe = { timeMs: 0, value: 10, easing: 'bezier', curve: EASING_PRESETS.root.curve };
    const ring = shapeLayer({ primitive: 'ring', innerRadiusPx: 0 }, { animation: [track([expansion, key(1000, 90)], 'radiusPx')] });
    const simulation = new Simulation(project({ layers: [ring] }));
    for (const step of [1, 31, 61, 91]) {
      const { parts } = at(simulation, step).layers[0] as ShapeSnapshot;
      const right = Math.max(...parts[0]!.vertices.filter((_, i) => i % 2 === 0));
      expect(right).toBeCloseTo(10 + 80 * Math.sqrt((step - 1) / 120), 3);
    }
  });

  it.each<[string, object, string]>([
    ['repeated times', { property: 'x', keys: [key(0, 1), key(0, 2)] }, 'keys[1].timeMs'],
    ['times going back', { property: 'x', keys: [key(50, 1), key(10, 2)] }, 'keys[1].timeMs'],
    ['values out of range', { property: 'opacity', keys: [key(0, 2)] }, 'keys[0].value'],
    ['values that are not finite', { property: 'x', keys: [key(0, Number.NaN)] }, 'keys[0].value'],
    ['a property the layer does not have', { property: 'radiusPx', keys: [key(0, 2)] }, 'property'],
    ['no keys', { property: 'x', keys: [] }, 'keys'],
    ['too many keys', { property: 'x', keys: Array.from({ length: 33 }, (_, i) => key(i, 0)) }, 'keys'],
    ['a curve on a straight key', { property: 'x', keys: [{ ...key(0, 1), curve: [0, 0, 1, 1] }] }, 'keys[0]'],
    ['a curve going back in time', { property: 'x', keys: [{ ...key(0, 1, 'bezier'), curve: [-0.1, 0, 1, 1] }] }, 'keys[0]'],
    ['a missing curve', { property: 'x', keys: [key(0, 1, 'bezier')] }, 'keys[0]'],
  ])('refuse %s', (_, wrong, path) => {
    const result = validateProject(project({ layers: [haloLayer({}, { animation: [wrong as Track] })] }));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues[0]!.path).toContain(`layers[0].animation[0].${path}`);
  });

  it('refuse two tracks for one property and more keyframes than the project limit', () => {
    const twice = [track([key(0, 1)]), track([key(0, 2)])];
    expect(validateProject(project({ layers: [haloLayer({}, { animation: twice })] })).ok).toBe(false);
    const many = (['x', 'y', 'rotationDeg', 'scaleX', 'scaleY'] as const).map((property) =>
      track(Array.from({ length: 32 }, (_, i) => key(i, 1)), property),
    );
    const layers = (count: number) => Array.from({ length: count }, (_, i) => haloLayer({}, { id: `h${i}`, animation: many }));
    expect(validateProject(project({ layers: layers(12) })).ok).toBe(true);
    expect(validateProject(project({ layers: layers(13) })).ok).toBe(false);
  });
});

describe('keyframe editing', () => {
  const layer = haloLayer({}, { x: 7, startMs: 100, animation: [track([key(0, 0), key(400, 40, 'hold')])] });

  it('adds a key at the cursor that keeps what is shown', () => {
    expect(withKeyAt(layer, 'x', 200)).toEqual([key(0, 0), key(200, 20), key(400, 40, 'hold')]);
    expect(withKeyAt(layer, 'y', 50)).toEqual([key(50, 0)]);
    expect(withKeyAt(layer, 'x', 400)).toBe(layer.animation[0]!.keys);
  });

  it('goes to the step that shows a key, and back to its time', () => {
    for (const timeMs of [0, 100, 200]) {
      expect(keyTimeAt(layer, stepOfKey(layer, key(timeMs, 0)))).toBeCloseTo(timeMs, 3);
    }
  });

  it('moves keys only between their neighbours', () => {
    const keys = [key(0, 0), key(100, 1), key(200, 2)];
    expect(movedKey(keys, 1, 150)[1]!.timeMs).toBe(150);
    expect(movedKey(keys, 1, 900)[1]!.timeMs).toBe(199);
    expect(movedKey(keys, 0, -50)[0]!.timeMs).toBe(0);
  });

  it('names known curves and keeps the numbers of the others', () => {
    const eased = withEasing(key(0, 1), 'root');
    expect(easingChoice(eased)).toBe('root');
    expect(easingChoice({ ...eased, curve: [0, 0.3, 0.3, 0.6] })).toBe('custom');
    expect(withEasing(eased, 'custom').curve).toEqual(eased.curve);
    expect(withEasing(eased, 'hold')).toEqual(key(0, 1, 'hold'));
  });

  it('offers only what the layer draws', () => {
    expect(animatedFields(groupLayer())).toEqual(['x', 'y', 'rotationDeg', 'scaleX', 'scaleY', 'opacity']);
    const circle = animatedFields(shapeLayer({ primitive: 'circle', strokeEnabled: false }));
    expect(circle).toContain('radiusPx');
    expect(circle).not.toContain('strokeWidthPx');
    expect(circle).not.toContain('sweepDeg');
  });
});
