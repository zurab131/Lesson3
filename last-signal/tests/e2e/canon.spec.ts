import { expect } from '@playwright/test';
import { canonTests } from '../../src/canon/tests';
import { openLevel, seed } from './helpers';

canonTests({
  // Большое поле: на нём хватает ходов на десяток советов подряд.
  async start(page) {
    await seed(page, { done: 92, settings: { language: 'ru' } });
    await openLevel(page, 92);
  },
  async mistake() {
    // Сердечек в игре нет, пока владелец не выбрал правило: см. DECISIONS.md.
    throw new Error('в этой игре ошибиться ходом нельзя');
  },
  async finishHint(page) {
    await page.locator('.advice .primary').tap();
    await page.locator('.advice .primary').tap();
    await expect(page.locator('.hint-button')).toBeVisible();
  },
});
