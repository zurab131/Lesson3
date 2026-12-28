import { expect, test, type Page } from '@playwright/test';
import { freePuzzle, journeyWords } from '../../src/levels';
import { ALPHABET, entryOf, type Lang } from '../../src/words';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const menu = (page: Page, name: RegExp) => page.locator('.menu .button', { hasText: name });
const key = (page: Page, letter: string) => page.locator('.key', { hasText: new RegExp(`^${letter}$`) });
const wordAt = (index: number, lang: Lang = 'ru') => journeyWords(lang)[index]!;
const wrong = (word: string, lang: Lang = 'ru') => [...ALPHABET[lang]].filter((l) => !word.includes(l));
const passed = (count: number, from = 0) => Object.fromEntries(Array.from({ length: count }, (_, i) => [i + from, { bestMs: 60_000, clean: i % 3 !== 1 }]));

const put = (page: Page, records: Record<string, unknown>) =>
  page.evaluate((all) => {
    for (const [name, value] of Object.entries(all)) localStorage.setItem(`CapacitorStorage.${name}`, typeof value === 'string' ? value : JSON.stringify(value));
  }, records);
const saved = (page: Page, name: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`CapacitorStorage.${k}`) || 'null'), name);

async function home(page: Page, records: Record<string, unknown> = {}) {
  await page.goto('/');
  await put(page, records);
  await page.reload();
  await page.locator('.splash').tap();
  await expect(page.locator('.home')).toBeVisible();
}
/** Открывает уровень путешествия, все прежние уже пройдены. */
async function level(page: Page, index: number, settings: Record<string, unknown> = {}, lang: Lang = 'ru') {
  await home(page, { settings: { language: lang, ...settings }, [`progress.${lang}`]: passed(index) });
  await menu(page, /^(Путешествие|Journey)/).tap();
  await page.locator('.level').nth(index).tap();
  await expect(page.locator('.game')).toBeVisible();
}
const hit = (page: Page, letter: string) => key(page, letter).tap();
async function solve(page: Page, word: string) {
  for (const letter of new Set(word)) if (!(await key(page, letter).getAttribute('class'))!.includes('hit')) await hit(page, letter);
}
async function lose(page: Page, word: string) {
  for (const letter of wrong(word).slice(0, 9)) await hit(page, letter);
  await expect(page.locator('.stuck')).toBeVisible();
  await page.waitForTimeout(450);
}
async function hide(page: Page, state: 'hidden' | 'visible') {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}
const sticks = (page: Page) => page.locator('.stage .slate path:not(.thin)');

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`заставка стоит около 2 секунд, движение: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const mark = document.querySelector('.splash') ? 'shown' : 'gone';
        const times = ((window as never as { times: Record<string, number> }).times ??= {});
        if (mark === 'shown' || times.shown) times[mark] ??= performance.now();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/');
    await expect(page.locator('.splash')).toHaveCount(1);
    await expect(page.locator('.splash')).toHaveCount(0);
    await expect(button(page, /Путешествие/)).toBeVisible();
    const { shown, gone } = await page.evaluate(() => (window as never as { times: { shown: number; gone: number } }).times);
    expect(gone - shown).toBeGreaterThan(1900);
    expect(gone - shown).toBeLessThan(2600);
  });
}

test('заставка: касание убирает её сразу и не нажимает кнопку под ней', async ({ page }) => {
  await page.goto('/');
  const journey = button(page, /Путешествие/);
  await expect(page.locator('.splash')).toHaveCount(1);
  const at = (await journey.boundingBox())!;
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 500 });
  await expect(journey).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page.locator('.map')).toHaveCount(0);
});

for (const [index, lang] of [[0, 'ru'], [40, 'ru'], [95, 'en']] as const) {
  test(`уровень ${index + 1} (${lang}) проходится касаниями: звезда, прогресс, следующий открыт`, async ({ page }) => {
    await level(page, index, {}, lang);
    const word = wordAt(index, lang);
    await expect(page.locator('.slot')).toHaveCount(word.length);
    await hit(page, wrong(word, lang)[0]!);
    await solve(page, word);
    await expect(page.locator('.result.won')).toBeVisible();
    await expect(page.locator('.badge')).toBeVisible();
    await expect(page.locator('.story')).toHaveText(entryOf(lang, word).exact);
    expect((await saved(page, `progress.${lang}`))[index].clean).toBe(true);
    expect(await page.evaluate((l) => localStorage.getItem(`CapacitorStorage.game.${l}`), lang)).toBe('');
    await page.waitForTimeout(450);
    // Пятый уровень группы сначала показывает картину.
    if (await page.locator('.photo.large').count()) await page.locator('.panel .primary').tap();
    await page.locator('.result .primary').tap();
    await expect(page.locator('.caption')).toHaveText(new RegExp(` ${index + 2}$`));
  });
}

test('последний уровень ведёт на карту, а не в пустоту', async ({ page }) => {
  await level(page, 99);
  await expect(page.locator('.clue')).toContainText('Подсказки пока нет');
  await solve(page, wordAt(99));
  await page.waitForSelector('.photo.large');
  await page.waitForTimeout(450);
  await page.locator('.panel .primary').tap();
  await page.locator('.result .primary').tap();
  await expect(page.locator('.map')).toBeVisible();
});

test('виселица рисуется по палочке за ошибку; повтор буквы ничего не стоит', async ({ page }) => {
  await level(page, 50);
  const letters = wrong(wordAt(50));
  await expect(sticks(page)).toHaveCount(0);
  for (let i = 0; i < 8; i++) {
    await hit(page, letters[i]!);
    await expect(sticks(page)).toHaveCount(i + 1);
  }
  await expect(page.locator('#left')).toHaveAttribute('aria-label', 'Осталось попыток: 1');
  await key(page, letters[0]!).tap({ force: true });
  await expect(sticks(page)).toHaveCount(8);
  await expect(page.locator('.caption')).toHaveText('Осталась одна попытка');
});

test('рисунок закончен: слово по кнопке, проигрыш посчитан один раз, дальше другое слово', async ({ page }) => {
  await home(page);
  await menu(page, /^Играть/).tap();
  await expect(page.locator('.tier')).toHaveCount(4);
  await page.locator('.tier').nth(2).tap();
  const { word } = freePuzzle('ru', 2, 0);
  await lose(page, word);
  await page.reload();
  await page.locator('.splash').tap();
  await menu(page, /^Продолжить/).tap();
  await expect(page.locator('.stuck')).toBeVisible();
  await page.waitForTimeout(450);
  await button(page, 'Показать слово').tap();
  await expect(page.locator('.result h2')).toHaveText('В этот раз не вышло');
  expect((await page.locator('.slot').allTextContents()).join('')).toBe(word);
  await expect(page.locator('.slot.late')).toHaveCount(word.length);
  expect((await saved(page, 'free.ru')).tiers[2]).toMatchObject({ next: 1, lost: 1, solved: 0 });
  await page.waitForTimeout(450);
  await button(page, 'Другое слово').tap();
  await expect(page.locator('.slot')).toHaveCount(freePuzzle('ru', 2, 1).word.length);
});

test('попытка за рекламу: закрытый ролик и «рекламы нет» ничего не дают, досмотренный стирает одну палочку', async ({ page }) => {
  await level(page, 50);
  await lose(page, wordAt(50));
  const ask = button(page, 'Ещё попытка за рекламу');
  await ask.tap();
  await button(page, 'Закрыть без награды').tap();
  await expect(sticks(page)).toHaveCount(9);
  await page.waitForTimeout(450);
  await ask.tap();
  await button(page, /рекламы нет/).tap();
  await expect(page.locator('.stuck')).toContainText('Реклама сейчас недоступна');
  await page.waitForTimeout(450);
  await ask.tap();
  await expect(button(page, 'Готово')).toBeDisabled();
  await button(page, 'Готово').tap({ timeout: 9000 });
  await expect(sticks(page)).toHaveCount(8);
  await solve(page, wordAt(50));
  await expect(page.locator('.result.won')).toBeVisible();
  await expect(page.locator('.badge')).toHaveCount(0);
});

test('совет: точная подсказка, потом буквы; три бесплатны, четвёртый за рекламу', async ({ page }) => {
  await level(page, 50);
  const { word, foggy, exact } = entryOf('ru', wordAt(50));
  await expect(page.locator('.clue')).toContainText(foggy);
  await page.locator('.hint-key').tap();
  await expect(page.locator('.clue')).toContainText(exact);
  await page.locator('.hint-key').tap();
  await expect(page.locator('.slot.open').first()).toHaveText(word[0]!);
  await page.locator('.hint-key').tap();
  await page.locator('.hint-key').tap();
  await expect(page.locator('.advice')).toBeVisible();
  await button(page, 'Продолжить без совета').tap();
  await expect(page.locator('.keyboard')).toBeVisible();
});

test('перезапуск посреди партии возвращает слово, рисунок и время', async ({ page }) => {
  await level(page, 50);
  await hit(page, wordAt(50)[0]!);
  await hit(page, wrong(wordAt(50))[3]!);
  await page.waitForTimeout(1300);
  await hide(page, 'hidden');
  await page.reload();
  await page.locator('.splash').tap();
  await menu(page, /^Продолжить/).tap();
  await expect(sticks(page)).toHaveCount(1);
  await expect(page.locator('.slot.open').first()).toHaveText(wordAt(50)[0]!);
  await expect(page.locator('#time')).not.toHaveText('0:00');
});

test('пауза прячет слово, подсказку и буквы, время стоит', async ({ page }) => {
  await level(page, 50);
  await expect(page.locator('#time')).toHaveText('0:00');
  await hit(page, wordAt(50)[0]!);
  await button(page, 'Пауза').tap();
  const time = await page.locator('#time').textContent();
  for (const part of ['.clue', '.slot.open b']) expect(await page.locator(part).first().evaluate((e) => getComputedStyle(e).visibility)).toBe('hidden');
  await page.waitForTimeout(1500);
  expect(await page.locator('#time').textContent()).toBe(time);
  await page.keyboard.press('Escape');
  await expect(page.locator('.sheet')).toHaveCount(0);
});

test('повреждённая партия не ломает запуск и не трогает остальное', async ({ page }) => {
  await home(page, { 'game.ru': '{"v":1,"word":', 'progress.ru': passed(7) });
  await expect(page.locator('.notice')).toBeVisible();
  await expect(menu(page, /^Путешествие/)).toContainText('7 / 100');
});

test('другой уровень спрашивает, прежде чем заменить начатую партию; «Другое слово» тоже', async ({ page }) => {
  await level(page, 50);
  await hit(page, wordAt(50)[0]!);
  await button(page, 'Назад').tap();
  await menu(page, /^Играть/).tap();
  await page.locator('.tier').first().tap();
  await expect(page.locator('#sheet-title')).toHaveText('Начать другую партию?');
  await button(page, 'Начать').tap();
  await expect(page.locator('.caption')).toHaveText('Начинающий, 1');
  await button(page, 'Пауза').tap();
  await button(page, 'Другое слово').tap();
  await button(page, 'Начать').tap();
  await expect(page.locator('.caption')).toHaveText('Начинающий, 2');
});

test('сдвиг, второй палец и отмена системы букву не называют', async ({ page }) => {
  await level(page, 50);
  const box = (await key(page, 'Ж').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', touchPoints: { x: number; y: number; id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [{ x, y, id: 1 }]);
  await send('touchMove', [{ x: x + 40, y, id: 1 }]);
  await send('touchEnd', []);
  const idle = (what: string) => expect(page.locator('.key.hit, .key.miss, .key.pressed'), what).toHaveCount(0);
  await idle('сдвиг');
  await send('touchStart', [{ x, y, id: 1 }]);
  await send('touchStart', [{ x, y, id: 1 }, { x: x + 90, y, id: 2 }]);
  await send('touchEnd', []);
  await idle('второй палец');
  await send('touchStart', [{ x, y, id: 1 }]);
  await send('touchCancel', []);
  await idle('отмена');
  await send('touchStart', [{ x, y, id: 1 }]);
  await expect(page.locator('.key.pressed')).toHaveCount(1);
  await send('touchEnd', []);
  await expect(page.locator('.key.hit, .key.miss')).toHaveCount(1);
});

test('последнее касание не нажимает кнопку итога; касание пропускает ожидание', async ({ page }) => {
  await level(page, 50);
  await solve(page, wordAt(50));
  await expect(page.locator('.finishing')).toHaveCount(1);
  await page.touchscreen.tap(196, 200);
  await expect(page.locator('.result.won.guarded')).toHaveCount(1);
  await expect(page.locator('.free')).toHaveCount(1);
});

test('у каждого языка своё слово и свой путь; смена языка в партии ничего не теряет', async ({ page }) => {
  await level(page, 50);
  await hit(page, wordAt(50)[0]!);
  await button(page, 'Пауза').tap();
  await button(page, 'Настройки').tap();
  await page.locator('[name="language"]').selectOption('en');
  await expect(page.locator('#sheet-title')).toHaveText('Settings');
  await button(page, 'Close').tap();
  await expect(menu(page, /^Journey/)).toContainText('0 / 100');
  await expect(menu(page, /^Continue/)).toHaveCount(0);
  await button(page, 'Settings').tap();
  await page.locator('[name="language"]').selectOption('ru');
  await button(page, 'Закрыть').tap();
  await menu(page, /^Продолжить/).tap();
  await expect(page.locator('.slot.open').first()).toHaveText(wordAt(50)[0]!);
});

test('на английских экранах нет русского', async ({ page }) => {
  await home(page, { settings: { language: 'en' }, 'progress.en': passed(28) });
  const clean = async () => expect(await page.locator('#app').innerText()).not.toMatch(/[а-яё]/i);
  await clean();
  for (const name of [/^Journey/, /^Daily/, /^Play/, /^Album/, /^Medals/, /^Our games/]) {
    await menu(page, name).tap();
    await clean();
    await button(page, 'Back').tap();
  }
  await menu(page, /^How to play/).tap();
  await clean();
  await button(page, 'Close').tap();
  await menu(page, /^Play/).tap();
  await page.locator('.tier').nth(3).tap();
  await clean();
  for (const letter of wrong(freePuzzle('en', 3, 0).word, 'en').slice(0, 9)) await hit(page, letter);
  await clean();
  await page.waitForTimeout(450);
  await button(page, 'Show the word').tap();
  await clean();
});

test('QA-04: порядок меню как в других играх серии', async ({ page }) => {
  await home(page);
  const names = (await page.locator('.menu .button').allTextContents()).map((s) => s.replace(/\d.*/, '').trim());
  expect(names).toEqual(['Путешествие', 'Задача дня', 'Играть', 'Альбом', 'Медали', 'Наши игры', 'Настройки', 'Как играть']);
});

test('карта: сто точек, открыты три вперёд; пятый уровень собирает картину один раз', async ({ page }) => {
  await home(page, { 'progress.ru': passed(4) });
  await menu(page, /^Путешествие/).tap();
  await expect(page.locator('.level')).toHaveCount(100);
  await expect(page.locator('.level:not(.locked)')).toHaveCount(7);
  await page.locator('.level.next').tap();
  await solve(page, wordAt(4));
  await expect(page.locator('#sheet-title')).toHaveText('Картина собрана!');
  await page.waitForTimeout(450);
  await page.locator('.panel .primary').tap();
  await button(page, 'Назад').tap();
  await menu(page, /^Альбом/).tap();
  await expect(page.locator('.photo.complete')).toHaveCount(1);
});

test('задача дня решается и отмечена в календаре', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-28T10:00:00Z') });
  await home(page);
  await menu(page, /^Задача дня/).tap();
  await page.locator('.play').tap();
  const word = await page.evaluate(() => document.querySelectorAll('.slot').length);
  expect(word).toBeGreaterThan(2);
  for (let i = 0; i < 3; i++) await page.locator('.hint-key').tap();
  expect((await saved(page, 'game.ru')).mode).toEqual({ kind: 'daily', day: '2026-12-28' });
  await solve(page, (await saved(page, 'game.ru')).word);
  await page.clock.runFor(2500);
  await expect(page.locator('.result.won')).toBeVisible();
  expect(Object.keys(await saved(page, 'daily.ru'))).toEqual(['2026-12-28']);
});

test('музыка: звучит в партии, молчит на паузе, в меню, в фоне и когда выключена', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as never as { sounds: number; contexts: AudioContext[] };
    w.sounds = 0;
    w.contexts = [];
    const Real = window.AudioContext;
    window.AudioContext = class extends Real {
      constructor() {
        super();
        w.contexts.push(this);
      }
      override createOscillator() {
        w.sounds++;
        return super.createOscillator();
      }
    };
  });
  /** Сколько нот поставлено в очередь за полтора такта. */
  const heard = async () => {
    const count = () => page.evaluate(() => (window as never as { sounds: number }).sounds);
    await page.waitForTimeout(300);
    const before = await count();
    await page.waitForTimeout(6000);
    return (await count()) - before;
  };
  test.setTimeout(90_000);
  await level(page, 50);
  await hit(page, wordAt(50)[0]!);
  expect(await heard()).toBeGreaterThan(3);
  await button(page, 'Пауза').tap();
  expect(await heard()).toBe(0);
  await button(page, 'Настройки').tap();
  await page.locator('[name="music"]').selectOption('crickets');
  expect(await heard()).toBeGreaterThan(3);
  await page.locator('[name="music"]').selectOption('off');
  expect(await heard()).toBe(0);
  expect((await saved(page, 'settings')).music).toBe('off');
  await page.locator('[name="music"]').selectOption('radiola');
  await button(page, 'Закрыть').tap();
  await button(page, 'Продолжить').tap();
  await hide(page, 'hidden');
  await expect.poll(() => page.evaluate(() => (window as never as { contexts: AudioContext[] }).contexts.map((c) => c.state).join())).not.toContain('running');
  expect(await heard()).toBe(0);
});

test('QA-03: заголовки набраны Manrope 700 из файлов игры, текст — Inter', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const face = (q: string) => page.locator(q).first().evaluate((e) => [getComputedStyle(e).fontFamily.split(',')[0]!.replace(/["']/g, ''), getComputedStyle(e).fontWeight]);
  expect(await face('h1')).toEqual(['Manrope', '700']);
  expect(await face('.hero p')).toEqual(['Inter', '600']);
  const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replace(/["']/g, '')} ${f.weight}`));
  expect(loaded).toContain('Manrope 700');
});

