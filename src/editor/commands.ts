import type { ValidationIssue } from '../model/fields';
import { groupExtent, isLocked, layerStretch } from '../model/hierarchy';
import {
  LIMITS,
  type AnimatedField,
  type Asset,
  type EmitterProperties,
  type GroupLayer,
  type GroupProperties,
  type HaloProperties,
  type Keyframe,
  type Layer,
  type LayerCommon,
  type Project,
  type ShapeProperties,
  type SpriteProperties,
} from '../model/project';
import { validateProject, type ValidationResult } from '../model/validate';

export type AssetPatch = Partial<Pick<Asset, 'name' | 'author' | 'license' | 'filter' | 'frames'>>;

/** Every project edit goes through one of these. */
export type Command =
  | { readonly type: 'project'; readonly patch: Partial<Pick<Project, 'durationMs' | 'loop' | 'seed'>> }
  | { readonly type: 'metadata'; readonly patch: Partial<Project['metadata']> }
  | { readonly type: 'canvas'; readonly patch: Partial<Project['canvas']> }
  | { readonly type: 'layer'; readonly layerId: string; readonly patch: Partial<LayerCommon> }
  | {
      readonly type: 'layerProperties';
      readonly layerId: string;
      readonly patch:
        | Partial<EmitterProperties>
        | Partial<HaloProperties>
        | Partial<SpriteProperties>
        | Partial<ShapeProperties>
        | Partial<GroupProperties>;
    }
  /** Keyframes of one property; an empty list gives the fixed value back. */
  | { readonly type: 'track'; readonly layerId: string; readonly property: AnimatedField; readonly keys: readonly Keyframe[] }
  /** Draws the new layer right above `aboveId`, or on top of all. Above a group means inside it, on top. */
  | { readonly type: 'addLayer'; readonly layer: Layer; readonly aboveId?: string }
  /** Copies of a layer and of what it contains, right above it. */
  | { readonly type: 'duplicateLayer'; readonly layerId: string; readonly copies: readonly Layer[] }
  /** Another effect on top of this one, all or nothing; `durationMs` is the least it needs. */
  | {
      readonly type: 'addEffect';
      readonly layers: readonly Layer[];
      readonly assets: readonly Asset[];
      readonly durationMs: number;
    }
  /** With everything inside, if it is a group. */
  | { readonly type: 'removeLayer'; readonly layerId: string }
  /** `by` positions among the layers of the same group: positive moves it towards the top. */
  | { readonly type: 'moveLayer'; readonly layerId: string; readonly by: number }
  /** Puts layers of the same group into a new one, where the topmost of them was. */
  | { readonly type: 'group'; readonly layerIds: readonly string[]; readonly group: GroupLayer }
  /** Removes a group and keeps its layers, without what the group did to them. */
  | { readonly type: 'ungroup'; readonly layerId: string }
  /** On top inside another group; out of its group, right above it. `null` is outside any group. */
  | { readonly type: 'reparent'; readonly layerId: string; readonly parentId: string | null }
  /** Moves a group in time: its layers and keyframes together, so that the first starts at `startMs`. */
  | { readonly type: 'moveGroup'; readonly layerId: string; readonly startMs: number }
  | { readonly type: 'addAsset'; readonly asset: Asset }
  | { readonly type: 'asset'; readonly assetId: string; readonly patch: AssetPatch }
  | { readonly type: 'removeAsset'; readonly assetId: string };

/** Layers that point to an asset, even emitters currently showing a shape instead. */
export function assetUsers(project: Project, assetId: string): readonly Layer[] {
  return project.layers.filter((layer) => 'assetId' in layer.properties && layer.properties.assetId === assetId);
}

