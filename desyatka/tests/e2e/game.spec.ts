import { systemFont } from './system-font';
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { pairsOf, replay, type Move } from '../../src/engine/game';
import { freeGame, LEVEL_COUNT, levelGame, TIER_COUNT } from '../../src/levels';
import { serializeGame } from '../../src/state/save';
import { Session } from '../../src/state/session';
import { freeSolution, levelSolution, losingMoves } from '../helpers';

const cell = (page: Page, n: number) => page.locator(`.board [data-cell="${n}"]`);
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const tool = (page: Page, name: 'undo' | 'add' | 'hint-key') => page.locator(`.tool.${name}`);
const saved = (page: Page, name: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(`CapacitorStorage.${k}`) || 'null'), name);
const put = (page: Page, values: Record<string, unknown>) =>
  page.evaluate((all) => {
    for (const [name, value] of Object.entries(all)) {
      localStorage.setItem(`CapacitorStorage.${name}`, typeof value === 'string' ? value : JSON.stringify(value));
    }
  }, values);
const passed = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [i, { bestMs: 60_000, clean: true }]));

/** Настоящие касания через протокол браузера. */
class Finger {
  constructor(private readonly cdp: CDPSession) {}
  static async on(page: Page) {
    return new Finger(await page.context().newCDPSession(page));
  }
  send(type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: { x: number; y: number }[]) {
    return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ ...p, id })) });
  }
}
async function center(target: ReturnType<typeof cell>) {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Открывает уровень (с нуля), предыдущие считаются пройденными. */
async function open(page: Page, level: number, settings: Record<string, unknown> = {}) {
  await page.goto('/');
  await put(page, { progress: passed(level), settings });
  await page.reload();
  await enter(page, level);
}
async function enter(page: Page, level: number) {
  await page.locator('.menu .button', { hasText: /Путешествие|Journey/ }).tap();
  await page.locator('.level').nth(level).tap();
  await expect(page.locator('.board')).toBeVisible();
}
async function play(page: Page, moves: readonly Move[]) {
  for (const move of moves) {
    if (move === 'add') await tool(page, 'add').tap();
    else {
      await cell(page, move[0]).tap();
      await cell(page, move[1]).tap();
    }
  }
}
const firstPair = (level: number) => pairsOf(levelGame(level).start)[0]!;
const TIERS = ['Начинающий', 'Ученик', 'Стандартный', 'Мастер', 'Мега'];
async function choose(page: Page, tier: number) {
  await page.locator('.menu .button', { hasText: /^(Играть|Play)/ }).tap();
  await page.locator('.tier').nth(tier).tap();
}
const caption = (page: Page) => page.locator('.caption');
const look = (page: Page) => page.locator('.board .cell').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));