test('«Меньше движения» выключает эффекты и движение, «Контрастное» — рисунки', async ({ page }) => {
  await level(page, 50, { reduceMotion: true });
  await solve(page, wordAt(50));
  await expect(page.locator('.result')).toBeVisible({ timeout: 300 });
  await expect(page.locator('.effects')).toHaveCount(0);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await level(page, 50, { theme: 'contrast' });
  await expect(page.locator('.effects, .backdrop')).toHaveCount(0);
});

test('без сети игра идёт как обычно, наружу не обращается', async ({ page, context }) => {
  const outside: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost')) outside.push(r.url()); });
  await home(page);
  await context.setOffline(true);
  await menu(page, /^Путешествие/).tap();
  await page.locator('.level').first().tap();
  await solve(page, wordAt(0));
  await expect(page.locator('.result.won')).toBeVisible();
  expect(outside).toEqual([]);
});

test('программа чтения с экрана: слово, клавиши и нажатие без касания', async ({ page }) => {
  await level(page, 50);
  const word = wordAt(50);
  await expect(page.locator('.word')).toHaveAttribute('aria-label', /^Слово: неизвестно, /);
  await key(page, word[0]!).evaluate((e: HTMLElement) => e.click());
  await expect(page.locator('.word')).toHaveAttribute('aria-label', new RegExp(`^Слово: ${word[0]}, `));
  await expect(key(page, word[0]!)).toHaveAttribute('aria-label', `${word[0]}, есть в слове`);
});

