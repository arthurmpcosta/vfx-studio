import type { HexColor } from '../../src/model/fields';
import type { Layer, Project } from '../../src/model/project';
import { BASE, curve, emitter, halo, ramp, smooth } from '../../src/presets/build';
import { gradient, group, points, shape, track, type Stop } from './compose';

/*
 * The examples of V0.3, original compositions of this project. `npm run examples` writes
 * them to examples/v0.3/, and a test checks that the files are still the ones made here.
 */
const PLASMA = { deep: '#1b3f8f', blue: '#2f86e8', cyan: '#7fe9ff', white: '#f2fdff' } as const satisfies Record<string, HexColor>;
const EMBER = { deep: '#7a1f12', orange: '#ff7a2a', gold: '#ffd27a', white: '#fff6e0' } as const satisfies Record<string, HexColor>;

function effect(id: string, name: string, durationMs: number, seed: number, layers: readonly Layer[], canvas: Project['canvas'] = BASE.canvas): Project {
  return { ...BASE, projectId: `exemplo-${id}`, metadata: { name, author: 'VFX Studio' }, durationMs, seed, canvas, layers };
}

/** A dark splinter seen from the side: a lit face and a shaded one share the long edge. */
function splinter(id: string, name: string, common: Omit<Parameters<typeof group>[0], 'id' | 'name'>, size: number, light: HexColor, dark: HexColor): Layer[] {
  const s = (value: number) => Math.round(value * size * 2) / 2;
  return [
    group({ id, name, ...common }),
    shape(
      { id: `${id}-face`, name: `${name}: face clara`, parentId: id, durationMs: 1000 },
      { primitive: 'path', vertices: points([s(-1), 0], [s(-0.15), s(-0.5)], [s(1.2), s(0.05)]), fill: 'linear', fillAngleDeg: 20, fillGradient: gradient([0, dark, 1], [0.6, light, 1], [1, '#ffffff', 1]) },
    ),
    shape(
      { id: `${id}-sombra`, name: `${name}: face escura`, parentId: id, durationMs: 1000 },
      { primitive: 'path', vertices: points([s(-1), 0], [s(1.2), s(0.05)], [s(0), s(0.45)]), fill: 'solid', fillColor: dark },
    ),
  ];
}

/** Solid pieces that hide what is behind, each with a trail of light that does not. */
function fragments(): Project {
  return effect('fragmento-com-rastro', 'Fragmento com rastro', 1100, 311, [
    emitter(
      { id: 'estilhacos', name: 'Estilhaços com rastro de luz', blend: 'normal', durationMs: 40, x: -30 },
      {
        shape: 'diamond', emissionMode: 'burst', burstCount: 9, maxParticles: 9, lifeMs: 720, lifeVariation: 0.25,
        speedPxPerS: 330, speedVariation: 0.35, directionDeg: -20, spreadDeg: 120, accelYPxPerS2: 420, spawnRadiusPx: 6,
        rotationVariationDeg: 360, spinDegPerS: 420, spinVariation: 1.4,
        sizeOverLife: curve([0, 22], [0.7, 18], [1, 0]), sizeVariation: 0.35,
        colorOverLife: ramp([[0, '#c7d2e6'], [0.25, '#4b5a78'], [1, '#232c40']]), opacityOverLife: curve([0, 1], [0.8, 1], [1, 0]),
        trailEnabled: true, trailMs: 260, trailLengthPx: 120, trailOpacity: 0.95, trailMaterial: 'own', trailBlend: 'add', trailOrder: 'behind', trailCap: 'round',
        trailColorAlong: ramp([[0, PLASMA.white], [0.3, PLASMA.cyan], [1, PLASMA.deep]]), trailOpacityAlong: smooth([0, 1], [1, 0]),
        trailOpacityOverLife: curve([0, 1], [0.7, 0.8], [1, 0]), trailWidthMode: 'fixed', trailWidthPx: 5, trailWidthAlong: curve([0, 1], [1, 0.15]),
        trailStrands: [
          { width: 4.5, opacity: 0.22, color: '#5aa9ff', profile: 'soft' },
          { width: 1.8, opacity: 0.6, color: '#bdf3ff', profile: 'soft' },
          { width: 0.55, opacity: 1, color: '#ffffff', profile: 'solid' },
        ],
      },
    ),
    // One particle nobody sees flies with the large splinter and lays its trail.
    emitter(
      { id: 'rastro-principal', name: 'Rastro do fragmento maior', blend: 'normal', durationMs: 10, x: -150, y: 60 },
      {
        shape: 'circle', emissionMode: 'burst', burstCount: 1, maxParticles: 1, lifeMs: 800, lifeVariation: 0, speedPxPerS: 400, speedVariation: 0, directionDeg: -24, spreadDeg: 0,
        sizeOverLife: curve([0, 0], [1, 0]), sizeVariation: 0, trailEnabled: true, trailMs: 420, trailLengthPx: 190, trailOpacity: 1, trailMaterial: 'own',
        trailColorAlong: ramp([[0, PLASMA.white], [0.25, PLASMA.cyan], [1, PLASMA.blue]]), trailOpacityAlong: smooth([0, 1], [0.5, 0.45], [1, 0]),
        trailOpacityOverLife: curve([0, 1], [0.75, 1], [1, 0]), trailWidthMode: 'fixed', trailWidthPx: 11, trailWidthAlong: curve([0, 0.7], [0.12, 1], [1, 0.05]), trailCap: 'round',
        trailStrands: [
          { width: 3.2, opacity: 0.25, color: '#5aa9ff', profile: 'soft' },
          { width: 1.3, opacity: 0.6, color: '#9fe9ff', profile: 'soft' },
          { width: 0.35, opacity: 1, color: '#ffffff', profile: 'solid' },
        ],
      },
    ),
    ...splinter(
      'fragmento', 'Fragmento maior',
      { x: -150, y: 60, animation: [track('x', [0, -150], [800, 142.3]), track('y', [0, 60], [800, -70.2]), track('rotationDeg', [0, -24], [800, 336]), track('opacity', [700, 1], [800, 0])] },
      30, '#93a6c8', '#2a3550',
    ),
  ]);
}

