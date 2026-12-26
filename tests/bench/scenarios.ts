import { LIMITS, type Layer, type Project } from '../../src/model/project';
import { validateProject } from '../../src/model/validate';
import { PRESETS } from '../../src/presets/presets';
import { EXAMPLES } from '../fixtures/advanced';
import { gradient, group, points, shape, track } from '../fixtures/compose';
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

/** Projects at the limits that V0.3 added, and its examples. */
export function advancedScenarios(): Record<string, Project> {
  const durationMs = 2000;
  const canvas = { width: 512, height: 512 } as const;
  const paint = gradient([0, '#ffffff', 1], [0.5, '#5aa9ff', 0.8], [1, '#123a8a', 0]);
  const keys = (low: number, high: number, count: number) =>
    Array.from({ length: count }, (_, i) => [(i * durationMs) / count, i % 2 ? high : low, 'smooth'] as const);

  /** Every layer animated, with all the keyframes a project may have. */
  const animated = Array.from({ length: LIMITS.layers }, (_, i): Layer =>
    shape(
      {
        id: `forma-${i}`, name: `Forma ${i}`, blend: i % 2 ? 'add' : 'normal', x: ((i % 16) - 7.5) * 30, y: (Math.floor(i / 16) - 3.5) * 60, durationMs,
        animation: [track('radiusPx', ...keys(8, 26, 8)), track('rotationDeg', ...keys(0, 180, 8))],
      },
      { primitive: 'star', sides: 5, innerRadiusPx: 7, fill: 'radial', fillGradient: paint },
    ),
  );
  /** As many triangles as fit: large outlined rings until the project is refused. */
  const rings: Layer[] = [];
  const full = (layers: readonly Layer[]) => project({ durationMs, canvas, layers });
  while (rings.length < LIMITS.layers) {
    const i = rings.length;
    const next = shape(
      { id: `anel-${i}`, name: `Anel ${i}`, blend: 'add', durationMs, opacity: 0.2, animation: [track('radiusPx', [0, 100], [durationMs, 250])] },
      { primitive: 'ring', radiusPx: 250, innerRadiusPx: 90, fill: 'radial', fillGradient: paint, strokeEnabled: true, strokeWidthPx: 3 },
    );
    if (!validateProject(full([...rings, next])).ok) break;
    rings.push(next);
  }
  /** Groups four deep, all turning, around faces with a free shape. */
  const nested: Layer[] = [];
  while (nested.length + 8 <= LIMITS.layers) {
    const n = nested.length;
    for (let depth = 0; depth < LIMITS.groupDepth; depth++) {
      nested.push(group({
        id: `g${n + depth}`, name: `Grupo ${n + depth}`, parentId: depth ? `g${n + depth - 1}` : null, x: depth ? 20 : 0, scaleX: 1.1, scaleY: 0.9, durationMs,
        animation: [track('rotationDeg', [0, n * 20], [durationMs, n * 20 + 360])],
      }));
    }
    for (let i = 0; i < 4; i++) {
      nested.push(shape({ id: `f${n + i}`, name: `Face ${n + i}`, parentId: `g${n + 3}`, durationMs, x: i * 8 }, { primitive: 'path', vertices: points([-12, 0], [0, -6], [14, 1], [0, 7]), fill: 'linear', fillGradient: paint }));
    }
  }
  const strand = { width: 1, opacity: 0.4, color: '#5aa9ff', profile: 'soft' } as const;
  const ribbons = emitterLayer(
    { ratePerSecond: 2000, maxParticles: 2000, lifeMs: 1000, speedPxPerS: 160, speedVariation: 0.8, spreadDeg: 360, trailEnabled: true, trailMaterial: 'own', trailStrands: [strand, strand, strand, strand] },
    { durationMs },
  );
  return {
    'v03-128-formas-2048-keyframes': full(animated),
    'v03-triangulos-no-limite': full(rings),
    'v03-grupos-em-4-niveis': full(nested),
    'v03-2000-rastros-de-4-faixas': full([ribbons]),
    ...Object.fromEntries(EXAMPLES.map(({ project: example }) => [`v03-${example.projectId}`, example])),
  };
}
