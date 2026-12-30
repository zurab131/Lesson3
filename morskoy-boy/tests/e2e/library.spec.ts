import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const catalog = JSON.parse(readFileSync('src/library/catalog.json', 'utf8')) as { games: { gameId: string; trial?: string }[] };

/** «Шарики» будто уже вышли: подменяем каталог внутри собранной игры. */
async function publish(page: Page) {
  await page.route('**/assets/*.js', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /status:([`"'])coming_soon\1,stores:\{\},trial:([`"'])https:\/\/drive\.google\.com\/drive\/folders\/1UY0JvM4WrpSMpVmzu1Y_h9uZSVs5VnKS\2/,
      'status:"published",publishedAt:"2027-01-01",stores:{android:"https://play.google.com/store/apps/details?id=com.example.lines"}',
    );
    await route.fulfill({ response, body });
  });
}

/** Открывает полку. Внешних адресов тест не касается: window.open подменён. */
async function shelf(page: Page, published = false) {
  await page.addInitScript(() => {
    window.open = (url) => {
      (document.documentElement.dataset.opened = `${document.documentElement.dataset.opened ?? ''}${url};`);
      return null;
    };
  });
  if (published) await publish(page);
  await page.goto('/');
  await page.locator('.splash').tap();
  await page.locator('.shelf-button').tap();
  await expect(page.locator('.library')).toBeVisible();
}
const opened = (page: Page) => page.evaluate(() => document.documentElement.dataset.opened);

test('«Наши игры»: своя отмечена, остальные можно скачать', async ({ page }) => {
  await shelf(page);
  await expect(page.locator('.library-item span')).toHaveText(['Сапёр', 'Шарики', 'Судоку', 'Десятка', 'Морской бой', 'Угадай слово', 'Филворды', 'Стрелки', 'Последний сигнал']);
  await expect(page.locator('.library-label')).toHaveText(['Вы здесь']);
  await expect(page.locator('.library-card button')).toHaveText(Array(8).fill('Скачать'));
  // Все картинки действительно загрузились.
  await expect.poll(() => page.locator('.library img').evaluateAll((all) => all.every((i) => (i as HTMLImageElement).naturalWidth > 0))).toBe(true);
  // Свою игру скачивать незачем: касание приводит к её карточке.
  await page.locator('.library-item').nth(4).tap();
  await expect(page.locator('.library-card').nth(4)).toHaveClass(/chosen/);
  await expect(page.locator('.library-card').nth(4)).toBeInViewport({ ratio: 0.9 });
  expect(await opened(page)).toBeUndefined();
});

const others = catalog.games.filter((g) => g.gameId !== 'g005');
const links = others.map((g) => `${g.trial};`).join('');

test('касание игры на полке сразу открывает её папку', async ({ page }) => {
  await shelf(page);
  for (const name of ['Сапёр', 'Шарики', 'Судоку', 'Десятка', 'Угадай слово', 'Филворды', 'Стрелки', 'Последний сигнал']) await page.getByRole('button', { name: `${name}, Скачать` }).tap();
  expect(await opened(page)).toBe(links);
});

test('карточка и кнопка «Скачать» открывают ту же папку, по одному разу', async ({ page }) => {
  await shelf(page);
  for (const i of [0, 1, 2, 3, 5, 6, 7, 8]) await page.locator('.library-card h2').nth(i).tap();
  expect(await opened(page)).toBe(links);
  for (const name of ['Сапёр', 'Шарики', 'Судоку', 'Десятка', 'Угадай слово', 'Филворды', 'Стрелки', 'Последний сигнал']) await page.getByRole('button', { name: `Скачать: ${name}` }).tap();
  expect(await opened(page)).toBe(links + links);
});

test('прокрутка полки ничего не открывает', async ({ page }) => {
  await shelf(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 200, y }] });
  await touch('touchStart', 600);
  for (const y of [560, 480, 380, 280]) await touch('touchMove', y);
  await touch('touchEnd');
  await expect.poll(() => page.locator('.scroll').evaluate((e) => e.scrollTop)).toBeGreaterThan(100);
  expect(await opened(page)).toBeUndefined();
});