/** A star that snaps open and closes on itself while its outline runs ahead. */
function star(): Project {
  const spike = (id: string, name: string, color: HexColor, radius: number, inner: number, delay: number, turn: number): Layer =>
    shape(
      {
        id, name, blend: 'add', startMs: delay, durationMs: 340,
        animation: [
          track('radiusPx', [0, radius * 0.3, 'outStrong'], [110, radius, 'smooth'], [330, radius * 0.75]),
          track('innerRadiusPx', [0, inner, 'out'], [90, inner * 0.8, 'in'], [330, 0]),
          track('rotationDeg', [0, turn - 12, 'outStrong'], [330, turn]),
          track('opacity', [120, 1, 'in'], [330, 0]),
        ],
      },
      { primitive: 'star', sides: 4, fill: 'radial', fillGradient: gradient([0, '#ffffff', 1], [0.35, color, 0.95], [1, color, 0]), fillRadius: 1 },
    );
  return effect('estrela-de-impacto', 'Estrela de impacto', 700, 47, [
    halo({ id: 'clarao', name: 'Clarão', blend: 'add', durationMs: 300 }, { color: EMBER.orange, opacity: 0.8, radiusStartPx: 60, radiusEndPx: 170, fadeInMs: 0, fadeOutMs: 260 }),
    spike('pontas-longas', 'Pontas longas', EMBER.gold, 190, 34, 0, 0),
    spike('pontas-curtas', 'Pontas curtas', EMBER.orange, 118, 40, 25, 45),
    shape(
      {
        id: 'contorno', name: 'Contorno', blend: 'add', startMs: 40, durationMs: 320, rotationDeg: 22,
        animation: [
          track('radiusPx', [0, 50, 'root'], [310, 205]), track('innerRadiusPx', [0, 30, 'root'], [310, 128]),
          track('strokeWidthPx', [0, 9, 'out'], [310, 0.5]), track('strokeOpacity', [0, 1], [310, 0]),
        ],
      },
      { primitive: 'star', sides: 8, fill: 'none', strokeEnabled: true, strokeColor: EMBER.gold },
    ),
    shape(
      { id: 'nucleo', name: 'Núcleo', blend: 'normal', durationMs: 190, animation: [track('radiusPx', [0, 12, 'outStrong'], [60, 46, 'in'], [190, 0])] },
      { primitive: 'polygon', sides: 8, fill: 'solid', fillColor: '#ffffff' },
    ),
    emitter(
      { id: 'faiscas', name: 'Faíscas', blend: 'add', durationMs: 30 },
      {
        shape: 'spark', orientation: 'velocity', emissionMode: 'burst', burstCount: 16, maxParticles: 16, lifeMs: 420, lifeVariation: 0.4, speedPxPerS: 460, speedVariation: 0.5, spawnRadiusPx: 14,
        sizeOverLife: curve([0, 26], [1, 6]), colorOverLife: ramp([[0, EMBER.white], [0.4, EMBER.gold], [1, EMBER.deep]]), opacityOverLife: curve([0, 1], [0.6, 0.9], [1, 0]),
      },
    ),
  ]);
}

