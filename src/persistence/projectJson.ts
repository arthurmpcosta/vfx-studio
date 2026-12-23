import { LIMITS, type Project } from '../model/project';
import { openProject, type OpenResult } from '../model/migrate';
import { validateProject } from '../model/validate';

/**
 * Validation rebuilds the project with a canonical key order, so equal projects always
 * produce equal files, and an invalid project can never be written.
 */
export function canonicalProject(project: Project): Project {
  const result = validateProject(project);
  if (!result.ok) {
    const { path, message } = result.issues[0]!;
    throw new Error(`Projeto inválido em "${path}": ${message}`);
  }
  return result.project;
}

/** Human-readable, self-contained JSON. */
export function serializeProject(project: Project): string {
  return `${JSON.stringify(canonicalProject(project), null, 2)}\n`;
}

/**
 * Parses and validates untrusted text, converting older versions. Never throws and
 * never returns partial data. Images are decoded later, by the caller.
 */
export function parseProject(text: string): OpenResult {
  if (text.length > LIMITS.documentLength) {
    return { ok: false, issues: [{ path: '', message: 'arquivo maior que o limite de 20 MB' }] };
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, issues: [{ path: '', message: 'o arquivo não contém JSON válido' }] };
  }
  return openProject(data);
}

/** Safe on every system: only a–z, 0–9 and "-". */
export function fileSlug(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'efeito';
}

export function projectFileName(project: Project, extension: 'vfx.json' | 'vfxproj' = 'vfx.json'): string {
  return `${fileSlug(project.metadata.name)}.${extension}`;
}
