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
    actionTimeout: 8000,
  },
  webServer: {
    command:
      'vite build --mode e2e --outDir dist-e2e && vite preview --outDir dist-e2e --port 4173 --strictPort',
    port: 4173,
    // Уже собранную игру можно раздать самому и гонять части набора параллельно.
    reuseExistingServer: !!process.env.E2E_SERVER,
  },
});
