// CPU costs of the simulation and of an edit, in Node, without a browser:
//   npm run bench -- <output.json> [--projects <folder>]
// `--projects` also writes the scenarios and presets as project files.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { createServer } from 'vite';

const [output] = process.argv.slice(2);
const at = process.argv.indexOf('--projects');
const vite = await createServer({
  root: realpathSync.native(process.cwd()),
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  appType: 'custom',
  logLevel: 'warn',
  optimizeDeps: { noDiscovery: true },
});
try {
  if (at > 0) {
    const { advancedScenarios, sharedScenarios } = await vite.ssrLoadModule('/tests/bench/scenarios.ts');
    const { PRESETS } = await vite.ssrLoadModule('/src/presets/presets.ts');
    mkdirSync(process.argv[at + 1], { recursive: true });
    const all = { ...sharedScenarios(), ...advancedScenarios(), ...Object.fromEntries(PRESETS.map(({ id, project }) => [`biblioteca-${id}`, project])) };
    for (const [name, project] of Object.entries(all)) {
      writeFileSync(`${process.argv[at + 1]}/${name}.vfx.json`, JSON.stringify(project));
    }
  }
  const { measureAll } = await vite.ssrLoadModule('/tests/bench/core.ts');
  const report = {
    measuredAt: new Date().toISOString(),
    environment: `Node ${process.version}, ${os.cpus()[0].model.trim()}, ${os.type()} ${os.release()}`,
    unit: 'ms',
    scenarios: measureAll(),
  };
  const text = `${JSON.stringify(report, null, 2)}\n`;
  if (output && !output.startsWith('--')) writeFileSync(output, text);
  console.log(text);
} finally {
  await vite.close();
}
