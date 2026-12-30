import { expect, test, type Browser, type BrowserContext, type CDPSession, type Locator, type Page } from '@playwright/test';
import { cellsOf, fits, randomFleet, type Fleet } from '../../src/engine/fleet';
import { fire, newMatch, type Match } from '../../src/engine/match';
import { createRandom } from '../../src/engine/prng';
import { serializeDuel } from '../../src/state/save';
import { systemFont } from './system-font';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const cell = (page: Page, n: number) => page.locator(`.stage [data-cell="${n}"]`);
const status = (page: Page) => page.locator('.status');
const saved = (page: Page, name: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`CapacitorStorage.${k}`) || 'null'), name);
const put = (page: Page, values: Record<string, unknown>) =>
  page.evaluate((all) => {
    for (const [name, value] of Object.entries(all)) localStorage.setItem(`CapacitorStorage.${name}`, typeof value === 'string' ? value : JSON.stringify(value));
  }, values);

const problems: string[] = [];
/** Ошибки страницы и лишние запросы роняют тест, заставку остальные тесты не ждут. */
async function watch(page: Page, splash = false) {
  if (!splash) {
    await page.addInitScript(() => {
      const real = window.setTimeout;
      window.setTimeout = ((run: () => void, ms?: number) => real(run, ms === 2000 ? 0 : ms)) as typeof window.setTimeout;
    });
  }
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('request', (r) => !r.url().startsWith('http://localhost:4173/') && problems.push(r.url()));
}
test.beforeEach(({ page }, info) => {
  problems.length = 0;
  return watch(page, info.title.startsWith('заставка'));
});
test.afterEach(() => expect(problems).toEqual([]));

const MINE = randomFleet(createRandom('mine'));
const THEIRS = randomFleet(createRandom('theirs'));
const occupied = (fleet: Fleet) => new Set(fleet.flatMap(cellsOf));
const water = (fleet: Fleet) => Array.from({ length: 100 }, (_, i) => i).filter((i) => !occupied(fleet).has(i));

/** Открывает сохранённую партию: ходит игрок, у соперника осталось столько клеток. */
async function resume(page: Page, left = 20, settings: Record<string, unknown> = {}, first: 0 | 1 = 0) {
  let match: Match = newMatch([MINE, THEIRS], first);
  for (const c of [...occupied(THEIRS)].slice(0, 20 - left)) match = fire(match, 0, c)!;
  await page.goto('/');
  await put(page, { settings, game: serializeDuel({ match, level: 1, id: 'e2e', elapsedMs: left < 20 ? 1000 : 0, idleMs: left < 20 ? 0 : null, hints: 0, rewards: [] }) });
  await page.reload();
  await button(page, /^(Продолжить|Continue)/).tap();
  await expect(page.locator('.battle')).toBeVisible();
}
const rest = (left: number) => [...occupied(THEIRS)].slice(20 - left);

class Finger {
  constructor(private readonly cdp: CDPSession) {}
  static on = async (page: Page) => new Finger(await page.context().newCDPSession(page));
  send(type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: { x: number; y: number }[]) {
    return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ ...p, id })) });
  }
}
async function center(target: Locator) {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('заставка сама уходит примерно через две секунды', async ({ page }) => {
  await page.goto('/');
  const started = Date.now();
  await expect(page.locator('.splash')).toHaveCount(1);
  await expect(page.locator('.splash')).toHaveCount(0);
  expect(Date.now() - started).toBeGreaterThan(1200);
  await expect(page.locator('.home')).toBeVisible();
});

test('заставка уходит от касания, кнопка под ней не нажимается', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.splash')).toHaveCount(1);
  const at = await center(button(page, 'Играть с роботом'));
  await page.touchscreen.tap(at.x, at.y);
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 600 });
  await expect(page.locator('.home')).toBeVisible();
});

test('путь новичка: робот, расстановка, бой, выход и продолжение', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Играть с роботом').tap();
  await expect(page.locator('.tier')).toHaveCount(3);
  await page.locator('.tier').nth(0).tap();
  await expect(page.locator('.stage .fleet g, .stage .fleet > *').first()).toBeAttached();
  await button(page, 'В бой').tap();
  await expect(status(page)).toContainText('Ваш ход', { timeout: 20_000 });
  const game = await saved(page, 'game');
  const target = water(game.fleets[1]).find((c) => ![...game.moves].includes(c))!;
  await cell(page, target).tap();
  await expect(cell(page, target)).toHaveClass(/miss/);
  await expect(status(page)).toContainText('Ход робота');
  await expect(status(page)).toContainText('Ваш ход', { timeout: 20_000 });
  await button(page, 'Назад').tap();
  await page.reload();
  await button(page, /^Продолжить/).tap();
  await expect(cell(page, target)).toHaveClass(/miss/);
});