/** «Мега» за один ход до тупика. */
const LOSING = losingMoves({ kind: 'free', tier: 4, index: 0 });
function nearDeadEnd() {
  const session = Session.start({ kind: 'free', tier: 4, index: 0 }, 'dead', () => 0);
  for (const move of LOSING.slice(0, -1)) session.dispatch(move === 'add' ? { type: 'add' } : { type: 'pair', a: move[0], b: move[1] });
  return serializeGame(session.snapshot());
}
/** Длинная партия, где поле выше экрана: добавления за рекламу дописали много рядов. */
function tallGame() {
  for (let seed = 0; seed < 50; seed++) {
    const session = Session.start({ kind: 'free', tier: 4, index: seed }, 'tall', () => 0);
    for (let n = 0; n < 400 && session.status !== 'won'; n++) {
      if (session.game.board.length > 160 && session.status === 'playing') return serializeGame(session.snapshot());
      const pairs = pairsOf(session.game.board);
      if (session.status === 'stuck') session.redeem('continue_game', `ad-${n}`);
      else if (pairs.length) session.dispatch({ type: 'pair', a: pairs[0]![0], b: pairs[0]![1] });
      else session.dispatch({ type: 'add' });
    }
  }
  throw new Error('длинной партии не нашлось');
}
async function toDeadEnd(page: Page) {
  await page.goto('/');
  await put(page, { game: nearDeadEnd() });
  await page.reload();
  await page.locator('.menu .primary').tap();
  await play(page, LOSING.slice(-1));
  await expect(page.locator('.stuck')).toBeVisible();
  await page.waitForTimeout(450);
}
const ad = (page: Page) => page.getByRole('dialog', { name: 'Тестовая реклама' });
const watchAd = (page: Page) => button(page, 'Досмотрено, награда').tap();
const hide = (page: Page, state: 'hidden' | 'visible') =>
  page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { value: s, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

let problems: string[] = [];
test.beforeEach(async ({ page }, info) => {
  problems = [];
  // Заставку проверяют свои тесты, остальные её не ждут.
  if (!info.title.startsWith('заставка')) {
    await page.addInitScript(() => {
      const real = window.setTimeout;
      window.setTimeout = ((run: () => void, ms?: number) => real(run, ms === 2000 ? 0 : ms)) as typeof window.setTimeout;
    });
  }
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('request', (r) => !r.url().startsWith('http://localhost:4173/') && problems.push(r.url()));
});
test.afterEach(() => expect(problems).toEqual([]));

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
    await enter(page, 0);
    await expect(page.locator('.board .cell')).toHaveCount(8);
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

for (const level of [0, 3, 32]) {
  test(`уровень ${level + 1} проходится касаниями: звезда, прогресс, следующий открыт`, async ({ page }) => {
    await open(page, level);
    await play(page, levelSolution(level));
    await expect(page.getByRole('heading', { name: 'Уровень пройден!' })).toBeVisible({ timeout: 4000 });
    await expect(page.locator('.result .badge')).toHaveText('Звезда');
    expect((await saved(page, 'progress'))[level].clean).toBe(true);
    expect(await saved(page, 'game')).toBeNull();
    await page.waitForTimeout(450);
    await button(page, 'Дальше').tap();
    await expect(caption(page)).toHaveText(`Уровень ${level + 2}`);
  });
}

test('последний уровень не ведёт в пустоту', async ({ page }) => {
  await open(page, LEVEL_COUNT - 1, { reduceMotion: true });
  await play(page, levelSolution(LEVEL_COUNT - 1));
  await expect(page.getByRole('heading', { name: 'Картина собрана!' })).toBeVisible();
  await page.waitForTimeout(450);
  await button(page, 'Закрыть').tap();
  await expect(page.getByRole('heading', { name: 'Все уровни пройдены!' })).toBeVisible();
  await page.locator('.result .primary').tap();
  await expect(page.locator('.level.done')).toHaveCount(LEVEL_COUNT);
});

test('с первого запуска открыты все пять трудностей, и каждая даёт своё поле', async ({ page }) => {
  await page.goto('/');
  for (let tier = 0; tier < TIER_COUNT; tier++) {
    await choose(page, tier);
    if (tier > 0) await button(page, 'Начать').tap();
    const { start, limit } = freeGame(tier, 0);
    await expect(caption(page)).toHaveText(`${TIERS[tier]}, 1 · Очки 0`);
    await expect(page.locator('.board .cell')).toHaveCount(start.length);
    await expect(tool(page, 'add')).toHaveAttribute('aria-label', `Добавить, осталось ${limit}`);
    await expect(tool(page, 'hint-key')).toHaveAttribute('aria-label', 'Совет, осталось 3');
    await play(page, freeSolution(tier, 0).slice(0, 1));
    await button(page, 'Назад').tap();
  }
  await expect(page.locator('.menu .button', { hasText: /^Играть/ })).toContainText('Мега');
  await expect(page.locator('.menu .primary')).toContainText('Мега, 1');
});

test('поле «Начинающего» очищается, очки и успех записаны, следующее другое', async ({ page }) => {
  await page.goto('/');
  await choose(page, 0);
  await play(page, freeSolution(0, 0));
  await expect(page.getByRole('heading', { name: 'Поле очищено!' })).toBeVisible({ timeout: 4000 });
  const { score } = replay(freeGame(0, 0).start, freeGame(0, 0).limit, 0, freeSolution(0, 0))!;
  await expect(page.locator('.points')).toHaveText(`Очки ${score}`);
  expect((await saved(page, 'free')).tiers[0]).toMatchObject({ next: 1, solved: 1, lost: 0, bestScore: score, bestMs: expect.any(Number) });
  expect(await saved(page, 'progress')).toBeNull();
  await page.waitForTimeout(450);
  await button(page, 'Дальше').tap();
  await expect(caption(page)).toHaveText('Начинающий, 2 · Очки 0');
  await button(page, 'Назад').tap();
  await page.locator('.menu .button', { hasText: /^Играть/ }).tap();
  await expect(page.locator('.tier').first()).toContainText('Очищено: 1');
});

test('не пара: выбор переходит на новое число, наказания нет', async ({ page }) => {
  await open(page, 25);
  const { start } = levelGame(25);
  const a = 0;
  const b = start.findIndex((v, c) => c > 0 && v !== start[a] && v + start[a]! !== 10);
  const before = await look(page);
  await cell(page, a).tap();
  await expect(cell(page, a)).toHaveClass(/selected/);
  await cell(page, b).tap();
  await expect(cell(page, b)).toHaveClass(/selected/);
  await expect(page.locator('.cell.selected')).toHaveCount(1);
  await cell(page, b).tap();
  await expect(page.locator('.cell.selected')).toHaveCount(0);
  expect(await look(page)).toEqual(before);
  await expect(page.locator('#time')).toHaveText('0:00');
});

test('подходящие числа, которым мешают другие, не зачёркиваются, игра объясняет почему', async ({ page }) => {
  await open(page, 25);
  const { start } = levelGame(25);
  const pairs = pairsOf(start).map((p) => p.join());
  let blocked: [number, number] | null = null;
  for (let a = 0; a < start.length && !blocked; a++) {
    for (let b = a + 1; b < start.length && !blocked; b++) if (start[a] === start[b] && !pairs.includes(`${a},${b}`)) blocked = [a, b];
  }
  await cell(page, blocked![0]).tap();
  await expect(cell(page, blocked![1])).toHaveClass(/mate/);
  await cell(page, blocked![1]).tap();
  await expect(caption(page)).toHaveText('Между ними есть числа');
  await expect(cell(page, blocked![1])).toHaveAttribute('aria-label', new RegExp(`: ${start[blocked![1]]}$`));
});

test('«Добавить» при живых парах не тратится, без пар дописывает числа по порядку', async ({ page }) => {
  await open(page, 3);
  await tool(page, 'add').tap();
  await expect(caption(page)).toHaveText('На поле ещё есть пара');
  await expect(tool(page, 'add')).toHaveAttribute('aria-label', 'Добавить, осталось 2');
  const { start, limit } = levelGame(3);
  const moves = levelSolution(3);
  const at = moves.indexOf('add');
  await play(page, moves.slice(0, at));
  await expect(tool(page, 'add')).toHaveClass(/ready/);
  await expect(caption(page)).toHaveText('Пар нет. Добавьте числа');
  await tool(page, 'add').tap();
  const { board } = replay(start, limit, 0, moves.slice(0, at + 1))!;
  expect((await look(page)).map((text) => Number(/: (\d)/.exec(text!)?.[1] ?? 0))).toEqual(board);
  await expect(tool(page, 'add')).toHaveAttribute('aria-label', 'Добавить, осталось 1');
  await button(page, 'Вернуть').tap();
  await expect(page.locator('.board .cell')).toHaveCount(start.length);
  await expect(tool(page, 'add')).toHaveAttribute('aria-label', 'Добавить, осталось 2');
});

test('тупик: ход возвращается бесплатно, конец только по кнопке, проигрыш посчитан один раз', async ({ page }) => {
  await toDeadEnd(page);
  await button(page, 'Вернуться назад').tap();
  await expect(page.locator('.tools')).toBeVisible();
  await expect(caption(page)).toHaveText(/Возвращено ходов: \d+/);
  const kept = (await saved(page, 'game')).moves.length;
  expect(kept).toBeLessThan(LOSING.length - 1);
  await play(page, LOSING.slice(kept));
  await page.waitForTimeout(450);
  await page.reload();
  await page.locator('.menu .primary').tap();
  await expect(page.locator('.stuck'), 'выбор переживает перезапуск').toBeVisible();
  await page.waitForTimeout(450);
  await button(page, 'Закончить игру').tap();
  await expect(page.getByRole('heading', { name: 'Игра окончена' })).toBeVisible();
  expect(await saved(page, 'game')).toBeNull();
  expect((await saved(page, 'free')).tiers[4]).toMatchObject({ next: 0, solved: 0, lost: 1 });
  await page.waitForTimeout(450);
  await button(page, 'Ещё раз').tap();
  await expect(page.locator('.cell.gone')).toHaveCount(0);
  await expect(page.locator('.board .cell')).toHaveCount(freeGame(4, 0).start.length);
  expect((await saved(page, 'free')).tiers[4].lost).toBe(1);
});

test('добавление за рекламу: закрытый ролик и «рекламы нет» ничего не отнимают, досмотренный даёт одно', async ({ page }) => {
  test.setTimeout(60_000);
  await toDeadEnd(page);
  const cells = await page.locator('.board .cell').count();
  for (const close of [() => button(page, 'Закрыть без награды').tap(), () => page.keyboard.press('Escape')]) {
    await button(page, 'Посмотреть рекламу и продолжить').tap();
    await expect(ad(page)).toBeVisible();
    await close();
    await expect(ad(page)).toHaveCount(0);
    await expect(page.locator('.stuck')).toContainText('Пар нет');
    await page.waitForTimeout(450);
  }
  for (const outcome of ['Рекламы нет', 'Нет интернета', 'Ошибка ролика']) {
    await button(page, 'Посмотреть рекламу и продолжить').tap();
    await button(page, outcome).tap();
    await expect(page.locator('.stuck')).toContainText('Реклама сейчас недоступна');
    await page.waitForTimeout(450);
  }
  expect(await saved(page, 'game')).toMatchObject({ extra: 0 });
  await page.waitForTimeout(450);
  await button(page, 'Посмотреть рекламу и продолжить').evaluate((e: HTMLElement) => { e.click(); e.click(); });
  await expect(page.locator('.sheet')).toHaveCount(1);
  await watchAd(page);
  await expect(page.locator('.tools')).toBeVisible();
  const left = await page.locator('.board .cell:not(.gone)').count();
  expect(await page.locator('.board .cell').count()).toBe(cells + left / 2);
  expect(await saved(page, 'game')).toMatchObject({ extra: 1 });
});

test('долгая загрузка рекламы: «Не ждать» и «Назад» возвращают к выбору, иначе партия возвращается сама', async ({ page }) => {
  test.setTimeout(60_000);
  await toDeadEnd(page);
  const loading = page.getByRole('dialog', { name: 'Загружаем рекламу' });
  for (const leave of [() => button(page, 'Не ждать').tap(), () => page.keyboard.press('Escape'), null]) {
    await button(page, 'Посмотреть рекламу и продолжить').tap();
    await button(page, 'Следующая не загрузится').tap();
    await page.waitForTimeout(450);
    await button(page, 'Посмотреть рекламу и продолжить').tap();
    await expect(loading).toBeVisible();
    await leave?.();
    await expect(loading).toHaveCount(0, { timeout: 20_000 });
    await expect(page.locator('.stuck')).toContainText(leave ? 'Пар нет' : 'Реклама сейчас недоступна');
    await page.waitForTimeout(450);
  }
  await button(page, 'Посмотреть рекламу и продолжить').tap();
  await watchAd(page);
  expect(await saved(page, 'game')).toMatchObject({ extra: 1 });
});

test('перезапуск посреди ролика партию не портит, рекламу не включает; награда записана сразу', async ({ page }) => {
  await toDeadEnd(page);
  const before = await look(page);
  await button(page, 'Посмотреть рекламу и продолжить').tap();
  await hide(page, 'hidden');
  await expect(ad(page), 'уход в фон ролик не меняет').toBeVisible();
  await page.reload();
  await expect(page.locator('.sheet')).toHaveCount(0);
  await page.locator('.menu .primary').tap();
  await expect(page.locator('.stuck')).toBeVisible();
  expect(await look(page)).toEqual(before);
  expect(await saved(page, 'game')).toMatchObject({ extra: 0 });
  await page.waitForTimeout(450);
  await button(page, 'Посмотреть рекламу и продолжить').tap();
  // Телефон закрыл игру сразу после подтверждения награды.
  await watchAd(page);
  const { extra, grants } = await saved(page, 'game');
  expect([extra, grants.length]).toEqual([1, 1]);
  await page.reload();
  await page.locator('.menu .primary').tap();
  await expect(page.locator('.stuck')).toHaveCount(0);
  expect(await saved(page, 'game')).toMatchObject({ extra: 1, grants });
});

test('пока игрок решает про рекламу, время стоит и поле скрыто', async ({ page }) => {
  await open(page, 25, { reduceMotion: true });
  await play(page, [firstPair(25)]);
  await button(page, 'Назад').tap();
  await put(page, { game: { ...(await saved(page, 'game')), hints: 3 } });
  await page.reload();
  await page.locator('.menu .primary').tap();
  await tool(page, 'hint-key').tap();
  const time = await page.locator('#time').textContent();
  await expect(page.locator('.cell .digit').first()).toBeHidden();
  await page.waitForTimeout(1500);
  await button(page, 'Посмотреть рекламу и получить совет').tap();
  await expect(page.locator('#time')).toHaveText(time!);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('.cell .digit').first()).toBeVisible();
  await expect(page.locator('#time')).not.toHaveText(time!, { timeout: 3000 });
});

