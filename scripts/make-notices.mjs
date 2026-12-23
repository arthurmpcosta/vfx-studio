// Writes the licences of the packages that end up in the build. Vite copies the file
// from public/ into dist/, so any copy of the build carries them. Run after changing
// dependencies: npm run notices
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const NOTICES_FILE = 'public/THIRD-PARTY-NOTICES.txt';

/** Packages with only type declarations leave nothing in the build. */
const TYPES_ONLY = /node_modules\/@(types|webgpu\/types)/;

export function buildNotices() {
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const sections = Object.entries(packages)
    .filter(([path, entry]) => path && !entry.dev && !TYPES_ONLY.test(path))
    .map(([path, entry]) => {
      const file = readdirSync(path).find((name) => /^licen[sc]e(\.|$)/i.test(name));
      if (!file) throw new Error(`${path} has no licence file`);
      const name = path.replace(/^.*node_modules\//, '');
      const text = readFileSync(`${path}/${file}`, 'utf8').replace(/\r\n/g, '\n').trim();
      return `${name} ${entry.version} (${entry.license})\n\n${text}`;
    });
  const intro =
    'VFX Studio is distributed under the MIT License. Its build includes the packages\n' +
    'below, which keep their own licences.';
  return `${[intro, ...sections].join(`\n\n${'-'.repeat(80)}\n\n`)}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(NOTICES_FILE, buildNotices());
