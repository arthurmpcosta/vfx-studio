import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { toSchemaV2 } from '../../src/model/migrate';
import { canonicalProject, parseProject, projectFileName, serializeProject } from '../../src/persistence/projectJson';
import { FIRST_PRESETS } from '../../src/presets/first';
import { EXAMPLES } from '../fixtures/advanced';

/**
 * `examples/` holds the first presets as saved by V0.1B, in schema 2. They must open as the
 * presets of today, and going back to schema 2 must give the same bytes.
 */
it.each(FIRST_PRESETS)('examples/ matches preset $name', ({ project }) => {
  const text = readFileSync(`examples/${projectFileName(project)}`, 'utf8');
  expect(parseProject(text)).toEqual({ ok: true, project, migratedFrom: 2 });
  const older = toSchemaV2(canonicalProject(project));
  expect(older.ok && `${JSON.stringify(older.document, null, 2)}\n`).toBe(text);
});

it.each(EXAMPLES)('examples/v0.3/ holds $project.metadata.name as npm run examples writes it', ({ project }) => {
  const text = readFileSync(`examples/v0.3/${projectFileName(project)}`, 'utf8');
  expect(text).toBe(serializeProject(project));
  expect(parseProject(text)).toMatchObject({ ok: true });
});
