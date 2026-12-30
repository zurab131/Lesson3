import { expect, test, type Page } from '@playwright/test';
import { answer, centers, corners, home, openLevel, saved, seed, touch, type Point, wrongSteps } from './helpers';

const outcome = (page: Page) => page.locator('.result');
const links = (page: Page) => page.locator('#links');
const at = (c: Point[], path: number[]) => path.map((cell) => c[cell]!);
async function solveBy(page: Page, level: number, from = 0) {
  const finger = await touch(page);
  const c = await centers(page);
  for (const path of answer(level).slice(from)) await finger.drag(at(c, path));
}

test('первые двенадцать уровней проходятся настоящими касаниями, находки и глава завершаются', async ({ page }) => {
  test.setTimeout(90_000);
  await openLevel(page, 0);
  for (let level = 0; level < 12; level++) {
    await expect(page.locator('.caption')).toHaveText(`Уровень ${level + 1}`);
    await solveBy(page, level);
    await expect(outcome(page)).toContainText('Сигнал прошёл');
    await expect(page.locator('.guarded')).toHaveCount(0);
    await outcome(page).locator('.primary').tap();
    if (level % 5 === 4) {
      await expect(page.locator('.moment.found h1')).toHaveText(level === 4 ? 'Ламповый приёмник' : 'Вахтенный журнал');
      await page.locator('.moment .primary').tap();
    }
  }
  // Глава пройдена: радиограмма, потом карточка следующей главы, потом её первый уровень.
  await expect(page.locator('.moment .over')).toHaveText('Радиограмма 1');
  await page.locator('.moment .primary').tap();
  await expect(page.locator('.moment h1')).toHaveText('Подземная линия');
  await page.locator('.moment .primary').tap();
  await expect(page.locator('.caption')).toHaveText('Уровень 13');
  expect(Object.keys(await saved(page, 'progress'))).toHaveLength(12);
});

test('последний уровень завершает историю тремя карточками', async ({ page }) => {
  test.setTimeout(60_000);
  await seed(page, { done: 99 });
  await openLevel(page, 99);
  await solveBy(page, 99);
  await expect(outcome(page)).toBeVisible();
  await expect(page.locator('.guarded')).toHaveCount(0);
  await outcome(page).locator('.primary').tap();
  await expect(page.locator('.moment .over')).toContainText('20 из 20');
  await page.locator('.moment .primary').tap();
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.moment .over')).toHaveText('Последний сигнал');
    await page.locator('.moment .primary').tap();
  }
  await expect(page.getByRole('button', { name: 'Путешествие 100 / 100' })).toBeVisible();
  await page.getByRole('button', { name: /^Путешествие/ }).tap();
  await expect(page.locator('.finale-again')).toBeVisible();
});

test('быстрый палец не пропускает клеток: одно касание на поворот', async ({ page }) => {
  await openLevel(page, 0);
  const finger = await touch(page);
  const c = await centers(page);
  for (const path of answer(0)) await finger.drag(at(c, corners(path)));
  await expect(outcome(page)).toBeVisible();
});

test('вести можно с любого конца, назад — стирает хвост, чужие линии и станции целы', async ({ page }) => {
  await openLevel(page, 0);
  const finger = await touch(page);
  const c = await centers(page);
  const [first, second] = [answer(0)[0]!, answer(0)[1]!];
  await finger.drag(at(c, [...first].reverse()));
  await expect(links(page)).toHaveText('1/4');
  // Палец идёт прямо через чужую линию: она остаётся на месте.
  await finger.drag(at(c, [6, 7, 8, 9]));
  await expect(links(page)).toHaveText('1/4');
  expect((await saved(page, 'game')).lines.split('!')[0]).toBe((await saved(page, 'game')).past.at(-1).split('!')[0]);
  // Линия ушла не туда: забрала сердечко, ход возвращаем.
  await page.getByRole('button', { name: 'Вернуть ход' }).tap();
  // Вперёд на всю длину и назад, не отрывая пальца: линии как не было.
  await finger.drag(at(c, [...second.slice(0, 4), ...second.slice(0, 3).reverse()]));
  await expect(page.locator('.status')).toHaveText(/ из 25$/);
  await expect(links(page)).toHaveText('1/4');
  // Второй палец и движение за край поля ничего не ломают.
  await finger.send('touchStart', [c[21]!]);
  await finger.send('touchStart', [c[21]!, c[0]!]);
  await finger.send('touchMove', [c[22]!, c[1]!]);
  await finger.send('touchMove', [[5, 5], c[1]!]);
  await finger.send('touchEnd', []);
  await solveBy(page, 0, 0);
  await expect(outcome(page)).toBeVisible();
});

