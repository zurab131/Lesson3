import type { Page } from '@playwright/test';
import { canonTests } from '../../src/canon/tests';

/** На этом уровне первые семь советов — пары, поэтому советы видно подряд. */
const LEVEL = 25;

canonTests({
  start: async (page: Page) => {
    await page.goto('/');
    await page.evaluate((count) => {
      const progress = Object.fromEntries(Array.from({ length: count }, (_, i) => [i, { bestMs: 60_000, clean: true }]));
      localStorage.setItem('CapacitorStorage.progress', JSON.stringify(progress));
      localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ reduceMotion: true, language: 'ru' }));
    }, LEVEL);
    await page.reload();
    await page.locator('.splash').tap();
    await page.locator('.menu .button').first().tap();
    await page.locator('.level').nth(LEVEL).tap();
  },
  mistake: () => Promise.reject(new Error('в «Десятке» ошибиться парой нельзя, решение владельца по статье 98')),
  finishHint: async (page: Page) => {
    await page.locator('.advice .primary').tap();
    await page.locator('.advice .primary').tap();
  },
});