/** Rings that grow with the square root of time, as a blast does. */
function wave(): Project {
  const ring = (id: string, name: string, delay: number, reach: number, thickness: number, colors: readonly [HexColor, HexColor], opacity: number): Layer =>
    shape(
      {
        id, name, parentId: 'onda', blend: 'add', startMs: delay, durationMs: 620,
        animation: [
          track('radiusPx', [0, 14, 'root'], [600, reach]),
          track('innerRadiusPx', [0, 0, 'root'], [600, reach - thickness]),
          track('fillOpacity', [0, opacity], [200, opacity * 0.8, 'out'], [600, 0]),
        ],
      },
      { primitive: 'ring', fill: 'radial', fillGradient: gradient([0, colors[0], 0], [0.72, colors[0], 0.1], [0.94, colors[1], 1], [1, '#ffffff', 0]) },
    );
  return effect('onda-expansiva', 'Onda expansiva', 900, 90, [
    group({ id: 'onda', name: 'Onda no chão', y: 40, scaleY: 0.42 }),
    ring('onda-larga', 'Onda larga', 0, 225, 110, [PLASMA.deep, PLASMA.blue], 0.7),
    ring('onda-fina', 'Onda fina', 40, 200, 34, [PLASMA.blue, PLASMA.cyan], 1),
    shape(
      {
        id: 'frente', name: 'Frente', parentId: 'onda', blend: 'add', durationMs: 460,
        animation: [track('radiusPx', [0, 18, 'root'], [450, 238]), track('strokeWidthPx', [0, 10, 'out'], [450, 1]), track('strokeOpacity', [0, 1], [450, 0])],
      },
      { primitive: 'circle', fill: 'none', strokeEnabled: true, strokeColor: PLASMA.white },
    ),
    ...Array.from({ length: 6 }, (_, i): Layer =>
      shape(
        {
          id: `risco-${i + 1}`, name: `Risco ${i + 1}`, parentId: 'onda', blend: 'add', startMs: 60, durationMs: 420, rotationDeg: i * 60 + 17,
          animation: [track('sweepDeg', [0, 34], [400, 8]), track('radiusPx', [0, 40, 'root'], [400, 176]), track('innerRadiusPx', [0, 34, 'root'], [400, 171]), track('fillOpacity', [0, 0.9], [400, 0])],
        },
        { primitive: 'arc', fill: 'solid', fillColor: PLASMA.cyan },
      ),
    ),
    halo({ id: 'brilho', name: 'Brilho central', blend: 'add', durationMs: 260, y: 40, scaleY: 0.6 }, { color: PLASMA.cyan, opacity: 0.9, radiusStartPx: 90, radiusEndPx: 40, fadeInMs: 0, fadeOutMs: 230 }),
    emitter(
      { id: 'poeira', name: 'Partículas levantadas', blend: 'add', durationMs: 60, y: 40 },
      {
        shape: 'glow', emissionMode: 'burst', burstCount: 22, maxParticles: 22, lifeMs: 560, lifeVariation: 0.4, speedPxPerS: 120, speedVariation: 0.6, directionDeg: -90, spreadDeg: 150, accelYPxPerS2: 160, spawnRadiusPx: 50,
        sizeOverLife: curve([0, 12], [1, 2]), colorOverLife: ramp([[0, PLASMA.white], [1, PLASMA.blue]]), opacityOverLife: curve([0, 1], [1, 0]),
      },
    ),
  ]);
}