test('попал — ещё выстрел, потопил — вода вокруг открыта, известная клетка не тратит ход', async ({ page }) => {
  await resume(page);
  const ship = THEIRS.find((s) => s.size === 2)!;
  const [a, b] = cellsOf(ship) as [number, number];
  await cell(page, a).tap();
  await expect(cell(page, a)).toHaveClass(/hit/);
  await expect(status(page)).toContainText('Ещё выстрел!');
  await cell(page, a).tap();
  await expect(status(page)).toContainText('Эта клетка уже известна');
  expect((await saved(page, 'game')).moves).toHaveLength(1);
  await cell(page, b).tap();
  await expect(cell(page, a)).toHaveClass(/sunk/);
  await expect(page.locator('.stage .cell.clear').first()).toBeVisible();
  await expect(page.locator('.battle .bar')).toContainText('9');
});

test('победа записывается один раз, итог показывает выстрелы, новая партия начинается с расстановки', async ({ page }) => {
  await resume(page, 1, {});
  await cell(page, rest(1)[0]!).tap();
  await expect(page.locator('.result')).toContainText('Победа!');
  await expect(page.locator('.result')).toContainText('Выстрелов: 20');
  expect((await saved(page, 'stats')).robot[1]).toEqual({ games: 1, wins: 1, streak: 1, best: 20 });
  expect(await saved(page, 'game')).toBeNull();
  await button(page, 'Ещё раз').tap();
  await expect(page.locator('.setup')).toBeVisible();
  await button(page, 'Назад').tap();
  await expect(page.locator('.tier').nth(1)).toContainText('Побед: 1 из 1');
});

test('пауза скрывает поле и держит робота, свёрнутая игра ставит паузу сама', async ({ page }) => {
  await resume(page);
  await cell(page, water(THEIRS)[0]!).tap();
  await button(page, 'Пауза').tap();
  await expect(page.locator('.battle')).toHaveClass(/covered/);
  const { moves } = await saved(page, 'game');
  await page.waitForTimeout(1500);
  expect((await saved(page, 'game')).moves).toEqual(moves);
  await button(page, 'Продолжить').tap();
  await expect.poll(async () => (await saved(page, 'game')).moves.length).toBeGreaterThan(moves.length);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
});

test('палец, который поехал или не один, не стреляет', async ({ page }) => {
  await resume(page);
  const finger = await Finger.on(page);
  const [from, to] = [await center(cell(page, 33)), await center(cell(page, 55))];
  await finger.send('touchStart', [from]);
  await finger.send('touchMove', [to]);
  await finger.send('touchEnd', []);
  await finger.send('touchStart', [from]);
  await finger.send('touchStart', [from, to]);
  await finger.send('touchEnd', []);
  await page.waitForTimeout(200);
  expect((await saved(page, 'game')).moves).toEqual([]);
});

test('выстрел вторым касанием: первое только целится', async ({ page }) => {
  await resume(page, 20, { aim: true });
  const target = water(THEIRS)[5]!;
  await cell(page, target).tap();
  await expect(cell(page, target)).toHaveClass(/aimed/);
  await expect(status(page)).toContainText('Коснитесь ещё раз');
  expect((await saved(page, 'game')).moves).toEqual([]);
  await cell(page, target).tap();
  await expect(cell(page, target)).toHaveClass(/miss/);
});

