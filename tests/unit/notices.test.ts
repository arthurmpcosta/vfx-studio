import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
// @ts-expect-error plain script without type declarations
import { buildNotices, NOTICES_FILE } from '../../scripts/make-notices.mjs';

it('the third-party notices match the installed packages (npm run notices)', () => {
  expect(readFileSync(NOTICES_FILE as string, 'utf8')).toBe((buildNotices as () => string)());
});
