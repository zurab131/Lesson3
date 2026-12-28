import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: { target: 'chrome80', cssTarget: 'chrome80', assetsInlineLimit: 0 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