test('магазинная сборка: пробного окна и покупки нет, без рекламы игра идёт дальше', async ({ page }) => {
  await page.goto('/?build=store');
  await put(page, { game: nearDeadEnd() });
  await page.reload();
  await page.locator('.menu .primary').tap();
  await play(page, LOSING.slice(-1));
  await page.waitForTimeout(450);
  await button(page, 'Посмотреть рекламу и продолжить').tap();
  await expect(page.locator('.stuck')).toContainText('Реклама сейчас недоступна');
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.getByText(/тестовая|купить/i)).toHaveCount(0);
  await page.waitForTimeout(450);
  await button(page, 'Вернуться назад').tap();
  await expect(page.locator('.tools')).toBeVisible();
});

test('совет в три шага; три бесплатны, четвёртый за рекламу, звезды нет', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 25, { reduceMotion: true });
  const next = () => page.locator('.advice .primary').tap();
  for (const left of [3, 2, 1]) {
    await expect(tool(page, 'hint-key')).toHaveAttribute('aria-label', `Совет, осталось ${left}`);
    await tool(page, 'hint-key').tap();
    // Закрытый и открытый снова совет тратится один раз.
    await button(page, 'Закрыть').tap();
    await tool(page, 'hint-key').tap();
    await expect(page.locator('.advice')).toContainText('Посмотрите на');
    await expect(page.locator('.cell.target')).toHaveCount(0);
    await next();
    await expect(page.locator('.advice')).toContainText(/вместе дают 10|одинаковые/);
    await expect(page.locator('.cell.target')).toHaveCount(2);
    await next();
  }
  await expect(page.locator('.cell.gone')).toHaveCount(6);
  await expect(tool(page, 'hint-key')).toHaveAttribute('aria-label', 'Совет, за просмотр рекламы');
  await tool(page, 'hint-key').tap();
  await expect(page.getByRole('dialog', { name: 'Советы закончились' })).toBeVisible();
  await button(page, 'Посмотреть рекламу и получить совет').tap();
  await watchAd(page);
  await expect(page.locator('.advice')).toContainText('Посмотрите на');
  expect(await saved(page, 'game')).toMatchObject({ hints: 4, hintExtra: 1 });
});

