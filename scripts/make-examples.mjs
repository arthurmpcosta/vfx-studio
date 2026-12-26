// Writes examples/v0.3/ from tests/fixtures/advanced.ts: npm run examples [-- <module> <folder>]
// The module exports EXAMPLES, a list of { project }.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

const [module = 'tests/fixtures/advanced.ts', folder = 'examples/v0.3'] = process.argv.slice(2);
const vite = await createServer({
  root: realpathSync.native(process.cwd()),
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  appType: 'custom',
  logLevel: 'warn',
  optimizeDeps: { noDiscovery: true },
});
try {
  const { EXAMPLES } = await vite.ssrLoadModule(`/${module}`);
  const { projectFileName, serializeProject } = await vite.ssrLoadModule('/src/persistence/projectJson.ts');
  mkdirSync(folder, { recursive: true });
  for (const { project } of EXAMPLES) {
    const file = join(folder, projectFileName(project));
    writeFileSync(file, serializeProject(project));
    console.log(`${file}: ${project.layers.length} camadas`);
  }
} finally {
  await vite.close();
}
