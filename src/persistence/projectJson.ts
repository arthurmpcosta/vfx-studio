import { LIMITS, type Project } from '../model/project';
import { validateProject, type ValidationResult } from '../model/validate';

/**
 * Human-readable, self-contained JSON. Validation rebuilds the project with a
 * canonical key order, so equal projects always produce equal text, and an invalid
 * project can never be written.
 */
export function serializeProject(project: Project): string {
  const result = validateProject(project);
  if (!result.ok) {
    const { path, message } = result.issues[0]!;
    throw new Error(`Projeto inválido em "${path}": ${message}`);
  }
  return `${JSON.stringify(result.project, null, 2)}\n`;
}

/** Parses and validates untrusted text; never throws and never returns partial data. */
export function parseProject(text: string): ValidationResult {
  if (text.length > LIMITS.documentLength) {
    return { ok: false, issues: [{ path: '', message: 'arquivo maior que o limite de 1 MB' }] };
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, issues: [{ path: '', message: 'o arquivo não contém JSON válido' }] };
  }
  return validateProject(data);
}

export function projectFileName(project: Project): string {
  const slug = project.metadata.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'efeito'}.vfx.json`;
}