test('по советам уровень проходится до конца', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 3, { reduceMotion: true });
  for (let i = 0; i < 40 && (await page.locator('.result').count()) === 0; i++) {
    await tool(page, 'hint-key').tap();
    if (await page.getByText('Советы закончились').count()) {
      await button(page, 'Посмотреть рекламу и получить совет').tap();
      await watchAd(page);
    }
    while (await page.locator('.advice .primary').count()) await page.locator('.advice .primary').tap();
  }
  await expect(page.locator('.result')).toContainText('с помощью');
  expect((await saved(page, 'progress'))[3].clean).toBe(false);
});

test('из безнадёжного поля советы выводят к победе, а не ходят по кругу', async ({ page }) => {
  test.setTimeout(60_000);
  // «Начинающий, 15», как у игрока: пар нет, добавление есть, но победить отсюда нельзя.
  const mode = { kind: 'free', tier: 0, index: 14 } as const;
  const session = Session.start(mode, 'loop', () => 0);
  const lost = losingMoves(mode);
  for (const m of lost.slice(0, lost.lastIndexOf('add'))) session.dispatch(m === 'add' ? { type: 'add' } : { type: 'pair', a: m[0], b: m[1] });
  await page.goto('/');
  await put(page, { game: serializeGame(session.snapshot()), settings: { reduceMotion: true } });
  await page.reload();
  await page.locator('.menu .primary').tap();
  let backs = 0;
  for (let i = 0; i < 60 && (await page.locator('.result').count()) === 0; i++) {
    await tool(page, 'hint-key').tap();
    if (await page.getByText('Советы закончились').count()) {
      await button(page, 'Продолжить без совета').tap();
      // Дальше советы за рекламу. Правка сохранения заменяет ролики.
      await button(page, 'Назад').tap();
      await put(page, { game: { ...(await saved(page, 'game')), hints: 0, hintAt: '' } });
      await page.reload();
      await page.locator('.menu .primary').tap();
      continue;
    }
    if (await button(page, 'Вернуться назад').count()) backs++;
    while (await page.locator('.advice .primary').count()) await page.locator('.advice .primary').tap();
  }
  await expect(page.locator('.result.won')).toBeVisible();
  expect(backs).toBe(1);
});

test('перезапуск посреди партии возвращает поле, выбор, отмену и время', async ({ page }) => {
  await open(page, 25);
  await play(page, levelSolution(25).slice(0, 4));
  const left = (await page.locator('.cell:not(.gone)').first().getAttribute('data-cell'))!;
  await cell(page, Number(left)).tap();
  await page.waitForTimeout(1200);
  // Игру закрывают без паузы: записано всё до последнего касания.
  const before = await look(page);
  await page.reload();
  await button(page, 'Продолжить Уровень 26').tap();
  expect(await look(page)).toEqual(before);
  await expect(cell(page, Number(left))).toHaveClass(/selected/);
  for (let i = 0; i < 4; i++) await tool(page, 'undo').tap();
  await expect(tool(page, 'undo')).toBeDisabled();
  await expect(page.locator('.cell.gone')).toHaveCount(0);
});

test('QA-01: до первой пары время стоит на нуле, выбор его не запускает', async ({ page }) => {
  await open(page, 25);
  await cell(page, 0).tap();
  await page.waitForTimeout(2200);
  await expect(page.locator('#time')).toHaveText('0:00');
  await cell(page, 0).tap();
  await play(page, [firstPair(25)]);
  await expect(page.locator('#time')).toHaveText('0:01', { timeout: 3000 });
});

