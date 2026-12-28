// Снимки экранов в docs/screenshots. Робот и друг ходят по-настоящему.
// Запуск: npm start (в другом окне), затем node tools/screenshots.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';

const out = 'docs/screenshots';
const url = process.env.GAME_URL ?? 'http://localhost:8787/';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();

async function phone(theme, { width = 393, height = 780, locale = 'ru-RU' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale });
  const page = await context.newPage();
  // Заставка на снимках не нужна.
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = (run, ms) => real(run, ms === 2000 ? 0 : ms);
  });
  await page.goto(url);
  await page.evaluate((t) => localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ theme: t })), theme);
  await page.reload();
  await page.locator('.home').waitFor();
  const shot = async (name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${name}.png` });
  };
  return { page, shot, close: () => context.close() };
}
const over = (page) => page.locator('.result, .finishing').count();

/** Стреляет, пока партия не кончится или не наберётся столько выстрелов. С попаданиями дело идёт быстрее. */
async function play(pages, shots) {
  for (let i = 0; i < shots; i++) {
    let shooter = null;
    for (let wait = 0; !shooter && wait < 400; wait++) {
      if (await over(pages[0])) return;
      for (const page of pages) if (await page.locator('.status.mine').count()) shooter = page;
      if (!shooter) await pages[0].waitForTimeout(50);
    }
    const target = await shooter.evaluate(() => {
      const cells = [...document.querySelectorAll('.stage .cell')];
      const free = (n) => cells[n]?.className === 'cell';
      const hits = cells.flatMap((c, n) => (c.classList.contains('hit') ? [n] : []));
      for (const n of hits) for (const d of hits.includes(n + 10) || hits.includes(n - 10) ? [10, -10] : hits.includes(n + 1) || hits.includes(n - 1) ? [1, -1] : [1, -1, 10, -10]) {
        if (Math.abs(d) === 1 && Math.floor(n / 10) !== Math.floor((n + d) / 10)) continue;
        if (free(n + d)) return n + d;
      }
      const open = cells.map((_, n) => n).filter(free);
      const even = open.filter((n) => (Math.floor(n / 10) + (n % 10)) % 2 === 0);
      const pool = even.length ? even : open;
      return pool[(pool.length * 7919 + open.length * 31) % pool.length];
    });
    await shooter.locator(`.stage [data-cell="${target}"]`).tap();
    await shooter.waitForTimeout(40);
  }
}

async function robot(theme, options = {}, tag = theme) {
  const { page, shot, close } = await phone(theme, options);
  await shot(`${tag}-1-home`);
  await page.locator('.menu .button').first().tap();
  await page.locator('.tier').nth(0).tap();
  await shot(`${tag}-2-setup`);
  await page.locator('.setup .primary').tap();
  await play([page], 22);
  await page.locator('.status.mine, .result').waitFor({ timeout: 20_000 });
  await shot(`${tag}-3-battle`);
  await close();
}

async function friends() {
  const [a, b] = await Promise.all([phone('soft'), phone('dark')]);
  await a.page.getByRole('button', { name: 'Играть с другом' }).tap();
  await a.shot('online-1-lobby');
  await a.page.getByRole('button', { name: 'Создать комнату' }).tap();
  await a.shot('online-2-code');
  const code = (await a.page.locator('.room-code').textContent()).replace(' ', '');
  await b.page.goto(`${url}?room=${code}`);
  for (const { page } of [a, b]) await page.locator('.setup').waitFor();
  await a.page.locator('.setup .primary').tap();
  await a.shot('online-3-waiting');
  await b.page.locator('.setup .primary').tap();
  await play([a.page, b.page], 40);
  await a.shot('online-4-battle');
  await play([a.page, b.page], 250);
  await a.page.locator('.result').waitFor();
  await b.page.locator('.result').waitFor();
  await Promise.all([a.shot('online-5-result'), b.shot('online-6-result')]);
  await Promise.all([a.close(), b.close()]);
}

await Promise.all([robot('dark'), robot('light'), robot('contrast', { locale: 'en-US' }), robot('soft'), robot('dark', { width: 780, height: 360 }, 'wide'), friends()]);
await browser.close();