/** Dark shards below and light above, in two groups that a game can put at different depths. */
function impactLayers(startMs: number, parentId: string | null, reach: number): { body: Layer[]; light: Layer[] } {
  const body: Layer[] = [];
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * 360 + (i % 2) * 19 - 90;
    const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
    const distance = reach * (0.62 + 0.13 * (i % 3));
    const at = (axis: number) => track(axis === cos ? 'x' : 'y', [0, axis * 10, 'outStrong'], [520, axis * distance]);
    body.push(
      ...splinter(
        `lasca-${i + 1}`, `Lasca ${i + 1}`,
        {
          parentId, startMs, rotationDeg: angle,
          animation: [at(cos), at(sin), track('rotationDeg', [0, angle], [520, angle + (i % 2 ? 80 : -60)]), track('scaleX', [0, 0.3, 'out'], [90, 1, 'hold'], [300, 1, 'in'], [560, 0]), track('scaleY', [0, 0.3, 'out'], [90, 1, 'hold'], [300, 1, 'in'], [560, 0])],
        },
        18 + (i % 3) * 7, '#6e93c4', '#1d2c4d',
      ).map((layer) => (layer.type === 'group' ? layer : { ...layer, startMs, durationMs: 560 })),
    );
  }
  const light: Layer[] = [
    halo({ id: 'halo-impacto', name: 'Clarão', startMs, durationMs: 380, blend: 'add' }, { color: PLASMA.blue, opacity: 0.85, radiusStartPx: reach * 0.7, radiusEndPx: reach * 1.05, fadeInMs: 0, fadeOutMs: 330 }),
    shape(
      { id: 'cruz', name: 'Estrela', startMs, durationMs: 220, blend: 'add', rotationDeg: 18, animation: [track('radiusPx', [0, reach * 0.35, 'outStrong'], [70, reach, 'in'], [210, reach * 0.55]), track('opacity', [70, 1, 'in'], [210, 0])] },
      { primitive: 'star', sides: 4, innerRadiusPx: reach * 0.13, fill: 'radial', fillGradient: gradient([0, '#ffffff', 1], [0.4, PLASMA.cyan, 0.9], [1, PLASMA.blue, 0]) },
    ),
    shape(
      { id: 'anel', name: 'Anel', startMs, durationMs: 420, blend: 'add', animation: [track('radiusPx', [0, 10, 'root'], [410, reach * 1.15]), track('strokeWidthPx', [0, 12, 'out'], [410, 1]), track('strokeOpacity', [0, 1, 'out'], [410, 0])] },
      { primitive: 'circle', fill: 'none', strokeEnabled: true, strokeColor: PLASMA.cyan },
    ),
    emitter(
      { id: 'filamentos', name: 'Filamentos', startMs, durationMs: 20, blend: 'add' },
      {
        shape: 'glow', emissionMode: 'burst', burstCount: 10, maxParticles: 10, lifeMs: 420, lifeVariation: 0.35, speedPxPerS: reach * 2.6, speedVariation: 0.4, spawnRadiusPx: 8, sizeOverLife: curve([0, 16], [1, 4]),
        colorOverLife: ramp([[0, PLASMA.white], [1, PLASMA.cyan]]), opacityOverLife: curve([0, 1], [0.6, 0.8], [1, 0]),
        trailEnabled: true, trailMs: 170, trailLengthPx: 90, trailOpacity: 0.9, trailMaterial: 'own', trailColorAlong: ramp([[0, PLASMA.white], [1, PLASMA.blue]]), trailOpacityAlong: curve([0, 1], [1, 0]),
        trailOpacityOverLife: curve([0, 1], [1, 0]), trailWidthMode: 'fixed', trailWidthPx: 4, trailWidthAlong: curve([0, 1], [1, 0.2]), trailCap: 'round',
        trailStrands: [{ width: 3.5, opacity: 0.25, color: '#7fb8ff', profile: 'soft' }, { width: 0.7, opacity: 1, color: '#ffffff', profile: 'solid' }],
      },
    ),
    shape(
      { id: 'miolo', name: 'Miolo', startMs, durationMs: 130, animation: [track('radiusPx', [0, reach * 0.3, 'in'], [130, 0])] },
      { primitive: 'circle', fill: 'radial', fillGradient: gradient([0, '#ffffff', 1], [0.75, '#ffffff', 1], [1, '#ffffff', 0]) },
    ),
  ].map((layer) => ({ ...layer, parentId })) as Layer[];
  return { body, light };
}

function impact(): Project {
  const { body, light } = impactLayers(0, null, 150);
  const into = (parentId: string) => (layer: Layer): Layer => (layer.parentId === null ? { ...layer, parentId } : layer);
  return effect('impacto-energetico', 'Impacto energético', 800, 5, [
    group({ id: 'corpo', name: 'Corpo' }, 'corpo'),
    ...body.map(into('corpo')),
    group({ id: 'luz', name: 'Luz' }, 'luz'),
    ...light.map(into('luz')),
  ]);
}

