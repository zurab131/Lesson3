import { defineConfig } from 'vitest/config';
import { oldWebView } from './tests/e2e/old-webview';

export default defineConfig({
  plugins: [oldWebView()],
  // Разработка: сама игра здесь, комнаты — на соседнем порту (npm run server).
  server: { proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } } },
  build: { target: 'chrome80', cssTarget: 'chrome80', assetsInlineLimit: 0 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
