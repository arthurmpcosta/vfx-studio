import { describe, expect, it } from 'vitest';
import { TRAIL_POINTS } from '../../src/core/emitters/trails';
import { Simulation } from '../../src/core/simulation/simulation';
import type { ParticlesSnapshot } from '../../src/core/simulation/snapshot';
import type { EmitterProperties } from '../../src/model/project';
import { validateProject } from '../../src/model/validate';
import { emitterLayer, fade, line, project } from '../fixtures/projects';

const base: Partial<EmitterProperties> = {
  emissionMode: 'burst',
  burstCount: 1,
  maxParticles: 1,
  lifeMs: 500,
  speedPxPerS: 100,
  sizeOverLife: line(20, 0),
  colorOverLife: fade('#101010', '#202020'),
  trailEnabled: true,
  trailMs: 200,
  trailLengthPx: 2000,
};
const own: Partial<EmitterProperties> = {
  trailMaterial: 'own',
  trailColorAlong: fade('#ff0000', '#0000ff'),
  trailOpacityAlong: line(1, 0),
  trailWidthAlong: line(1, 0.5),
};
const at = (properties: Partial<EmitterProperties>, step: number) => {
  const simulation = new Simulation(project({ layers: [emitterLayer({ ...base, ...properties })] }));
  simulation.seek(step);
  return simulation.snapshot().layers[0] as ParticlesSnapshot;
};

describe('own trail material', () => {
  it('follows the same path as before, so only the look changes', () => {
    const [legacy, custom] = [at({}, 40), at(own, 40)];
    expect(custom.trails!.x).toEqual(legacy.trails!.x);
    expect(custom.trails!.y).toEqual(legacy.trails!.y);
    expect([legacy.trails!.material, custom.trails!.material?.blend]).toEqual([null, 'add']);
  });

  it('takes colour, opacity and width from head to tail, whatever the particle looks like', () => {
    const { trails } = at({ ...own, trailWidthMode: 'fixed', trailWidthPx: 8, opacityOverLife: line(0, 0) }, 40);
    const last = TRAIL_POINTS - 1;
    expect([trails!.color[0], trails!.color[last]]).toEqual([0xff0000, 0x0000ff]);
    expect([trails!.width[0], trails!.width[last]]).toEqual([8, 4]);
    expect(trails!.alpha[0]).toBeCloseTo(1);
    expect(trails!.alpha[last]).toBeCloseTo(0);
  });

  it('can follow the size of the particle', () => {
    const { trails, size } = at({ ...own, trailWidth: 0.5 }, 30);
    expect(trails!.width[0]).toBeCloseTo(size[0]! / 2, 4);
  });

  it('fades over the life of the particle and keeps the last value after it dies', () => {
    const material = { ...own, trailOpacityOverLife: line(1, 0.4), trailOpacity: 0.5 };
    expect(at(material, 1).trails!.alpha[0]).toBeCloseTo(0.5, 2);
    // Dead at step 61; the trail remains for up to 24 steps.
    const after = at(material, 66);
    expect(after.size[0]).toBe(0);
    expect(after.trails!.alpha[0]).toBeCloseTo(0.2 * (1 - 4 / 24), 1);
  });

  it('adds strands without particles', () => {
    const strands = Array.from({ length: 4 }, () => ({ width: 1, opacity: 1, color: '#80ff00', profile: 'soft' }) as const);
    const snapshot = at({ ...own, trailStrands: strands }, 20);
    expect(snapshot.count).toBe(1);
    expect(snapshot.trails!.material!.strands).toHaveLength(4);
    expect(snapshot.trails!.material!.strands[0]!.color).toBe(0x80ff00);
    expect(snapshot.trails!.x).toHaveLength(TRAIL_POINTS);
  });

  it('is limited in strands per trail and in the project', () => {
    const strand = { width: 1, opacity: 1, color: '#ffffff', profile: 'soft' } as const;
    const valid = (count: number, maxParticles: number) =>
      validateProject(project({ layers: [emitterLayer({ ...own, trailEnabled: true, maxParticles, trailStrands: Array(count).fill(strand) })] })).ok;
    expect([valid(4, 2000), valid(4, 2001), valid(5, 10), valid(0, 10)]).toEqual([true, false, false, false]);
    expect([valid(1, 4000), valid(1, 4001)]).toEqual([true, false]);
  });
});