test('с клавиатуры: стрелки ходят по полю, Enter стреляет', async ({ page }) => {
  await resume(page);
  await cell(page, 0).focus();
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(key);
  await expect(cell(page, 12)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(cell(page, 12)).toHaveClass(/miss|hit|sunk/);
});

/** Расстановка, как её видит чтение с экрана. */
async function layout(page: Page): Promise<string[]> {
  return page.locator('.stage .cell').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')!.split(': ').slice(1).join(': ')));
}
test('расстановка: корабль тянется, поворачивается, касаться соседей не может', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Играть с роботом').tap();
  await page.locator('.tier').nth(1).tap();
  const finger = await Finger.on(page);
  const drag = async (a: number, b: number) => {
    await finger.send('touchStart', [await center(cell(page, a))]);
    await finger.send('touchMove', [await center(cell(page, 45))]);
    await finger.send('touchMove', [await center(cell(page, b))]);
    await finger.send('touchEnd', []);
  };
  const before = await layout(page);
  const taken = before.flatMap((l, i) => (l === '—' ? [] : [i]));
  const single = before.findIndex((l) => l.endsWith(' 1'));
  const near = (i: number, j: number) => Math.abs(Math.floor(i / 10) - Math.floor(j / 10)) <= 1 && Math.abs((i % 10) - (j % 10)) <= 1;
  const others = taken.filter((i) => i !== single);
  const free = before.findIndex((_, i) => i !== single && !others.some((j) => near(i, j)));
  const close = before.findIndex((l, i) => l === '—' && others.some((j) => near(i, j)));
  await drag(single, close);
  await expect(status(page)).toContainText('не должны касаться');
  expect(await layout(page)).toEqual(before);
  await drag(single, free);
  const after = await layout(page);
  expect([after[free], after[single]]).toEqual([before[single], '—']);
  // Поворот: корабль на четыре клетки меняет направление, если место есть.
  const long = after.findIndex((l) => l.endsWith(' 4'));
  await cell(page, long).tap();
  const turned = await layout(page);
  expect(turned.filter((l) => l.endsWith(' 4'))).toHaveLength(4);
  await button(page, 'Перемешать').tap();
  expect(await layout(page)).not.toEqual(turned);
  await button(page, 'В бой').tap();
  const { fleets } = await saved(page, 'game');
  expect((fleets[0] as Fleet).every((ship, i, all) => fits(all.filter((_, j) => j !== i), ship))).toBe(true);
});

test('испорченное сохранение: игра открывается и говорит об этом', async ({ page }) => {
  await page.goto('/');
  await put(page, { game: '{oops', stats: { robot: 5 }, settings: 'x', seat: '[]' });
  await page.reload();
  await expect(page.locator('.notice')).toContainText('не удалось открыть');
  await expect(button(page, 'Играть с роботом')).toBeVisible();
});

test('без сети партия с роботом идёт', async ({ page, context }) => {
  await page.goto('/');
  // В приложении шрифты лежат внутри. В браузере дожидаемся их и отключаем сеть.
  await page.evaluate(() => Promise.all([...document.fonts].map((font) => font.load())));
  await context.setOffline(true);
  await button(page, 'Играть с роботом').tap();
  await page.locator('.tier').nth(2).tap();
  await button(page, 'В бой').tap();
  await expect(status(page)).toContainText('Ваш ход', { timeout: 20_000 });
});

// Партия с другом: две страницы и настоящий сервер.

const PHONE = { viewport: { width: 393, height: 780 }, hasTouch: true, isMobile: true, locale: 'ru-RU' };
async function pair(page: Page, browser: Browser, contexts: BrowserContext[] = []) {
  const context = await browser.newContext(PHONE);
  contexts.push(context);
  const friend = await context.newPage();
  await watch(friend);
  await page.goto('/');
  await button(page, 'Играть с другом').tap();
  await button(page, 'Создать комнату').tap();
  const code = (await page.locator('.room-code').textContent())!.replace(' ', '');
  expect(code).toMatch(/^\d{6}$/);
  await friend.goto('/');
  await button(friend, 'Играть с другом').tap();
  await friend.locator('.code-input').fill(code);
  await button(friend, 'Войти').tap();
  for (const p of [page, friend]) await expect(p.locator('.setup')).toBeVisible();
  return { friend, code };
}
async function toBattle(page: Page, friend: Page) {
  await button(page, 'Готово').tap();
  await expect(page.locator('.wait')).toContainText('Соперник ещё расставляет');
  await expect(status(friend)).toContainText('Соперник уже готов');
  await button(friend, 'Готово').tap();
  for (const p of [page, friend]) await expect(p.locator('.battle')).toBeVisible();
  // В игре с другом нет ни советов, ни рекламы.
  for (const p of [page, friend]) await expect(p.locator('.hint-button')).toHaveCount(0);
}
const isMine = (page: Page) => page.locator('.status.mine').count().then((n) => n > 0);
/** Стреляет тот, чей ход, пока партия не кончится или не наберётся столько выстрелов. */
async function duel(pages: [Page, Page], shots = 250) {
  for (let i = 0; i < shots; i++) {
    if (await pages[0].locator('.finished, .finishing').count()) return;
    await expect.poll(async () => (await isMine(pages[0])) !== (await isMine(pages[1])) || (await pages[0].locator('.finished, .finishing').count()) > 0).toBe(true);
    if (await pages[0].locator('.finished, .finishing').count()) return;
    const shooter = (await isMine(pages[0])) ? pages[0] : pages[1];
    const target = shooter.locator('.stage .cell[class="cell"]').first();
    const id = await target.getAttribute('data-cell');
    await target.tap();
    await expect(cell(shooter, Number(id))).toHaveClass(/miss|hit|sunk/);
  }
}