function edited(project: Project, command: Command): unknown {
  const { layers, assets } = project;
  switch (command.type) {
    case 'project':
      return { ...project, ...command.patch };
    case 'metadata':
      return { ...project, metadata: { ...project.metadata, ...command.patch } };
    case 'canvas':
      return { ...project, canvas: { ...project.canvas, ...command.patch } };
    case 'layer':
    case 'layerProperties':
      return {
        ...project,
        layers: layers.map((layer) => {
          if (layer.id !== command.layerId) return layer;
          return command.type === 'layer'
            ? { ...layer, ...command.patch }
            : { ...layer, properties: { ...layer.properties, ...command.patch } };
        }),
      };
    case 'track':
      return {
        ...project,
        layers: layers.map((layer) => (layer.id === command.layerId ? withTrack(layer, command.property, command.keys) : layer)),
      };
    case 'addLayer': {
      const above = layers.find((layer) => layer.id === command.aboveId);
      const end = above ? layerStretch(layers, above.id)!.end : layers.length;
      const parentId = above?.type === 'group' ? above.id : (above?.parentId ?? null);
      return { ...project, layers: layers.toSpliced(end, 0, { ...command.layer, parentId }) };
    }
    case 'duplicateLayer': {
      const end = layerStretch(layers, command.layerId)?.end ?? layers.length;
      return { ...project, layers: layers.toSpliced(end, 0, ...command.copies) };
    }
    case 'addEffect':
      return {
        ...project,
        durationMs: Math.max(project.durationMs, command.durationMs),
        assets: [...assets, ...command.assets],
        layers: [...layers, ...command.layers],
      };
    case 'removeLayer': {
      const stretch = layerStretch(layers, command.layerId);
      return stretch ? { ...project, layers: layers.toSpliced(stretch.start, stretch.end - stretch.start) } : project;
    }
    case 'moveLayer':
      return { ...project, layers: moved(layers, command.layerId, command.by) };
    case 'group':
      return { ...project, layers: grouped(layers, command.layerIds, command.group) };
    case 'ungroup': {
      const group = layers.find((layer) => layer.id === command.layerId);
      if (group?.type !== 'group') return project;
      return {
        ...project,
        layers: layers
          .filter((layer) => layer !== group)
          .map((layer) => (layer.parentId === group.id ? { ...layer, parentId: group.parentId } : layer)),
      };
    }
    case 'reparent':
      return { ...project, layers: reparented(layers, command.layerId, command.parentId) };
    case 'moveGroup': {
      const stretch = layerStretch(layers, command.layerId);
      const extent = groupExtent(layers, command.layerId);
      if (!stretch || !extent) return project;
      const inside = layers.slice(stretch.start, stretch.end);
      // The keyframes of a group may start before its first layer; nothing goes below zero.
      const by = Math.max(command.startMs - extent.startMs, -Math.min(...inside.map((layer) => layer.startMs)));
      return {
        ...project,
        layers: layers.map((layer) => (inside.includes(layer) ? { ...layer, startMs: layer.startMs + by } : layer)),
      };
    }
    case 'addAsset':
      return { ...project, assets: [...assets, command.asset] };
    case 'asset':
      return editedAsset(project, command.assetId, command.patch);
    case 'removeAsset':
      return { ...project, assets: assets.filter((asset) => asset.id !== command.assetId) };
  }
}

function withTrack(layer: Layer, property: AnimatedField, keys: readonly Keyframe[]): Layer {
  const at = layer.animation.findIndex((track) => track.property === property);
  const track = keys.length > 0 ? [{ property, keys }] : [];
  return { ...layer, animation: layer.animation.toSpliced(at < 0 ? layer.animation.length : at, at < 0 ? 0 : 1, ...track) };
}

/** Changes place with its siblings; each takes along everything inside it. */
function moved(layers: readonly Layer[], id: string, by: number): readonly Layer[] {
  const layer = layers.find((item) => item.id === id);
  if (!layer) return layers;
  const siblings = layers.filter((item) => item.parentId === layer.parentId);
  const from = siblings.indexOf(layer);
  const to = Math.min(siblings.length - 1, Math.max(0, from + by));
  const order = siblings.toSpliced(from, 1).toSpliced(to, 0, layer);
  const stretches = order.map((item) => layerStretch(layers, item.id)!);
  const start = Math.min(...stretches.map((stretch) => stretch.start));
  const sorted = stretches.flatMap((stretch) => layers.slice(stretch.start, stretch.end));
  return layers.toSpliced(start, sorted.length, ...sorted);
}

function grouped(layers: readonly Layer[], ids: readonly string[], group: GroupLayer): readonly Layer[] {
  const chosen = layers.filter((layer) => ids.includes(layer.id));
  const top = chosen.at(-1);
  if (!top) return layers;
  const inside = chosen.flatMap(({ id }) => {
    const { start, end } = layerStretch(layers, id)!;
    return layers.slice(start, end).map((layer) => (layer.id === id ? { ...layer, parentId: group.id } : layer));
  });
  const members = new Set(inside.map((layer) => layer.id));
  const { end } = layerStretch(layers, top.id)!;
  return [
    ...layers.slice(0, end).filter((layer) => !members.has(layer.id)),
    { ...group, parentId: top.parentId },
    ...inside,
    ...layers.slice(end),
  ];
}

