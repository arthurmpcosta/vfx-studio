// Writes interop/v2/: the published fixture, the conformance vectors and the list of files a
// consumer copies, with their hashes. Run after changing any of those files: npm run interop
// The rest of interop/ is version 1, frozen; nothing writes it.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createServer } from 'vite';

// The sources are TypeScript with extensionless imports; Vite resolves them as in the editor.
const vite = await createServer({
  root: realpathSync.native(process.cwd()),
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  appType: 'custom',
  logLevel: 'warn',
  optimizeDeps: { noDiscovery: true },
});
try {
  const { writeInterop } = await vite.ssrLoadModule('/tests/fixtures/interop.ts');
  await writeInterop((path, data) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, data);
    console.log(`${path} (${data.length} bytes)`);
  });
} finally {
  await vite.close();
}
