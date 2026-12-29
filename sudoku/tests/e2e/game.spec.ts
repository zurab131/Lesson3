import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { findReasoning } from '../../src/engine/logic';
import { clearingText, dictionaries } from '../../src/i18n';
import { freeGame, LEVEL_COUNT, levelGame, TIER_COUNT } from '../../src/levels';
import { serializeGame } from '../../src/state/save';
import { Session } from '../../src/state/session';

const cell = (page: Page, n: number) => page.locator(`.board [data-cell="${n}"]`);
const key = (page: Page, n: number) => page.locator(`.keypad [data-key="${n}"]`);
const ERASE = 10;
const NOTES = 11;
const HINT = 12;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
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
async function hold(page: Page, target: ReturnType<typeof cell>, ms = 450) {
  const finger = await Finger.on(page);
  await finger.send('touchStart', [await center(target)]);
  await page.waitForTimeout(ms);
  await finger.send('touchEnd', []);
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
const blanks = (level: number) => levelGame(level).givens.flatMap((v, c) => (v ? [] : [c]));
const right = (level: number, c: number) => levelGame(level).solution[c]!;
const wrong = (level: number, c: number, skip = 0) => {
  const { solution, shape } = levelGame(level);
  return Array.from({ length: shape.size }, (_, i) => i + 1).filter((d) => d !== solution[c])[skip]!;
};
async function place(page: Page, c: number, digit: number) {
  await cell(page, c).tap();
  await key(page, digit).tap();
}
async function solve(page: Page, level: number, leave = 0) {
  const list = blanks(level);
  for (const c of list.slice(0, list.length - leave)) await place(page, c, right(level, c));
}

const TIERS = ['Начинающий', 'Ученик', 'Стандартный', 'Мастер', 'Мега'];
async function choose(page: Page, tier: number) {
  await page.locator('.menu .button', { hasText: /^(Играть|Play)/ }).tap();
  await page.locator('.tier').nth(tier).tap();
}
/** Партия «Меги», где следующий совет состоит хотя бы из трёх трудных выводов и один из них самый многословный. */
function deepGame() {
  let best = { length: 0, saved: '', index: 0, reasoning: findReasoning(freeGame(4, 0).givens)! };
  for (let index = 0; index < 100; index++) {
    const { givens } = freeGame(4, index);
    const session = Session.start({ kind: 'free', tier: 4, index }, 'deep', () => 0);
    const values = [...givens];
    while (values.includes(0)) {
      const reasoning = findReasoning(values)!;
      const { clearings, move } = reasoning;
      const length = Math.max(0, ...clearings.map((step) => clearingText(dictionaries.ru, step).length));
      if (clearings.length >= 3 && length > best.length) best = { length, saved: serializeGame(session.snapshot()), index, reasoning };
      values[move.cell] = move.digit;
      session.dispatch({ type: 'place', cell: move.cell, digit: move.digit });
    }
  }
  return best;
}
const DEEP = deepGame();
const caption = (page: Page) => page.locator('.caption');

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
  test(`заставка стоит около 2 секунд, а касание убирает её сразу и до меню не доходит, движение: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const mark = document.querySelector('.splash') ? 'shown' : 'gone';
        const times = ((window as never as { times: Record<string, number> }).times ??= {});
        if (mark === 'shown' || times.shown) times[mark] ??= performance.now();
      }).observe(document, { childList: true, subtree: true });
    });
    const times = () => page.evaluate(() => (window as never as { times: { shown: number; gone: number } }).times);
    await page.goto('/');
    const journey = button(page, /Путешествие/);
    await expect(page.locator('.splash')).toHaveCount(1);
    await expect(page.locator('.splash')).toHaveCount(0);
    await expect(journey).toBeVisible();
    const { shown, gone } = await times();
    expect(gone - shown).toBeGreaterThan(1900);
    expect(gone - shown).toBeLessThan(2600);
    await page.reload();
    await expect(page.locator('.splash')).toHaveCount(1);
    const at = (await journey.boundingBox())!;
    await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
    await expect(page.locator('.splash')).toHaveCount(0, { timeout: 500 });
    const quick = await times();
    expect(quick.gone - quick.shown).toBeLessThan(1500);
    await expect(journey).toBeVisible();
    await enter(page, 0);
    await expect(page.locator('.board .cell')).toHaveCount(16);
  });
}

for (const level of [0, 6, 16, 30]) {
  test(`уровень ${level + 1} проходится касаниями: звезда, прогресс, следующий открыт`, async ({ page }) => {
    await open(page, level);
    await solve(page, level);
    await expect(page.getByRole('heading', { name: 'Уровень пройден!' })).toBeVisible({ timeout: 4000 });
    await expect(page.locator('.result .badge')).toHaveText('Звезда');
    expect((await saved(page, 'progress'))[level].clean).toBe(true);
    expect(await saved(page, 'game')).toBeNull();
    await button(page, 'Дальше').tap();
    await expect(page.locator('.caption')).toHaveText(`Уровень ${level + 2}`);
  });
}

test('последний уровень не ведёт в пустоту', async ({ page }) => {
  await open(page, LEVEL_COUNT - 1, { reduceMotion: true });
  await solve(page, LEVEL_COUNT - 1);
  await expect(page.getByRole('heading', { name: 'Все уровни пройдены!' })).toBeVisible();
  // Последний уровень собирает и последнюю картину.
  await page.locator('.result .primary').tap();
  await expect(page.getByRole('dialog', { name: 'Картина собрана!' })).toContainText('Часы, которые идут в завтра');
  await page.locator('.sheet .primary').tap();
  await expect(page.locator('.level.done')).toHaveCount(LEVEL_COUNT);
});

test('с первого запуска открыты все пять трудностей, и каждая даёт своё поле', async ({ page }) => {
  await page.goto('/');
  for (let tier = 0; tier < TIER_COUNT; tier++) {
    await choose(page, tier);
    if (tier > 0) await button(page, 'Начать').tap();
    await expect(caption(page)).toHaveText(`${TIERS[tier]}, 1`);
    await expect(page.locator('.cell.given')).toHaveCount(freeGame(tier, 0).givens.filter(Boolean).length);
    await expect(page.getByLabel('Сердечки: 3 из 3')).toBeVisible();
    await expect(key(page, HINT)).toHaveAttribute('aria-label', 'Совет, осталось 3');
    const c = freeGame(tier, 0).givens.indexOf(0);
    await place(page, c, freeGame(tier, 0).solution[c]!);
    await button(page, 'Назад').tap();
  }
  await expect(page.locator('.menu .button', { hasText: /^Играть/ })).toContainText('Мега');
  await expect(page.locator('.menu .primary')).toContainText('Мега, 1');
});

test('поле «Начинающего» решается, успех записан, следующее другое', async ({ page }) => {
  await page.goto('/');
  await choose(page, 0);
  const { givens, solution } = freeGame(0, 0);
  for (const [c, v] of givens.entries()) if (!v) await place(page, c, solution[c]!);
  await expect(page.getByRole('heading', { name: 'Поле решено!' })).toBeVisible({ timeout: 4000 });
  expect((await saved(page, 'free')).tiers[0]).toMatchObject({ next: 1, solved: 1, bestMs: expect.any(Number) });
  expect(await saved(page, 'progress')).toBeNull();
  await button(page, 'Дальше').tap();
  await expect(caption(page)).toHaveText('Начинающий, 2');
  await page.locator('.pause').tap();
  await button(page, 'На главный').tap();
  await page.locator('.menu .button', { hasText: /^Играть/ }).tap();
  await expect(page.locator('.tier').first()).toContainText('Решено: 1');
});

test('«Мега»: продолжения за рекламу не заканчиваются', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await choose(page, 4);
  const { givens, solution } = freeGame(4, 0);
  const list = givens.flatMap((v, c) => (v ? [] : [c]));
  const miss = (c: number) => place(page, c, (solution[c]! % 9) + 1);
  for (const c of list.slice(0, 2)) await miss(c);
  await expect(page.locator('.sheet.low')).toHaveCount(0);
  for (const c of list.slice(2, 5)) {
    await miss(c);
    await expect(page.locator('.sheet.low')).toBeVisible();
    await watchAd(page);
    await expect(page.locator('.sheet.low')).toHaveCount(0);
  }
  await miss(list[5]!);
  await expect(page.locator('.sheet.low')).toContainText('Сердечки закончились');
  expect((await saved(page, 'game')).mistakes).toHaveLength(6);
  await expect(page.locator('.result')).toHaveCount(0);
  expect(await saved(page, 'free')).toMatchObject({ last: 4 });
});

test('трудный совет ведёт по шагам до цифры, партия переживает перезапуск', async ({ page }) => {
  await page.goto('/');
  await put(page, { game: DEEP.saved });
  await page.reload();
  await page.locator('.menu .primary').tap();
  await expect(caption(page)).toHaveText(`Мега, ${DEEP.index + 1}`);
  const { clearings, move } = DEEP.reasoning;
  await key(page, HINT).tap();
  await expect(page.locator('.advice')).toContainText('Посмотрите на эти клетки');
  await button(page, 'Почему?').tap();
  for (const step of clearings) {
    for (const [c] of step.removed.filter(([c]) => !step.cells.includes(c))) await expect(cell(page, c)).toHaveClass(/cut/);
    await button(page, 'Дальше').tap();
  }
  await expect(page.locator('.advice')).toContainText(/Теперь в/);
  await expect(page.locator('.cell.cut')).toHaveCount(0);
  await page.locator('.advice .primary').tap();
  await expect(cell(page, move.cell)).toHaveAttribute('aria-label', new RegExp(`: ${move.digit}, ваша`));
  await page.reload();
  await page.locator('.menu .primary').tap();
  await expect(cell(page, move.cell)).toHaveAttribute('aria-label', new RegExp(`: ${move.digit}, ваша`));
  await expect(caption(page)).toHaveText(`Мега, ${DEEP.index + 1}`);
});

test('«Другое поле» спрашивает и даёт следующее той же трудности', async ({ page }) => {
  await page.goto('/');
  await choose(page, 3);
  await page.locator('.pause').tap();
  await button(page, 'Другое поле').tap();
  await button(page, 'Начать').tap();
  await expect(caption(page)).toHaveText('Мастер, 2');
  expect((await saved(page, 'free')).tiers[3]).toEqual({ next: 1, solved: 0, bestMs: null });
});

test('данная цифра не меняется, верная тоже', async ({ page }) => {
  await open(page, 20);
  const given = levelGame(20).givens.findIndex(Boolean);
  const before = await cell(page, given).getAttribute('aria-label');
  await place(page, given, wrong(20, given));
  await key(page, ERASE).tap();
  expect(await cell(page, given).getAttribute('aria-label')).toBe(before);
  const c = blanks(20)[0]!;
  await place(page, c, right(20, c));
  await key(page, wrong(20, c)).tap();
  await expect(cell(page, c)).toHaveAttribute('aria-label', new RegExp(`: ${right(20, c)}, ваша`));
  await expect(page.locator('.heart.spent')).toHaveCount(0);
});

test('долгое нажатие закрепляет цифру, дальше достаточно касаться клеток', async ({ page }) => {
  await open(page, 20);
  const digit = right(20, blanks(20)[0]!);
  const same = blanks(20).filter((c) => right(20, c) === digit);
  await hold(page, key(page, digit));
  await expect(key(page, digit)).toHaveAttribute('aria-pressed', 'true');
  for (const c of same) await cell(page, c).tap();
  await expect(page.locator('.board .own')).toHaveCount(same.length);
  // Все такие цифры стоят: закрепление снялось само, клавиша отмечена.
  await expect(key(page, digit)).toHaveAttribute('aria-pressed', 'false');
  await expect(key(page, digit)).toHaveClass(/done/);
  const other = right(20, blanks(20).find((c) => right(20, c) !== digit)!);
  await hold(page, key(page, other));
  await key(page, other).tap();
  await expect(key(page, other)).toHaveAttribute('aria-pressed', 'false');
});

test('заметки: пишутся, убираются верной цифрой, отмена возвращает', async ({ page }) => {
  await open(page, 20);
  const { shape } = levelGame(20);
  const [a] = blanks(20) as [number];
  const b = blanks(20).find((c) => shape.peers[a]!.includes(c))!;
  const digit = right(20, a);
  await key(page, NOTES).tap();
  await expect(key(page, NOTES)).toHaveAttribute('aria-pressed', 'true');
  await place(page, b, digit);
  await expect(cell(page, b)).toHaveAttribute('aria-label', new RegExp(`заметки ${digit}$`));
  await key(page, NOTES).tap();
  await place(page, a, digit);
  await expect(cell(page, b)).toHaveAttribute('aria-label', /пусто$/);
  await button(page, 'Отменить ход').tap();
  await expect(cell(page, a)).toHaveAttribute('aria-label', /пусто$/);
  await expect(cell(page, b)).toHaveAttribute('aria-label', new RegExp(`заметки ${digit}$`));
  await cell(page, b).tap();
  await key(page, ERASE).tap();
  await expect(cell(page, b)).toHaveAttribute('aria-label', /пусто$/);
});

test('ошибка: волнистая черта и одно сердечко, та же ошибка второго не берёт', async ({ page }) => {
  await open(page, 20);
  const [a] = blanks(20) as [number];
  await place(page, a, wrong(20, a));
  await expect(cell(page, a).locator('.wavy')).toBeVisible();
  await expect(cell(page, a)).toHaveAttribute('aria-label', /ошибка$/);
  await expect(page.locator('.heart.spent')).toHaveCount(1);
  await button(page, 'Отменить ход').tap();
  await expect(page.locator('.heart.spent')).toHaveCount(1);
  await key(page, wrong(20, a)).tap();
  await expect(page.locator('.heart.spent')).toHaveCount(1);
  await key(page, wrong(20, a, 1)).tap();
  await expect(page.locator('.heart.spent')).toHaveCount(2);
});

async function watchAd(page: Page) {
  await page.waitForTimeout(450);
  await page.locator('.sheet.low .primary').tap();
  await expect(page.getByRole('dialog', { name: 'Тестовая реклама' })).toBeVisible();
  await button(page, 'Досмотрено, награда').tap();
  await expect(page.locator('.sheet')).toHaveCount(0);
}

test('с третьей ошибки игра спрашивает каждый раз и кончается только по кнопке', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 20);
  const list = blanks(20);
  for (const c of list.slice(0, 2)) await place(page, c, wrong(20, c));
  await expect(page.locator('.heart.spent')).toHaveCount(2);
  await expect(page.locator('.sheet.low')).toHaveCount(0);
  await place(page, list[2]!, wrong(20, list[2]!));
  await expect(page.locator('.heart.spent')).toHaveCount(3);
  await expect(page.locator('.sheet.low')).toContainText('Сердечки закончились');
  // Поле не слушается, пока выбор не сделан; недосмотренная реклама ничего не даёт.
  await cell(page, list[5]!).tap();
  await expect(page.locator('.sheet.low')).toBeVisible();
  await page.waitForTimeout(450);
  await button(page, 'Посмотреть рекламу и продолжить').tap();
  await button(page, 'Закрыть без награды').tap();
  await expect(page.locator('.sheet.low')).toBeVisible();
  // Выбор переживает перезапуск игры.
  await page.reload();
  await button(page, 'Продолжить Уровень 21').tap();
  await expect(page.locator('.sheet.low')).toContainText('Сердечки закончились');
  await watchAd(page);
  await expect(page.locator('.heart.spent')).toHaveCount(2);
  await place(page, list[3]!, wrong(20, list[3]!));
  await expect(page.locator('.sheet.low')).toContainText('Сердечки закончились');
  expect((await saved(page, 'game')).mistakes).toHaveLength(4);
  await watchAd(page);
  await place(page, list[4]!, wrong(20, list[4]!));
  await expect(page.locator('.sheet.low')).toContainText('Сердечки закончились');
  expect((await saved(page, 'game')).mistakes).toHaveLength(5);
  await watchAd(page);
  await place(page, list[5]!, wrong(20, list[5]!));
  await expect(page.locator('.sheet.low')).toContainText('Сердечки закончились');
  expect((await saved(page, 'game')).mistakes).toHaveLength(6);
  await expect(page.locator('.result')).toHaveCount(0);
  await page.waitForTimeout(450);
  await button(page, 'Закончить игру').tap();
  await expect(page.getByRole('heading', { name: 'Игра окончена' })).toBeVisible();
  expect(await saved(page, 'game')).toBeNull();
  await page.waitForTimeout(450);
  await button(page, 'Ещё раз').tap();
  await expect(page.locator('.heart.spent')).toHaveCount(0);
  await expect(page.locator('.board .own')).toHaveCount(0);
  await expect(page.locator('.board .given')).toHaveCount(levelGame(20).givens.filter(Boolean).length);
});

test('отказ от рекламы на третьей ошибке заканчивает игру', async ({ page }) => {
  await open(page, 20);
  for (const c of blanks(20).slice(0, 3)) await place(page, c, wrong(20, c));
  await page.waitForTimeout(450);
  await button(page, 'Закончить игру').tap();
  await expect(page.getByRole('heading', { name: 'Игра окончена' })).toBeVisible();
  expect(await saved(page, 'game')).toBeNull();
  await page.waitForTimeout(450);
  await button(page, 'Ещё раз').tap();
  await expect(page.locator('.heart.spent')).toHaveCount(0);
  await expect(page.locator('.board .own')).toHaveCount(0);
});

test('три совета бесплатны, четвёртый и пятый за рекламу, звезды нет', async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, 9, { reduceMotion: true });
  const useful = async () => {
    await page.locator('.advice .primary').tap();
    await expect(page.locator('.cell.target')).toHaveCount(1);
    await page.locator('.advice .primary').tap();
  };
  for (const left of ['осталось 3', 'осталось 2', 'осталось 1']) {
    await expect(key(page, HINT)).toHaveAttribute('aria-label', `Совет, ${left}`);
    await key(page, HINT).tap();
    // Закрытый и открытый снова совет тратится один раз.
    await button(page, 'Закрыть').tap();
    await key(page, HINT).tap();
    await useful();
  }
  for (let i = 0; i < 2; i++) {
    await expect(key(page, HINT)).toHaveAttribute('aria-label', 'Совет, за просмотр рекламы');
    await key(page, HINT).tap();
    await expect(page.locator('.sheet.low')).toContainText('Советы закончились');
    await watchAd(page);
    await useful();
  }
  for (const c of blanks(9)) if (await cell(page, c).locator('.digit').count() === 0) await place(page, c, right(9, c));
  await expect(page.getByRole('heading', { name: 'Уровень пройден!' })).toBeVisible();
  await expect(page.locator('.result')).toContainText('с помощью');
  expect((await saved(page, 'progress'))[9].clean).toBe(false);
});

test('совет сначала указывает на ошибку и закрывается касанием поля', async ({ page }) => {
  await open(page, 20);
  const [a, b] = blanks(20) as [number, number];
  await place(page, a, wrong(20, a));
  await key(page, HINT).tap();
  await expect(page.locator('.advice')).toContainText('не та цифра');
  await page.locator('.advice .primary').tap();
  await expect(cell(page, a)).toHaveAttribute('aria-label', /пусто$/);
  await key(page, HINT).tap();
  await cell(page, b).tap();
  await expect(page.locator('.advice')).toHaveCount(0);
  await expect(page.locator('.hinting')).toHaveCount(0);
});

test('перезапуск посреди партии возвращает поле, заметки, сердечки, отмену и время', async ({ page }) => {
  await open(page, 20);
  const [a, b, c] = blanks(20) as [number, number, number];
  await place(page, a, right(20, a));
  await place(page, b, wrong(20, b));
  await key(page, NOTES).tap();
  await place(page, c, 5);
  await page.waitForTimeout(1200);
  await button(page, 'Пауза').tap();
  const look = () => page.locator('.board .cell').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
  const before = await look();
  const time = await page.locator('#time').textContent();
  await page.reload();
  await expect(button(page, 'Продолжить Уровень 21')).toBeVisible();
  await button(page, 'Продолжить Уровень 21').tap();
  expect(await look()).toEqual(before);
  await expect(page.locator('#time')).toHaveText(time!);
  await expect(page.locator('.heart.spent')).toHaveCount(1);
  for (let i = 0; i < 3; i++) await button(page, 'Отменить ход').tap();
  await expect(button(page, 'Отменить ход')).toBeDisabled();
  await expect(page.locator('.board .own')).toHaveCount(0);
});

test('пауза прячет поле и останавливает время, «Назад» продолжает', async ({ page }) => {
  await open(page, 20);
  const given = levelGame(20).givens.findIndex(Boolean);
  await button(page, 'Пауза').tap();
  await expect(cell(page, given).locator('.digit')).toBeHidden();
  const time = await page.locator('#time').textContent();
  await page.waitForTimeout(1200);
  await expect(page.locator('#time')).toHaveText(time!);
  await button(page, 'Начать заново').tap();
  await expect(page.getByRole('dialog', { name: 'Начать уровень заново?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(cell(page, given).locator('.digit')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button(page, /Путешествие/)).toBeVisible();
});

test('«Заполнить заметки» предупреждает о звезде и работает', async ({ page }) => {
  await open(page, 9, { reduceMotion: true });
  await button(page, 'Пауза').tap();
  await button(page, 'Заполнить заметки').tap();
  await button(page, 'Заполнить').tap();
  await expect(page.locator('.board .notes')).toHaveCount(blanks(9).length);
  await solve(page, 9);
  await expect(page.locator('.result')).toContainText('с помощью');
});

test('уход в фон ставит паузу и сохраняет', async ({ page }) => {
  await open(page, 20);
  const [a] = blanks(20) as [number];
  await place(page, a, right(20, a));
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  expect((await saved(page, 'game')).values[a]).toBe(String(right(20, a)));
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
  const [a] = blanks(5) as [number];
  await place(page, a, right(5, a));
  await button(page, 'Назад').tap();
  await button(page, /Путешествие/).tap();
  await page.locator('.level').nth(0).tap();
  await button(page, 'Отмена').tap();
  await page.locator('.level').nth(5).tap();
  await expect(cell(page, a)).toHaveAttribute('aria-label', /ваша$/);
});

test('сдвиг, второй палец и отмена системы не делают ход', async ({ page }) => {
  await open(page, 20);
  const [a, b] = blanks(20) as [number, number];
  const finger = await Finger.on(page);
  const [from, other] = [await center(cell(page, a)), await center(cell(page, b))];
  const idle = () => expect(page.locator('.cell.selected')).toHaveCount(0);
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
  await finger.send('touchMove', [{ x: from.x + 5, y: from.y }]);
  await finger.send('touchEnd', []);
  await expect(cell(page, a)).toHaveClass(/selected/);
  // Соскользнувший с клавиши палец цифру не ставит.
  const at = await center(key(page, right(20, a)));
  await finger.send('touchStart', [at]);
  await finger.send('touchMove', [{ x: at.x, y: at.y - 30 }]);
  await finger.send('touchEnd', []);
  await expect(page.locator('.board .own')).toHaveCount(0);
});

test('последнее касание не нажимает появившуюся кнопку итога', async ({ page }) => {
  await open(page, 0, { reduceMotion: true });
  await solve(page, 0, 1);
  const last = blanks(0).at(-1)!;
  await cell(page, last).tap();
  const at = await center(key(page, right(0, last)));
  const finger = await Finger.on(page);
  for (let i = 0; i < 3; i++) {
    await finger.send('touchStart', [at]);
    await finger.send('touchEnd', []);
  }
  await expect(page.locator('.result')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('.caption')).toHaveText('Уровень 1');
  await button(page, 'Дальше').tap();
  await expect(page.locator('.caption')).toHaveText('Уровень 2');
});

test('итог ждёт циферблат не дольше полутора секунд, касание пропускает ожидание', async ({ page }) => {
  await open(page, 0);
  await solve(page, 0);
  await expect(page.locator('.finishing')).toHaveCount(1);
  await page.locator('.subtitle').tap({ force: true });
  await expect(page.locator('.result')).toBeVisible({ timeout: 300 });
});

test('уход во время циферблата не показывает итог на чужом экране', async ({ page }) => {
  await open(page, 0);
  await solve(page, 0);
  await expect(page.locator('.finishing')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1800);
  await expect(page.locator('.result')).toHaveCount(0);
  await expect(button(page, /Путешествие 1/)).toBeVisible();
});

test('настройки посреди партии: язык, оформление, время, подсветка; партия цела', async ({ page }) => {
  await open(page, 20);
  const [a] = blanks(20) as [number];
  await place(page, a, right(20, a));
  await expect(page.locator('.cell.near').first()).toBeVisible();
  await button(page, 'Пауза').tap();
  await button(page, 'Настройки').tap();
  await page.locator('[name="highlight"]').tap();
  await page.locator('[name="showTimer"]').tap();
  await page.locator('[name="theme"]').selectOption('light');
  await page.locator('[name="language"]').selectOption('en');
  await button(page, 'Close').tap();
  await button(page, 'Continue').tap();
  await expect(cell(page, a)).toHaveAttribute('aria-label', /^Row .*yours$/);
  await expect(page.locator('.cell.near')).toHaveCount(0);
  await expect(page.locator('#time')).toBeHidden();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(button(page, /Continue Level 21/)).toBeVisible();
});

test('на английских экранах нет русского', async ({ page }) => {
  await open(page, 20, { language: 'en' });
  const clean = async () => {
    const text = await page.evaluate(() =>
      [document.body.innerText, ...[...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'))].join(' '),
    );
    expect(text.replace('Русский', '')).not.toMatch(/[а-яё]/i);
  };
  await place(page, blanks(20)[0]!, wrong(20, blanks(20)[0]!));
  await clean();
  await key(page, HINT).tap();
  await clean();
  await page.locator('.advice .quiet').tap();
  for (const c of blanks(20).slice(1, 3)) await place(page, c, wrong(20, c));
  await clean();
  await page.waitForTimeout(450);
  await button(page, 'Watch ad and continue').tap();
  await clean();
  await button(page, 'Close without a reward').tap();
  await button(page, 'Pause').tap();
  await clean();
  await button(page, 'Settings').tap();
  await clean();
  await button(page, 'Close').tap();
  await button(page, 'Home').tap();
  await clean();
  await button(page, 'How to play').tap();
  await clean();
  await page.locator('.sheet .button, .sheet .icon-button').last().tap();
  await button(page, 'Our games').tap();
  await clean();
  await button(page, 'Back').tap();
  await page.locator('.menu .button', { hasText: /^Play/ }).tap();
  await clean();
  for (const name of [/^Daily/, /^Journey/, /^Album/, /^Medals/]) {
    await button(page, 'Back').tap();
    await button(page, name).tap();
    await clean();
  }
  await button(page, 'Statistics').tap();
  await clean();
});

test('«Меньше движения» выключает эффекты и заставку-движение', async ({ page }) => {
  await open(page, 0, { reduceMotion: true });
  await expect(page.locator('.effects')).toHaveCount(0);
  await solve(page, 0);
  await expect(page.locator('.finishing')).toHaveCount(0);
  await expect(page.locator('.result')).toBeVisible({ timeout: 300 });
  await page.reload();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('в «Контрастном» эффектов и рисунков нет', async ({ page }) => {
  await open(page, 0, { theme: 'contrast' });
  await expect(page.locator('.effects, .backdrop')).toHaveCount(0);
});

test('без сети игра идёт как обычно', async ({ page, context }) => {
  await page.goto('/');
  // Игра запущена целиком, со шрифтами. В телефоне все файлы лежат внутри приложения.
  await expect(button(page, /Путешествие/)).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await context.setOffline(true);
  await enter(page, 0);
  await solve(page, 0);
  await expect(page.locator('.result')).toBeVisible({ timeout: 4000 });
});

test('нажатие из программы чтения с экрана выбирает клетку и ставит цифру', async ({ page }) => {
  await open(page, 20);
  const [a] = blanks(20) as [number];
  await cell(page, a).evaluate((e: HTMLElement) => e.click());
  await key(page, right(20, a)).evaluate((e: HTMLElement) => e.click());
  await expect(cell(page, a)).toHaveAttribute('aria-label', /ваша$/);
});

/** Всё видно, ничего не обрезано и не налезает. */
async function fits(page: Page, scrolls: boolean) {
  const faults = await page.evaluate((canScroll) => {
    const found: string[] = [];
    const name = (e: Element) => `${e.className} ${e.textContent?.slice(0, 20)}`;
    if (document.documentElement.scrollWidth > innerWidth) found.push('страница шире экрана');
    const isShown = (e: Element) => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0;
    for (const e of document.querySelectorAll('button, select, .caption, h1, h2, .option input')) {
      if (e.closest('[aria-hidden="true"]') || !isShown(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.left < -0.5 || r.right > innerWidth + 0.5) found.push(`за краем: ${name(e)}`);
      if (!canScroll && (r.top < -0.5 || r.bottom > innerHeight + 0.5)) found.push(`выше или ниже экрана: ${name(e)}`);
      // У кружка уровня звезда нарочно выступает за край.
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && !e.matches('select, .cell, .level')) found.push(`обрезано: ${name(e)}`);
    }
    const parts = ['.bar', '.subtitle', '.board', '.dock'].map((s) => document.querySelector(s)?.getBoundingClientRect());
    if (parts.every(Boolean) && innerHeight > 480) {
      for (let i = 1; i < parts.length; i++) if (parts[i]!.top < parts[i - 1]!.bottom - 1) found.push(`часть ${i} налезает на прошлую`);
    }
    return found;
  }, scrolls);
  expect(faults).toEqual([]);
}

const SIZES = [
  [320, 568], [360, 640], [393, 780], [412, 915], [600, 960], [780, 360],
] as const;
for (const [width, height] of SIZES) {
  for (const zoom of [1, 1.3]) {
    test(`экран ${width}×${height}, шрифт ×${zoom}: всё помещается`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      if (zoom > 1) {
        await page.addInitScript((z) => {
          addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = `${16 * z}px`));
        }, zoom);
      }
      await page.goto('/');
      await put(page, { progress: passed(16), game: DEEP.saved });
      await page.reload();
      await expect(page.locator('.splash')).toHaveCount(0);
      await fits(page, true);
      await button(page, 'Настройки').tap();
      await page.waitForTimeout(200);
      await fits(page, true);
      await button(page, 'Закрыть').tap();
      await page.locator('.menu .button', { hasText: /^Играть/ }).tap();
      await page.waitForTimeout(200);
      await fits(page, true);
      await button(page, 'Назад').tap();
      for (const name of [/^Путешествие/, /^Задача дня/, /^Альбом/, /^Медали/]) {
        await button(page, name).tap();
        await fits(page, true);
        await button(page, 'Назад').tap();
      }
      await page.locator('.menu .button', { hasText: /^Играть/ }).tap();
      await page.locator('.tier').nth(4).tap();
      await expect(caption(page)).toHaveText(`Мега, ${DEEP.index + 1}`);
      // Самый длинный совет не сдвигает поле и ничего не закрывает.
      const still = (await page.locator('.board').boundingBox())!.y;
      await key(page, HINT).tap();
      for (let i = 0; i < 40; i++) {
        // Панель совета выезжает.
        await page.waitForTimeout(220);
        await fits(page, false);
        const top = (await page.locator('.board').boundingBox())!;
        expect(top.y).toBeCloseTo(still, 0);
        const advice = (await page.locator('.advice').boundingBox())!;
        if (height > 480) expect(advice.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
        expect(advice.y + advice.height).toBeLessThanOrEqual(height + 0.5);
        const next = page.locator('.advice .primary');
        if ((await next.textContent())?.startsWith('Поставить')) break;
        await next.tap();
      }
      await page.locator('.advice .quiet').tap();
      await button(page, 'Назад').tap();
      await page.evaluate(() => localStorage.removeItem('CapacitorStorage.game'));
      await page.reload();
      for (const level of [0, 5, 16]) {
        await enter(page, level);
        await fits(page, false);
        if (level === 16) {
          const board = (await page.locator('.board').boundingBox())!;
          await place(page, blanks(16)[0]!, wrong(16, blanks(16)[0]!));
          await fits(page, false);
          await key(page, HINT).tap();
          await page.waitForTimeout(200);
          await fits(page, false);
          await page.locator('.advice .quiet').tap();
          for (const c of blanks(16).slice(1, 3)) await place(page, c, wrong(16, c));
          await expect(page.locator('.sheet.low')).toBeVisible();
          await page.waitForTimeout(450);
          await fits(page, false);
          await button(page, 'Посмотреть рекламу и продолжить').tap();
          await page.waitForTimeout(200);
          await fits(page, true);
          await button(page, 'Закрыть без награды').tap();
          // Низ экрана одной высоты: поле не прыгает.
          expect((await page.locator('.board').boundingBox())!.y).toBeCloseTo(board.y, 0);
          if (width === 360 && zoom === 1) expect((await cell(page, 0).boundingBox())!.width).toBeGreaterThanOrEqual(39);
        } else {
          await button(page, 'Назад').tap();
        }
      }
    });
  }
}
