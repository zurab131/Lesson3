// Задача дня, альбом, медали, статистика и обновление с прошлой версии.
import { expect, test, type Page } from '@playwright/test';
import { dailyGame, levelGame } from '../../src/levels';
import { serializeGame } from '../../src/state/save';
import { Session } from '../../src/state/session';

const TODAY = '2026-12-29';
let problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.clock.install({ time: new Date(`${TODAY}T12:00:00Z`) });
});
test.afterEach(() => expect(problems).toEqual([]));

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const saved = (page: Page, name: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`CapacitorStorage.${k}`) || 'null'), name);
async function open(page: Page, values: Record<string, unknown> = {}) {
  await page.goto('/');
  await page.evaluate((all) => {
    // Первый запуск уже что-то записал, а у прошлой версии этих записей не было.
    localStorage.clear();
    for (const [name, value] of Object.entries(all)) localStorage.setItem(`CapacitorStorage.${name}`, typeof value === 'string' ? value : JSON.stringify(value));
  }, values);
  await page.reload();
  await page.locator('.splash').tap();
}
async function place(page: Page, cell: number, digit: number) {
  await page.locator(`[data-cell="${cell}"]`).tap();
  await page.locator(`[data-key="${digit}"]`).tap();
}
const calm = { reduceMotion: true };
const passed = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [i, { bestMs: 60_000, clean: true }]));

test('задача дня: без сердечек, двенадцать ошибок не останавливают, решение записано', async ({ page }) => {
  await open(page, { settings: calm });
  await button(page, 'Задача дня 29 декабря').tap();
  await button(page, 'Решить 29 декабря').tap();
  await expect(page.locator('.caption')).toHaveText('Задача дня, 29 декабря');
  await expect(page.locator('.hearts')).toHaveCount(0);
  const { givens, solution } = dailyGame(TODAY);
  const blanks = givens.flatMap((v, c) => (v ? [] : [c]));
  for (const c of blanks.slice(0, 12)) await place(page, c, (solution[c]! % 9) + 1);
  await expect(page.locator('.cell .wavy')).toHaveCount(12);
  await expect(page.locator('.sheet')).toHaveCount(0);
  for (const c of blanks) await place(page, c, solution[c]!);
  await expect(page.getByRole('heading', { name: 'Задача дня решена!' })).toBeVisible();
  await expect(page.locator('.result')).toContainText('с ошибками');
  expect((await saved(page, 'daily'))[TODAY].clean).toBe(false);
  await button(page, 'Другие дни').tap();
  await expect(page.locator('.calendar')).toBeVisible();
});

test('«Показывать ошибки» выключено: игра молчит, а в конце говорит, что ошибка есть, и показывает её', async ({ page }) => {
  await open(page, { settings: { ...calm, showErrors: false } });
  await button(page, /^Задача дня/).tap();
  await button(page, /^Решить/).tap();
  const { givens, solution } = dailyGame(TODAY);
  const blanks = givens.flatMap((v, c) => (v ? [] : [c]));
  const [bad] = blanks as [number];
  await place(page, bad, (solution[bad]! % 9) + 1);
  await expect(page.locator('.cell .wavy')).toHaveCount(0);
  await expect(page.locator(`[data-cell="${bad}"]`)).not.toHaveAttribute('aria-label', /ошибка/);
  for (const c of blanks.slice(1)) await place(page, c, solution[c]!);
  await expect(page.getByRole('dialog', { name: 'Есть ошибка' })).toBeVisible();
  await page.clock.runFor(500);
  await button(page, 'Искать дальше').tap();
  await page.locator('[data-key="12"]').tap();
  await expect(page.getByRole('dialog', { name: 'Есть ошибка' })).toBeVisible();
  await page.clock.runFor(500);
  await button(page, 'Показать ошибку').tap();
  await expect(page.locator('.cell .wavy')).toHaveCount(1);
  await place(page, bad, solution[bad]!);
  await expect(page.locator('.result')).toContainText('с ошибками');
  // Показанная ошибка лишает рекорда.
  expect((await saved(page, 'daily'))[TODAY].clean).toBe(false);
});

test('календарь: прошлые дни открыты, будущие нет, раньше первой задачи не уйти', async ({ page }) => {
  await open(page);
  await button(page, /^Задача дня/).tap();
  const day = (n: number) => page.locator('.date').nth(n - 1);
  await expect(page.locator('.calendar')).toContainText('Декабрь 2026');
  await expect(button(page, 'Прошлый месяц')).toBeDisabled();
  await expect(button(page, 'Следующий месяц')).toBeDisabled();
  await expect(day(29)).toHaveAttribute('aria-label', '29, сегодня');
  await expect(day(30)).toBeDisabled();
  await expect(day(1)).toBeEnabled();
  await day(3).tap();
  await expect(page.locator('.caption')).toHaveText('Задача дня, 3 декабря');
  await expect(page.locator('.cell.given')).toHaveCount(dailyGame('2026-12-03').givens.filter(Boolean).length);
});

test('полночь по UTC меняет задачу на открытом главном экране', async ({ page }) => {
  await open(page);
  await expect(button(page, 'Задача дня 29 декабря')).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-12-30T00:00:01Z'));
  await page.clock.runFor(1500);
  await expect(button(page, 'Задача дня 30 декабря')).toBeVisible();
});