test('онлайн: код, расстановка, бой до победы, реванш и выход', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const contexts: BrowserContext[] = [];
  const { friend } = await pair(page, browser, contexts);
  await toBattle(page, friend);
  await duel([page, friend]);
  const texts = await Promise.all([page, friend].map(async (p) => {
    await expect(p.locator('.result')).toBeVisible({ timeout: 10_000 });
    return p.locator('.result h2').textContent();
  }));
  expect([...texts].sort()).toEqual(['В этот раз не вышло', 'Победа!']);
  const games = await Promise.all([page, friend].map((p) => saved(p, 'stats')));
  expect(games.map((s) => s.friend.games)).toEqual([1, 1]);
  expect(games[0].friend.wins + games[1].friend.wins).toBe(1);
  await page.waitForTimeout(500);
  await button(page, 'Реванш').tap();
  await expect(friend.locator('.result')).toContainText('Соперник хочет реванш');
  await button(friend, 'Реванш').tap();
  for (const p of [page, friend]) await expect(p.locator('.setup')).toBeVisible();
  await toBattle(page, friend);
  await button(page, 'Назад').tap();
  await button(page, 'Выйти').tap();
  await expect(friend.locator('.result')).toContainText('Соперник вышел из партии');
  await expect(page.locator('.home')).toBeVisible();
  await expect(button(page, 'Вернуться к другу')).toHaveCount(0);
  await contexts[0]!.close();
});

test('онлайн: чужих кораблей в сообщениях сервера нет', async ({ page, browser }) => {
  const messages: string[] = [];
  page.on('websocket', (socket) => socket.on('framereceived', ({ payload }) => messages.push(String(payload))));
  const contexts: BrowserContext[] = [];
  const { friend } = await pair(page, browser, contexts);
  await toBattle(page, friend);
  await duel([page, friend], 12);
  const states = messages.map((m) => JSON.parse(m)).filter((m) => m.t === 'state' && m.state.view);
  expect(states.length).toBeGreaterThan(5);
  const own = JSON.stringify(states[0].state.view.fleet);
  for (const { state } of states) {
    expect(state.view.foeRest).toEqual([]);
    expect(JSON.stringify(state.view.fleet)).toBe(own);
    for (const ship of state.view.foeSunk) for (const c of cellsOf(ship)) expect(state.view.foeMarks[c]).toBe(3);
  }
  await contexts[0]!.close();
});

