import { defineConfig } from '@playwright/test';

/** ROOMS=cloud: та же игра и те же проверки, но комнаты ведёт сервер для Cloudflare на своём движке. */
const cloud = process.env.ROOMS === 'cloud';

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
    command: cloud
      ? 'vite build --mode e2e --outDir dist-e2e && npm run cloud'
      : 'vite build --mode e2e --outDir dist-e2e && vite build --ssr server/index.ts --outDir dist-server && node dist-server/index.js',
    env: { PORT: '4173', STATIC_DIR: 'dist-e2e', WRANGLER_SEND_METRICS: 'false' },
    port: 4173,
    reuseExistingServer: false,
  },
});
