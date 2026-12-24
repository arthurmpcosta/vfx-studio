import type { HexColor } from '../../model/fields';
import type { EmitterProperties } from '../../model/project';
import { curve, halo, ramp, smooth } from '../build';
import type { Preset } from '../catalog';
import { burst, flipbook, image, preset, solo, stream } from './kit';

const ENTRY = { category: 'energy', family: 'Feixes' } as const;

const CYAN = ramp([[0, '#ffffff'], [0.3, '#7fe9ff'], [1, '#1f6dff']]);
const SOLAR = ramp([[0, '#ffffff'], [0.3, '#ffe07a'], [1, '#ff5a2a']]);

/**
 * A fast particle whose trail is the bright core: it shoots out from the source and, when
 * the persistence runs out, leaves from the source to the target.
 */
const ribbon = (reachPx: number, lifeMs: number, holdMs: number): Partial<EmitterProperties> => ({
  shape: 'glow',
  speedPxPerS: (reachPx * 1000) / lifeMs,
  lifeMs,
  trailEnabled: true,
  trailMs: holdMs,
  trailLengthPx: 2048,
  trailWidth: 1,
  trailTaper: 0,
  trailFade: 0,
  trailOpacity: 1,
});

/**
 * Wide body made of large overlapping glows, so that the ends of the beam stay round.
 * Emitting 120 per second gives one per simulation step, which keeps the body even.
 */
const flow = (reachPx: number, sizePx: number, opacity: number, colors: readonly [HexColor, HexColor]) => ({
  shape: 'glow' as const,
  lifeMs: 260,
  lifeVariation: 0,
  speedPxPerS: (reachPx * 1000) / 260,
  speedVariation: 0,
  directionDeg: 0,
  spreadDeg: 0,
  sizeOverLife: curve([0, sizePx * 0.8], [0.15, sizePx], [1, sizePx]),
  sizeVariation: 0.12,
  colorOverLife: ramp([[0, colors[0]], [1, colors[1]]]),
  opacityOverLife: curve([0, opacity], [1, opacity]),
});

