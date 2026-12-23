import { createHash } from 'node:crypto';
import type { Preset } from '../../src/presets/catalog';

/** Written by `npm run gallery` together with the thumbnails. */
export const THUMBNAIL_HASHES = 'tests/fixtures/library-thumbnails.json';

/** What the thumbnail depends on. */
export function thumbnailHash({ project, thumbnailMs }: Preset): string {
  return createHash('sha256').update(JSON.stringify([thumbnailMs, project])).digest('hex').slice(0, 16);
}
