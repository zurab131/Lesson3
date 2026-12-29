// Снимки экранов и видео эффектов в docs/screenshots.
// Запуск: npm run build && node tools/screenshots.mjs            (снимки)
//         npm run build && node tools/screenshots.mjs video      (видео, нужен ffmpeg)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const out = 'docs/screenshots';
mkdirSync(out, { recursive: true });
const server = await preview({ preview: { port: 4180, strictPort: true } });
const url = 'http://localhost:4180/';
const browser = await chromium.launch();
const progress = Object.fromEntries(Array.from({ length: 32 }, (_, i) => [i, { bestMs: 60000, clean: i % 4 !== 1 }]));

async function phone(theme, locale, sharp = false, viewport = { width: 393, height: 780 }) {
  const context = await browser.newContext({
    viewport: sharp ? { width: 786, height: 1560 } : viewport,
    deviceScaleFactor: sharp ? 1 : 2, isMobile: true, hasTouch: true, locale,
  });
  const page = await context.newPage();
  // Заставка на снимках не нужна.
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = (run, ms) => real(run, ms === 2000 ? 0 : ms);
  });
  // Видео снимается в точках страницы. Чтобы оно было чётким, экран вдвое больше, а страница по-прежнему 393.
  if (sharp) {
    await page.route(url, async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace('width=device-width, initial-scale=1, maximum-scale=1', 'width=393');
      await route.fulfill({ response, body });
    });
  }
  await page.goto(url);
  await page.evaluate((all) => {
    for (const [key, value] of Object.entries(all)) localStorage.setItem(`CapacitorStorage.${key}`, JSON.stringify(value));
  }, { settings: { theme }, progress });
  await page.reload();
  await page.waitForSelector('.splash', { state: 'detached' });
  return page;
}
const go = (page) => page.locator('.advice .primary');
const journey = (page) => page.locator('.menu .button', { hasText: /^(Путешествие|Journey)/ });
const play = (page) => page.locator('.menu .button', { hasText: /^(Играть|Play)/ });
const hint = (page) => page.locator('[data-key="12"]');

/** Читает цифры с экрана и решает поле перебором. */
async function solution(page) {
  const labels = await page.locator('.board .cell').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
  const grid = labels.map((text) => Number(/: (\d)/.exec(text)?.[1] ?? 0));
  const n = Math.sqrt(grid.length);
  const [w, h] = { 4: [2, 2], 6: [3, 2], 9: [3, 3] }[n];
  const box = (c) => Math.floor(Math.floor(c / n) / h) * n + Math.floor((c % n) / w);
  const near = (a, b) => a % n === b % n || Math.floor(a / n) === Math.floor(b / n) || box(a) === box(b);
  const walk = (cell) => {
    while (grid[cell]) cell++;
    if (cell >= grid.length) return true;
    for (let digit = 1; digit <= n; digit++) {
      if (grid.some((v, c) => v === digit && near(c, cell))) continue;
      grid[cell] = digit;
      if (walk(cell + 1)) return true;
    }
    grid[cell] = 0;
    return false;
  };
  if (!walk(0)) throw new Error('поле с экрана не решается');
  return grid;
}
async function moves(page, count, answer, pause = 0) {
  const empty = await page.locator('.board .cell:not(.given):not(.own)').evaluateAll((l) => l.map((e) => Number(e.dataset.cell)));
  for (const cell of empty.slice(0, count)) {
    await page.locator(`[data-cell="${cell}"]`).tap();
    await page.waitForTimeout(pause / 3);
    await page.locator(`[data-key="${answer[cell]}"]`).tap();
    await page.waitForTimeout(pause);
  }
}