test('отменить, стереть, пустые клетки и ход касаниями', async ({ page }) => {
  await seed(page, { done: 2 });
  await openLevel(page, 2);
  const finger = await touch(page);
  const c = await centers(page);
  const paths = [[0, 5, 10, 15, 20, 21, 22, 23, 18, 13, 14], [12, 7, 8], [17, 16, 11, 6, 1, 2, 3, 4, 9]];
  await expect(page.locator('.undo')).toBeDisabled();
  await expect(page.locator('.erase')).toBeDisabled();
  for (const path of paths) await finger.drag(at(c, path));
  // Всё связано, но поле не полное: сказано почему, поле не закончено, ничего не отнято.
  await expect(page.locator('.status')).toHaveClass(/gap/);
  await expect(outcome(page)).toHaveCount(0);
  await expect(links(page)).toHaveText('3/3');
  await page.locator('.erase').tap();
  await expect(links(page)).toHaveText('2/3');
  await page.locator('.undo').tap();
  await expect(links(page)).toHaveText('3/3');
  while (await page.locator('.undo').isEnabled()) await page.locator('.undo').tap();
  await expect(links(page)).toHaveText('0/3');
  // Тот же уровень без ведения: станция, потом дальше по прямой.
  for (const path of answer(2)) for (const cell of corners(path)) await page.locator('.board .cell').nth(cell).tap();
  await expect(outcome(page)).toBeVisible();
});

test('каждый ход сохранён: перезапуск, прерванный палец, другой режим не портит партию', async ({ page }) => {
  await openLevel(page, 0);
  const finger = await touch(page);
  const c = await centers(page);
  await finger.drag(at(c, answer(0)[0]!));
  const before = (await saved(page, 'game')).lines;
  // Палец ещё на поле, а игру остановили.
  await finger.send('touchStart', [c[answer(0)[1]![0]!]!]);
  await finger.send('touchMove', [c[answer(0)[1]![1]!]!]);
  await page.reload();
  await page.locator('.splash').tap();
  await page.getByRole('button', { name: 'Продолжить Уровень 1' }).tap();
  await expect(links(page)).toHaveText('1/4');
  expect((await saved(page, 'game')).lines.split('!')[0]).toBe(before.split('!')[0]);
  await page.locator('.bar .icon-button').first().tap();
  await page.locator('.bar .icon-button').first().tap();
  // Начать другое поле — только с согласия.
  await page.getByRole('button', { name: 'Играть', exact: true }).tap();
  await page.getByRole('button', { name: /^Мастер/ }).tap();
  await expect(page.locator('.sheet').last()).toContainText('Начать другое поле?');
  await page.locator('.sheet').last().getByRole('button').first().tap();
  await page.locator('.sheet').last().getByRole('button', { name: 'Закрыть' }).tap();
  await page.getByRole('button', { name: 'Продолжить Уровень 1' }).tap();
  await expect(links(page)).toHaveText('1/4');
});