/** A round head at the right and a tail that narrows to a point at −length. */
function dropOutline(length: number, half: number) {
  const round = (value: number) => Math.round(value * 100) / 100;
  const upper = [
    ...Array.from({ length: 8 }, (_, i) => [half * Math.cos((i * Math.PI) / 16), half * Math.sin((i * Math.PI) / 16)] as const),
    ...Array.from({ length: 8 }, (_, i) => [(-length * i) / 8, half * (1 - i / 8) ** 1.35] as const),
  ];
  const lower = upper.slice(1).reverse().map(([x, y]) => [x, -y] as const);
  return points(...[...upper, [-length, 0] as const, ...lower].map(([x, y]) => [round(x), round(y)] as const));
}

/** A bolt of energy seen from the side, pointing to +x, in a seamless cycle of one second. */
function boltLayers(parentId: string, durationMs: number): Layer[] {
  const beat = (property: 'scaleX' | 'scaleY' | 'opacity', low: number, high: number, periodMs: number) =>
    track(property, ...Array.from({ length: Math.round(durationMs / periodMs) * 2 + 1 }, (_, i) => [(i * periodMs) / 2, i % 2 ? high : low, 'smooth'] as const));
  const drop = (id: string, name: string, length: number, half: number, colors: readonly Stop[], common: Partial<Layer> = {}): Layer =>
    shape(
      { id, name, parentId, durationMs, blend: 'add', ...(common as object) },
      {
primitive: 'path', vertices: dropOutline(length, half),
        fill: 'linear', fillGradient: gradient(...colors),
      },
    );
  return [
    halo({ id: 'aura', name: 'Aura', durationMs, blend: 'add', x: 4 }, { color: PLASMA.blue, opacity: 0.55, radiusStartPx: 62, radiusEndPx: 62, fadeInMs: 0, fadeOutMs: 0, pulseAmount: 0.3, pulseHz: 4 }),
    drop('chama-externa', 'Chama externa', 118, 25, [[0, PLASMA.deep, 0], [0.55, PLASMA.blue, 0.75], [1, PLASMA.cyan, 0.9]], { animation: [beat('scaleX', 0.92, 1.1, 250), beat('scaleY', 1.06, 0.94, 250)] }),
    drop('chama-interna', 'Chama interna', 78, 17, [[0, PLASMA.blue, 0], [0.5, PLASMA.cyan, 0.8], [1, '#ffffff', 1]], { animation: [beat('scaleX', 1.1, 0.9, 200)] }),
    shape({ id: 'nucleo-disparo', name: 'Núcleo', parentId, durationMs, x: 3 }, { primitive: 'ellipse', widthPx: 26, heightPx: 17, fill: 'radial', fillGradient: gradient([0, '#ffffff', 1], [0.6, PLASMA.white, 1], [1, PLASMA.white, 0]) }),
    ...([-1, 1] as const).map((side, i): Layer =>
      shape(
        { id: `espiral-${i + 1}`, name: `Espiral ${i + 1}`, parentId, durationMs, blend: 'add', x: -6, scaleY: 0.5, rotationDeg: 0, animation: [track('rotationDeg', [0, i * 180], [durationMs, i * 180 + side * 360 * Math.round(durationMs / 250)])] },
        { primitive: 'arc', radiusPx: 36, innerRadiusPx: 32.5, startDeg: 0, sweepDeg: 130, fill: 'linear', fillGradient: gradient([0, PLASMA.cyan, 0], [1, '#ffffff', 0.9]) },
      ),
    ),
  ].map((layer) => ({ ...layer, parentId })) as Layer[];
}

const wake = (parentId: string, durationMs: number, speed: number): Layer => ({
  ...emitter(
    { id: 'centelhas', name: 'Centelhas da cauda', durationMs, blend: 'add', x: -18 },
    {
      shape: 'glow', ratePerSecond: 46, maxParticles: 60, lifeMs: 340, lifeVariation: 0.4, speedPxPerS: speed, speedVariation: 0.45, directionDeg: 180, spreadDeg: 34, spawnRadiusPx: 9,
      sizeOverLife: curve([0, 9], [1, 1]), colorOverLife: ramp([[0, PLASMA.white], [0.5, PLASMA.cyan], [1, PLASMA.deep]]), opacityOverLife: curve([0, 1], [1, 0]),
    },
  ),
  parentId,
});

