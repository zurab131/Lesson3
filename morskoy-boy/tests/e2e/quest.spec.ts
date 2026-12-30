import { expect, test, type Page } from '@playwright/test';
import { randomFleet } from '../../src/engine/fleet';
import { Mark, newMatch } from '../../src/engine/match';
import { createRandom } from '../../src/engine/prng';
import { cellsIn, isShipCell, puzzleMarks } from '../../src/engine/puzzle';
import { puzzleOf, type Mode } from '../../src/levels';
import { serializeDuel } from '../../src/state/save';
import { serializeQuest } from '../../src/state/quest';
import { systemFont } from './system-font';

const problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems.length = 0;
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = ((run: () => void, ms?: number) => real(run, ms === 2000 ? 0 : ms)) as typeof window.setTimeout;
  });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('request', (r) => !r.url().startsWith('http://localhost:4173/') && problems.push(r.url()));
});
test.afterEach(() => expect(problems).toEqual([]));

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const cell = (page: Page, n: number) => page.locator(`.stage [data-cell="${n}"]`);
const saved = (page: Page, name: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`CapacitorStorage.${k}`) || 'null'), name);
const put = (page: Page, values: Record<string, unknown>) =>
  page.evaluate((all) => {
    for (const [name, value] of Object.entries(all)) localStorage.setItem(`CapacitorStorage.${name}`, typeof value === 'string' ? value : JSON.stringify(value));
  }, values);
const level = (index: number): Mode => ({ kind: 'level', index });
const closed = (mode: Mode, ship: boolean) => {
  const puzzle = puzzleOf(mode);
  const marks = puzzleMarks(puzzle, []);
  return cellsIn(puzzle.size).filter((c) => marks[c] === Mark.UNKNOWN && isShipCell(puzzle, c) === ship);
};
const passed = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [i, { bestMs: 1000, clean: true }]));
const quest = (mode: Mode, part: object = {}) =>
  serializeQuest({ mode, id: 'e2e', shots: [], notes: [], hints: 0, tries: [], rewards: [], elapsedMs: 0, idleMs: null, ...part });
/** Открывает сохранённую задачу. */
async function open(page: Page, mode: Mode, values: Record<string, unknown> = {}, part: object = {}) {
  await page.goto('/');
  await put(page, { quest: quest(mode, part), recent: '"quest"', ...values });
  await page.reload();
  await button(page, /^(Продолжить|Continue)/).tap();
  await expect(page.locator('.quest')).toBeVisible();
}

test('уровень: найти весь флот, звезда, следующий уровень, отметка на карте', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Морские задачи').tap();
  await expect(page.locator('.level:not([disabled])')).toHaveCount(3);
  await button(page, 'Уровень 1').first().tap();
  for (const c of closed(level(0), true)) await cell(page, c).tap();
  const result = page.locator('.result');
  await expect(result).toContainText('Весь флот найден!');
  await expect(result).toContainText('звезда');
  await page.waitForTimeout(450);
  await result.getByRole('button', { name: 'Дальше' }).tap();
  await expect(page.locator('.status')).toContainText('Уровень 2');
  expect((await saved(page, 'progress'))[0].clean).toBe(true);
  expect((await saved(page, 'awards')).wins).toBe(1);
  await button(page, 'Назад').tap();
  await expect(button(page, 'Уровень 1, пройден со звездой')).toBeVisible();
  await expect(page.locator('.level:not([disabled])')).toHaveCount(4);
});

test('отметка «вода»: ничего не стоит, защищает от выстрела, неверную совет находит', async ({ page }) => {
  await open(page, level(0));
  const ship = closed(level(0), true)[0]!;
  await page.locator('.weapon', { hasText: 'Вода' }).tap();
  await cell(page, ship).tap();
  await expect(cell(page, ship)).toHaveClass(/note/);
  await button(page, 'Выстрел').tap();
  await cell(page, ship).tap();
  await expect(page.locator('.told')).toContainText('Сначала снимите');
  await expect(page.locator('.hearts')).toHaveAttribute('aria-label', 'Сердечки: 3 из 3');
  await page.locator('.hint-button').tap();
  await expect(page.locator('.hint-panel')).toContainText('отметок неверна');
  await button(page, 'Почему?').tap();
  await button(page, 'Снять отметку').tap();
  await expect(cell(page, ship)).not.toHaveClass(/note/);
});

