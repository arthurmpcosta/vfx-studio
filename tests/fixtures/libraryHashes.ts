import { createHash } from 'node:crypto';
import { toSchemaV2 } from '../../src/model/migrate';
import { TRAIL_MATERIAL_FIELDS, type Project } from '../../src/model/project';
import { canonicalProject } from '../../src/persistence/projectJson';
import type { Preset } from '../../src/presets/catalog';

/** Written by `npm run gallery` together with the thumbnails. */
export const THUMBNAIL_HASHES = 'tests/fixtures/library-thumbnails.json';

/**
 * A preset that uses nothing of schema 3 is hashed as it was in schema 2, keys in the same
 * order: a new schema alone does not change the picture.
 */
function asWritten(project: Project): object {
  if (!toSchemaV2(canonicalProject(project)).ok) return project;
  const without = (source: object, names: readonly string[]) =>
    Object.fromEntries(Object.entries(source).filter(([name]) => !names.includes(name)));
  const layers = project.layers.map((layer) => ({
    ...without(layer, ['parentId', 'opacity', 'locked', 'animation']),
    properties: without(layer.properties, Object.keys(TRAIL_MATERIAL_FIELDS)),
  }));
  return { ...project, schemaVersion: 2, layers };
}

/** What the thumbnail depends on. */
export function thumbnailHash({ project, thumbnailMs }: Preset): string {
  return createHash('sha256').update(JSON.stringify([thumbnailMs, asWritten(project)])).digest('hex').slice(0, 16);
}
