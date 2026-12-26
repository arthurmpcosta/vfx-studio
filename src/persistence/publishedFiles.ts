import { PUBLICATION_FILES, readPublication, type Publication } from '../interop/publication';
import { readRecipe, sameList, type RecipeEffect } from '../interop/recipe';
import type { ValidationIssue } from '../model/fields';
import { sha256, type Bytes } from './bytes';

/** Room for 32 images of 256 frames each, the most a recipe can list. */
const MAX_JSON_BYTES = 4 * 1024 * 1024;

export type PublishedResult =
  | { readonly ok: true; readonly publication: Publication; readonly effect: RecipeEffect }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

export function parseJsonFile(files: ReadonlyMap<string, Bytes>, name: string): { value: unknown } | { issue: ValidationIssue } {
  const bytes = files.get(name);
  if (!bytes) return { issue: { path: name, message: 'arquivo ausente' } };
  if (bytes.length > MAX_JSON_BYTES) return { issue: { path: name, message: 'arquivo grande demais' } };
  try {
    return { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) };
  } catch {
    return { issue: { path: name, message: 'não contém JSON válido' } };
  }
}

/**
 * Checks the files of one revision against its manifest: nothing missing, changed or
 * undeclared. All or nothing; never rejects. Paths are relative to the revision's folder,
 * and problems inside a document look like `recipe.json#layers[0].blend`.
 *
 * `source.vfxproj` may be left out, since playing an effect does not need it. When it is
 * present, `unpackPublication` is what checks its content.
 */
export async function readPublishedFiles(files: ReadonlyMap<string, Bytes>): Promise<PublishedResult> {
  const fail = (...issues: ValidationIssue[]): PublishedResult => ({ ok: false, issues });
  const inside = (file: string, issues: readonly ValidationIssue[]) =>
    fail(...issues.map(({ path, message }) => ({ path: path ? `${file}#${path}` : file, message })));

  const { manifest, recipe, source } = PUBLICATION_FILES;
  const document = parseJsonFile(files, manifest);
  if ('issue' in document) return fail(document.issue);
  const read = readPublication(document.value);
  if (!read.ok) return inside(manifest, read.issues);
  const { publication } = read;

  const declared = new Set<string>([manifest, recipe, source, ...publication.resources.map(({ file }) => file)]);
  for (const name of files.keys()) {
    if (!declared.has(name)) return fail({ path: name, message: 'arquivo não declarado no manifesto' });
  }
  const recipeBytes = files.get(recipe);
  if (!recipeBytes) return fail({ path: recipe, message: 'arquivo ausente' });
  if ((await sha256(recipeBytes)) !== publication.recipe.sha256) {
    return fail({ path: recipe, message: 'o conteúdo não corresponde ao manifesto' });
  }
  for (const { file, bytes, sha256: expected } of publication.resources) {
    const data = files.get(file);
    if (!data) return fail({ path: file, message: 'arquivo ausente' });
    if (data.length !== bytes || (await sha256(data)) !== expected) {
      return fail({ path: file, message: 'o conteúdo não corresponde ao manifesto' });
    }
  }

  const content = parseJsonFile(files, recipe);
  if ('issue' in content) return fail(content.issue);
  const images = new Map(publication.resources.map(({ file }) => [file, files.get(file)!]));
  const result = readRecipe(content.value, images);
  if (!result.ok) return inside(recipe, result.issues);
  const { formatVersion, requires } = result.effect;
  if (formatVersion !== publication.recipe.formatVersion || !sameList(requires, publication.compatibility.requires)) {
    return fail({ path: `${manifest}#compatibility.requires`, message: 'não corresponde à receita' });
  }
  const used = new Set(result.effect.assets.map(({ file }) => file));
  const unused = publication.resources.find(({ file }) => !used.has(file));
  if (unused) return fail({ path: unused.file, message: 'a receita não usa este recurso' });
  return { ok: true, publication, effect: result.effect };
}
