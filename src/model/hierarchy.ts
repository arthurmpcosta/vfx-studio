import type { Layer } from './project';

/** Position of a layer and of the first one after everything inside it. */
export interface Stretch {
  readonly start: number;
  readonly end: number;
}

/** The part of the list a layer occupies: a group with all it contains, or the layer alone. */
export function layerStretch(layers: readonly Layer[], id: string): Stretch | null {
  const start = layers.findIndex((layer) => layer.id === id);
  if (start < 0) return null;
  const inside = new Set([id]);
  let end = start + 1;
  while (end < layers.length && inside.has(layers[end]!.parentId ?? '')) inside.add(layers[end++]!.id);
  return { start, end };
}

/** The groups a layer is in, from the closest to the outermost. */
export function layerGroups(layers: readonly Layer[], layer: Layer): readonly Layer[] {
  const groups: Layer[] = [];
  let parentId = layer.parentId;
  while (parentId !== null) {
    const group = layers.find((item) => item.id === parentId);
    if (!group) break;
    groups.push(group);
    ({ parentId } = group);
  }
  return groups;
}

/** Locked by itself or by one of its groups. */
export function isLocked(layers: readonly Layer[], layer: Layer): boolean {
  return layer.locked || layerGroups(layers, layer).some((group) => group.locked);
}

/** When the layers of a group first start and last end; `null` for an empty group. */
export function groupExtent(layers: readonly Layer[], id: string): { readonly startMs: number; readonly endMs: number } | null {
  const stretch = layerStretch(layers, id);
  const inside = stretch ? layers.slice(stretch.start + 1, stretch.end).filter((layer) => layer.type !== 'group') : [];
  if (inside.length === 0) return null;
  return {
    startMs: Math.min(...inside.map((layer) => layer.startMs)),
    endMs: Math.max(...inside.map((layer) => layer.startMs + layer.durationMs)),
  };
}