function reparented(layers: readonly Layer[], id: string, parentId: string | null): readonly Layer[] {
  const stretch = layerStretch(layers, id);
  if (!stretch) return layers;
  const [layer, ...inside] = layers.slice(stretch.start, stretch.end) as [Layer, ...Layer[]];
  // Going into itself would lose the layers; the validation refuses the unknown group.
  const rest = layers.toSpliced(stretch.start, stretch.end - stretch.start);
  const former = layers.find((item) => item.id === layer.parentId);
  const beside = former && former.parentId === parentId ? former.id : parentId;
  const end = beside === null ? rest.length : (layerStretch(rest, beside)?.end ?? rest.length);
  return rest.toSpliced(end, 0, { ...layer, parentId }, ...inside);
}

function editedAsset(project: Project, assetId: string, patch: AssetPatch): unknown {
  const old = project.assets.find((asset) => asset.id === assetId);
  if (!old) return project;
  const oldLast = old.frames.length - 1;
  const newLast = (patch.frames ?? old.frames).length - 1;
  return {
    ...project,
    assets: project.assets.map((asset) => (asset === old ? { ...asset, ...patch } : asset)),
    // Sprites that played to the end keep doing so with the new frames.
    layers: project.layers.map((layer) =>
      layer.type === 'sprite' && layer.properties.assetId === assetId && layer.properties.lastFrame === oldLast
        ? { ...layer, properties: { ...layer.properties, lastFrame: newLast } }
        : layer,
    ),
  };
}

/**
 * The locked layer a command would change, if any. Hiding, showing and unlocking are always
 * possible, and so is reordering what surrounds a locked layer.
 */
function lockedTarget({ layers }: Project, command: Command): Layer | undefined {
  const locked = (layer: Layer | undefined) => layer !== undefined && isLocked(layers, layer);
  const find = (id: string | null | undefined) => layers.find((layer) => layer.id === id);
  const anyInside = (id: string) => {
    const stretch = layerStretch(layers, id);
    return stretch ? layers.slice(stretch.start, stretch.end).find(locked) : undefined;
  };
  const first = (...found: (Layer | undefined)[]) => found.find(locked);
  switch (command.type) {
    case 'layer':
      return Object.keys(command.patch).every((key) => key === 'locked' || key === 'visible')
        ? undefined
        : first(find(command.layerId));
    case 'layerProperties':
    case 'track':
    case 'moveLayer':
      return first(find(command.layerId));
    case 'addLayer':
      return first(find(find(command.aboveId)?.type === 'group' ? command.aboveId : find(command.aboveId)?.parentId));
    case 'duplicateLayer':
      return first(find(find(command.layerId)?.parentId));
    case 'removeLayer':
    case 'moveGroup':
      return anyInside(command.layerId);
    case 'ungroup':
      return first(find(command.layerId), ...layers.filter((layer) => layer.parentId === command.layerId));
    case 'group':
      return first(...layers.filter((layer) => command.layerIds.includes(layer.id)));
    case 'reparent':
      return first(find(command.layerId), find(command.parentId));
    default:
      return undefined;
  }
}

/** Refusals that deserve a clearer message than the validation would give. */
function refusal(project: Project, command: Command): ValidationIssue | null {
  const locked = lockedTarget(project, command);
  if (locked) return { path: 'layers', message: `“${locked.name}” está bloqueada` };
  if (command.type === 'removeLayer') {
    const stretch = layerStretch(project.layers, command.layerId);
    if (stretch && stretch.end - stretch.start === project.layers.length) {
      return { path: 'layers', message: 'o projeto precisa de pelo menos uma camada' };
    }
  }
  if (command.type === 'group') {
    const chosen = project.layers.filter((layer) => command.layerIds.includes(layer.id));
    if (new Set(chosen.map((layer) => layer.parentId)).size !== 1) {
      return { path: 'layers', message: 'só é possível agrupar camadas que estejam no mesmo grupo' };
    }
  }
  if (command.type === 'addEffect') {
    const count = project.layers.length + command.layers.length;
    if (count > LIMITS.layers) {
      return { path: 'layers', message: `o projeto ficaria com ${count} camadas, e o limite é ${LIMITS.layers}` };
    }
  }
  if (command.type === 'removeAsset') {
    const users = assetUsers(project, command.assetId);
    if (users.length > 0) {
      const names = users.map((layer) => `“${layer.name}”`).join(', ');
      return { path: 'assets', message: `o recurso está em uso por ${names}` };
    }
  }
  return null;
}

/** Pure; the result passes the same validation as an imported file. */
export function applyCommand(project: Project, command: Command): ValidationResult {
  const issue = refusal(project, command);
  return issue ? { ok: false, issues: [issue] } : validateProject(edited(project, command));
}