export const BEAMS: readonly Preset[] = [
  preset({
    ...ENTRY,
    id: 'feixe-de-energia',
    name: 'Feixe de energia',
    nameEn: 'Energy Beam',
    variation: 'Estável',
    description: 'Feixe reto e limpo, com ponto de contato brilhante.',
    construction: 'Núcleo luminoso, envelope energético, partículas direcionais e dissipação progressiva. O núcleo é o rastro de uma partícula veloz: a Persistência define quanto tempo ele fica aceso. O envelope é um fluxo de brilhos grandes sobrepostos.',
    tags: ['energia', 'laser', 'raio', 'feixe', 'magia', 'rastro', 'linha'],
    thumbnailMs: 800,
    canvas: { width: 832, height: 320 },
    durationMs: 1650,
    seed: 1101,
    layers: [
      stream({ id: 'envelope', name: 'Envelope energético', blend: 'add', x: -310, startMs: 180, durationMs: 940 }, 120,
        flow(620, 104, 0.26, ['#1f7dff', '#2f9dff']),
      ),
      flipbook(
        { id: 'fluxo', name: 'Fluxo de energia', blend: 'add', x: -310, scaleX: 1.94, scaleY: 1.1, startMs: 320, durationMs: 860 },
        'beam',
        { tint: '#58d4ff', opacity: 0.7, anchorX: 0, fadeInMs: 90, fadeOutMs: 220, framesPerSecond: 24 },
      ),
      solo(
        { id: 'nucleo', name: 'Núcleo luminoso', blend: 'add', x: -310, startMs: 180 },
        {
          ...ribbon(620, 160, 960),
          sizeOverLife: curve([0, 34], [1, 34]),
          colorOverLife: ramp([[0, '#ffffff'], [1, '#e4fbff']]),
          opacityOverLife: curve([0, 1], [1, 1]),
        },
      ),
      stream({ id: 'particulas', name: 'Partículas direcionais', blend: 'add', x: -300, startMs: 220, durationMs: 800 }, 70, {
        shape: 'spark',
        orientation: 'velocity',
        spawnRadiusPx: 26,
        lifeMs: 520,
        lifeVariation: 0.3,
        speedPxPerS: 820,
        speedVariation: 0.2,
        directionDeg: 0,
        spreadDeg: 5,
        sizeOverLife: curve([0, 24], [0.4, 40], [1, 8]),
        sizeVariation: 0.5,
        colorOverLife: CYAN,
        opacityOverLife: curve([0, 0], [0.2, 1], [0.8, 0.8], [1, 0]),
      }),
      stream({ id: 'respingos', name: 'Respingos do contato', blend: 'add', x: 308, startMs: 330, durationMs: 850 }, 80, {
        shape: 'spark',
        orientation: 'velocity',
        spawnRadiusPx: 10,
        lifeMs: 240,
        lifeVariation: 0.4,
        speedPxPerS: 290,
        speedVariation: 0.5,
        directionDeg: 180,
        spreadDeg: 210,
        sizeOverLife: curve([0, 26], [1, 5]),
        sizeVariation: 0.4,
        colorOverLife: CYAN,
        opacityOverLife: curve([0, 1], [1, 0]),
      }),
      halo(
        { id: 'fonte', name: 'Brilho da fonte', blend: 'add', x: -310, durationMs: 1220 },
        { color: '#b8ecff', opacity: 1, radiusStartPx: 54, radiusEndPx: 92, fadeInMs: 170, fadeOutMs: 200, pulseAmount: 0.25, pulseHz: 12 },
      ),
      halo(
        { id: 'contato', name: 'Brilho do contato', blend: 'add', x: 306, startMs: 320, durationMs: 1050 },
        { color: '#d8f8ff', opacity: 1, radiusStartPx: 72, radiusEndPx: 90, fadeInMs: 40, fadeOutMs: 260, pulseAmount: 0.3, pulseHz: 16 },
      ),
    ],
  }),
  preset({
    ...ENTRY,
    id: 'feixe-supremo',
    name: 'Feixe supremo',
    nameEn: 'Ultimate Beam',
    variation: 'Devastador',
    description: 'Carga longa e feixe colossal, com anéis, arcos e explosão.',
    construction: 'Dois fluxos de brilhos grandes, laranja e dourado, envolvem um núcleo branco feito de rastro. Anéis viajam pelo feixe, arcos o contornam e a explosão no alvo dura enquanto ele está aceso. Para um golpe mais curto, reduza a duração dos fluxos e a Persistência do núcleo.',
    tags: ['energia', 'laser', 'feixe', 'carga', 'explosão', 'supremo', 'canhão', 'rastro'],
    thumbnailMs: 1650,
    canvas: { width: 1024, height: 512 },
    durationMs: 3400,
    seed: 1102,
    layers: [
      stream({ id: 'linhas', name: 'Energia recolhida', blend: 'add', x: -350, durationMs: 700 }, 6, {
        ...image('rays'),
        lifeMs: 340,
        lifeVariation: 0,
        speedPxPerS: 0,
        rotationVariationDeg: 360,
        sizeOverLife: curve([0, 300], [1, 50]),
        sizeVariation: 0,
        colorOverLife: ramp([[0, '#ff7a2a'], [1, '#fff6d8']]),
        opacityOverLife: curve([0, 0], [0.4, 0.8], [1, 0.9]),
      }),
      stream({ id: 'corpo', name: 'Corpo laranja', blend: 'add', x: -350, startMs: 1000, durationMs: 1330 }, 120,
        flow(700, 330, 0.115, ['#ff5a1c', '#ff3a10']),
      ),
      stream({ id: 'camada-dourada', name: 'Camada dourada', blend: 'add', x: -350, startMs: 1000, durationMs: 1290 }, 120,
        flow(700, 210, 0.135, ['#ffd25a', '#ffb02a']),
      ),
      flipbook(
        { id: 'fluxo', name: 'Fluxo de energia', blend: 'add', x: -350, scaleX: 2.2, scaleY: 3.7, startMs: 1110, durationMs: 1300 },
        'beam',
        { tint: '#ff9a3a', opacity: 0.6, anchorX: 0, fadeInMs: 60, fadeOutMs: 260, framesPerSecond: 28 },
      ),
      solo(
        { id: 'nucleo', name: 'Núcleo branco', blend: 'add', x: -350, startMs: 1000 },
        {
          ...ribbon(700, 180, 1300),
          sizeOverLife: curve([0, 96], [1, 96]),
          colorOverLife: ramp([[0, '#ffffff'], [1, '#ffffff']]),
          opacityOverLife: curve([0, 1], [1, 1]),
        },
      ),
      stream({ id: 'aneis', name: 'Anéis de pressão', blend: 'add', x: -290, scaleX: 0.32, startMs: 1030, durationMs: 1250 }, 7, {
        shape: 'ring',
        lifeMs: 560,
        lifeVariation: 0,
        speedPxPerS: 2900,
        speedVariation: 0,
        directionDeg: 0,
        spreadDeg: 0,
        sizeOverLife: smooth([0, 210], [1, 400]),
        sizeVariation: 0.08,
        colorOverLife: SOLAR,
        opacityOverLife: curve([0, 0], [0.15, 0.7], [1, 0]),
      }),
      stream({ id: 'arcos', name: 'Arcos em volta', blend: 'add', scaleX: 2.1, startMs: 1100, durationMs: 1300 }, 30, {
        ...image('arc'),
        spawnRadiusPx: 110,
        lifeMs: 110,
        speedPxPerS: 0,
        rotationVariationDeg: 70,
        sizeOverLife: curve([0, 100], [1, 140]),
        sizeVariation: 0.4,
        colorOverLife: SOLAR,
        opacityOverLife: curve([0, 1], [1, 0]),
      }),
      stream({ id: 'explosao', name: 'Explosão no alvo', blend: 'add', x: 344, startMs: 1100, durationMs: 1330 }, 44, {
        ...image('blaze', 'life'),
        spawnRadiusPx: 44,
        lifeMs: 380,
        lifeVariation: 0.2,
        speedPxPerS: 120,
        speedVariation: 0.5,
        rotationVariationDeg: 360,
        sizeOverLife: smooth([0, 80], [0.4, 170], [1, 120]),
        sizeVariation: 0.3,
        colorOverLife: SOLAR,
        opacityOverLife: curve([0, 0], [0.15, 0.6], [1, 0]),
      }),
      halo(
        { id: 'clarao-do-alvo', name: 'Clarão do alvo', blend: 'add', x: 346, startMs: 1090, durationMs: 1650 },
        { color: '#ffe0a0', opacity: 1, radiusStartPx: 120, radiusEndPx: 158, fadeInMs: 40, fadeOutMs: 420, pulseAmount: 0.25, pulseHz: 13 },
      ),
      burst({ id: 'brasas', name: 'Brasas do fim', blend: 'add', startMs: 2380, scaleX: 2.6 }, 56, {
        shape: 'glow',
        spawnRadiusPx: 116,
        lifeMs: 800,
        lifeVariation: 0.25,
        speedPxPerS: 26,
        speedVariation: 0.7,
        accelYPxPerS2: -70,
        sizeOverLife: curve([0, 14], [1, 3]),
        sizeVariation: 0.6,
        colorOverLife: SOLAR,
        opacityOverLife: curve([0, 0], [0.15, 0.9], [1, 0]),
      }),
      halo(
        { id: 'carga', name: 'Esfera da carga', blend: 'add', x: -350, durationMs: 2480 },
        { color: '#ffd9a0', opacity: 1, radiusStartPx: 20, radiusEndPx: 160, fadeInMs: 250, fadeOutMs: 260, pulseAmount: 0.3, pulseHz: 15 },
      ),
      solo(
        { id: 'disparo', name: 'Clarão do disparo', blend: 'add', x: -350, startMs: 980 },
        {
          ...image('star'),
          lifeMs: 300,
          sizeOverLife: smooth([0, 100], [0.3, 310], [1, 200]),
          colorOverLife: ramp([[0, '#ffffff'], [1, '#ffa04a']]),
          opacityOverLife: curve([0, 1], [0.4, 0.9], [1, 0]),
        },
      ),
    ],
  }),
];
