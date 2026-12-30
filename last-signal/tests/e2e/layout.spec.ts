import { expect, test, type Page } from '@playwright/test';
import { letters } from './system-letters';
import { answer, centers, home, seed, touch, wrongSteps } from './helpers';

const SIZES = [[320, 568], [360, 640], [393, 780], [412, 860], [600, 960], [780, 360]] as const;

/** Что вылезло за экран, обрезало свой текст или меньше пальца. */
const faults = (page: Page) => page.evaluate(() => {
  const bad: string[] = [];
  const width = innerWidth;
  const top = document.querySelector('.sheet:last-of-type .panel') ?? document.querySelector('#app')!;
  for (const e of top.querySelectorAll<HTMLElement>('button, h1, h2, p, li, label, strong, small, output, select, dt, dd, .tally')) {
    if (!e.offsetWidth || !e.textContent || e.closest('.sr, .board, .licence, [hidden]') || getComputedStyle(e).visibility === 'hidden') continue;
    const box = e.getBoundingClientRect();
    const name = `${e.tagName}.${e.className} «${e.textContent!.trim().slice(0, 30)}»`;
    if (box.left < -0.5 || box.right > width + 0.5) bad.push(`за экраном: ${name}`);
    const range = document.createRange();
    range.selectNodeContents(e);
    // Счётчик советов нарочно выступает за угол кнопки.
    if (e.lastElementChild?.matches('b')) range.setEndBefore(e.lastElementChild);
    const text = range.getBoundingClientRect();
    if (e.tagName !== 'SELECT' && !e.matches('.level') && (text.right > box.right + 1.5 || text.left < box.left - 1.5)) bad.push(`обрезан: ${name}`);
    // Клетки календаря общие для серии: семь в ряд на узком экране крупнее не бывают.
    if (e.tagName === 'BUTTON' && !e.matches('.date') && (box.height < 53.5 || box.width < 44)) bad.push(`мал ${Math.round(box.width)}×${Math.round(box.height)}: ${name}`);
  }
  const board = document.querySelector('.board')?.getBoundingClientRect();
  const dock = document.querySelector('.dock')?.getBoundingClientRect();
  if (board && dock && !document.querySelector('.finished')) {
    const over = Math.min(board.right, dock.right) - Math.max(board.left, dock.left) > 1 && Math.min(board.bottom, dock.bottom) - Math.max(board.top, dock.top) > 1;
    if (over) bad.push('низ экрана закрывает поле');
    if (dock.bottom > innerHeight + 1 || board.bottom > innerHeight + 1 || board.top < 0) bad.push(`не помещается: поле ${Math.round(board.top)}…${Math.round(board.bottom)}, низ ${Math.round(dock.bottom)} из ${innerHeight}`);
  }
  return bad;
});

for (const theme of ['dark', 'light', 'soft', 'contrast'] as const) {
  for (const language of ['ru', 'en'] as const) {
    test(`всё помещается: ${theme}, ${language}`, async ({ page }) => {
      test.setTimeout(240_000);
      await seed(page, { done: 92, settings: { theme, language, reduceMotion: true } });
      await home(page, '?today=2026-12-29');
      const back = () => page.locator('.bar .icon-button').first().click();
      const button = (i: number) => page.locator('.home .menu > .button').nth(i);
      const small = (i: number) => page.locator('.pairs .button').nth(i);
      const closeSheet = () => page.locator('.sheet').click({ position: { x: 2, y: 2 } });
      const check = async (name: string) => {
        for (const [width, height] of SIZES) {
          for (const scale of [1, 1.3]) {
            await page.setViewportSize({ width, height });
            await page.evaluate((s) => { document.documentElement.style.fontSize = `${16 * s}px`; dispatchEvent(new Event('resize')); }, scale);
            await page.waitForTimeout(30);
            expect.soft(await faults(page), `${name} ${width}×${height} шрифт ${scale}`).toEqual([]);
            if (process.env.SHOTS) await page.screenshot({ path: `test-results/matrix/${name}-${theme}-${language}-${width}-x${scale}.png` });
          }
          await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
          expect(await letters(page, 1.3)).toBeGreaterThan(40);
          await page.waitForTimeout(30);
          expect.soft(await faults(page), `${name} ${width}×${height} крупные буквы`).toEqual([]);
          if (process.env.SHOTS) await page.screenshot({ path: `test-results/matrix/${name}-${theme}-${language}-${width}-letters.png` });
          await letters(page, 1);
        }
        await page.setViewportSize({ width: 393, height: 780 });
        await page.evaluate(() => { document.documentElement.style.fontSize = ''; dispatchEvent(new Event('resize')); });
      };
      await check('home');
      await button(0).click(); await check('levels'); await back();
      await button(1).click(); await check('daily'); await back();
      await button(2).click(); await check('free'); await closeSheet();
      await small(0).click(); await check('album'); await back();
      await small(1).click(); await check('medals'); await back();
      await small(2).click(); await check('settings'); await closeSheet();
      await small(3).click(); await check('help'); await closeSheet();
      await button(0).click();
      await page.locator('.level').nth(92).click();
      await check('game');
      await page.locator('.hint-button').click(); await check('hint-look');
      await page.locator('.advice .primary').click(); await check('hint-why');
      await page.locator('.advice .primary').click();
      await page.locator('.bar .icon-button').last().click(); await check('pause');
      await page.locator('.sheet .primary').click();
      const finger = await touch(page);
      const slip = async (n: number) => {
        const cells = await centers(page);
        await finger.drag(wrongSteps(92)[n]!.map((cell) => cells[cell]!));
      };
      const primary = (where: string) => page.locator(`${where} .primary`).last();
      await slip(0); await check('wrong'); await primary('.advice').click();
      await slip(0); await check('wrong-again'); await primary('.advice').click();
      await slip(1); await primary('.advice').click();
      await slip(2); await check('no-hearts');
      await page.locator('.sheet .button').last().click();
      await expect(page.locator('.guarded')).toHaveCount(0);
      await check('lost'); await primary('.result').click();
      await page.locator('.hint-button').click(); await primary('.advice').click(); await primary('.advice').click();
      const c = await centers(page);
      for (const path of answer(92)) await finger.drag(path.map((cell) => c[cell]!));
      await expect(page.locator('.result')).toBeVisible();
      await expect(page.locator('.guarded')).toHaveCount(0);
      await check('result');
      await page.locator('.result .primary').click();
      await page.locator('.bar .icon-button').first().click();
      await page.locator('.banner.lit').first().click(); await check('revival');
    });
  }
}
