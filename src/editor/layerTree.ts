import { layerGroups, layerStretch } from '../model/hierarchy';
import type { Layer } from '../model/project';

export interface TreeRow {
  readonly layer: Layer;
  /** Groups around it. */
  readonly depth: number;
  /** Only for groups: its layers are not listed. */
  readonly collapsed: boolean;
}

/**
 * Rows from top to bottom as the panels list them: what is drawn last comes first, and a
 * group right before its layers. The groups around the selected layer are always open.
 */
export function treeRows(layers: readonly Layer[], collapsed: ReadonlySet<string>, selectedId: string): readonly TreeRow[] {
  const inside = new Map<string | null, Layer[]>();
  for (const layer of layers) {
    const siblings = inside.get(layer.parentId);
    if (siblings) siblings.push(layer);
    else inside.set(layer.parentId, [layer]);
  }
  const selected = layers.find((layer) => layer.id === selectedId);
  const open = new Set(selected ? layerGroups(layers, selected).map((group) => group.id) : []);
  const rows: TreeRow[] = [];
  const list = (parentId: string | null, depth: number) => {
    for (const layer of (inside.get(parentId) ?? []).toReversed()) {
      const closed = layer.type === 'group' && collapsed.has(layer.id) && !open.has(layer.id);
      rows.push({ layer, depth, collapsed: closed });
      if (layer.type === 'group' && !closed) list(layer.id, depth + 1);
    }
  };
  list(null, 0);
  return rows;
}

/** Groups a layer can move into: any but itself, what it contains and the one it is in. */
export function possibleParents(layers: readonly Layer[], layer: Layer): readonly Layer[] {
  const { start, end } = layerStretch(layers, layer.id)!;
  return layers.filter(
    (item, index) => item.type === 'group' && item.id !== layer.parentId && (index < start || index >= end),
  );
}
