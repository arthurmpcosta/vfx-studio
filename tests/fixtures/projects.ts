import type { EmitterLayer, EmitterProperties, HaloLayer, Project } from '../../src/model/project';

/** Synthetic fixtures written for these tests; no external material. */
export function emitterLayer(
  properties: Partial<EmitterProperties> = {},
  common: Partial<Omit<EmitterLayer, 'type' | 'properties'>> = {},
): EmitterLayer {
  return {
    id: 'emissor',
    type: 'emitter',
    name: 'Emissor',
    blend: 'normal',
    x: 0,
    y: 0,
    startMs: 0,
    durationMs: 1000,
    ...common,
    properties: {
      shape: 'circle',
      emissionMode: 'continuous',
      ratePerSecond: 60,
      burstCount: 10,
      maxParticles: 500,
      spawnRadiusPx: 0,
      lifeMs: 500,
      lifeVariation: 0,
      speedPxPerS: 100,
      speedVariation: 0,
      directionDeg: 0,
      spreadDeg: 0,
      accelXPxPerS2: 0,
      accelYPxPerS2: 0,
      sizeStartPx: 10,
      sizeEndPx: 0,
      sizeVariation: 0,
      colorStart: '#ff0000',
      colorEnd: '#0000ff',
      opacityStart: 1,
      opacityEnd: 0,
      ...properties,
    },
  };
}

export function haloLayer(
  properties: Partial<HaloLayer['properties']> = {},
  common: Partial<Omit<HaloLayer, 'type' | 'properties'>> = {},
): HaloLayer {
  return {
    id: 'halo',
    type: 'halo',
    name: 'Halo',
    blend: 'add',
    x: 0,
    y: 0,
    startMs: 0,
    durationMs: 1000,
    ...common,
    properties: {
      color: '#336699',
      opacity: 1,
      radiusStartPx: 10,
      radiusEndPx: 20,
      fadeInMs: 0,
      fadeOutMs: 0,
      pulseAmount: 0,
      pulseHz: 0,
      ...properties,
    },
  };
}

export function project(overrides: Partial<Project> = {}): Project {
  return {
    schemaVersion: 1,
    projectId: 'teste',
    metadata: { name: 'Teste', author: '' },
    canvas: { width: 128, height: 128 },
    durationMs: 2000,
    loop: false,
    seed: 7,
    simulationHz: 120,
    layers: [emitterLayer()],
    ...overrides,
  };
}

/** Exactly 1,000 particles alive once warmed up: 500/s living 2 s each. */
export function thousandParticles(): Project {
  return project({
    projectId: 'medicao-1000',
    metadata: { name: 'Medição 1000', author: '' },
    canvas: { width: 512, height: 512 },
    durationMs: 30_000,
    layers: [
      emitterLayer(
        {
          ratePerSecond: 500,
          lifeMs: 2000,
          maxParticles: 2000,
          speedPxPerS: 110,
          speedVariation: 0.8,
          spreadDeg: 360,
          sizeStartPx: 8,
          sizeEndPx: 4,
          opacityEnd: 0.2,
        },
        { durationMs: 30_000 },
      ),
    ],
  });
}