test('пауза прячет поле и останавливает время, «Назад» продолжает', async ({ page }) => {
  await open(page, 25);
  await play(page, [firstPair(25)]);
  await page.waitForTimeout(700);
  await button(page, 'Пауза').tap();
  await expect(page.locator('.cell .digit').first()).toBeHidden();
  const time = await page.locator('#time').textContent();
  await page.waitForTimeout(1200);
  await expect(page.locator('#time')).toHaveText(time!);
  await button(page, 'Начать заново').tap();
  await expect(page.getByRole('dialog', { name: 'Начать поле заново?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cell .digit').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, /Путешествие/)).toBeVisible();
});

test('уход в фон ставит паузу и сохраняет; с главного экрана партия не пишется', async ({ page }) => {
  await open(page, 25);
  await play(page, [firstPair(25)]);
  await hide(page, 'hidden');
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  expect((await saved(page, 'game')).moves).toEqual([firstPair(25)]);
  await hide(page, 'visible');
  await button(page, 'На главный').tap();
  await put(page, { game: 'x' });
  await hide(page, 'hidden');
  expect(await page.evaluate(() => localStorage.getItem('CapacitorStorage.game'))).toBe('x');
});

test('повреждённая партия не ломает запуск и не трогает остальное', async ({ page }) => {
  for (const junk of ['{', '{"v":1}', '[]']) {
    await page.goto('/');
    await put(page, { game: junk, progress: passed(3), settings: { theme: 'soft' } });
    await page.reload();
    await expect(page.getByText('Прошлую партию не удалось открыть')).toBeVisible();
    await expect(button(page, /Путешествие 3/)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'soft');
  }
});

test('другой уровень спрашивает, прежде чем заменить начатую партию', async ({ page }) => {
  await open(page, 5);
  await play(page, [firstPair(5)]);
  await button(page, 'Назад').tap();
  await button(page, /Путешествие/).tap();
  await page.locator('.level').nth(0).tap();
  await button(page, 'Отмена').tap();
  await page.locator('.level').nth(5).tap();
  await expect(page.locator('.cell.gone')).toHaveCount(2);
});

test('«Другое поле» спрашивает и даёт следующее той же трудности', async ({ page }) => {
  await page.goto('/');
  await choose(page, 3);
  await button(page, 'Пауза').tap();
  await button(page, 'Другое поле').tap();
  await button(page, 'Начать').tap();
  await expect(caption(page)).toHaveText('Мастер, 2 · Очки 0');
  expect((await saved(page, 'free')).tiers[3]).toMatchObject({ next: 1, solved: 0, lost: 0 });
});

test('сдвиг, второй палец и отмена системы не делают ход', async ({ page }) => {
  await open(page, 25);
  const finger = await Finger.on(page);
  const [from, other] = [await center(cell(page, 0)), await center(cell(page, 4))];
  const idle = () => expect(page.locator('.cell.selected, .cell.pressed')).toHaveCount(0);
  await finger.send('touchStart', [from]);
  await finger.send('touchMove', [{ x: from.x + 14, y: from.y }]);
  await finger.send('touchEnd', []);
  await idle();
  await finger.send('touchStart', [from]);
  await finger.send('touchStart', [from, other]);
  await finger.send('touchEnd', []);
  await idle();
  await finger.send('touchStart', [from]);
  await finger.send('touchCancel', []);
  await idle();
  await finger.send('touchStart', [from]);
  await finger.send('touchMove', [{ x: from.x + 5, y: from.y + 4 }]);
  await finger.send('touchEnd', []);
  await expect(cell(page, 0)).toHaveClass(/selected/);
});

test('большое поле прокручивается пальцем, прокрутка числа не выбирает', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await put(page, { game: tallGame() });
  await page.reload();
  await page.locator('.menu .primary').tap();
  const stage = page.locator('.stage');
  const room = await stage.evaluate((e) => e.scrollHeight - e.clientHeight);
  expect(room).toBeGreaterThan(20);
  await stage.evaluate((e) => (e.scrollTop = 0));
  const box = (await stage.boundingBox())!;
  const finger = await Finger.on(page);
  const [x, y] = [box.x + box.width / 2, box.y + box.height - 40];
  await finger.send('touchStart', [{ x, y }]);
  for (let i = 1; i <= 8; i++) {
    await finger.send('touchMove', [{ x, y: y - i * 15 }]);
    await page.waitForTimeout(16);
  }
  await finger.send('touchEnd', []);
  await expect.poll(() => stage.evaluate((e) => e.scrollTop)).toBeGreaterThan(20);
  await expect(page.locator('.cell.selected')).toHaveCount(0);
  // Верх и низ поля достижимы целиком.
  await stage.evaluate((e) => (e.scrollTop = 0));
  expect((await page.locator('.board').boundingBox())!.y).toBeGreaterThanOrEqual(box.y - 1);
});

test('касание победы не нажимает кнопку итога, поле при победе не меняет размера', async ({ page }) => {
  await open(page, 0, { reduceMotion: true });
  const moves = levelSolution(0);
  await play(page, moves.slice(0, -1));
  const before = await page.locator('.board').boundingBox();
  await play(page, moves.slice(-1));
  await expect(page.locator('.result.guarded')).toBeVisible();
  expect(await page.locator('.board').boundingBox()).toEqual(before);
  await expect(page.locator('.result.guarded')).toHaveCount(0);
  await expect(page.locator('.result')).toBeVisible();
});

test('касание пропускает ожидание итога, уход с экрана его отменяет', async ({ page }) => {
  await open(page, 0);
  await play(page, levelSolution(0));
  await expect(page.locator('.finishing')).toHaveCount(1);
  await page.touchscreen.tap(200, 150);
  await expect(page.locator('.result')).toBeVisible({ timeout: 300 });
  await page.waitForTimeout(450);
  await button(page, 'Ещё раз').tap();
  await play(page, levelSolution(0));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1800);
  await expect(page.locator('.result')).toHaveCount(0);
  await expect(button(page, /Путешествие 1/)).toBeVisible();
});

