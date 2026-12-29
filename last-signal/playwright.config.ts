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
  webServer: {
    command:
      'vite build --mode e2e --outDir dist-e2e && vite preview --outDir dist-e2e --port 4173 --strictPort',
    port: 4173,
    reuseExistingServer: false,
  },
});
