import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Where version 1 of the contract was fixed. Consumers run a copy of this code. */
export const CONTRACT_V1_COMMIT = 'a69cd162a6cb8ce87538595f6e6869d35064c70d';

/**
 * Folder with the source code of that commit, read from the history of this repository. It
 * is extracted once, outside `node_modules` so that the tests can compile it.
 */
function originalSource(): string {
  const folder = resolve('.cache', `contract-v1-${CONTRACT_V1_COMMIT.slice(0, 7)}`);
  if (existsSync(folder)) return folder;
  const partial = `${folder}-${process.pid}`;
  mkdirSync(partial, { recursive: true });
  try {
    const archive = join(partial, 'src.tar');
    execFileSync('git', ['archive', '--format=tar', `--output=${archive}`, CONTRACT_V1_COMMIT, 'src']);
    execFileSync('tar', ['-xf', 'src.tar'], { cwd: partial });
    rmSync(archive);
    renameSync(partial, folder);
  } catch (error) {
    rmSync(partial, { recursive: true, force: true });
    // Another test file may have finished first.
    if (!existsSync(folder)) {
      throw new Error(`o commit ${CONTRACT_V1_COMMIT} é necessário e não pôde ser lido (clone incompleto?)`, { cause: error });
    }
  }
  return folder;
}

/** A module of the original code, with the types of the current one. */
export async function original<T>(path: string): Promise<T> {
  return (await import(/* @vite-ignore */ pathToFileURL(join(originalSource(), 'src', path)).href)) as T;
}