async function shots(theme, locale) {
  const page = await phone(theme, locale);
  const shot = async (name) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${theme}-${locale.slice(0, 2)}-${name}.png` });
  };
  await shot('1-home');
  await page.locator('.shelf-button').tap();
  await shot('13-our-games');
  await page.locator('.bar .icon-button').first().tap();
  await play(page).tap();
  await shot('10-tiers');
  await page.locator('.tier').nth(4).tap();
  await deepHint(page, shot);
  await page.locator('.advice .quiet').tap();
  await page.locator('.bar .icon-button').first().tap();
  await page.evaluate(() => localStorage.removeItem('CapacitorStorage.game'));
  await page.reload();
  await page.waitForSelector('.splash', { state: 'detached' });
  for (const [name, index] of [['14-daily', 0], ['15-album', 1], ['16-medals', 2]]) {
    const words = [/^(Задача дня|Daily)/, /^(Альбом|Album)/, /^(Медали|Medals)/];
    await page.locator('.menu .button', { hasText: words[index] }).tap();
    await shot(name);
    await page.locator('.bar .icon-button').first().tap();
  }
  await journey(page).tap();
  await shot('2-levels');
  await page.locator('.level.next').tap();
  const answer = await solution(page);
  await moves(page, 9, answer);
  await page.locator('[data-key="11"]').tap();
  const empty = await page.locator('.board .cell:not(.given):not(.own)').evaluateAll((l) => l.map((e) => e.dataset.cell));
  for (const [i, cell] of empty.slice(0, 3).entries()) {
    await page.locator(`[data-cell="${cell}"]`).tap();
    for (const n of [1, 4 + i, 8]) await page.locator(`[data-key="${n}"]`).tap();
  }
  await page.locator('[data-key="11"]').tap();
  await page.waitForTimeout(2700);
  await shot('3-board');
  await hint(page).tap();
  await go(page).tap();
  await shot('4-hint');
  await go(page).tap();
  if (locale === 'ru-RU') {
    // Три совета уже были: дальше реклама.
    for (let i = 0; i < 2; i++) {
      await hint(page).tap();
      await go(page).tap();
      await go(page).tap();
    }
    await hint(page).tap();
    await shot('8-hint-ad');
    await page.waitForTimeout(450);
    await page.locator('.sheet.low .primary').tap();
    await shot('9-ad');
    await page.locator('.sheet .quiet').first().tap();
    await page.waitForTimeout(450);
    await page.locator('.sheet.low .quiet').tap();
  }
  // Ошибки на копии партии: в самой партии их нет.
  const kept = await page.evaluate(() => localStorage.getItem('CapacitorStorage.game'));
  await moves(page, 3, answer.map((digit) => (digit % 9) + 1));
  await shot('12-mistake-3');
  await page.locator('.bar .icon-button').first().tap();
  await page.waitForTimeout(200);
  await page.evaluate((game) => localStorage.setItem('CapacitorStorage.game', game), kept);
  await page.reload();
  await page.waitForSelector('.splash', { state: 'detached' });
  await page.locator('.menu .primary').tap();
  await page.locator('.pause').tap();
  await shot('5-pause');
  await page.locator('.panel .button').nth(3).tap();
  await shot('6-settings');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await moves(page, 81, answer);
  await page.waitForSelector('.result');
  await page.waitForTimeout(1600);
  await shot('7-result');
  await page.context().close();
}

/** Самый узкий экран: клавиши и выбор после ошибок. */
async function narrow(locale) {
  const page = await phone('dark', locale, false, { width: 320, height: 568 });
  const shot = async (name) => {
    await page.waitForTimeout(2900);
    await page.screenshot({ path: `${out}/320-${locale.slice(0, 2)}-${name}.png` });
  };
  await shot('1-home');
  await page.locator('.shelf-button').tap();
  await shot('4-our-games');
  await page.locator('.bar .icon-button').first().tap();
  await journey(page).tap();
  await page.locator('.level.next').tap();
  await shot('2-keys');
  const answer = await solution(page);
  await moves(page, 3, answer.map((digit) => (digit % 9) + 1));
  await shot('3-mistake-3');
  await page.context().close();
}

/** Играет «Мегу», пока совет не станет многошаговым, и снимает его. */
async function deepHint(page, shot) {
  for (let i = 0; i < 40; i++) {
    await hint(page).tap();
    const deep = /эти клетки|these cells/.test(await page.locator('.advice').textContent());
    if (deep) {
      await go(page).tap();
      await shot('11-mega-hint');
      return;
    }
    await go(page).tap();
    const target = await page.locator('.cell.target').getAttribute('data-cell');
    const digit = /\d/.exec(await go(page).textContent())[0];
    // Цифру ставит игрок: так советы не кончаются и рекламы нет.
    await page.locator('.advice .quiet').tap();
    await page.locator(`[data-cell="${target}"]`).tap();
    await page.locator(`[data-key="${digit}"]`).tap();
    // С главного экрана партия не пишется, поэтому правка сохранения не затрётся.
    await page.locator('.bar .icon-button').first().tap();
    await page.evaluate(() => {
      const key = 'CapacitorStorage.game';
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), hints: 0, hintAt: '' }));
    });
    await page.reload();
    await page.waitForSelector('.splash', { state: 'detached' });
    await page.locator('.menu .primary').tap();
  }
}

async function video() {
  const page = await phone('dark', 'ru-RU', true);
  await journey(page).tap();
  await page.locator('.level').nth(6).tap();
  const cdp = await page.context().newCDPSession(page);
  const folder = mkdtempSync(join(tmpdir(), 'frames-'));
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(folder, `${frames.length}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  const answer = await solution(page);
  await moves(page, 8, answer);
  await page.waitForTimeout(1500);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 786, maxHeight: 1560 });
  await moves(page, 81, answer, 900);
  await page.waitForTimeout(3200);
  await cdp.send('Page.stopScreencast');
  const list = frames.map(({ file, at }, i) => `file '${file}'\nduration ${Math.max(0.01, (frames[i + 1]?.at ?? at + 0.5) - at).toFixed(4)}`);
  writeFileSync(join(folder, 'list.txt'), list.join('\n'));
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(folder, 'list.txt'),
    '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', `${out}/effects.mp4`,
  ]);
  rmSync(folder, { recursive: true });
  console.log(`кадров: ${frames.length}`);
}

if (process.argv[2] === 'video') await video();
else await Promise.all([shots('dark', 'ru-RU'), shots('light', 'ru-RU'), shots('soft', 'en-US'), shots('contrast', 'ru-RU'), narrow('ru-RU'), narrow('en-US')]);
await browser.close();
await server.close();