test('сохранение: выстрелы, отметки, сердечки, советы и время переживают закрытие', async ({ page }) => {
  await open(page, level(3));
  const hit = closed(level(3), true)[0]!;
  // Попадание само открывает воду рядом: берём клетки, которые после него ещё закрыты.
  const puzzle = puzzleOf(level(3));
  const after = puzzleMarks(puzzle, [hit]);
  const [miss, note] = closed(level(3), false).filter((c) => after[c] === Mark.UNKNOWN) as [number, number];
  await cell(page, hit).tap();
  await cell(page, miss).tap();
  await page.locator('.weapon', { hasText: 'Вода' }).tap();
  await cell(page, note).tap();
  await page.waitForTimeout(1100);
  await page.reload();
  await button(page, /^Продолжить.*Уровень 4/).tap();
  await expect(cell(page, hit)).toHaveClass(/hit|sunk/);
  await expect(cell(page, miss)).toHaveClass(/miss/);
  await expect(cell(page, note)).toHaveClass(/note/);
  await expect(page.locator('.hearts')).toHaveAttribute('aria-label', 'Сердечки: 2 из 3');
});

test('свёрнутая игра и пауза прячут поле, другая задача спрашивает разрешения', async ({ page }) => {
  await open(page, level(0));
  await cell(page, closed(level(0), true)[0]!).tap();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.quest')).toHaveClass(/covered/);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.locator('.sheet').getByRole('button', { name: 'Начать заново' }).tap();
  await page.locator('.sheet').getByRole('button', { name: 'Начать', exact: true }).tap();
  expect((await saved(page, 'quest')).shots).toEqual([]);
  await cell(page, closed(level(0), true)[0]!).tap();
  await button(page, 'Назад').tap();
  await button(page, 'Уровень 2').first().tap();
  await expect(page.locator('.sheet')).toContainText('Начать другую задачу?');
  await button(page, 'Отмена').tap();
  expect((await saved(page, 'quest')).shots).toHaveLength(1);
});

test('задача дня: без сердечек, решённый день отмечен', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Задача дня').tap();
  await page.locator('.play').tap();
  await expect(page.locator('.hearts')).toHaveCount(0);
  const { mode } = await saved(page, 'quest');
  for (const c of closed(mode, false).slice(0, 4)) await cell(page, c).tap();
  await expect(page.locator('.sheet')).toHaveCount(0);
  for (const c of closed(mode, true)) await cell(page, c).tap();
  await expect(page.locator('.result')).toContainText('Задача дня решена!');
  await expect(page.locator('.result')).toContainText('промахов: 4');
  await page.waitForTimeout(450);
  await button(page, 'К календарю').tap();
  await expect(page.locator('.date.today')).toHaveClass(/done/);
});

test('бой с роботом из прежней версии и новая задача не мешают друг другу', async ({ page }) => {
  const fleet = (name: string) => randomFleet(createRandom(name));
  await page.goto('/');
  const old = { sound: false, vibration: true, showTimer: true, reduceMotion: false, aim: false, language: 'ru', theme: 'light' };
  await put(page, { settings: old, game: serializeDuel({ match: newMatch([fleet('a'), fleet('b')], 0), level: 1, id: 'old', elapsedMs: 0, idleMs: null, hints: 0, rewards: [] }), stats: { robot: [{ games: 5, wins: 3, streak: 1, best: 50 }], last: 1 } });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(button(page, /^Продолжить.*Стандартный/)).toBeVisible();
  await button(page, 'Морские задачи').tap();
  await button(page, 'Уровень 1').first().tap();
  await cell(page, closed(level(0), true)[0]!).tap();
  await button(page, 'Назад').tap();
  await button(page, 'Назад').tap();
  await expect(button(page, /^Продолжить.*Уровень 1/)).toBeVisible();
  await button(page, /С роботом/).tap();
  await button(page, /^Продолжить/).tap();
  await expect(page.locator('.battle')).toBeVisible();
  await button(page, 'Назад').tap();
  await expect(button(page, /^Продолжить.*Стандартный/)).toBeVisible();
  expect(await saved(page, 'settings')).toEqual(old);
  expect((await saved(page, 'awards')).wins).toBe(3);
});

test('испорченная задача: игра открывается, прогресс на месте', async ({ page }) => {
  await page.goto('/');
  await put(page, { quest: '{"v":1,', progress: passed(7) });
  await page.reload();
  await expect(page.locator('.notice')).toBeVisible();
  await expect(button(page, /Морские задачи.*7 \/ 100/)).toBeVisible();
});

test('альбом и медали: собранная картина открывается, медаль вручается в итоге', async ({ page }) => {
  const cells = closed(level(4), true);
  await open(page, level(4), { progress: passed(4), awards: { wins: 9 } }, { shots: cells.slice(1), elapsedMs: 1, idleMs: 0 });
  await cell(page, cells[0]!).tap();
  await expect(page.locator('.result')).toContainText('Бумажный кораблик');
  await expect(page.locator('.result')).toContainText('Медаль: Победы, бронза');
  await page.waitForTimeout(450);
  await button(page, 'К карте').tap();
  await button(page, 'Назад').tap();
  await button(page, 'Альбом').tap();
  await button(page, 'Бумажный кораблик').tap();
  await expect(page.locator('.sheet .photo.large')).toBeVisible();
  await button(page, 'Закрыть').tap();
  await button(page, 'Назад').tap();
  await button(page, 'Медали').tap();
  await expect(page.locator('.medal.tier-1', { hasText: 'Победы' }).first()).toContainText('10 из 50');
});

