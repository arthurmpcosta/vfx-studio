import { EMITTER_DEFAULTS, HALO_DEFAULTS, LAYER_DEFAULTS, SPRITE_DEFAULTS } from '../model/defaults';
import type { ColorRamp, CurveInterpolation, HexColor, ValueCurve } from '../model/fields';
import {
  SCHEMA_VERSION,
  SIMULATION_HZ,
  type Asset,
  type EmitterProperties,
  type HaloProperties,
  type Layer,
  type LayerCommon,
  type SpriteProperties,
} from '../model/project';

/** Short notation for the layers, curves and images of the presets. */
export type Common = { readonly id: string; readonly name: string } & Partial<LayerCommon>;

export function emitter(common: Common, properties: Partial<EmitterProperties>): Layer {
  return { ...LAYER_DEFAULTS, ...common, type: 'emitter', properties: { ...EMITTER_DEFAULTS, ...properties } };
}

export function halo(common: Common, properties: Partial<HaloProperties>): Layer {
  return { ...LAYER_DEFAULTS, ...common, type: 'halo', properties: { ...HALO_DEFAULTS, ...properties } };
}

export function sprite(common: Common, properties: Partial<SpriteProperties> & { readonly assetId: string }): Layer {
  return { ...LAYER_DEFAULTS, ...common, type: 'sprite', properties: { ...SPRITE_DEFAULTS, ...properties } };
}

/** `curve([0, 10], [0.3, 40], [1, 0])`: pairs of life position and value. */
export function curve(...points: readonly (readonly [t: number, value: number])[]): ValueCurve {
  return { interpolation: 'linear', keys: points.map(([t, value]) => ({ t, value })) };
}

export function smooth(...points: readonly (readonly [t: number, value: number])[]): ValueCurve {
  return { ...curve(...points), interpolation: 'smooth' };
}

export function ramp(
  points: readonly (readonly [t: number, color: HexColor])[],
  interpolation: CurveInterpolation = 'linear',
): ColorRamp {
  return { interpolation, keys: points.map(([t, color]) => ({ t, color })) };
}

export function asset(
  id: string,
  name: string,
  filter: Asset['filter'],
  image: Pick<Asset, 'width' | 'height' | 'frames' | 'data'>,
): Asset {
  return { id, name, author: 'VFX Studio', license: 'Original do projeto', filter, mime: 'image/png', ...image };
}

export const BASE = {
  schemaVersion: SCHEMA_VERSION,
  canvas: { width: 512, height: 512 },
  loop: true,
  simulationHz: SIMULATION_HZ,
  assets: [],
} as const;
