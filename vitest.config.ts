import { defineConfig } from 'vitest/config';

export default defineConfig({
  // No test takes two seconds on its own; the rest is room for a busy computer.
  test: { environment: 'node', include: ['tests/unit/**/*.test.ts'], testTimeout: 20_000 },
});