test('вышедшая игра открывает магазин, а не Диск', async ({ page }) => {
  await shelf(page, true);
  const store = 'https://play.google.com/store/apps/details?id=com.example.lines;';
  expect(await opened(page)).toBeUndefined();
  await page.locator('.library-item').nth(1).tap();
  expect(await opened(page)).toBe(store);
  await page.getByRole('button', { name: 'Открыть в Google Play: Шарики' }).tap();
  expect(await opened(page)).toBe(store + store);
  await expect(page.locator('.library')).toBeVisible();
});

test('без интернета полка открывается и объясняет, что нужно магазину', async ({ page, context }) => {
  const outside: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost')) outside.push(r.url()); });
  await shelf(page, true);
  await context.setOffline(true);
  // Касание иконки приводит к карточке, где написано, что нужен интернет.
  await page.locator('.library-item').nth(1).tap();
  await expect(page.locator('.library-card').nth(1)).toHaveClass(/chosen/);
  await expect(page.locator('.library-card').nth(1).locator('.library-note')).toHaveText('Чтобы скачать игру, нужен интернет.');
  expect(await opened(page)).toBeUndefined();
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Открыть в Google Play: Шарики' }).tap();
  await expect(page.locator('.library-card').nth(1).locator('.library-note')).toBeHidden();
  expect(await opened(page)).toContain('com.example.lines');
  expect(outside).toEqual([]);
});

test('с полки «Назад» ведёт на главный, партия цела', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть с роботом' }).tap();
  await page.locator('.tier').nth(2).tap();
  await page.getByRole('button', { name: 'В бой' }).tap();
  const saved = () => page.evaluate(() => localStorage.getItem('CapacitorStorage.game'));
  await expect(page.locator('.status')).toContainText('Ваш ход', { timeout: 20_000 });
  await page.locator('.bar .icon-button').first().tap();
  const before = await saved();
  await page.locator('.shelf-button').tap();
  await page.locator('.bar .icon-button').first().tap();
  await expect(page.getByRole('button', { name: 'Продолжить Мастер' })).toBeVisible();
  expect(await saved()).toEqual(before);
});

for (const theme of ['light', 'dark', 'contrast', 'soft']) {
  for (const language of ['ru', 'en'] as const) {
    test(`полка помещается: ${theme}, ${language}`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.addInitScript(([t, l]) => {
        localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ theme: t, language: l }));
      }, [theme, language] as const);
      await shelf(page, true);
      for (const [width, height] of [[320, 568], [360, 640], [393, 780], [412, 860], [600, 960]] as const) {
        for (const scale of [1, 1.3]) {
          await page.setViewportSize({ width, height });
          await page.evaluate((s) => (document.documentElement.style.fontSize = `${16 * s}px`), scale);
          await page.waitForTimeout(60);
          const bad = await page.locator('.library-item, .library-item span, .library-card, .library-card h2, .library-card p, .library-label, .library-card button').evaluateAll((all, w) =>
            all.filter((e) => (e as HTMLElement).offsetWidth > 0).filter((e) => {
              const range = document.createRange();
              range.selectNodeContents(e);
              const text = range.getBoundingClientRect();
              const box = e.getBoundingClientRect();
              return text.right > box.right + 1 || text.left < box.left - 1 || box.left < 0 || box.right > w + 0.5;
            }).map((e) => e.textContent), width);
          expect(bad, `${width} ×${scale}`).toEqual([]);
          // Название переносится только между словами: строк не больше, чем слов.
          const torn = await page.locator('.library-item span, .library-card h2').evaluateAll((all) => all.filter((e) => {
            const range = document.createRange();
            range.selectNodeContents(e);
            return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > e.textContent!.split(' ').length;
          }).map((e) => e.textContent));
          expect(torn, `${width} ×${scale}: разорванные названия`).toEqual([]);
          // Иконки одного ряда стоят на одной доске, даже если название заняло две строки.
          const rows = await page.locator('.library-item').evaluateAll((all) => all.map((e) => [
            e.getBoundingClientRect().top, e.querySelector('img')!.getBoundingClientRect().top - e.getBoundingClientRect().top,
          ]));
          expect(new Set(rows.map(([, inside]) => Math.round(inside!))).size, `${width} ×${scale}`).toBe(1);
          await page.locator('.library-item').first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
          await page.screenshot({ path: `test-results/matrix/${theme}-${language}-${width}-x${scale}-library.png` });
        }
      }
    });
  }
}
