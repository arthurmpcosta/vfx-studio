import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function imports(folder: string): { file: string; from: string }[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => /\.tsx?$/.test(name))
    .flatMap((name) => {
      const file = join(folder, name);
      const matches = readFileSync(file, 'utf8').matchAll(/\bfrom\s+'([^']+)'|\bimport\s*\(?\s*'([^']+)'/g);
      return Array.from(matches, (match) => ({ file, from: (match[1] ?? match[2])! }));
    });
}

/** Complements tsconfig.core.json, which compiles these folders without DOM types. */
describe('architecture boundaries', () => {
  it.each(['src/model', 'src/core', 'src/interop', 'src/presets'])('%s has no external or outer-layer imports', (folder) => {
    const found = imports(folder);
    expect(found.length).toBeGreaterThan(0);
    const forbidden = found.filter(
      ({ from }) => !from.startsWith('.') || /\/(editor|renderer|persistence|export)\//.test(from),
    );
    expect(forbidden).toEqual([]);
  });

  it.each(['plan', 'metadata', 'recipe'])('export/%s only depends on the model, the core and the recipe contract', (name) => {
    const forbidden = imports('src/export')
      .filter(({ file }) => file.endsWith(`${name}.ts`))
      .filter(({ from }) => !/^\.\.\/(core|interop|model)\/|^\.\/(plan|metadata)$/.test(from));
    expect(forbidden).toEqual([]);
  });

  it('the renderer does not know React or the editor', () => {
    const forbidden = imports('src/renderer').filter(({ from }) => /react|\/editor\//.test(from));
    expect(forbidden).toEqual([]);
  });
});
