import { defineConfig } from '@playwright/test';

// No device presets: they would replace the browser's real user agent.
const viewport = { width: 1440, height: 900 };

/** Installed Chrome and Edge, not the bundled Chromium: CP-001 asks for real browsers. */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 6,
  forbidOnly: true,
  // Tracing slows every test; to investigate one: npm run test:e2e -- --trace retain-on-failure
  use: { baseURL: 'http://127.0.0.1:5176', screenshot: 'only-on-failure' },
  projects: [
    { name: 'chrome', use: { channel: 'chrome', viewport } },
    { name: 'edge', use: { channel: 'msedge', viewport } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5176',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
