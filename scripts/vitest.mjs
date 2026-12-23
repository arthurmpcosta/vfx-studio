// Windows terminals may start in "c:\…" while Node resolves modules as "C:\…".
// Vitest then loads its runner twice and every suite fails before the first
// assertion, so start it from the canonical spelling of this folder.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';

const root = realpathSync.native(process.cwd());
const { status } = spawnSync(
  process.execPath,
  [join(root, 'node_modules', 'vitest', 'vitest.mjs'), ...process.argv.slice(2)],
  { cwd: root, stdio: 'inherit' },
);
process.exit(status ?? 1);
