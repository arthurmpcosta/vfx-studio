import type {
  EmitterProperties,
  HaloProperties,
  LayerCommon,
  Project,
} from '../model/project';
import { validateProject, type ValidationResult } from '../model/validate';

/** Every project edit goes through one of these. */
export type Command =
  | { readonly type: 'project'; readonly patch: Partial<Pick<Project, 'durationMs' | 'loop' | 'seed'>> }
  | { readonly type: 'metadata'; readonly patch: Partial<Project['metadata']> }
  | { readonly type: 'canvas'; readonly patch: Partial<Project['canvas']> }
  | { readonly type: 'layer'; readonly layerId: string; readonly patch: Partial<LayerCommon> }
  | {
      readonly type: 'layerProperties';
      readonly layerId: string;
      readonly patch: Partial<EmitterProperties> | Partial<HaloProperties>;
    };

function edited(project: Project, command: Command): unknown {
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
        layers: project.layers.map((layer) => {
          if (layer.id !== command.layerId) return layer;
          return command.type === 'layer'
            ? { ...layer, ...command.patch }
            : { ...layer, properties: { ...layer.properties, ...command.patch } };
        }),
      };
  }
}

/** Pure; the result passes the same validation as an imported file. */
export function applyCommand(project: Project, command: Command): ValidationResult {
  return validateProject(edited(project, command));
}
