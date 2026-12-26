import {
  EMITTER_DEFAULTS,
  GROUP_DEFAULTS,
  HALO_DEFAULTS,
  LAYER_DEFAULTS,
  SHAPE_DEFAULTS,
  SPRITE_DEFAULTS,
} from '../model/defaults';
import { sameJson } from '../model/equality';
import { layerStretch } from '../model/hierarchy';
import type { Asset, GroupLayer, Layer, Project } from '../model/project';
import type { Command } from './commands';
import { t } from './strings';

export type NewLayer =
  | { readonly type: 'emitter' | 'halo' | 'shape' }
  | { readonly type: 'sprite'; readonly asset: Asset };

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
    case 'shape':
      return { ...common, type: 'shape', properties: SHAPE_DEFAULTS };
    case 'sprite': {
      const { id: assetId, frames } = kind.asset;
      return { ...common, type: 'sprite', properties: { ...SPRITE_DEFAULTS, assetId, lastFrame: frames.length - 1 } };
    }
  }
}

/** An empty group; the command that adds it says which layers go inside. */
export function createGroup({ layers }: Project): GroupLayer {
  return {
    ...LAYER_DEFAULTS,
    id: newId('grupo', layers),
    name: uniqueName(t.layerTypes.group, layers),
    type: 'group',
    properties: GROUP_DEFAULTS,
  };
}

/** Copies of layers with new IDs and names, keeping who is inside whom. */
function copyLayers(sources: readonly Layer[], used: readonly Layer[], rename: (name: string) => string): Layer[] {
  const copies: Layer[] = [];
  const ids = new Map<string, string>();
  for (const source of sources) {
    const known = [...used, ...copies];
    const id = newId(source.type === 'group' ? 'grupo' : source.type, known);
    ids.set(source.id, id);
    const parentId = ids.get(source.parentId ?? '') ?? source.parentId;
    copies.push({ ...source, id, parentId, name: uniqueName(rename(source.name), known) });
  }
  return copies;
}

/**
 * Command that adds a copy of another effect, with its own IDs and names. Images the project
 * already has, with the same frames, are shared instead of repeated.
 */
export function addEffectCommand(project: Project, source: Project): Extract<Command, { type: 'addEffect' }> {
  const assets: Asset[] = [];
  const assetIds = new Map<string, string>();
  for (const asset of source.assets) {
    const known = [...project.assets, ...assets];
    const same = known.find(
      ({ data, filter, frames }) => data === asset.data && filter === asset.filter && sameJson(frames, asset.frames),
    );
    if (!same) assets.push({ ...asset, id: newId('imagem', known), name: uniqueName(asset.name, known) });
    assetIds.set(asset.id, (same ?? assets.at(-1)!).id);
  }
  const layers = copyLayers(source.layers, project.layers, (name) => name).map((layer) => {
    if (layer.type !== 'emitter' && layer.type !== 'sprite') return layer;
    const assetId = assetIds.get(layer.properties.assetId ?? '') ?? null;
    return { ...layer, properties: { ...layer.properties, assetId } } as Layer;
  });
  return { type: 'addEffect', layers, assets, durationMs: source.durationMs };
}

/**
 * Command that copies a layer, or a whole group. Each copy gets its own ID and therefore its
 * own random dispersion.
 */
export function duplicateCommand({ layers }: Project, { id }: Layer): Extract<Command, { type: 'duplicateLayer' }> {
  const { start, end } = layerStretch(layers, id)!;
  const sources = layers.slice(start, end);
  const copyName = (name: string) => `${name.replace(/ cópia( \d+)?$/, '')} cópia`;
  // Inside a copied group the names that tell the parts apart are kept, with a number.
  const copies = copyLayers(sources, layers, (name) => (name === sources[0]!.name ? copyName(name) : name));
  return { type: 'duplicateLayer', layerId: id, copies };
}
