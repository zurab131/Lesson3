import { expect, type Page } from '@playwright/test';
import { canonTests } from '../../src/canon/tests';

/** Сердечек в морском бое пока нет: статья 98, решает владелец. Остальной общий набор проверяется полностью. */
canonTests({
  async start(page: Page) {
    await page.goto('/');
    await page.locator('.splash').tap();
    await page.getByRole('button', { name: 'Играть с роботом' }).tap();
    await page.locator('.tier').first().tap();
    await page.getByRole('button', { name: 'В бой' }).tap();
    await expect(page.locator('.status')).toContainText('Ваш ход', { timeout: 20_000 });
  },
  mistake: async () => undefined,
  async finishHint(page: Page) {
    await page.getByRole('button', { name: 'Почему?' }).tap();
    await page.getByRole('button', { name: 'Выстрелить' }).tap();
    // Попали — ход остаётся, промахнулись — ждём робота.
    await expect(page.locator('.status')).toHaveClass(/mine/, { timeout: 25_000 });
  },
});
