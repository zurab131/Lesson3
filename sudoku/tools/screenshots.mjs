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
const progress = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [i, { bestMs: 60000, clean: i % 4 !== 1 }]));

async function phone(theme, locale, sharp = false) {
  const context = await browser.newContext({
    viewport: sharp ? { width: 786, height: 1560 } : { width: 393, height: 780 },
    deviceScaleFactor: sharp ? 1 : 2, isMobile: true, hasTouch: true, locale,
  });
  const page = await context.newPage();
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
const hint = (page) => page.locator('[data-key="12"]');
/** Ходы по советам: так снимку не нужно знать решение. */
async function moves(page, count) {
  for (let i = 0; i < count; i++) {
    if (await page.locator('.finishing, .result').count()) return;
    await hint(page).tap();
    await go(page).tap();
    await go(page).tap();
  }
}

async function shots(theme, locale) {
  const page = await phone(theme, locale);
  const shot = async (name) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${theme}-${locale.slice(0, 2)}-${name}.png` });
  };
  await shot('1-home');
  await page.locator('.menu .primary').tap();
  await shot('2-levels');
  await page.locator('.level.next').tap();
  await moves(page, 9);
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
  await page.locator('.pause').tap();
  await shot('5-pause');
  await page.locator('.panel .button').nth(3).tap();
  await shot('6-settings');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await moves(page, 60);
  await page.waitForSelector('.result');
  await page.waitForTimeout(1600);
  await shot('7-result');
  await page.context().close();
}

async function video() {
  const page = await phone('dark', 'ru-RU', true);
  await page.locator('.menu .primary').tap();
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
  await moves(page, 11);
  await page.waitForTimeout(1500);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 786, maxHeight: 1560 });
  while (!(await page.locator('.finishing, .result').count())) {
    await hint(page).tap();
    await page.waitForTimeout(250);
    await go(page).tap();
    await page.waitForTimeout(450);
    await go(page).tap();
    await page.waitForTimeout(1100);
  }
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
else await Promise.all([shots('dark', 'ru-RU'), shots('light', 'ru-RU'), shots('soft', 'en-US'), shots('contrast', 'ru-RU')]);
await browser.close();
await server.close();
