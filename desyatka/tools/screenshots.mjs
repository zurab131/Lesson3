// Снимки экранов и видео эффектов в docs/screenshots.
// Запуск: npm run build && node tools/screenshots.mjs            (снимки)
//         npm run build && node tools/screenshots.mjs video      (видео, нужен ffmpeg)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const out = 'docs/screenshots';
mkdirSync(out, { recursive: true });
const server = await preview({ preview: { port: 4180, strictPort: true } });
const url = 'http://localhost:4180/';
const browser = await chromium.launch();
const progress = Object.fromEntries(Array.from({ length: 34 }, (_, i) => [i, { bestMs: 60000, clean: i % 4 !== 1 }]));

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
const hint = (page) => page.locator('.tool.hint-key');
const solutions = JSON.parse(readFileSync('tests/fixtures/solutions.json', 'utf8'));

async function moves(page, list, pause = 0) {
  for (const move of list) {
    if (move === '+') await page.locator('.tool.add').tap();
    else {
      for (const cell of move.split('-')) {
        await page.locator(`[data-cell="${cell}"]`).tap();
        await page.waitForTimeout(pause / 4);
      }
    }
    await page.waitForTimeout(pause);
  }
}

/** Ходит первыми попавшимися парами, пока не случится тупик. */
async function toDeadEnd(page) {
  for (let i = 0; i < 300; i++) {
    if (await page.locator('.stuck').count()) return;
    if (await page.locator('.tool.add.ready').count()) {
      await page.locator('.tool.add').tap();
      continue;
    }
    // Случайные партии кончаются тупиком почти всегда: пары пробуются подряд.
    await page.evaluate(() => {
      const cells = [...document.querySelectorAll('.board .cell:not(.gone)')];
      const gone = () => document.querySelectorAll('.board .cell.gone').length;
      const before = gone();
      const value = (e) => Number(/: (\d)/.exec(e.getAttribute('aria-label'))?.[1]);
      for (const a of cells) {
        for (const b of cells) {
          if (a === b || !(value(a) === value(b) || value(a) + value(b) === 10)) continue;
          document.querySelector('.cell.selected')?.click();
          a.click();
          b.click();
          if (gone() !== before) return;
        }
      }
    });
  }
}

async function shots(theme, locale) {
  const page = await phone(theme, locale);
  const shot = async (name) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${theme}-${locale.slice(0, 2)}-${name}.png` });
  };
  await shot('1-home');
  await play(page).tap();
  await shot('2-tiers');
  await page.locator('.bar .icon-button').first().tap();
  await journey(page).tap();
  await shot('3-levels');
  await page.locator('.level.next').tap();
  const answer = solutions.levels[Number(/\d+/.exec(await page.locator('.caption').textContent())[0]) - 1].split(' ');
  await moves(page, answer.slice(0, 4));
  await page.waitForTimeout(900);
  await page.locator('.cell:not(.gone)').nth(6).tap();
  await page.waitForTimeout(2700);
  await shot('4-board');
  await page.locator('.cell.selected').tap();
  await hint(page).tap();
  await shot('5-hint-area');
  await go(page).tap();
  await shot('6-hint-why');
  await page.locator('.advice .quiet').tap();
  await page.locator('.pause').tap();
  await shot('7-pause');
  await page.locator('.panel .button').nth(2).tap();
  await shot('8-settings');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await moves(page, answer.slice(4));
  await page.waitForSelector('.result');
  await page.waitForSelector('.photo.large');
  await shot('9-picture');
  await page.waitForTimeout(1200);
  await page.locator('.panel .primary').tap();
  await shot('9-result');
  await page.locator('.bar .icon-button').first().tap();
  await page.locator('.menu .button', { hasText: /Наши игры|Our games/ }).tap();
  await shot('10-library');
  await page.locator('.bar .icon-button').first().tap();
  await page.locator('.menu .button', { hasText: /^(Как играть|How to play)/ }).tap();
  await shot('11-how');
  await page.locator('.sheet .button').last().tap();
  for (const [name, file] of [[/^(Задача|Daily)/, '14-daily'], [/^(Альбом|Album)/, '15-album'], [/^(Медали|Medals)/, '16-medals']]) {
    await page.locator('.menu .button', { hasText: name }).tap();
    await shot(file);
    await page.locator('.bar .icon-button').first().tap();
  }
  await play(page).tap();
  await page.locator('.tier').nth(4).tap();
  await toDeadEnd(page);
  await page.waitForTimeout(2800);
  await shot('12-stuck');
  await page.locator('.stuck .button', { hasText: /рекл|ad\b/ }).tap();
  await shot('13-ad');
  await page.context().close();
}

/** Самый узкий экран. */
async function narrow(locale) {
  const page = await phone('dark', locale, false, { width: 320, height: 568 });
  const shot = async (name) => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/320-${locale.slice(0, 2)}-${name}.png` });
  };
  await shot('1-home');
  await journey(page).tap();
  await shot('2-levels');
  await page.locator('.bar .icon-button').first().tap();
  await play(page).tap();
  await page.locator('.tier').nth(4).tap();
  await shot('3-board');
  await toDeadEnd(page);
  await page.waitForTimeout(2800);
  await shot('4-stuck');
  await page.context().close();
}

async function video() {
  const page = await phone('dark', 'ru-RU', true);
  await journey(page).tap();
  await page.locator('.level').nth(9).tap();
  const cdp = await page.context().newCDPSession(page);
  const folder = mkdtempSync(join(tmpdir(), 'frames-'));
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(folder, `${frames.length}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  const answer = solutions.levels[9].split(' ');
  await page.waitForTimeout(600);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 786, maxHeight: 1560 });
  await moves(page, answer, 600);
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
