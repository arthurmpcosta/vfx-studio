import type { ValidationIssue } from '../model/fields';
import type {
  Asset,
  EmitterProperties,
  HaloProperties,
  Layer,
  LayerCommon,
  Project,
  SpriteProperties,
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
      readonly patch: Partial<EmitterProperties> | Partial<HaloProperties> | Partial<SpriteProperties>;
    }
  /** Draws the new layer right above `aboveId`, or on top of all. */
  | { readonly type: 'addLayer'; readonly layer: Layer; readonly aboveId?: string }
  | { readonly type: 'removeLayer'; readonly layerId: string }
  /** `by` positions in drawing order: positive moves it towards the top. */
  | { readonly type: 'moveLayer'; readonly layerId: string; readonly by: number }
  | { readonly type: 'addAsset'; readonly asset: Asset }
  | { readonly type: 'asset'; readonly assetId: string; readonly patch: AssetPatch }
  | { readonly type: 'removeAsset'; readonly assetId: string };

/** Layers that point to an asset, even emitters currently showing a shape instead. */
export function assetUsers(project: Project, assetId: string): readonly Layer[] {
  return project.layers.filter((layer) => layer.type !== 'halo' && layer.properties.assetId === assetId);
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
    case 'addLayer': {
      const below = layers.findIndex((layer) => layer.id === command.aboveId);
      return { ...project, layers: layers.toSpliced(below < 0 ? layers.length : below + 1, 0, command.layer) };
    }
    case 'removeLayer':
      return { ...project, layers: layers.filter((layer) => layer.id !== command.layerId) };
    case 'moveLayer': {
      const from = layers.findIndex((layer) => layer.id === command.layerId);
      if (from < 0) return project;
      const to = Math.min(layers.length - 1, Math.max(0, from + command.by));
      return { ...project, layers: layers.toSpliced(from, 1).toSpliced(to, 0, layers[from]!) };
    }
    case 'addAsset':
      return { ...project, assets: [...assets, command.asset] };
    case 'asset':
      return editedAsset(project, command.assetId, command.patch);
    case 'removeAsset':
      return { ...project, assets: assets.filter((asset) => asset.id !== command.assetId) };
  }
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

/** Refusals that deserve a clearer message than the validation would give. */
function refusal(project: Project, command: Command): ValidationIssue | null {
  if (command.type === 'removeLayer' && project.layers.length === 1) {
    return { path: 'layers', message: 'o projeto precisa de pelo menos uma camada' };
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