/** Всё видно, ничего не обрезано и не налезает. */
async function fits(page: Page, scrolls: boolean) {
  const faults = await page.evaluate((canScroll) => {
    const found: string[] = [];
    const name = (e: Element) => `${e.className} ${e.textContent?.slice(0, 20)}`;
    if (document.documentElement.scrollWidth > innerWidth) found.push('страница шире экрана');
    const isShown = (e: Element) => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0;
    for (const e of document.querySelectorAll('button, select, .caption, h1, h2, .option input')) {
      if (e.closest('[aria-hidden="true"], .stage') || !isShown(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.left < -0.5 || r.right > innerWidth + 0.5) found.push(`за краем: ${name(e)}`);
      if (!canScroll && (r.top < -0.5 || r.bottom > innerHeight + 0.5)) found.push(`выше или ниже экрана: ${name(e)}`);
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && !e.matches('select, .key, .level')) found.push(`обрезано: ${name(e)}`);
    }
    const parts = ['.bar', '.subtitle', '.stage', '.dock'].map((s) => document.querySelector(s)?.getBoundingClientRect());
    if (parts.every(Boolean) && innerHeight > 480) {
      for (let i = 1; i < parts.length; i++) if (parts[i]!.top < parts[i - 1]!.bottom - 1) found.push(`часть ${i} налезает на прошлую`);
    }
    return found;
  }, scrolls);
  expect(faults).toEqual([]);
}