test('онлайн: перезагрузка возвращает в ту же партию, соперник видит обрыв', async ({ page, browser }) => {
  const contexts: BrowserContext[] = [];
  const { friend } = await pair(page, browser, contexts);
  await toBattle(page, friend);
  await duel([page, friend], 6);
  const seen = await friend.locator('.stage .cell').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
  await friend.goto('about:blank');
  await expect(status(page)).toContainText('Соперник не в сети');
  await friend.goto('/');
  await button(friend, 'Вернуться к другу').tap();
  await expect(friend.locator('.battle')).toBeVisible();
  expect(await friend.locator('.stage .cell').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')))).toEqual(seen);
  await expect(status(page)).not.toContainText('не в сети');
  await duel([page, friend], 3);
  await contexts[0]!.close();
});

test('онлайн: связь оборвалась — игра соединяется сама', async ({ page, browser }) => {
  let cut: () => void = () => undefined;
  let blocked = false;
  await page.routeWebSocket(/\/ws$/, (socket) => {
    if (blocked) return void socket.close();
    socket.connectToServer();
    cut = () => void socket.close();
  });
  const contexts: BrowserContext[] = [];
  const { friend } = await pair(page, browser, contexts);
  await toBattle(page, friend);
  blocked = true;
  cut();
  await expect(status(page)).toContainText('Нет связи');
  blocked = false;
  await expect(status(page)).not.toContainText('Нет связи', { timeout: 10_000 });
  await duel([page, friend], 4);
  await contexts[0]!.close();
});

test('онлайн: ссылка ведёт в комнату, неверный код и полная комната объяснены', async ({ page, browser }) => {
  const contexts: BrowserContext[] = [];
  const { code } = await pair(page, browser, contexts);
  const third = await browser.newContext(PHONE);
  const guest = await third.newPage();
  await watch(guest);
  await guest.goto(`/?room=${code}`);
  await expect(guest.locator('.notice')).toContainText('уже двое');
  expect(new URL(guest.url()).search).toBe('');
  await guest.locator('.code-input').fill('12 34');
  await expect(button(guest, 'Войти')).toBeDisabled();
  await guest.locator('.code-input').fill(code === '000000' ? '000001' : '000000');
  await button(guest, 'Войти').tap();
  await expect(guest.locator('.notice')).toContainText('Такой комнаты нет');
  // Ушёл до боя — комната закрылась у обоих.
  await button(page, 'Назад').tap();
  await button(page, 'Выйти').tap();
  await expect(contexts[0]!.pages()[0]!.locator('.notice')).toContainText('Комната закрыта');
  await Promise.all([third.close(), contexts[0]!.close()]);
});

// Размеры, языки, оформления

const SIZES = [[320, 568], [360, 640], [393, 780], [412, 915], [600, 960], [780, 360]] as const;
for (const [width, height] of SIZES) {
  test(`экран ${width}×${height}: всё помещается на двух языках и в четырёх оформлениях`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    const tidy = async (name: string) => {
      // Меряем то, что остаётся на экране, а не середину появления.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect!.getComputedTiming().endTime !== Infinity).map((a) => a.finished.catch(() => null))));
      const faults = await page.evaluate(() => {
        const bad: string[] = [];
        if (document.documentElement.scrollWidth > innerWidth) bad.push('ширина страницы');
        const box = (e: Element) => e.getBoundingClientRect();
        for (const e of document.querySelectorAll('.game .bar, .game .status, .game .stage, .game .dock, .game .sea, .game .log > *, .game .tools > *, .game .bar > *, .game .result')) {
          const b = box(e);
          if (b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1) bad.push(`за краем: ${e.className} ${b.left | 0},${b.top | 0},${b.right | 0},${b.bottom | 0}`);
        }
        const parts = ['.bar', '.status', '.stage .waters', '.dock'].flatMap((s) => [...document.querySelectorAll(`.game > ${s}, .game ${s}`)]);
        for (const [i, a] of parts.entries()) for (const b of parts.slice(i + 1)) {
          const [p, q] = [box(a), box(b)];
          if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) bad.push(`наложение: ${a.className} и ${b.className}`);
        }
        for (const e of document.querySelectorAll('button:not(.cell), .bar h1, .status > *, .result h2, .roster')) {
          if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push(`текст шире: ${e.className || e.textContent}`);
          if (e.matches('button:not(.cell)') && (box(e).height < 48 || box(e).width < 48)) bad.push(`мелкая кнопка: ${e.textContent}`);
        }
        return bad;
      });
      expect(faults, name).toEqual([]);
    };
    for (const [i, theme] of ['dark', 'light', 'soft', 'contrast'].entries()) {
      const language = i % 2 ? 'en' : 'ru';
      const name = `${theme} ${language}`;
      await resume(page, 1, { theme, language });
      await tidy(`${name} бой`);
      const waters = (await page.locator('.stage .waters').boundingBox())!;
      expect(waters.width / 10, `${name}: клетка`).toBeGreaterThanOrEqual(width === 320 ? 27 : 31);
      await cell(page, rest(1)[0]!).tap();
      await expect(page.locator('.result')).toBeVisible({ timeout: 8000 });
      await tidy(`${name} итог`);
      await page.waitForTimeout(450);
      await page.locator('.result .primary').tap();
      await expect(page.locator('.setup')).toBeVisible();
      await tidy(`${name} расстановка`);
      await page.locator('.bar .icon-button').first().tap();
      await tidy(`${name} сила робота`);
      await page.locator('.bar .icon-button').first().tap();
      await tidy(`${name} главный`);
    }
  });
}

