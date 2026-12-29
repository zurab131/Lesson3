// Обязательный набор серии. Сами проверки общие, здесь только то, как играть в «Судоку».
import type { Page } from '@playwright/test';
import { canonTests } from '../../src/canon/tests';
import { freeGame } from '../../src/levels';

const { givens, solution } = freeGame(4, 0);
const blanks = givens.flatMap((v, c) => (v ? [] : [c]));

canonTests({
  async start(page: Page) {
    await page.goto('/');
    await page.locator('.splash').tap();
    await page.locator('.menu .button', { hasText: /^Играть/ }).tap();
    await page.locator('.tier').nth(4).tap();
  },
  async mistake(page, n) {
    const cell = blanks[n]!;
    // Та же ошибка второй раз: цифру сначала стирают.
    await page.locator(`[data-cell="${cell}"]`).tap();
    await page.locator('[data-key="10"]').tap();
    await page.locator(`[data-key="${(solution[cell]! % 9) + 1}"]`).tap();
  },
  async finishHint(page) {
    const main = page.locator('.advice .primary');
    for (let last = false; !last; ) {
      last = (await main.textContent())!.startsWith('Поставить');
      await main.tap();
    }
  },
});