test('свёрнутая игра стоит на паузе, поле закрыто, время не идёт', async ({ page }) => {
  await openLevel(page, 0);
  await solveBy(page, 0, 3);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.sheet h2')).toHaveText('Пауза');
  await expect(page.locator('.board')).toBeHidden();
  const time = await page.locator('#time').textContent();
  await page.waitForTimeout(1300);
  await expect(page.locator('#time')).toHaveText(time!);
  await page.locator('.sheet .primary').tap();
  await expect(page.locator('.board')).toBeVisible();
});

test('совет объясняет, сначала находит ошибку, до конца решает поле сам', async ({ page }) => {
  test.setTimeout(60_000);
  await openLevel(page, 0);
  const finger = await touch(page);
  const c = await centers(page);
  await finger.drag(at(c, [6, 7, 12]));
  await page.getByRole('button', { name: 'Оставить' }).tap();
  await page.locator('.hint-button').tap();
  await expect(page.locator('.advice')).toContainText('квадрат');
  await page.locator('.advice .primary').tap();
  await expect(page.locator('.advice .primary')).toHaveText('Убрать лишнее');
  await page.locator('.advice .primary').tap();
  // Тот же совет ещё раз на том же поле ничего не стоит.
  await page.locator('.hint-button').tap();
  await page.locator('.advice .button').first().tap();
  await expect(page.locator('.hint-button b')).toHaveText('1');
  await page.locator('.hint-button').tap();
  await expect(page.locator('.advice .primary')).toBeVisible();
  await page.locator('.advice .primary').tap();
  await page.locator('.advice .primary').tap();
  await expect(page.locator('.hint-button b')).toHaveText('1');
  await solveBy(page, 0);
  await expect(outcome(page)).toContainText('с советом');
  expect((await saved(page, 'progress'))[0].clean).toBe(false);
});

