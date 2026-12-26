// Снимает короткие ролики оформлений со спецэффектами в release/. Запуск: npx vite build --mode e2e --outDir dist-e2e, затем node tools/film.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4190 }, build: { outDir: process.env.OUT ?? 'dist-e2e' }, logLevel: 'error' });
const browser = await chromium.launch();
mkdirSync('release', { recursive: true });

for (const theme of ['dark', 'light', 'soft']) {
  const context = await browser.newContext({
    viewport: { width: 393, height: 780 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true, locale: 'ru-RU',
  });
  const page = await context.newPage();
  const url = 'http://localhost:4190/?seed=e2e-1&today=2026-12-26';
  await page.goto(url);
  await page.evaluate((t) => localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ theme: t })), theme);
  await page.goto(url);
  const folder = mkdtempSync(join(tmpdir(), 'film-'));
  const frames = [];
  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = join(folder, `${frames.length}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });
  const cell = (n) => page.locator(`.board [data-cell="${n}"]`);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92 });
  await page.waitForTimeout(700);
  await page.locator('.home .button').nth(2).tap();
  await page.waitForTimeout(400);
  await page.locator('.panel .button').nth(1).tap();
  await page.waitForTimeout(600);
  await cell(35).tap();
  await page.waitForTimeout(1700);
  const { mines, revealed } = await page.evaluate(() => JSON.parse(localStorage.getItem('CapacitorStorage.game')));
  const safe = [...Array(80).keys()].filter((n) => !mines.includes(n) && !revealed.includes(n));
  for (const n of [safe[0], safe.at(-1), safe[Math.floor(safe.length / 2)]]) {
    if (!(await cell(n).evaluate((e) => e.classList.contains('hidden')))) continue;
    await cell(n).tap();
    await page.waitForTimeout(1000);
  }
  await page.locator('.mode').nth(1).tap();
  await cell(mines[1]).tap();
  await page.waitForTimeout(800);
  await page.locator('.mode').first().tap();
  await cell(mines.find((n) => n % 8 > 1 && n % 8 < 6 && n > 20)).tap();
  await page.waitForTimeout(3200);
  await cdp.send('Page.stopScreencast');
  const list = frames.map((f, i) => `file '${f.file}'\nduration ${((frames[i + 1]?.at ?? f.at + 0.5) - f.at).toFixed(4)}`).join('\n');
  writeFileSync(join(folder, 'list.txt'), list);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(folder, 'list.txt'),
    '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-crf', '19', '-pix_fmt', 'yuv420p', `release/v0.6.1-${theme}.mp4`]);
  console.log(theme, frames.length, 'кадров', (frames.at(-1).at - frames[0].at).toFixed(1), 'с');
  await context.close();
}
await browser.close();
await server.close();
