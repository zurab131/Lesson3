import { expect } from '@playwright/test';
import { canonTests } from '../../src/canon/tests';
import { centers, openLevel, seed, touch, wrongSteps } from './helpers';

canonTests({
  // Большое поле: на нём хватает ходов на десяток советов подряд.
  async start(page) {
    await seed(page, { done: 92, settings: { language: 'ru' } });
    await openLevel(page, 92);
  },
  // От станции в соседнюю клетку, куда её линия не идёт. Если ход предлагают вернуть, возвращаем.
  async mistake(page, n) {
    const c = await centers(page);
    await (await touch(page)).drag(wrongSteps(92)[n]!.map((cell) => c[cell]!));
    await expect(page.locator('.advice, .sheet')).toHaveCount(1);
    if (await page.locator('.advice').count()) await page.locator('.advice .primary').tap();
  },
  async finishHint(page) {
    await page.locator('.advice .primary').tap();
    await page.locator('.advice .primary').tap();
    await expect(page.locator('.hint-button')).toBeVisible();
  },
});