for (const [width, height] of [[320, 640], [360, 640], [393, 780], [412, 915], [600, 960]] as const) {
  test(`главный ${width}×${height}: рисунок не вытесняет кнопки, полка видна без прокрутки`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    for (const [theme, language] of [['dark', 'ru'], ['light', 'en'], ['soft', 'ru'], ['contrast', 'en']] as const) {
      await resume(page, 20, { theme, language });
      await page.locator('.bar .icon-button').first().tap();
      // С начатой партией кнопок больше всего.
      await expect(page.locator('.home .button')).toHaveCount(6);
      const bottom = await page.locator('.home .menu').evaluate((e) => e.getBoundingClientRect().bottom);
      expect(bottom, `${theme} ${language}`).toBeLessThanOrEqual(height);
      await expect(page.locator('.shelf-button')).toBeInViewport({ ratio: 1 });
    }
  });
}

test('совет: куда смотреть, почему, выстрел; помещается и не подсматривает', async ({ page }) => {
  test.setTimeout(60_000);
  for (const [width, height, size] of [[320, 568, 1], [320, 568, 1.3], [360, 640, 1.3], [393, 780, 1.3], [600, 960, 1.3], [780, 360, 1.3]] as const) {
    await page.setViewportSize({ width, height });
    for (const language of ['ru', 'en']) {
      await page.unroute('**/*.css');
      if (size > 1) await systemFont(page, size);
      await resume(page, 13, { language });
      const fits = async (selector: string) => {
        const faults = await page.locator(selector).evaluateAll((all) => all.flatMap((e) => {
          const b = e.getBoundingClientRect();
          return b.bottom > innerHeight + 1 || b.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 1 || (e.matches('button') && b.height < 48) ? [`${e.className} ${b.right | 0},${b.bottom | 0}`] : [];
        }));
        expect(faults, `${width} ${language}`).toEqual([]);
      };
      await fits('.hint-button, .roster');
      await expect(page.locator('.hint-button b')).toHaveText('3');
      await page.locator('.hint-button').tap();
      await expect(page.locator('.cell.zone')).not.toHaveCount(0);
      await expect(page.locator('.stage .cell.aimed')).toHaveCount(0);
      await fits('.hint-panel, .hint-panel button, .hint-panel p');
      await page.locator('.hint-panel .primary').tap();
      await expect(page.locator('.stage .cell.aimed')).toHaveCount(1);
      await fits('.hint-panel, .hint-panel button, .hint-panel p');
      // Закрыл и открыл снова на том же ходу: это тот же совет.
      await page.locator('.hint-panel .quiet').tap();
      await page.locator('.hint-button').tap();
      await page.locator('.hint-panel .primary').tap();
      const target = await page.locator('.stage .cell.aimed').getAttribute('data-cell');
      await page.locator('.hint-panel .primary').tap();
      await expect(cell(page, Number(target))).toHaveClass(/miss|hit|sunk/);
      await expect(page.locator('.hint-panel')).toHaveCount(0);
      expect(await saved(page, 'game')).toMatchObject({ hints: 1, rewards: [] });
    }
  }
});

test('победа с советом не становится рекордом и так подписана', async ({ page }) => {
  await resume(page, 1);
  await page.locator('.hint-button').tap();
  await page.locator('.hint-panel .quiet').tap();
  await cell(page, rest(1)[0]!).tap();
  await expect(page.locator('.result')).toContainText('с советом');
  expect((await saved(page, 'stats')).robot[1]).toEqual({ games: 1, wins: 1, streak: 1, best: null });
});

test('крупный шрифт системы 1,3: бой и итог помещаются', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await systemFont(page, 1.3);
  await resume(page, 1);
  for (const part of ['.bar', '.status', '.stage', '.dock']) {
    const box = (await page.locator(`.game > ${part}`).boundingBox())!;
    expect(box.y + box.height, part).toBeLessThanOrEqual(641);
  }
  await cell(page, rest(1)[0]!).tap();
  await expect(page.locator('.result .primary')).toBeInViewport({ ratio: 1, timeout: 8000 });
});

test('настройки меняются на ходу и запоминаются', async ({ page }) => {
  await resume(page);
  await button(page, 'Пауза').tap();
  await button(page, 'Настройки').tap();
  await page.selectOption('select[name=theme]', 'contrast');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast');
  await page.selectOption('select[name=language]', 'en');
  await button(page, 'Close').tap();
  await button(page, 'Continue').tap();
  await expect(status(page)).toContainText('Your turn');
  expect(await saved(page, 'settings')).toMatchObject({ theme: 'contrast', language: 'en' });
});
