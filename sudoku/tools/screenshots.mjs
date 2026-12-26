// Снимки всех экранов в docs/screenshots. Нужна сборка: vite build --mode e2e --outDir dist-e2e
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';

const out = 'docs/screenshots';
mkdirSync(out, { recursive: true });
const server = await preview({ build: { outDir: 'dist-e2e' }, preview: { port: 4180, strictPort: true } });
const browser = await chromium.launch();

await Promise.all(['ru', 'en'].map(async (locale) => {
  const context = await browser.newContext({
    viewport: { width: 393, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale,
  });
  const page = await context.newPage();
  const shot = async (name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${locale}-${name}.png` });
  };
  const cell = (n) => page.locator(`.board [data-cell="${n}"]`);
  // Седьмая с конца — «Путешествие»: сверху может быть ещё «Продолжить».
  const menu = (n) => page.locator(`.home .button >> nth=${n - 7}`);
  const back = () => page.locator('.bar .icon-button').first().tap();
  const hint = page.locator('.hint-button');
  const go = page.locator('.advice .primary');
  const put = (values) =>
    page.evaluate((all) => {
      for (const [key, value] of Object.entries(all)) localStorage.setItem(`CapacitorStorage.${key}`, JSON.stringify(value));
    }, values);
  const url = 'http://localhost:4180/?seed=e2e-1&today=2026-12-26';
  const result = (i) => ({ bestMs: 60000, clean: i % 3 !== 1 });

  await page.goto(url);
  await put({
    progress: Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8, 10].map((i) => [i, result(i)])),
    daily: Object.fromEntries([19, 21, 22, 24, 25].map((d) => [`2026-12-${d}`, result(d)])),
    awards: {
      wins: 48, streak: 4, bestStreak: 6, best: { easy: 41000, medium: 96000 }, lastDay: '2026-12-25', days: 5, bestDays: 5,
      playMs: 14400000, bestSittingMs: 1500000, tiers: { easy: 2, medium: 1, wins: 1, streak: 1, days: 1, daily: 1, sitting: 1, hours: 1 },
    },
  });
  await page.goto(url);
  await shot('01-home');
  await menu(1).tap();
  await shot('02-daily');
  await back();
  await menu(2).tap();
  await shot('03-free');
  await page.locator('.panel .quiet').tap();
  await menu(3).tap();
  await shot('04-album');
  await back();
  await menu(4).tap();
  await shot('05-medals');
  await back();
  await menu(5).tap();
  await shot('06-settings');
  await page.locator('.panel > .button').tap();
  await menu(6).tap();
  await shot('07-help');
  await page.locator('.panel > .button').tap();
  await menu(0).tap();
  await shot('08-journey');
  await page.locator('.level').nth(9).tap();
  // Первый ход туда, где у этих уровней пустая область.
  await cell(70).tap();
  await page.waitForTimeout(1800);
  await shot('09-level');
  await hint.tap();
  await go.tap();
  await shot('10-hint');
  await go.tap();
  while (!(await page.locator('.result, .finishing').first().isVisible())) {
    await hint.tap();
    await go.tap();
    await go.tap();
  }
  await page.waitForTimeout(1800);
  await shot('11-level-won');
  await page.locator('.result .primary').tap();
  await page.waitForTimeout(800);
  await shot('12-capsule');
  await page.locator('.capsule .primary').tap();
  await page.locator('.level').nth(11).tap();
  await cell(9).tap();
  await page.waitForTimeout(1800);
  const mines = await page.evaluate(() => JSON.parse(localStorage.getItem('CapacitorStorage.game')).mines);
  await cell(mines[0]).tap();
  await shot('13-lost');
  for (const theme of ['light', 'contrast', 'soft']) {
    await put({ settings: { theme }, game: '' });
    await page.goto(url);
    await shot(`14-${theme}-home`);
    await menu(0).tap();
    await shot(`15-${theme}-journey`);
    await back();
    await menu(4).tap();
    await shot(`16-${theme}-medals`);
    await back();
    await menu(2).tap();
    await page.locator('.panel .button').nth(2).tap();
    // Если прошлая партия не закончена, игра переспросит.
    if (!(await page.locator('.board').isVisible())) await page.locator('.panel .primary').last().tap();
    await cell(40).tap();
    for (let i = 0; i < 12; i++) {
      await hint.tap();
      await go.tap();
      await go.tap();
    }
    await shot(`17-${theme}-hard`);
  }
  await context.close();
}));
await browser.close();
await server.close();
