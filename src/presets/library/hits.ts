import { curve, halo, ramp, smooth } from '../build';
import type { Preset } from '../catalog';
import { burst, image, preset, solo } from './kit';

const ENTRY = { category: 'strikes', family: 'Pancada' } as const;

const ROCK_DUST = {
  ...image('smoke'),
  spawnRadiusPx: 34,
  lifeMs: 1050,
  lifeVariation: 0.15,
  speedPxPerS: 145,
  speedVariation: 0.6,
  rotationVariationDeg: 360,
  spinDegPerS: 26,
  spinVariation: 2,
  sizeOverLife: smooth([0, 34], [0.35, 86], [1, 112]),
  sizeVariation: 0.35,
  colorOverLife: ramp([[0, '#c2a488'], [0.5, '#7d6a5e'], [1, '#463e3c']]),
  opacityOverLife: curve([0, 0.75], [0.5, 0.45], [1, 0]),
} as const;

export const HITS: readonly Preset[] = [
  preset({
    ...ENTRY,
    id: 'impacto-leve',
    name: 'Impacto leve',
    nameEn: 'Light Impact',
    variation: 'Leve',
    description: 'Estrela seca e brilhante, para golpes rápidos.',
    construction: 'Duas estrelas da mesma imagem, uma branca e uma laranja maior, estouram em poucos quadros. Um anel fino e traços curtos mostram a força para fora.',
    tags: ['soco', 'golpe', 'estrela', 'rápido', 'hit'],
    thumbnailMs: 85,
    canvas: { width: 384, height: 384 },
    durationMs: 340,
    seed: 201,
    layers: [
      solo(
        { id: 'estrela-laranja', name: 'Estrela laranja', blend: 'add' },
        {
          ...image('star'),
          lifeMs: 230,
          rotationDeg: 18,
          sizeOverLife: smooth([0, 90], [0.3, 290], [1, 230]),
          colorOverLife: ramp([[0, '#ffc84a'], [1, '#ff4a1a']]),
          opacityOverLife: curve([0, 1], [0.45, 0.85], [1, 0]),
        },
      ),
      solo(
        { id: 'anel', name: 'Anel fino', blend: 'add', startMs: 30 },
        {
          shape: 'ring',
          lifeMs: 230,
          sizeOverLife: smooth([0, 70], [1, 250]),
          colorOverLife: ramp([[0, '#ffe7a6'], [1, '#ff7a2a']]),
          opacityOverLife: curve([0, 0.6], [1, 0]),
        },
      ),
      burst({ id: 'tracos', name: 'Traços de força', blend: 'add' }, 11, {
        shape: 'spark',
        orientation: 'velocity',
        spawnRadiusPx: 14,
        lifeMs: 210,
        lifeVariation: 0.35,
        speedPxPerS: 520,
        speedVariation: 0.35,
        sizeOverLife: curve([0, 40], [1, 6]),
        sizeVariation: 0.4,
        colorOverLife: ramp([[0, '#ffffff'], [0.5, '#ffd76a'], [1, '#ff6a1f']]),
        opacityOverLife: curve([0, 1], [0.6, 0.9], [1, 0]),
      }),
      solo(
        { id: 'estrela-branca', name: 'Estrela branca', blend: 'add' },
        {
          ...image('star'),
          lifeMs: 150,
          rotationDeg: -14,
          sizeOverLife: smooth([0, 60], [0.35, 190], [1, 90]),
          colorOverLife: ramp([[0, '#ffffff'], [1, '#fff0b8']]),
          opacityOverLife: curve([0, 1], [0.6, 1], [1, 0]),
        },
      ),
    ],
  }),
  preset({
    ...ENTRY,
    id: 'impacto-esmagador',
    name: 'Impacto esmagador',
    nameEn: 'Crushing Impact',
    variation: 'No chão',
    description: 'Golpe que racha o chão, levanta pedras e espalha poeira.',
    construction: 'Linhas que encolhem anunciam o golpe. Depois, tudo nasce no mesmo ponto do chão: rachaduras e onda achatadas pela Escala Y, pedras com gravidade e poeira para os dois lados.',
    tags: ['martelo', 'golpe', 'chão', 'terremoto', 'pedras', 'poeira', 'pesado', 'hit'],
    thumbnailMs: 370,
    canvas: { width: 704, height: 512 },
    durationMs: 1950,
    seed: 202,
    layers: [
      solo(
        { id: 'rachadura', name: 'Rachadura', y: 118, scaleY: 0.36, startMs: 190 },
        {
          ...image('crack'),
          lifeMs: 1750,
          sizeOverLife: curve([0, 150], [0.06, 500], [1, 520]),
          colorOverLife: ramp([[0, '#3a241c'], [1, '#1c1412']]),
          opacityOverLife: curve([0, 1], [0.6, 0.9], [1, 0]),
        },
      ),
      solo(
        { id: 'rachadura-brasa', name: 'Brasa nas rachaduras', blend: 'add', y: 118, scaleY: 0.36, startMs: 190 },
        {
          ...image('crack'),
          lifeMs: 850,
          sizeOverLife: curve([0, 150], [0.12, 496], [1, 506]),
          colorOverLife: ramp([[0, '#fff0c0'], [0.3, '#ff9a3a'], [1, '#a31c0c']]),
          opacityOverLife: curve([0, 1], [0.4, 0.8], [1, 0]),
        },
      ),
      burst({ id: 'poeira-esquerda', name: 'Poeira à esquerda', x: -50, y: 104, startMs: 210 }, 15, {
        ...ROCK_DUST,
        directionDeg: 188,
        spreadDeg: 34,
      }),
      burst({ id: 'poeira-direita', name: 'Poeira à direita', x: 50, y: 104, startMs: 210 }, 15, {
        ...ROCK_DUST,
        directionDeg: -8,
        spreadDeg: 34,
      }),
      solo(
        { id: 'onda', name: 'Onda no chão', blend: 'add', y: 118, scaleY: 0.32, startMs: 195 },
        {
          shape: 'ring',
          lifeMs: 460,
          sizeOverLife: curve([0, 80], [0.4, 470], [1, 640]),
          colorOverLife: ramp([[0, '#fff2cc'], [1, '#ff7a30']]),
          opacityOverLife: curve([0, 0.9], [1, 0]),
        },
      ),
      burst({ id: 'pedras', name: 'Pedras', y: 108, startMs: 190 }, 22, {
        ...image('rock'),
        spawnRadiusPx: 46,
        lifeMs: 640,
        lifeVariation: 0.15,
        speedPxPerS: 420,
        speedVariation: 0.25,
        directionDeg: -90,
        spreadDeg: 84,
        accelYPxPerS2: 1050,
        rotationVariationDeg: 360,
        spinDegPerS: 380,
        spinVariation: 2,
        sizeOverLife: curve([0, 34], [1, 26]),
        sizeVariation: 0.6,
        colorOverLife: ramp([[0, '#e0b893'], [0.3, '#a68871'], [1, '#6d5a50']]),
        opacityOverLife: curve([0, 1], [0.68, 1], [1, 0]),
      }),
      solo(
        { id: 'estrela', name: 'Estrela do golpe', blend: 'add', y: 86, startMs: 185 },
        {
          ...image('star'),
          lifeMs: 260,
          sizeOverLife: smooth([0, 150], [0.25, 326], [1, 260]),
          colorOverLife: ramp([[0, '#ffffff'], [0.4, '#ffd070'], [1, '#ff5a1a']]),
          opacityOverLife: curve([0, 1], [0.4, 0.9], [1, 0]),
        },
      ),
      halo(
        { id: 'clarao', name: 'Clarão', blend: 'add', y: 90, startMs: 180, durationMs: 300 },
        { color: '#ffb868', opacity: 1, radiusStartPx: 120, radiusEndPx: 215, fadeInMs: 0, fadeOutMs: 290 },
      ),
      solo(
        { id: 'antecipacao', name: 'Antecipação', blend: 'add', y: 90 },
        {
          ...image('rays'),
          lifeMs: 200,
          sizeOverLife: curve([0, 320], [1, 40]),
          colorOverLife: ramp([[0, '#ffb070'], [1, '#ffffff']]),
          opacityOverLife: curve([0, 0], [0.5, 0.7], [1, 1]),
        },
      ),
    ],
  }),
];
