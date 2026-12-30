// Снимки экранов в docs/screenshots. Запуск: npm run build && node tools/screenshots.mjs
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { JOURNEY, POOLS } from '../src/levels/data.ts';

const out = process.env.OUT ?? 'docs/screenshots';
mkdirSync(out, { recursive: true });
const server = await preview({ preview: { port: 4180, strictPort: true } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const progress = Object.fromEntries(Array.from({ length: 34 }, (_, i) => [i, { bestMs: 60000, clean: i % 4 !== 1 }]));

async function shots(theme, lang, size = [393, 780], short = false) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: lang });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = (run, ms) => real(run, ms === 2000 ? 0 : ms);
  });
  await page.goto('http://localhost:4180/');
  await page.evaluate((all) => {
    for (const [key, value] of Object.entries(all)) localStorage.setItem(`CapacitorStorage.${key}`, JSON.stringify(value));
  }, { settings: { theme, language: lang }, 'progress.ru': progress, 'progress.en': progress });
  await page.reload();
  await page.waitForSelector('.splash', { state: 'detached' });
  const shot = async (name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${size[0]}-${theme}-${lang}-${name}.png` });
  };
  const back = () => page.locator('.bar .icon-button').first().tap();
  const menu = (i) => page.locator('.menu .button').nth(i).tap();
  const key = async (letter) => {
    const button = page.locator('.key:not(.hit):not(.miss)', { hasText: new RegExp(`^${letter}$`) });
    if (await button.count()) await button.tap();
  };
  const letters = lang === 'ru' ? 'ОЕАИНТСРВЛКМДПУЯЫЬГЗБЧЙХЖШЮЦЩЭФЪ' : 'EARIOTNSLCUDPMHGBFYWKVXZJQ';
  await shot('1-home');
  await menu(0);
  if (!short) await shot('2-journey');
  await page.locator('.level.next').tap();
  const word = JOURNEY[lang].split(' ')[34];
  const wrong = [...letters].filter((l) => !word.includes(l));
  for (const l of wrong.slice(0, 6)) await key(l);
  const open = await page.locator('.slot.open').count();
  if (open < word.length - 2) await key([...word].find((l, i) => word.indexOf(l) === i));
  await page.waitForTimeout(2700);
  await shot('3-game');
  for (const l of new Set(word)) if (await page.locator('.keyboard').count()) await key(l);
  await page.waitForSelector('.result');
  await page.waitForTimeout(400);
  if (await page.locator('.panel .primary').count()) {
    await shot('4-picture');
    await page.locator('.panel .primary').tap();
  }
  await shot('5-won');
  await back();
  await menu(2);
  if (!short) await shot('6-tiers');
  await page.locator('.tier').nth(3).tap();
  await shot('7-mega');
  const hard = POOLS[lang][3].split(' ')[0];
  for (const l of [...letters].filter((l) => !hard.includes(l)).slice(0, 9)) await key(l);
  await page.waitForTimeout(600);
  await shot('8-stuck');
  await page.locator('.sheet:not(.guarded) .quiet').tap();
  await shot('9-lost');
  if (!short) {
    await back();
    for (const [i, name] of [[1, '10-daily'], [4, '11-album'], [5, '12-medals'], [3, '13-library']]) {
      await menu(i);
      await shot(name);
      await back();
    }
    await menu(6);
    await shot('14-settings');
    await page.locator('.panel .primary').tap();
    await menu(7);
    await shot('15-help');
  }
  await context.close();
}

const all = [['dark', 'ru'], ['light', 'ru'], ['soft', 'en'], ['contrast', 'ru']].map((a) => shots(...a));
await Promise.all([...all, shots('dark', 'ru', [320, 568], true), shots('dark', 'en', [320, 568], true), shots('light', 'ru', [780, 360], true), shots('soft', 'ru', [600, 960], true)]);
await browser.close();
await server.close();