function projectile(): Project {
  return effect('projetil-energetico', 'Projétil energético', 1000, 12, [
    group({ id: 'projetil', name: 'Projétil', x: 30 }),
    ...boltLayers('projetil', 1000),
    wake('projetil', 1000, 230),
  ], { width: 320, height: 192 });
}

/** Charge, launch, flight and impact in one timeline, each stage a group. */
function shot(): Project {
  const { body, light } = impactLayers(980, 'impacto', 105);
  const flight = [track('x', [500, -170, 'in'], [980, 165])];
  const shift = (layers: readonly Layer[], startMs: number, durationMs: number) =>
    layers.map((layer) => (layer.type === 'group' ? layer : { ...layer, startMs, durationMs }));
  return effect('disparo-completo', 'Disparo completo', 1800, 77, [
    group({ id: 'carga', name: 'Carga', x: -170 }),
    halo({ id: 'carga-brilho', name: 'Brilho da carga', durationMs: 520, blend: 'add' }, { color: PLASMA.blue, opacity: 0.8, radiusStartPx: 12, radiusEndPx: 70, fadeInMs: 200, fadeOutMs: 40 }),
    ...[0, 160, 320].map((delay, i): Layer =>
      shape(
        { id: `anel-carga-${i + 1}`, name: `Anel que fecha ${i + 1}`, startMs: delay, durationMs: 260, blend: 'add', animation: [track('radiusPx', [0, 74, 'in'], [250, 6]), track('strokeWidthPx', [0, 1], [250, 6]), track('strokeOpacity', [0, 0], [120, 0.9], [250, 0.4])] },
        { primitive: 'circle', fill: 'none', strokeEnabled: true, strokeColor: PLASMA.cyan },
      ),
    ),
    shape({ id: 'semente', name: 'Semente', durationMs: 510, animation: [track('radiusPx', [0, 0, 'in'], [500, 15])] }, { primitive: 'circle', fill: 'radial', fillGradient: gradient([0, '#ffffff', 1], [0.6, PLASMA.white, 1], [1, PLASMA.white, 0]) }),
    shape(
      { id: 'clarao-disparo', name: 'Clarão do disparo', startMs: 500, durationMs: 150, blend: 'add', scaleY: 0.6, animation: [track('radiusPx', [0, 30, 'outStrong'], [60, 88, 'in'], [140, 40]), track('opacity', [40, 1], [140, 0])] },
      { primitive: 'star', sides: 6, innerRadiusPx: 18, fill: 'radial', fillGradient: gradient([0, '#ffffff', 1], [0.5, PLASMA.cyan, 0.8], [1, PLASMA.blue, 0]) },
    ),
    group({ id: 'voo', name: 'Voo', x: -170, animation: [...flight] }),
    ...shift(boltLayers('voo', 1000), 500, 480),
    { ...wake('voo', 480, 120), startMs: 500 },
    group({ id: 'impacto', name: 'Impacto', x: 172 }),
    ...body,
    ...light,
  ].map((layer, i) => (i > 0 && i < 7 ? { ...layer, parentId: 'carga' } : layer)) as Layer[], { width: 640, height: 320 });
}

export interface Example {
  readonly project: Project;
  /** Instants for the gallery. */
  readonly shownMs: readonly number[];
  readonly shows: string;
}

export const EXAMPLES: readonly Example[] = [
  { project: fragments(), shownMs: [80, 180, 300, 450, 620, 800], shows: 'Fragmentos opacos que cobrem o fundo, com rastro aditivo de cor, largura e faixas próprias' },
  { project: star(), shownMs: [17, 60, 110, 180, 250, 330], shows: 'Formas com raio, rotação e opacidade animados; contorno que se separa do corpo' },
  { project: wave(), shownMs: [20, 80, 160, 280, 420, 560], shows: 'Anéis em expansão exata de raiz quadrada, achatados por um grupo' },
  { project: impact(), shownMs: [17, 60, 130, 230, 350, 480], shows: 'Estilhaços facetados e luz em dois grupos com pontos de composição' },
  { project: projectile(), shownMs: [50, 200, 350, 500, 700, 900], shows: 'Corpo em formas livres com pulsação cíclica, sem emenda ao repetir' },
  { project: shot(), shownMs: [200, 450, 540, 760, 1000, 1160], shows: 'Carga, disparo, voo e impacto na mesma timeline, um grupo por etapa' },
];
