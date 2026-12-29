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

test('QA-03: заголовки набраны Manrope Bold из файлов игры, текст — Inter', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const look = (q: string) => page.locator(q).first().evaluate((e) => [getComputedStyle(e).fontFamily.split(',')[0]!.replace(/["']/g, ''), getComputedStyle(e).fontWeight]);
  expect(await look('h1')).toEqual(['Manrope', '700']);
  expect(await look('.hero p')).toEqual(['Inter', '600']);
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replace(/["']/g, '')} ${f.weight}`));
  expect(loaded).toContain('Manrope 700');
  await page.locator('.menu .button', { hasText: /^Настройки/ }).tap();
  expect(await look('.panel h2')).toEqual(['Manrope', '700']);
});

test('QA-04: порядок меню по статье 10', async ({ page }) => {
  await mega(page);
  await page.locator('.cell:not(.given)').first().tap();
  await page.locator('[data-key="11"]').tap();
  await page.locator('[data-key="1"]').tap();
  await button(page, 'Назад').tap();
  const names = await page.locator('.menu .button').evaluateAll((l) => l.map((e) => (e.matches('.shelf-button') ? e : e.firstChild!).textContent));
  expect(names).toEqual(['Продолжить', 'Путешествие', 'Задача дня', 'Играть', 'Наши игры', 'Альбом', 'Медали', 'Настройки', 'Как играть']);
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
    await expect(page.locator('.sheet.low')).toContainText('Сердечки закончились');
    expect((await saved(page)).mistakes).toHaveLength(i + 1);
    await page.waitForTimeout(450);
    await button(page, 'Посмотреть рекламу и продолжить').tap();
    await button(page, 'Досмотрено, награда').tap();
    await expect(page.locator('.sheet.low')).toHaveCount(0);
  }
});

const { givens, solution } = freeGame(4, 0);
const blanks = givens.flatMap((v, c) => (v ? [] : [c]));
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('CapacitorStorage.game') || 'null'));
async function place(page: Page, c: number, digit: number) {
  await page.locator(`[data-cell="${c}"]`).tap();
  await page.locator(`[data-key="${digit}"]`).tap();
}
const miss = (page: Page, i: number) => place(page, blanks[i]!, (solution[blanks[i]!]! % 9) + 1);
async function toChoice(page: Page) {
  await mega(page);
  for (let i = 0; i < 3; i++) await miss(page, i);
  await page.waitForTimeout(450);
}
const choice = (page: Page) => page.locator('.sheet.low');
const ad = (page: Page) => page.getByRole('dialog', { name: 'Тестовая реклама' });
const hide = (page: Page, state: 'hidden' | 'visible') =>
  page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

test('закрытый ролик возвращает к выбору: кнопкой, «Назад» и повторно', async ({ page }) => {
  await toChoice(page);
  for (const close of [() => button(page, 'Закрыть без награды').tap(), () => page.keyboard.press('Escape')]) {
    await button(page, 'Посмотреть рекламу и продолжить').tap();
    await expect(ad(page)).toBeVisible();
    await close();
    await expect(ad(page)).toHaveCount(0);
    await expect(choice(page)).toContainText('Сердечки закончились');
    expect((await saved(page)).extra).toBe(0);
    await page.waitForTimeout(450);
  }
  await expect(page.locator('.result')).toHaveCount(0);
});

test('двойное касание просит один ролик и выдаёт одну попытку', async ({ page }) => {
  await toChoice(page);
  await button(page, 'Посмотреть рекламу и продолжить').evaluate((e: HTMLElement) => { e.click(); e.click(); });
  await expect(page.locator('.sheet')).toHaveCount(1);
  await button(page, 'Досмотрено, награда').evaluate((e: HTMLElement) => { e.click(); e.click(); });
  await expect(page.locator('.keypad')).toBeVisible();
  expect(await saved(page)).toMatchObject({ extra: 1 });
  await miss(page, 3);
  await expect(choice(page)).toContainText('Сердечки закончились');
});

test('рекламы нет: партия ждёт решения, отказом это не считается', async ({ page }) => {
  await toChoice(page);
  await button(page, 'Посмотреть рекламу и продолжить').tap();
  await button(page, 'Рекламы нет').tap();
  await expect(choice(page)).toContainText('Реклама сейчас недоступна');
  expect(await saved(page)).toMatchObject({ extra: 0 });
  await page.waitForTimeout(450);
  await button(page, 'Посмотреть рекламу и продолжить').tap();
  await button(page, 'Досмотрено, награда').tap();
  await expect(page.locator('.keypad')).toBeVisible();
  expect(await saved(page)).toMatchObject({ extra: 1 });
});

test('выбор переживает фон, поворот, главный экран и закрытие игры, даже во время ролика', async ({ page }) => {
  await toChoice(page);
  const board = () => page.locator('.board .cell').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
  const before = await board();
  await hide(page, 'hidden');
  await hide(page, 'visible');
  await expect(choice(page)).toBeVisible();
  await page.setViewportSize({ width: 780, height: 360 });
  await expect(choice(page)).toBeVisible();
  await page.setViewportSize({ width: 393, height: 780 });
  await button(page, 'Назад').tap();
  await page.locator('.menu .primary').tap();
  await expect(choice(page)).toContainText('Сердечки закончились');
  await page.waitForTimeout(450);
  await button(page, 'Посмотреть рекламу и продолжить').tap();
  // Уход в фон во время ролика его не завершает и награды не даёт.
  await hide(page, 'hidden');
  await hide(page, 'visible');
  await expect(ad(page)).toBeVisible();
  expect(await saved(page)).toMatchObject({ extra: 0, asked: 1, pending: { prize: 'attempt' } });
  await page.reload();
  await page.locator('.menu .primary').tap();
  await expect(choice(page)).toContainText('Сердечки закончились');
  expect(await board()).toEqual(before);
  expect(await saved(page)).toMatchObject({ extra: 0 });
  await expect(ad(page), 'реклама сама не запускается').toHaveCount(0);
});

test('законченная игра не возвращается, то же поле начинается заново', async ({ page }) => {
  await toChoice(page);
  await button(page, 'Закончить игру').tap();
  await expect(page.getByRole('heading', { name: 'Игра окончена' })).toBeVisible();
  const free = await page.evaluate(() => localStorage.getItem('CapacitorStorage.free'));
  await page.reload();
  await expect(page.locator('.menu .button', { hasText: 'Продолжить' })).toHaveCount(0);
  await expect(page.locator('.notice')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('CapacitorStorage.free'))).toBe(free);
  await page.locator('.menu .button', { hasText: /^Играть/ }).tap();
  await page.locator('.tier').nth(4).tap();
  await expect(page.locator('.caption')).toHaveText('Мега, 1');
  await expect(page.locator('.heart.spent')).toHaveCount(0);
  await expect(page.locator('.cell.own')).toHaveCount(0);
});

test('подсказки: отказ и закрытый ролик ничего не отнимают, четвёртая и пятая по одной за ролик', async ({ page }) => {
  test.setTimeout(60_000);
  await mega(page);
  const take = async () => {
    await expect(page.locator('.message-panel')).toBeVisible();
    for (let i = 0; i < 30; i++) {
      const main = page.locator('.advice .primary');
      const last = (await main.textContent())!.startsWith('Поставить');
      await main.tap();
      if (last) return;
    }
  };
  const hint = page.locator('[data-key="12"]');
  for (let i = 0; i < 3; i++) {
    await hint.tap();
    await take();
  }
  await hint.tap();
  await expect(choice(page)).toContainText('Советы закончились');
  await button(page, 'Продолжить без совета').tap();
  await expect(page.locator('.keypad')).toBeVisible();
  await hint.tap();
  await button(page, 'Посмотреть рекламу и получить совет').tap();
  await button(page, 'Закрыть без награды').tap();
  await button(page, 'Посмотреть рекламу и получить совет').tap();
  await button(page, 'Рекламы нет').tap();
  await expect(choice(page)).toContainText('Реклама сейчас недоступна');
  expect(await saved(page)).toMatchObject({ hints: 3, hintExtra: 0, mistakes: [], extra: 0 });
  for (let n = 1; n <= 2; n++) {
    await button(page, 'Посмотреть рекламу и получить совет').tap();
    await button(page, 'Досмотрено, награда').tap();
    await take();
    expect(await saved(page)).toMatchObject({ hints: 3 + n, hintExtra: n, mistakes: [], extra: 0 });
    await hint.tap();
    await expect(choice(page)).toContainText('Советы закончились');
  }
});

test('старая законченная партия не показывается ни живой, ни испорченной', async ({ page }) => {
  await toChoice(page);
  const game = await saved(page);
  const mistakes = blanks.slice(0, 6).map((c) => [c, (solution[c]! % 9) + 1]);
  await button(page, 'Назад').tap();
  await page.evaluate((g) => localStorage.setItem('CapacitorStorage.game', g), JSON.stringify({ ...game, v: 3, extra: 3, mistakes }));
  await page.reload();
  await expect(page.locator('.menu .button').first()).toContainText('Путешествие');
  await expect(page.locator('.notice')).toHaveCount(0);
});

for (const [width, height] of [[320, 568], [360, 640], [780, 360]] as const) {
  for (const language of ['ru', 'en']) {
    test(`карточка выбора помещается и вмещает третью кнопку, ${width}×${height}, ${language}, шрифт ×1.3`, async ({ page }) => {
      await page.addInitScript(() => addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = '20.8px')));
      await page.setViewportSize({ width, height });
      await mega(page, language);
      for (let i = 0; i < 3; i++) await miss(page, i);
      await page.waitForTimeout(450);
      const check = async () => {
        const box = (await choice(page).boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
        for (const b of await choice(page).locator('.button').evaluateAll((l) => l.map((e) => [e.scrollWidth - e.clientWidth, e.getBoundingClientRect().height]))) {
          expect(b[0]).toBeLessThanOrEqual(1);
          expect(b[1]).toBeGreaterThanOrEqual(58);
        }
      };
      await check();
      await choice(page).locator('.menu').evaluate((menu) => menu.lastElementChild!.before(menu.lastElementChild!.cloneNode(true)));
      await check();
    });
  }
}
