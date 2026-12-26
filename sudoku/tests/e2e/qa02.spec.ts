// Проверки по замечаниям QA-02. Каждая сначала падала на версии 0.1.2.
import { expect, test, type Page } from '@playwright/test';
import { freeGame } from '../../src/levels';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = ((run: () => void, ms?: number) => real(run, ms === 2000 ? 0 : ms)) as typeof window.setTimeout;
  });
});
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
async function mega(page: Page, language = 'ru') {
  await page.goto('/');
  await page.evaluate((l) => localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ language: l })), language);
  await page.reload();
  await page.locator('.menu .button', { hasText: /^(Играть|Play)/ }).tap();
  await page.locator('.tier').nth(4).tap();
  await expect(page.locator('.board')).toBeVisible();
}

test('QA-01: до первого хода время стоит на нуле, выбор клетки его не запускает', async ({ page }) => {
  await mega(page);
  await page.locator('.cell:not(.given)').first().tap();
  await page.waitForTimeout(2200);
  await expect(page.locator('#time')).toHaveText('0:00');
  await page.locator('[data-key="11"]').tap();
  await page.locator('[data-key="1"]').tap();
  await expect(page.locator('#time')).toHaveText('0:01', { timeout: 3000 });
});

for (const width of [320, 360, 393, 412, 600]) {
  for (const language of ['ru', 'en']) {
    test(`QA-02: подписи клавиш не слипаются, ${width} px, ${language}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 780 });
      await mega(page, language);
      const labels = await page.locator('.key.tool').evaluateAll((keys) =>
        keys.map((key) => {
          const span = key.querySelector('span')!;
          const range = document.createRange();
          range.selectNodeContents(span);
          const text = range.getBoundingClientRect();
          const box = key.getBoundingClientRect();
          return { name: span.textContent, left: text.left - box.left, right: box.right - text.right, x: text.left, end: text.right, font: parseFloat(getComputedStyle(span).fontSize), width: box.width, height: box.height, lines: range.getClientRects().length };
        }),
      );
      for (const [i, l] of labels.entries()) {
        expect(l.font, l.name!).toBeGreaterThanOrEqual(12);
        expect(l.lines).toBe(1);
        expect(l.height).toBeGreaterThanOrEqual(54);
        expect(Math.min(l.left, l.right), `${l.name}: поля до края клавиши`).toBeGreaterThanOrEqual(3);
        if (i > 0) expect(l.x - labels[i - 1]!.end, `${labels[i - 1]!.name} и ${l.name}: расстояние`).toBeGreaterThanOrEqual(12);
      }
      for (const w of await page.locator('.key').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().width))) expect(w).toBeGreaterThanOrEqual(40);
      if (width >= 360) {
        const cell = (await page.locator('.cell').first().boundingBox())!.width;
        expect(cell).toBeGreaterThanOrEqual(39);
      }
    });
  }
}

test('QA-03: заголовки набраны Unbounded 600 из файлов игры, текст — Inter', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const look = (q: string) => page.locator(q).first().evaluate((e) => [getComputedStyle(e).fontFamily.split(',')[0]!.replace(/["']/g, ''), getComputedStyle(e).fontWeight]);
  expect(await look('h1')).toEqual(['Unbounded', '600']);
  expect(await look('.hero p')).toEqual(['Inter', '600']);
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replace(/["']/g, '')} ${f.weight}`));
  expect(loaded).toContain('Unbounded 600');
  await page.locator('.menu .button', { hasText: /^Настройки/ }).tap();
  expect(await look('.panel h2')).toEqual(['Unbounded', '600']);
});

test('QA-04: порядок меню по статье 10', async ({ page }) => {
  await mega(page);
  await page.locator('.cell:not(.given)').first().tap();
  await page.locator('[data-key="11"]').tap();
  await page.locator('[data-key="1"]').tap();
  await button(page, 'Назад').tap();
  const names = await page.locator('.menu .button').evaluateAll((l) => l.map((e) => e.firstChild!.textContent));
  expect(names).toEqual(['Продолжить', 'Путешествие', 'Играть', 'Настройки', 'Как играть']);
});

test('Новое правило: шестая и седьмая ошибки не заканчивают игру', async ({ page }) => {
  test.setTimeout(90_000);
  await mega(page);
  const { givens, solution } = freeGame(4, 0);
  const list = givens.flatMap((v, c) => (v ? [] : [c]));
  for (const [i, c] of list.slice(0, 7).entries()) {
    await page.locator(`[data-cell="${c}"]`).tap();
    await page.locator(`[data-key="${(solution[c]! % 9) + 1}"]`).tap();
    if (i < 2) continue;
    await expect(page.locator('.result')).toHaveCount(0);
    await expect(page.locator('.choice')).toContainText(`Ошибка ${i + 1}`);
    await page.waitForTimeout(450);
    await button(page, 'Продолжить за рекламу').tap();
    await button(page, 'Готово').tap({ timeout: 8000 });
    await expect(page.locator('.choice')).toHaveCount(0);
  }
});