test('настройки посреди партии: язык, оформление, время, отметки; партия цела', async ({ page }) => {
  await open(page, 25);
  await play(page, [firstPair(25)]);
  const chosen = Number(await page.locator('.cell:not(.gone)').first().getAttribute('data-cell'));
  await cell(page, chosen).tap();
  await expect(page.locator('.cell.mate').first()).toBeVisible();
  await button(page, 'Пауза').tap();
  await button(page, 'Настройки').tap();
  await page.locator('[name="highlight"]').tap();
  await page.locator('[name="showTimer"]').tap();
  await page.locator('[name="theme"]').selectOption('light');
  await page.locator('[name="language"]').selectOption('en');
  await button(page, 'Close').tap();
  await button(page, 'Continue').tap();
  await expect(cell(page, firstPair(25)[0])).toHaveAttribute('aria-label', /^Row .*empty$/);
  await expect(cell(page, chosen)).toHaveClass(/selected/);
  await expect(page.locator('.cell.mate')).toHaveCount(0);
  await expect(page.locator('#time')).toBeHidden();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(button(page, /Continue Level 26/)).toBeVisible();
});

test('на английских экранах нет русского', async ({ page }) => {
  await page.goto('/');
  await put(page, { game: nearDeadEnd(), settings: { language: 'en' }, progress: passed(4) });
  await page.reload();
  const clean = async () => {
    const text = await page.evaluate(() =>
      [document.title, document.body.innerText, ...[...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'))].join(' '),
    );
    expect(text.replace('Русский', '')).not.toMatch(/[а-яё]/i);
  };
  await clean();
  await page.locator('.menu .primary').tap();
  await tool(page, 'add').tap();
  await clean();
  await tool(page, 'hint-key').tap();
  await clean();
  await page.locator('.advice .quiet').tap();
  await play(page, LOSING.slice(-1));
  await clean();
  await page.waitForTimeout(450);
  await button(page, 'Watch ad and continue').tap();
  await clean();
  await button(page, 'Close without a reward').tap();
  await page.waitForTimeout(450);
  await button(page, 'End game').tap();
  await clean();
  await button(page, 'Back').tap();
  await button(page, 'Settings').tap();
  await clean();
  await button(page, 'Close').tap();
  await button(page, 'How to play').tap();
  await clean();
  await button(page, 'Close').tap();
  for (const name of [/^Play/, /^Journey/, /^Daily/, /^Album/, /^Medals/, /^Our games/]) {
    await page.locator('.menu .button', { hasText: name }).tap();
    await clean();
    await button(page, 'Back').tap();
  }
});

test('QA-04: порядок меню, «Наши игры» сразу после «Играть», выше альбома и настроек', async ({ page }) => {
  await open(page, 5);
  await play(page, [firstPair(5)]);
  await button(page, 'Назад').tap();
  const names = await page.locator('.menu .button').evaluateAll((l) => l.map((e) => [...e.childNodes].find((n) => n.nodeType === 3)!.textContent));
  expect(names).toEqual(['Продолжить', 'Путешествие', 'Задача дня', 'Играть', 'Наши игры', 'Альбом', 'Медали', 'Настройки', 'Как играть']);
});

const NOW = new Date('2026-12-28T10:00:00Z');
const menu = (page: Page, name: RegExp) => page.locator('.menu .button', { hasText: name });

test('карта: сто точек, открыты три вперёд, дорога стоит на следующем уровне', async ({ page }) => {
  await page.goto('/');
  await put(page, { progress: passed(47) });
  await page.reload();
  await menu(page, /^Путешествие/).tap();
  await expect(page.locator('.level')).toHaveCount(LEVEL_COUNT);
  await expect(page.locator('.level:not([disabled])')).toHaveCount(50);
  await expect(page.locator('.chapter-name')).toHaveCount(8);
  await expect(page.locator('.find')).toHaveCount(20);
  await expect(page.locator('.find.complete')).toHaveCount(9);
  await expect(page.locator('.level.next')).toHaveText('48');
  await expect(page.locator('.level.next')).toBeInViewport();
  // Точки не налезают ни друг на друга, ни на картины, ни на заголовки.
  const clashes = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.level, .find, .chapter-name')].map((e) => ({ name: e.textContent, r: e.getBoundingClientRect() }));
    const found: string[] = [];
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) {
        if (a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom) found.push(`${a.name} и ${b.name}`);
      }
    });
    return found;
  });
  expect(clashes).toEqual([]);
  await page.locator('.find.complete').last().tap();
  await expect(page.getByRole('dialog')).toContainText('Лото');
  await page.keyboard.press('Escape');
  await expect(page.locator('.map')).toBeVisible();
});

