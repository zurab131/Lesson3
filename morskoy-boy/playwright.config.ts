import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 393, height: 780 },
    hasTouch: true,
    isMobile: true,
    locale: 'ru-RU',
  },
  // Настоящий сервер комнат, он же отдаёт игру.
  webServer: {
    command: 'vite build --mode e2e --outDir dist-e2e && vite build --ssr server/index.ts --outDir dist-server && node dist-server/index.js',
    env: { PORT: '4173', STATIC_DIR: 'dist-e2e' },
    port: 4173,
    reuseExistingServer: false,
  },
});