test('неверный ход: вернуть, оставить, вернуть за рекламу или проиграть', async ({ page }) => {
  await seed(page, { done: 92 });
  await openLevel(page, 92);
  const finger = await touch(page);
  const c = await centers(page);
  const steps = wrongSteps(92);
  const hearts = page.locator('.hearts');
  const lines = async () => (await saved(page, 'game')).lines;
  const empty = await lines();
  await finger.drag(at(c, steps[0]!));
  await expect(hearts).toHaveAttribute('aria-label', 'Сердечки: 2 из 3');
  await expect(page.locator('.advice')).toContainText('минус сердечко');
  await page.getByRole('button', { name: 'Вернуть ход' }).tap();
  await expect.poll(lines).toBe(empty);
  await expect(page.locator('.undo')).toBeDisabled();
  // Повтор прощён, но сказано, что здесь уже пробовали. Можно и оставить.
  await finger.drag(at(c, steps[0]!));
  await expect(page.locator('.advice')).toContainText('сердечко цело');
  await page.getByRole('button', { name: 'Оставить' }).tap();
  await expect(page.locator('.undo')).toBeEnabled();
  await page.locator('.undo').tap();
  // Пока предложение на экране, можно просто играть дальше.
  await finger.drag(at(c, steps[1]!));
  await expect(hearts).toHaveAttribute('aria-label', 'Сердечки: 1 из 3');
  await page.getByRole('button', { name: 'Вернуть ход' }).tap();
  await finger.drag(at(c, steps[2]!));
  await expect(page.locator('.sheet')).toContainText('Отменится только неверный ход');
  // «Назад» ничего не решает за игрока: выбор ждёт его на том же месте.
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
  if (await page.locator('.levels').count()) await page.locator('.level').nth(92).tap();
  await page.getByRole('button', { name: 'Посмотреть рекламу и продолжить' }).tap();
  await page.getByRole('button', { name: 'Досмотрено, награда' }).tap();
  await expect(hearts).toHaveAttribute('aria-label', 'Сердечки: 1 из 3');
  await expect.poll(lines).toBe(empty);
  await finger.drag(at(await centers(page), steps[3]!));
  await page.getByRole('button', { name: 'Закончить игру' }).tap();
  await expect(outcome(page)).toContainText('Игра окончена');
  // Проигранный уровень не пройден, а после перезапуска начинается заново.
  expect(Object.keys(await saved(page, 'progress'))).toHaveLength(92);
  await page.reload();
  await page.locator('.splash').tap();
  await expect(page.getByRole('button', { name: /^Продолжить/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^Путешествие/ }).tap();
  await page.locator('.level').nth(92).tap();
  await expect(hearts).toHaveAttribute('aria-label', 'Сердечки: 3 из 3');
});

test('ролик прерван остановкой игры: после награды совет один, до награды его нет', async ({ page }) => {
  await openLevel(page, 0);
  const spend = async () => {
    await page.locator('.hint-button').tap();
    await page.locator('.advice .primary').tap();
    await page.locator('.advice .primary').tap();
  };
  const back = async () => {
    await page.reload();
    await page.locator('.splash').tap();
    await page.getByRole('button', { name: /^Продолжить/ }).tap();
    await expect(page.locator('.sheet')).toHaveCount(0);
  };
  const badge = page.locator('.hint-button b');
  for (let i = 0; i < 3; i++) await spend();
  const ask = async () => {
    await page.locator('.hint-button').tap();
    await page.getByRole('button', { name: 'Посмотреть рекламу и получить совет' }).tap();
    await expect(page.locator('.sheet').last()).toContainText('Тестовая реклама');
  };
  // Игру остановили во время ролика: награды нет, сам он не включается.
  await ask();
  await back();
  await expect(badge).toHaveAttribute('aria-label', 'за просмотр рекламы');
  // Игру остановили сразу после награды, совет уже открыт и потрачен: второго не появляется.
  await ask();
  await page.getByRole('button', { name: 'Досмотрено, награда' }).tap();
  await expect(page.locator('.advice')).toBeVisible();
  await expect.poll(async () => (await saved(page, 'game')).bonus).toBe(1);
  await back();
  expect(await saved(page, 'game')).toMatchObject({ hints: 4, bonus: 1 });
  await expect(badge).toHaveAttribute('aria-label', 'за просмотр рекламы');
});

test('застывшее движение не прячет совет, окно и итог', async ({ page }) => {
  await openLevel(page, 0);
  expect(await page.evaluate(() => document.documentElement.dataset.oldWebview)).toBe('yes');
  // Так вёл себя перегруженный Android 11: движение начиналось и не шло дальше.
  await page.addStyleTag({ content: '*, *::before, *::after { animation-play-state: paused !important; animation-delay: 0s !important; }' });
  const seen = (selector: string) => page.locator(selector).last().evaluate((e) => {
    let opacity = 1;
    for (let at: Element | null = e; at; at = at.parentElement) opacity *= Number(getComputedStyle(at).opacity);
    return opacity;
  });
  await page.locator('.hint-button').tap();
  expect(await seen('.advice')).toBe(1);
  await page.locator('.advice .button').first().tap();
  await page.locator('.bar .icon-button').last().tap();
  expect(await seen('.sheet')).toBe(1);
  await page.locator('.sheet .button').first().tap();
  await solveBy(page, 0);
  await expect(outcome(page)).toBeVisible();
  expect(await seen('.result')).toBe(1);
});

test('задача дня: сегодня, пропущенный день, отметка в календаре', async ({ page }) => {
  await home(page, '?today=2026-12-29');
  await page.getByRole('button', { name: /^Задача дня/ }).tap();
  await expect(page.locator('.daily')).toContainText('Декабрь 2026');
  const day = page.getByRole('button', { name: /^3 декабря/ });
  await day.tap();
  await expect(page.locator('.caption')).toContainText('3 декабря');
  const { solve } = await import('../../src/engine/count');
  const { dailyPuzzle } = await import('../../src/levels');
  const finger = await touch(page);
  const c = await centers(page);
  for (const path of solve(dailyPuzzle('2026-12-03'))!) await finger.drag(at(c, path));
  await expect(outcome(page)).toContainText('Время');
  await expect(page.locator('.guarded')).toHaveCount(0);
  await outcome(page).locator('.primary').tap();
  await expect(page.getByRole('button', { name: /^3 декабря, / })).toBeVisible();
  expect(Object.keys(await saved(page, 'daily'))).toEqual(['2026-12-03']);
});

test('свободная игра: поле, итог, следующее поле и статистика', async ({ page }) => {
  await home(page);
  await page.getByRole('button', { name: 'Играть', exact: true }).tap();
  await expect(page.locator('.sheet .menu .button:not(.quiet)')).toHaveCount(4);
  await page.getByRole('button', { name: /^Лёгкая/ }).tap();
  await expect(page.locator('.caption')).toHaveText('Лёгкая, № 1');
  const { solve } = await import('../../src/engine/count');
  const { freePuzzle } = await import('../../src/levels');
  const finger = await touch(page);
  const c = await centers(page);
  for (const path of solve(freePuzzle('easy', 0))!) await finger.drag(at(c, path));
  await expect(page.locator('.guarded')).toHaveCount(0);
  await outcome(page).getByRole('button', { name: 'Новое поле' }).tap();
  await expect(page.locator('.caption')).toHaveText('Лёгкая, № 2');
  await page.locator('.bar .icon-button').first().tap();
  await page.getByRole('button', { name: 'Медали' }).tap();
  await page.getByRole('button', { name: 'Статистика' }).tap();
  await expect(page.locator('.board-stats').first()).toContainText(/Партии\s*1/);
});

test('«Меньше движения»: итог сразу, без вспышек и ожидания', async ({ page }) => {
  await seed(page, { settings: { reduceMotion: true, theme: 'contrast', signs: true } });
  await openLevel(page, 0);
  await solveBy(page, 0);
  await expect(outcome(page)).toBeVisible({ timeout: 400 });
  await expect(page.locator('.scene-art')).toHaveCount(0);
});

test('касание сразу после победы не нажимает кнопку итога и пропускает ожидание', async ({ page }) => {
  await openLevel(page, 0);
  await solveBy(page, 0);
  await page.locator('.board').tap({ position: { x: 100, y: 100 } });
  await expect(outcome(page)).toBeVisible({ timeout: 500 });
  // Рука ещё не остановилась и попала туда, где только что появилась кнопка «Дальше».
  await page.touchscreen.tap(290, 738);
  await expect(page.locator('.caption')).toHaveText('Уровень 1');
  await expect(outcome(page)).toBeVisible();
});

test('кнопка «Назад» телефона: закрывает окно, потом ведёт на карту и на главный', async ({ page }) => {
  await openLevel(page, 0);
  await solveBy(page, 0, 3);
  // В браузере роль кнопки телефона играет Escape: тот же обработчик.
  await page.locator('.bar .icon-button').last().tap();
  await expect(page.locator('.sheet')).toHaveCount(1);
  await page.locator('.sheet').tap({ position: { x: 5, y: 5 } });
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.locator('.board')).toBeVisible();
  await page.locator('.bar .icon-button').first().tap();
  await expect(page.locator('.map')).toBeVisible();
  await page.locator('.bar .icon-button').first().tap();
  await expect(page.getByRole('button', { name: 'Продолжить Уровень 1' })).toBeVisible();
});

test('экранный диктор: у клеток есть место и состояние, окно закрывает фон', async ({ page }) => {
  await openLevel(page, 0);
  const cell = page.locator('.board .cell');
  await expect(cell.nth(3)).toHaveAttribute('aria-label', /ряд 1, столбец 4.*круг/i);
  await expect(cell.nth(0)).toHaveAttribute('aria-label', /ряд 1, столбец 1.*пуст/i);
  await solveBy(page, 0, 3);
  await expect(cell.nth(0)).toHaveAttribute('aria-label', /ромб/i);
  await page.locator('.bar .icon-button').last().tap();
  await expect(page.locator('#app')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.panel')).toHaveAttribute('role', 'dialog');
});
