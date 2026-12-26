import type { Project } from '../../src/model/project';
import { PRESETS } from '../../src/presets/presets';
import { emitterLayer, heavyComposition, project, thousandParticles } from '../fixtures/projects';

/** Projects that every version since V0.1B can express, so that versions can be compared. */
export function sharedScenarios(): Record<string, Project> {
  const preset = (id: string) => PRESETS.find((item) => item.id === id)!.project;
  const extreme = (trailEnabled: boolean, maxParticles: number) =>
    project({
      durationMs: 30_000,
      canvas: { width: 512, height: 512 },
      layers: [
        emitterLayer(
          { ratePerSecond: 5000, maxParticles, lifeMs: 2000, speedPxPerS: 110, speedVariation: 0.8, spreadDeg: 360, trailEnabled },
          { durationMs: 30_000 },
        ),
      ],
    });
  return {
    'particulas-1000': thousandParticles(),
    'composicao-pesada': heavyComposition(),
    'extremo-10000-particulas-30s': extreme(false, 10_000),
    'extremo-4000-rastros-30s': extreme(true, 4000),
    'preset-onda-carregada': preset('onda-carregada'),
  };
}
