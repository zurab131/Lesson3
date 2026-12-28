import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Разработка: сама игра здесь, комнаты — на соседнем порту (npm run server).
  server: { proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } } },
  build: { target: 'chrome80', cssTarget: 'chrome80', assetsInlineLimit: 0 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