test('пятый уровень собирает картину: показ, альбом и сцена', async ({ page }) => {
  await open(page, { settings: calm, progress: passed(4) });
  await button(page, /^Альбом/).tap();
  await expect(page.locator('.tally')).toHaveText('0/20');
  await expect(page.locator('.pages button:not([disabled])')).toHaveCount(0);
  await button(page, 'Назад').tap();
  await button(page, /^Путешествие/).tap();
  await page.locator('.level').nth(4).tap();
  const { givens, solution } = levelGame(4);
  for (const [c, v] of givens.entries()) if (!v) await place(page, c, solution[c]!);
  await expect(page.getByRole('heading', { name: 'Уровень пройден!' })).toBeVisible();
  await page.clock.runFor(500);
  await button(page, 'Дальше').tap();
  await expect(page.getByRole('dialog', { name: 'Картина собрана!' })).toContainText('Ходики с кукушкой');
  await button(page, 'Дальше').last().tap();
  await expect(page.locator('.caption')).toHaveText('Уровень 6');
  await button(page, 'Назад').tap();
  await button(page, 'Альбом 1/20').tap();
  await expect(page.locator('.pages button:not([disabled])')).toHaveCount(1);
  await page.locator('.pages button:not([disabled])').tap();
  await expect(page.getByRole('dialog')).toContainText('Кукушка опаздывает');
});

test('медали и статистика: сброс спрашивает, медали остаются', async ({ page }) => {
  await open(page, { progress: passed(12), free: { last: 1, tiers: [null, { next: 3, solved: 3, bestMs: 300_000 }] } });
  // Прежние победы и рекорды засчитаны: бронза за поля и звёзды, золото за скорость «Ученика».
  await expect(button(page, 'Медали 5/36')).toBeVisible();
  await button(page, /^Медали/).tap();
  await expect(page.locator('.medals li')).toHaveCount(12);
  await button(page, 'Статистика').tap();
  await expect(page.getByRole('dialog')).toContainText('сыграно 3 · решено 3 (100%)');
  await button(page, 'Сбросить статистику').tap();
  await button(page, 'Отмена').tap();
  await expect(page.getByRole('dialog')).toContainText('сыграно 3');
  await button(page, 'Сбросить статистику').tap();
  await button(page, 'Сбросить').tap();
  await expect(page.getByRole('dialog')).toContainText('Пока пусто');
  await button(page, 'Закрыть').tap();
  await expect(page.locator('.tally')).toHaveText('5/36');
  expect(await saved(page, 'progress')).toEqual(JSON.parse(JSON.stringify(passed(12))));
  expect((await saved(page, 'free')).tiers[1]).toEqual({ next: 3, solved: 0, bestMs: null });
});

test('обновление с 0.1.5: настройки, уровни и партия на месте', async ({ page }) => {
  const settings = { sound: false, vibration: false, showTimer: false, reduceMotion: true, highlight: false, language: 'en', theme: 'soft', hold: 'long' };
  const session = Session.start({ kind: 'level', index: 29 }, 'old', () => 0);
  const cell = session.game.givens.indexOf(0);
  session.dispatch({ type: 'place', cell, digit: session.game.solution[cell]! });
  const game = JSON.parse(serializeGame(session.snapshot()));
  for (const key of ['blind', 'asked', 'pending']) delete game[key];
  await open(page, { settings, progress: passed(30), game: JSON.stringify({ ...game, v: 4 }) });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'soft');
  expect(await saved(page, 'settings'), 'запуск настройки не переписывает').toEqual(settings);
  await expect(button(page, 'Journey 30 / 100')).toBeVisible();
  await expect(button(page, 'Album 6/20')).toBeVisible();
  await button(page, 'Continue Level 30').tap();
  await expect(page.locator('.cell.own')).toHaveCount(1);
  await button(page, 'Back').tap();
  await button(page, 'Settings').tap();
  await expect(page.locator('[name="music"]')).toHaveValue('off');
});

for (const [width, height] of [[320, 568], [360, 740], [393, 780], [412, 915], [600, 960]] as const) {
  test(`главный экран ${width}×${height}: рисунок не вытесняет ни одной кнопки`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { progress: passed(32), awards: { days: 4, lastDay: TODAY } });
    await expect(page.locator('.days')).toHaveText('Дней подряд: 4');
    for (const b of await page.locator('.menu .button').all()) {
      const box = (await b.boundingBox())!;
      expect(box.y + box.height, (await b.textContent())!).toBeLessThanOrEqual(height);
      expect(box.height).toBeGreaterThanOrEqual(48);
    }
    // Кнопки не налезают на рисунок, рисунок на месте.
    const land = (await page.locator('.land').boundingBox())!;
    expect(land.height).toBeGreaterThanOrEqual(width === 320 ? 80 : 100);
    expect((await page.locator('.menu').boundingBox())!.y).toBeGreaterThanOrEqual(land.y + land.height - 1);
  });
}

test('тестовая сборка ведёт себя как старый WebView, поле открывается', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-old-webview', 'yes');
  expect(await page.evaluate(() => 'replaceChildren' in Element.prototype || 'at' in Array.prototype)).toBe(false);
  await page.locator('.menu .button').first().tap();
  await page.locator('.level').first().tap();
  await expect(page.locator('.board .cell').first()).toBeVisible();
});