/** Крупный системный шрифт: Android увеличивает весь текст, и заданный в пикселях тоже. */
async function largeText(page: Page, zoom: number) {
  if (zoom === 1) return;
  await page.addInitScript((z) => {
    addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = `${16 * z}px`));
  }, zoom);
}

const longest = (lang: Lang) => journeyWords(lang).reduce((best, word, i, all) => (word.length > all[best]!.length ? i : best), 0);
for (const [width, height] of [[320, 568], [360, 640], [393, 780], [412, 915], [600, 960], [780, 360]] as const) {
  for (const zoom of [1, 1.3]) {
    for (const lang of ['ru', 'en'] as const) {
      test(`экран ${width}×${height}, шрифт ×${zoom}, ${lang}: всё помещается`, async ({ page }) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width, height });
        await largeText(page, zoom);
        await home(page, { settings: { language: lang }, [`progress.${lang}`]: passed(98) });
        await fits(page, true);
        for (let i = 0; i < 8; i++) {
          await page.locator('.menu .button').nth(i).tap();
          await page.waitForTimeout(120);
          await fits(page, true);
          if (i < 6) await page.locator('.bar .icon-button').first().tap();
          else await page.locator('.panel .primary').tap();
        }
        const index = longest(lang);
        await page.locator('.menu .button').first().tap();
        await page.locator('.level').nth(index).tap();
        await fits(page, false);
        for (const box of await page.locator('.key').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map(({ width: w, height: h }) => ({ w, h })))) {
          expect(box.h).toBeGreaterThanOrEqual(54);
          expect(box.w).toBeGreaterThanOrEqual(width === 320 ? 32 : 36);
        }
        const word = wordAt(index, lang);
        const slots = (await page.locator('.word').boundingBox())!;
        const last = (await page.locator('.slot').last().boundingBox())!;
        expect(last.x + last.width).toBeLessThanOrEqual(slots.x + slots.width + 1);
        // Подсказка видна целиком, когда шрифт обычный.
        const seen = async () => {
          const clue = (await page.locator('.clue').boundingBox())!;
          const stage = (await page.locator('.stage').boundingBox())!;
          expect(clue.y + clue.height).toBeLessThanOrEqual(stage.y + stage.height + 1);
        };
        if (zoom === 1) await seen();
        await page.locator('.hint-key').tap();
        if (zoom === 1) await seen();
        await page.waitForTimeout(100);
        for (const letter of wrong(word, lang).slice(0, 9)) await hit(page, letter);
        await page.waitForTimeout(600);
        await fits(page, false);
        await page.locator('.stuck .quiet').tap();
        await page.waitForTimeout(500);
        await fits(page, false);
      });
    }
  }
}
