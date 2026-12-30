import { defineConfig } from 'vitest/config';
import { oldWebView } from './tests/e2e/old-webview';

export default defineConfig({
  plugins: [oldWebView()],
  build: { target: 'chrome80', cssTarget: 'chrome80', assetsInlineLimit: 0 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
