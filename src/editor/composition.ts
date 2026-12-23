import { EMITTER_DEFAULTS, HALO_DEFAULTS, LAYER_DEFAULTS, SPRITE_DEFAULTS } from '../model/defaults';
import type { Asset, Layer, Project } from '../model/project';
import { t } from './strings';

export type NewLayer = { readonly type: 'emitter' | 'halo' } | { readonly type: 'sprite'; readonly asset: Asset };

/** Short, readable and unique among the given IDs. Layer IDs also seed the randomness. */
export function newId(prefix: string, used: readonly { readonly id: string }[]): string {
  for (;;) {
    const id = `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
    if (!used.some((item) => item.id === id)) return id;
  }
}

/** "Halo", then "Halo 2", "Halo 3"… */
export function uniqueName(base: string, used: readonly { readonly name: string }[]): string {
  const taken = new Set(used.map((item) => item.name));
  const stem = base.slice(0, 55);
  let name = stem;
  for (let i = 2; taken.has(name); i++) name = `${stem} ${i}`;
  return name;
}

/** A visible starting point that spans most of the project. */
export function createLayer(project: Project, kind: NewLayer): Layer {
  const { layers, durationMs } = project;
  const base = kind.type === 'sprite' ? kind.asset.name : t.layerTypes[kind.type];
  const common = {
    ...LAYER_DEFAULTS,
    id: newId(kind.type, layers),
    name: uniqueName(base, layers),
    durationMs: Math.max(10, Math.round(durationMs * 0.75)),
  };
  switch (kind.type) {
    case 'emitter':
      return { ...common, type: 'emitter', blend: 'add', properties: { ...EMITTER_DEFAULTS, shape: 'glow' } };
    case 'halo':
      return { ...common, type: 'halo', blend: 'add', properties: HALO_DEFAULTS };
    case 'sprite': {
      const { id: assetId, frames } = kind.asset;
      return { ...common, type: 'sprite', properties: { ...SPRITE_DEFAULTS, assetId, lastFrame: frames.length - 1 } };
    }
  }
}

/** The copy gets its own ID and therefore its own random dispersion. */
export function duplicateLayer(project: Project, layer: Layer): Layer {
  return {
    ...layer,
    id: newId(layer.type, project.layers),
    name: uniqueName(`${layer.name.replace(/ cópia( \d+)?$/, '')} cópia`, project.layers),
  };
}
