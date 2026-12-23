import { defineConfig } from '@playwright/test';

// No device presets: they would replace the browser's real user agent.
const viewport = { width: 1440, height: 900 };

/**
 * Smoke test, captures and performance measurements for docs/evidence, against the
 * production build. One worker: nothing may compete with the timing. Headless by default; the
 * measurement needs a visible window and only runs through `npm run measure`.
 */
export default defineConfig({
  testDir: './tests/evidence',
  workers: 1,
  timeout: 60_000,
  use: { baseURL: 'http://127.0.0.1:4176', headless: true },
  projects: [
    { name: 'chrome', use: { channel: 'chrome', viewport } },
    { name: 'edge', use: { channel: 'msedge', viewport } },
  ],
  webServer: {
    command: 'npm run preview',
    url: 'http://127.0.0.1:4176',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