test('музыка выбирается в настройках и запоминается', async ({ page }) => {
  await open(page, level(0));
  await button(page, 'Пауза').tap();
  await button(page, 'Настройки').tap();
  await page.locator('select[name=music]').selectOption('radio');
  await expect(page.locator('select[name=music]')).toHaveValue('radio');
  await page.locator('select[name=music]').selectOption('off');
  expect((await saved(page, 'settings')).music).toBe('off');
});

test('с клавиатуры: стрелки не выходят за край малого поля, Enter стреляет', async ({ page }) => {
  await open(page, level(0));
  await cell(page, 6).focus();
  await page.keyboard.press('ArrowRight');
  await expect(cell(page, 6)).toBeFocused();
  const target = closed(level(0), true)[0]!;
  await cell(page, target).focus();
  await page.waitForTimeout(750);
  await page.keyboard.press('Enter');
  await expect(cell(page, target)).toHaveClass(/hit|sunk/);
});

const SIZES = [[320, 568, 1], [320, 568, 1.3], [360, 640, 1.3], [393, 786, 1.3], [412, 915, 1], [600, 960, 1.3], [780, 360, 1]] as const;
for (const [width, height, font] of SIZES)
  test(`задача помещается: ${width}×${height}, шрифт ${font}`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width, height });
    if (font > 1) await systemFont(page, font);
    for (const [i, theme] of ['dark', 'light', 'soft', 'contrast'].entries()) {
      const language = i % 2 ? 'en' : 'ru';
      const mode = level(i % 2 ? 0 : 98);
      const name = `${theme} ${language}`;
      const tidy = async (where: string) => {
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect!.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => null))));
        const faults = await page.evaluate(() => {
          const bad: string[] = [];
          const box = (e: Element) => e.getBoundingClientRect();
          if (document.documentElement.scrollWidth > innerWidth) bad.push('ширина страницы');
          for (const e of document.querySelectorAll('.game .bar > *, .game .status, .game .status > *, .game .sea, .game .counts > *, .game .coach, .game .dock > *, .game .weapon, .hint-panel button, .hint-panel p, .result button, .result p')) {
            const b = box(e);
            if (b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1) bad.push(`за краем: ${e.className || e.tagName} ${b.left | 0},${b.top | 0},${b.right | 0},${b.bottom | 0}`);
          }
          const parts = ['.bar', '.status', '.coach', '.waters', '.dock'].flatMap((s) => [...document.querySelectorAll(`.quest ${s}`)]);
          for (const [n, a] of parts.entries()) for (const b of parts.slice(n + 1)) {
            const [p, q] = [box(a), box(b)];
            if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) bad.push(`наложение: ${a.className} и ${b.className}`);
          }
          for (const e of document.querySelectorAll('button:not(.cell), .result h2')) {
            if (!e.matches('.level') && e.scrollWidth > e.clientWidth + 1) bad.push(`текст шире: ${e.className || e.textContent}`);
            if (e.matches('button') && (box(e).height < 47 || box(e).width < (e.matches('.date') ? 36 : 48))) bad.push(`мелкая кнопка: ${e.textContent}`);
          }
          return bad;
        });
        expect(faults, `${name}: ${where}`).toEqual([]);
      };
      await open(page, mode, { settings: { theme, language }, progress: passed(97) });
      await tidy('поле');
      if (mode.kind === 'level' && mode.index === 98) {
        const waters = (await page.locator('.waters').boundingBox())!;
        expect(waters.width / 10, `${name}: клетка`).toBeGreaterThanOrEqual(width === 320 ? 23 : width === 360 || width === 780 ? 29 : 32);
      }
      await page.locator('.hint-button').tap();
      await tidy('куда смотреть');
      await page.locator('.hint-panel .primary').tap();
      await tidy('почему');
      const covers = await page.evaluate(() => {
        const [panel, waters] = ['.hint-panel', '.waters'].map((s) => document.querySelector(s)!.getBoundingClientRect());
        return panel!.left < waters!.right && panel!.top < waters!.bottom - 1;
      });
      expect(covers, `${name}: совет не закрывает поле`).toBe(false);
      await page.locator('.hint-panel .primary').tap();
      for (const c of closed(mode, true)) if (!/hit|sunk/.test((await cell(page, c).getAttribute('class'))!)) await cell(page, c).tap();
      await expect(page.locator('.result')).toBeVisible();
      await tidy('итог');
      await page.waitForTimeout(450);
      await page.locator('.result .quiet').tap();
      await tidy('карта');
      for (const screen of [/Альбом|Album/, /Медали|Medals/, /Задача дня|Daily puzzle/]) {
        await button(page, /^(Назад|Back)$/).tap();
        await button(page, screen).tap();
        await tidy(String(screen));
      }
    }
  });