test('пятый уровень собирает картину: она показана один раз, касание сразу не закрывает', async ({ page }) => {
  await open(page, 4, { reduceMotion: true });
  await play(page, levelSolution(4));
  const found = page.getByRole('dialog', { name: 'Картина собрана!' });
  await expect(found).toBeVisible();
  await expect(found).toContainText('Бумажный кораблик');
  await page.waitForTimeout(450);
  await button(page, 'Закрыть').tap();
  await expect(page.locator('.result')).toBeVisible();
  await page.locator('.result .primary').tap();
  await expect(caption(page)).toHaveText('Уровень 6');
  await button(page, 'Назад').tap();
  await menu(page, /^Альбом/).tap();
  await expect(page.locator('.photo.complete')).toHaveCount(1);
  await expect(page.locator('.tally')).toHaveText('1/20');
  // Пройти уровень ещё раз — картина второй раз не «находится».
  await button(page, 'Назад').tap();
  await enter(page, 4);
  await play(page, levelSolution(4));
  await expect(page.locator('.result')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('после уровня сказано, сколько частей картины открыто', async ({ page }) => {
  await open(page, 1, { reduceMotion: true });
  await play(page, levelSolution(1));
  await expect(caption(page)).toHaveText('Картина: 2 из 5');
});

test('задача дня: решается, отмечена в календаре, прошлые дни открыты, будущие нет', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.goto('/');
  await put(page, { settings: { reduceMotion: true } });
  await page.reload();
  await expect(menu(page, /^Задача дня/)).toContainText('28 декабря');
  await menu(page, /^Задача дня/).tap();
  await expect(page.locator('.date')).toHaveCount(31);
  await expect(page.locator('.date:not([disabled])')).toHaveCount(28);
  await expect(page.locator('.date.today')).toHaveText('28');
  await page.locator('.play').tap();
  await expect(caption(page)).toHaveText('Задача дня, 28 декабря');
  await play(page, freeSolution(2, (27 * 37 + 11) % 100));
  await expect(page.getByRole('heading', { name: 'Задача дня решена!' })).toBeVisible();
  expect(await saved(page, 'daily')).toEqual({ '2026-12-28': { bestMs: expect.any(Number), clean: true } });
  expect(await saved(page, 'awards')).toMatchObject({ wins: 1, days: 1, lastDay: '2026-12-28' });
  await page.waitForTimeout(450);
  await page.locator('.result .primary').tap();
  await expect(page.locator('.date.done')).toHaveCount(1);
  await page.locator('.date').nth(4).tap();
  await expect(caption(page)).toHaveText('Задача дня, 5 декабря');
  await play(page, freeSolution(2, (4 * 37 + 11) % 100).slice(0, 1));
  await button(page, 'Назад').tap();
  await expect(button(page, 'Продолжить Задача дня, 5 декабря')).toBeVisible();
  await expect(menu(page, /^Задача дня/)).toContainText('решена');
  await page.reload();
  await button(page, 'Продолжить Задача дня, 5 декабря').tap();
  await expect(page.locator('.cell.gone')).toHaveCount(2);
});

test('медали: обновление засчитывает прежние победы, новая медаль названа в итоге и остаётся после сброса статистики', async ({ page }) => {
  await page.goto('/');
  const tier = (solved: number) => ({ next: solved, solved, lost: 1, bestMs: solved ? 170_000 : null, bestScore: 90 });
  await put(page, { progress: passed(3), free: { last: 0, tiers: [tier(6), tier(0), tier(0), tier(0), tier(0)] }, settings: { reduceMotion: true } });
  await page.evaluate(() => localStorage.removeItem('CapacitorStorage.awards'));
  await page.reload();
  await expect(menu(page, /^Медали/)).toBeVisible();
  expect(await saved(page, 'awards')).toMatchObject({ wins: 9, best: { tier0: 170_000 }, tiers: { tier0: 1 } });
  await choose(page, 0);
  await play(page, freeSolution(0, 6));
  await expect(caption(page)).toContainText('Медаль!');
  await page.waitForTimeout(450);
  await button(page, 'Назад').tap();
  await menu(page, /^Медали/).tap();
  await expect(page.locator('.medal')).toHaveCount(12);
  await expect(page.locator('.medal.grade-1', { hasText: 'Победы' }).first()).toContainText('бронза');
  const tally = await page.locator('.tally').textContent();
  await button(page, 'Статистика').tap();
  const stats = page.getByRole('dialog');
  await expect(stats).toContainText('Начинающий');
  await expect(stats.locator('.option').first()).toHaveText('Партии8');
  await button(page, 'Сбросить статистику').tap();
  await button(page, 'Сбросить').tap();
  await expect(stats).toContainText('Здесь появятся ваши партии');
  await button(page, 'Закрыть').tap();
  await expect(page.locator('.tally')).toHaveText(tally!);
  expect((await saved(page, 'free')).tiers[0]).toMatchObject({ next: 7, solved: 0, streak: 0 });
  expect(await saved(page, 'progress')).toEqual(passed(3));
});

test('три дня подряд: счёт дней виден в меню', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.goto('/');
  await put(page, { awards: { wins: 4, days: 3, bestDays: 3, lastDay: '2026-12-27' } });
  await page.reload();
  await expect(page.locator('.hero .days')).toHaveText('Дней подряд: 3');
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
  await open(page, 25);
  await play(page, [firstPair(25)]);
  expect(await heard()).toBeGreaterThan(3);
  await button(page, 'Пауза').tap();
  expect(await heard()).toBe(0);
  await button(page, 'Настройки').tap();
  await page.locator('[name="music"]').selectOption('snowfall');
  expect(await heard()).toBeGreaterThan(3);
  await page.locator('[name="music"]').selectOption('off');
  expect(await heard()).toBe(0);
  expect((await saved(page, 'settings')).music).toBe('off');
  await page.locator('[name="music"]').selectOption('homeward');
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

test('«Меньше движения» выключает эффекты и движение', async ({ page }) => {
  await open(page, 0, { reduceMotion: true });
  await expect(page.locator('.effects')).toHaveCount(0);
  await play(page, levelSolution(0));
  await expect(page.locator('.finishing, .strike')).toHaveCount(0);
  await expect(page.locator('.result')).toBeVisible({ timeout: 300 });
  await page.reload();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('в «Контрастном» эффектов и фонов нет', async ({ page }) => {
  await open(page, 0, { theme: 'contrast' });
  await expect(page.locator('.effects, .backdrop')).toHaveCount(0);
});

test('быстрая игра: линия прошлой пары следующему ходу не мешает', async ({ page }) => {
  await open(page, 25);
  const moves = levelSolution(25).slice(0, 6);
  await page.evaluate(() => 0);
  await play(page, moves);
  await expect(page.locator('.cell.gone')).toHaveCount(12);
  await expect(page.locator('.strike, .ghost')).toHaveCount(0, { timeout: 1500 });
});

test('без сети игра идёт как обычно', async ({ page, context }) => {
  await page.goto('/');
  // Игра запущена целиком, со шрифтами. В телефоне все файлы лежат внутри приложения.
  await expect(button(page, /Путешествие/)).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await context.setOffline(true);
  await enter(page, 0);
  await play(page, levelSolution(0));
  await expect(page.locator('.result')).toBeVisible({ timeout: 4000 });
});

test('нажатие из программы чтения с экрана зачёркивает пару', async ({ page }) => {
  await open(page, 25);
  for (const c of firstPair(25)) await cell(page, c).evaluate((e: HTMLElement) => e.click());
  await expect(page.locator('.cell.gone')).toHaveCount(2);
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
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && !e.matches('select, .cell, .level')) found.push(`обрезано: ${name(e)}`);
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
  await systemFont(page, zoom);
}

for (const width of [320, 360, 393, 412, 600]) {
  for (const zoom of [1, 1.3]) {
    for (const language of ['ru', 'en']) {
      test(`QA-02: подписи действий внутри своих кнопок, ${width} px, шрифт ×${zoom}, ${language}`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 320 ? 568 : 780 });
        await largeText(page, zoom);
        await open(page, 25, { language });
        const labels = await page.locator('.tool').evaluateAll((tools) =>
          tools.map((e) => {
            const span = e.querySelector('.label')!;
            const range = document.createRange();
            range.selectNodeContents(span);
            const text = range.getBoundingClientRect();
            const box = e.getBoundingClientRect();
            const mark = e.querySelector('small')!.getBoundingClientRect();
            const icon = e.querySelector('.icon')!.getBoundingClientRect();
            return {
              name: span.textContent!, left: text.left - box.left, right: box.right - text.right, below: box.bottom - text.bottom,
              x: text.left, end: text.right, font: parseFloat(getComputedStyle(span).fontSize), width: box.width, height: box.height,
              covered: mark.width > 0 && mark.left < icon.right && mark.bottom > icon.top && mark.top < icon.bottom,
            };
          }),
        );
        for (const [i, l] of labels.entries()) {
          expect(l.font, l.name).toBeGreaterThanOrEqual(15 * zoom - 0.1);
          expect([l.width >= 88, l.height >= 90]).toEqual([true, true]);
          expect(Math.min(l.left, l.right, l.below), `${l.name}: поля до края кнопки`).toBeGreaterThanOrEqual(3);
          expect(l.covered, `${l.name}: число не закрывает значок`).toBe(false);
          if (i > 0) expect(l.x - labels[i - 1]!.end, `${labels[i - 1]!.name} и ${l.name}: расстояние`).toBeGreaterThanOrEqual(12);
        }
        const box = (await cell(page, 0).boundingBox())!;
        if (width >= 360) expect(box.width).toBeGreaterThanOrEqual(39);
        expect(box.height, 'клетка выше своей ширины').toBeGreaterThanOrEqual(box.width * 1.15);
        const board = (await page.locator('.board').boundingBox())!;
        expect([board.x >= 0, board.x + board.width <= width]).toEqual([true, true]);
      });
    }
  }
}

const SIZES = [
  [320, 568], [360, 640], [393, 780], [412, 915], [600, 960], [780, 360],
] as const;
for (const [width, height] of SIZES) {
  for (const zoom of [1, 1.3]) {
    test(`экран ${width}×${height}, шрифт ×${zoom}: всё помещается`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height });
      await largeText(page, zoom);
      await page.goto('/');
      await put(page, { progress: passed(28), game: nearDeadEnd() });
      await page.reload();
      await expect(page.locator('.splash')).toHaveCount(0);
      await fits(page, true);
      for (const name of ['Настройки', 'Как играть']) {
        await button(page, name).tap();
        await page.waitForTimeout(200);
        await fits(page, true);
        await button(page, 'Закрыть').tap();
      }
      for (const name of [/^Играть/, /^Путешествие/, /^Задача/, /^Альбом/, /^Медали/, /^Наши игры/]) {
        await page.locator('.menu .button', { hasText: name }).tap();
        await page.waitForTimeout(100);
        await fits(page, true);
        await button(page, 'Назад').tap();
      }
      await page.locator('.menu .primary').tap();
      await fits(page, false);
      const board = () => page.locator('.stage').boundingBox();
      const still = await board();
      await tool(page, 'add').tap();
      await fits(page, false);
      await tool(page, 'hint-key').tap();
      for (let i = 0; i < 2; i++) {
        await page.waitForTimeout(220);
        await fits(page, false);
        if (i === 0 && (await page.locator('.advice .primary').textContent()) === 'Почему?') await page.locator('.advice .primary').tap();
      }
      await page.locator('.advice .quiet').tap();
      await play(page, LOSING.slice(-1));
      await page.waitForTimeout(450);
      await fits(page, false);
      const card = (await page.locator('.stuck').boundingBox())!;
      expect(card.y).toBeGreaterThanOrEqual(0);
      expect(card.y + card.height).toBeLessThanOrEqual(height + 0.5);
      await button(page, 'Закончить игру').tap();
      await page.waitForTimeout(200);
      await fits(page, false);
      // Низ экрана одной высоты: поле не прыгает.
      expect(await board()).toEqual(still);
      await button(page, 'Назад').tap();
      for (const level of [0, 28]) {
        await enter(page, level);
        await fits(page, false);
        await button(page, 'Назад').tap();
      }
    });
  }
}

test('полка видна на главном без прокрутки на всех размерах, даже с начатой партией', async ({ page }) => {
  await page.goto('/');
  await put(page, { game: nearDeadEnd(), free: { last: 0 } });
  for (const [width, height] of [[320, 568], [360, 640], [393, 780], [412, 915], [600, 960]] as const) {
    await page.setViewportSize({ width, height });
    for (const theme of ['dark', 'light', 'soft', 'contrast']) {
      await put(page, { settings: { theme } });
      await page.reload();
      await expect(page.locator('.shelf-button'), `${width}×${height}, ${theme}`).toBeInViewport({ ratio: 1 });
    }
  }
});
