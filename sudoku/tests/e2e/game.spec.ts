import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { noGuessMines, randomMines } from '../../src/engine/game';
import { dailyGame, FREE_PLAY, LEVEL_COUNT, levelGame } from '../../src/levels';

const SEED = 'e2e-1';
const FIRST = 35;
const mines = [...noGuessMines(FREE_PLAY.medium, SEED, FIRST)].sort((a, b) => a - b);
const safe = Array.from({ length: 80 }, (_, i) => i).filter((c) => !mines.includes(c));

const cell = (page: Page, n: number) => page.locator(`.board [data-cell="${n}"]`);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = (page: Page, key: string) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(`CapacitorStorage.${k}`) || 'null'), key);

async function center(page: Page, n: number) {
  const box = (await cell(page, n).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Настоящие касания через протокол браузера. */
class Finger {
  constructor(private readonly cdp: CDPSession) {}
  static async on(page: Page) {
    return new Finger(await page.context().newCDPSession(page));
  }
  send(type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: { x: number; y: number }[]) {
    return this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((p, id) => ({ ...p, id })),
    });
  }
}

async function open(page: Page) {
  await page.goto(`/?seed=${SEED}`);
  await startFree(page, 'Свободная игра', 'Средняя');
}

async function openStats(page: Page) {
  await button(page, 'Медали').tap();
  await button(page, 'Статистика').tap();
}

async function startFree(page: Page, menu: string, difficulty: string) {
  await button(page, menu).tap();
  await page.getByRole('button', { name: difficulty }).tap();
}

/** Первый ход туда, где расклад уровня известен. */
async function startLevel(page: Page, index: number) {
  // Большое поле сначала показывают целиком, потом приближают.
  await expect(page.locator('.stage.overview, .stage.gliding')).toHaveCount(0);
  const first = cell(page, levelGame(index).firstCell!);
  if (await first.evaluate((e) => e.classList.contains('hidden'))) await first.tap();
}

/** Проходит уровень известным решением. */
async function winLevel(page: Page, index: number) {
  const { mines: m } = levelGame(index);
  const total = await page.locator('.board .cell').count();
  await startLevel(page, index);
  for (let c = 0; c < total; c++) {
    if (m!.has(c)) continue;
    if (await cell(page, c).evaluate((e) => e.classList.contains('hidden'))) await cell(page, c).tap();
  }
}

async function winGame(page: Page) {
  await cell(page, FIRST).tap();
  for (const c of safe) {
    if (await cell(page, c).evaluate((e) => e.classList.contains('hidden'))) await cell(page, c).tap();
  }
}

let problems: string[] = [];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('request', (r) => !r.url().startsWith('http://localhost:4173/') && problems.push(r.url()));
});
test.afterEach(() => expect(problems).toEqual([]));

test('победа: итог, рекорд и статистика один раз', async ({ page }) => {
  await open(page);
  await winGame(page);
  await expect(page.getByRole('heading', { name: 'Поле чистое!' })).toBeVisible();
  await expect(page.getByText('Новый рекорд')).toBeVisible();
  await expect(page.locator('.board .flag')).toHaveCount(12);
  await cell(page, mines[0]!).tap();
  await expect(page.locator('.board .exploded')).toHaveCount(0);
  await page.locator('.result').getByText('На главный').tap();
  await expect(button(page, 'Продолжить')).toHaveCount(0);
  await page.reload();
  await openStats(page);
  await expect(page.locator('.numbers dd').first()).toHaveText('1');
  expect(await saved(page, 'stats')).toMatchObject({ played: 1, won: 1, streak: 1 });
});

test('поражение показывает мины и ошибочные флаги', async ({ page }) => {
  await open(page);
  await cell(page, FIRST).tap();
  const hidden: number[] = [];
  for (const c of safe) {
    if (await cell(page, c).evaluate((e) => e.classList.contains('hidden'))) hidden.push(c);
  }
  await page.getByRole('radio', { name: 'Флаг' }).tap();
  await cell(page, hidden[0]!).tap();
  await cell(page, mines[1]!).tap();
  await expect(page.locator('#mines')).toHaveText('10');
  await page.getByRole('radio', { name: 'Открыть' }).tap();
  await cell(page, mines[0]!).tap();
  await expect(page.getByRole('heading', { name: 'Попробуем ещё?' })).toBeVisible();
  await expect(page.locator('.board .exploded')).toHaveCount(1);
  await expect(page.locator('.board .mine')).toHaveCount(10);
  await expect(page.locator('.board .wrong')).toHaveCount(1);
  await expect(page.locator('.board .flag')).toHaveCount(1);
  await button(page, 'Ещё раз').tap();
  await expect(page.locator('.board .hidden')).toHaveCount(80);
  await expect(page.locator('#time')).toHaveText('0:00');
});

test('долгое нажатие ставит флаг и не открывает клетку', async ({ page }) => {
  await open(page);
  const finger = await Finger.on(page);
  const at = await center(page, 12);
  for (const expected of ['flag', 'hidden']) {
    await finger.send('touchStart', [at]);
    await page.waitForTimeout(200);
    await expect(cell(page, 12)).not.toHaveClass(new RegExp(expected));
    await expect(cell(page, 12)).toHaveClass(new RegExp(expected), { timeout: 600 });
    await finger.send('touchEnd', []);
    await page.waitForTimeout(100);
    await expect(cell(page, 12)).toHaveClass(new RegExp(expected));
    await expect(page.locator('.board .open')).toHaveCount(0);
  }
});

test('сдвиг, второй палец и отмена системы не делают ход', async ({ page }) => {
  await open(page);
  const finger = await Finger.on(page);
  const a = await center(page, 30);
  const b = await center(page, 50);
  const idle = () => expect(page.locator('.board .hidden')).toHaveCount(80);

  await finger.send('touchStart', [a]);
  await finger.send('touchMove', [{ x: a.x + 14, y: a.y }]);
  await page.waitForTimeout(450);
  await finger.send('touchEnd', []);
  await idle();

  await finger.send('touchStart', [a]);
  await finger.send('touchStart', [a, b]);
  await page.waitForTimeout(450);
  await finger.send('touchEnd', []);
  await idle();

  await finger.send('touchStart', [a]);
  await finger.send('touchCancel', []);
  await page.waitForTimeout(450);
  await idle();

  await finger.send('touchStart', [a]);
  await finger.send('touchMove', [{ x: a.x + 5, y: a.y }]);
  await finger.send('touchEnd', []);
  await expect(page.locator('.board .open').first()).toBeVisible();
});

test('перезапуск посреди партии возвращает то же поле и время', async ({ page }) => {
  await open(page);
  await cell(page, FIRST).tap();
  await page.waitForTimeout(1300);
  await page.getByRole('radio', { name: 'Флаг' }).tap();
  await cell(page, mines[0]!).tap();
  const look = () => page.locator('.board .cell').evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
  const before = await look();
  await page.reload();
  await page.waitForTimeout(1200);
  await expect(button(page, 'Продолжить Средняя')).toBeVisible();
  await button(page, 'Продолжить Средняя').tap();
  expect(await look()).toEqual(before);
  await expect(page.locator('#time')).toHaveText('0:01');
  await page.getByRole('radio', { name: 'Открыть' }).tap();
  await cell(page, mines[1]!).tap();
  await expect(page.locator('.board .exploded')).toHaveCount(1);
});

test('пауза прячет поле и останавливает время, «Назад» продолжает', async ({ page }) => {
  await open(page);
  await cell(page, FIRST).tap();
  await button(page, 'Пауза').tap();
  await expect(cell(page, FIRST)).toBeHidden();
  const time = await page.locator('#time').textContent();
  await page.waitForTimeout(1300);
  await expect(page.locator('#time')).toHaveText(time!);
  await button(page, 'Новая игра').tap();
  await expect(page.getByRole('dialog', { name: 'Начать новую партию?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(cell(page, FIRST)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Сапёр' })).toBeVisible();
});

test('уход в фон ставит паузу и сохраняет', async ({ page }) => {
  await open(page);
  await cell(page, FIRST).tap();
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('dialog', { name: 'Пауза' })).toBeVisible();
  expect(await saved(page, 'game')).toMatchObject({ status: 'playing', firstCell: FIRST });
});

test('повреждённая партия не ломает запуск и не трогает остальное', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('CapacitorStorage.game', '{"v":1,"seed":');
    localStorage.setItem('CapacitorStorage.settings', '{"sound":false,"language":"en"}');
    localStorage.setItem(
      'CapacitorStorage.stats',
      '{"played":4,"won":2,"streak":1,"bestMs":61000,"lastGameId":"z"}',
    );
  });
  await page.reload();
  await expect(page.getByText('The last game could not be opened')).toBeVisible();
  await button(page, 'Medals').tap();
  await button(page, 'Statistics').tap();
  await expect(page.getByText('50%')).toBeVisible();
  await expect(page.getByText('1:01')).toBeVisible();
  await button(page, 'Close').tap();
  await button(page, 'Back').tap();
  await button(page, 'Settings').tap();
  await expect(page.getByLabel('Sound')).not.toBeChecked();
});

test('смена языка и скрытие времени посреди партии', async ({ page }) => {
  await open(page);
  await cell(page, FIRST).tap();
  const opened = await page.locator('.board .open').count();
  await button(page, 'Пауза').tap();
  await button(page, 'Настройки').tap();
  await page.getByLabel('Показывать время').tap();
  await page.getByLabel('Язык').selectOption('en');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await button(page, 'Close').tap();
  await button(page, 'Continue').tap();
  await expect(page.locator('#time')).toBeHidden();
  await expect(page.getByRole('radio', { name: 'Flag' })).toBeVisible();
  await expect(page.locator('.board .open')).toHaveCount(opened);
});

test.describe('английский', () => {
  test.use({ locale: 'en-US' });
  test('выбирается по языку телефона, на экранах нет русского текста', async ({ page }) => {
    const noRussian = async () => {
      const text = await page.evaluate(() => {
        const labels = [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label'));
        return document.title + document.body.innerText + labels.join();
      });
      expect(text.replace('Русский', '')).not.toMatch(/[а-яё]/i);
    };
    await page.goto(`/?seed=${SEED}`);
    await expect(page.getByRole('heading', { name: 'Minesweeper' })).toBeVisible();
    for (const name of ['Settings', 'How to play']) {
      await button(page, name).tap();
      await noRussian();
      await button(page, 'Close').tap();
    }
    await page.goto(`/?seed=${SEED}&today=2026-12-26`);
    for (const name of ['Album', 'Medals', 'Daily puzzle December 26']) {
      await button(page, name).tap();
      await noRussian();
      await button(page, 'Back').tap();
    }
    await button(page, 'Journey 0 / 100').tap();
    await noRussian();
    await button(page, 'Back').tap();
    await button(page, 'Free play').tap();
    await noRussian();
    await page.getByRole('button', { name: 'Medium' }).tap();
    await cell(page, FIRST).tap();
    await button(page, 'Hint').tap();
    await noRussian();
    await button(page, 'Explain').tap();
    await noRussian();
    await button(page, 'Close').tap();
    await button(page, 'Paused').tap();
    await noRussian();
    await button(page, 'New game').tap();
    await noRussian();
    await button(page, 'Cancel').tap();
    await button(page, 'Continue').tap();
    await cell(page, mines[0]!).tap();
    await expect(page.getByRole('heading', { name: 'Try again?' })).toBeVisible();
    await noRussian();
    await button(page, 'Play again').tap();
    await winGame(page);
    await expect(page.getByRole('heading', { name: 'All clear!' })).toBeVisible();
    await noRussian();
  });
});

test('сброс статистики просит подтверждение', async ({ page }) => {
  await open(page);
  await winGame(page);
  await page.locator('.result').getByText('На главный').tap();
  await openStats(page);
  await button(page, 'Сбросить статистику').tap();
  await button(page, 'Отмена').tap();
  await expect(page.locator('.numbers dd').first()).toHaveText('1');
  await button(page, 'Сбросить статистику').tap();
  await button(page, 'Сбросить').tap();
  await expect(page.getByText('Сыграйте в свободную игру')).toBeVisible();
});

test('уровень: победа открывает следующий, прогресс сохраняется', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Путешествие 0 / 100').tap();
  await expect(page.locator('.level:disabled')).toHaveCount(LEVEL_COUNT - 3);
  await button(page, 'Уровень 1').tap();
  await expect(page.locator('.board .hidden')).toHaveCount(63);
  await page.waitForTimeout(1200);
  await expect(page.locator('#time')).toHaveText('0:00');
  await winLevel(page, 0);
  await expect(page.getByRole('heading', { name: 'Уровень пройден!' })).toBeVisible();
  await button(page, 'Дальше').tap();
  await expect(page.locator('.caption')).toHaveText('Уровень 2');
  await page.reload();
  await button(page, 'Путешествие 1 / 100').tap();
  await expect(button(page, 'Уровень 1, пройден без подсказок')).toBeVisible();
  await expect(page.locator('.level:disabled')).toHaveCount(LEVEL_COUNT - 4);
  expect(await saved(page, 'stats')).toBeNull();
});

test('поражение на уровне: тот же расклад заново', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Путешествие 0 / 100').tap();
  await button(page, 'Уровень 2').tap();
  await startLevel(page, 1);
  await cell(page, [...levelGame(1).mines!][0]!).tap();
  await expect(page.locator('.board .exploded')).toHaveCount(1);
  await button(page, 'Ещё раз').tap();
  await expect(page.locator('.board .hidden')).toHaveCount(63);
  await expect(page.locator('#time')).toHaveText('0:00');
  await winLevel(page, 1);
  await page.locator('.result').getByText('Путешествие').tap();
  await expect(page.locator('.level.done')).toHaveCount(1);
});

test('уровень целиком проходится по советам и помечается', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Путешествие 0 / 100').tap();
  await button(page, 'Уровень 1').tap();
  await button(page, 'Совет').tap();
  await expect(page.getByText('первый ход всегда безопасен')).toBeVisible();
  await cell(page, 0).tap();
  await expect(page.locator('.board .open').first()).toBeVisible();
  for (let i = 0; i < 80 && !(await page.locator('.result, .finishing').first().isVisible()); i++) {
    await button(page, 'Совет').tap();
    await expect(page.locator('.board .look').first()).toBeVisible();
    await button(page, 'Объяснить').tap();
    await expect(page.locator('.board .target').first()).toBeVisible();
    await button(page, 'Сделать ход').tap();
    await expect(page.locator('.board .exploded')).toHaveCount(0);
  }
  await expect(page.locator('.result .badge')).toHaveText('с подсказкой');
  await page.locator('.result').getByText('Путешествие').tap();
  await expect(button(page, 'Уровень 1, пройден')).toBeVisible();
});

test('совет замечает лишний флаг и закрывается ходом игрока', async ({ page }) => {
  await open(page);
  await button(page, 'Совет').tap();
  await expect(page.getByText('первый ход всегда безопасен')).toBeVisible();
  await cell(page, FIRST).tap();
  await expect(page.locator('.advice')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Флаг' }).tap();
  for (const c of [...mines, ...safe]) {
    if (await cell(page, c).evaluate((e) => e.classList.contains('hidden'))) await cell(page, c).tap();
  }
  await button(page, 'Совет').tap();
  await button(page, 'Объяснить').tap();
  await expect(page.getByText('Флаг здесь лишний')).toBeVisible();
  await button(page, 'Сделать ход').tap();
  await expect(page.locator('.board .exploded')).toHaveCount(0);
  await expect(page.locator('.advice')).toHaveCount(0);
  await expect(page.locator('.board .look, .board .target')).toHaveCount(0);
});

test('обновление с версии 0.1: партия и рекорд на месте', async ({ page }) => {
  const old = [...randomMines({ width: 9, height: 9, mines: 10 }, 'old', 40)];
  await page.goto('/');
  await page.evaluate((m) => {
    const base = { v: 1, config: { width: 9, height: 9, mines: 10 }, seed: 'old', generatorVersion: 1 };
    const state = { firstCell: 40, mines: m, revealed: [40], flagged: [m[0]], explodedCell: null };
    localStorage.setItem('CapacitorStorage.game', JSON.stringify({ ...base, ...state, status: 'playing', elapsedMs: 65000 }));
    localStorage.setItem('CapacitorStorage.stats', '{"played":3,"won":1,"streak":0,"bestMs":61000,"lastGameId":"z"}');
  }, old);
  await page.reload();
  await openStats(page);
  await expect(page.getByText('Лучшее время: поле 9×9')).toBeVisible();
  await expect(page.getByText('1:01')).toBeVisible();
  await button(page, 'Закрыть').tap();
  await button(page, 'Назад').tap();
  await expect(page.getByText('Дней подряд')).toHaveCount(0);
  await button(page, 'Продолжить Поле 9×9').tap();
  await expect(page.locator('.board .cell')).toHaveCount(81);
  await expect(page.locator('#time')).toHaveText('1:05');
  await cell(page, old[1]!).tap();
  await button(page, 'Ещё раз').tap();
  await expect(page.locator('.board .cell')).toHaveCount(80);
});

test('пять уровней открывают капсулу и картину в альбоме', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const done = { bestMs: 5000, clean: true };
    localStorage.setItem('CapacitorStorage.progress', JSON.stringify({ 0: done, 1: done, 2: done, 3: done }));
  });
  await page.reload();
  await button(page, 'Путешествие 4 / 100').tap();
  await expect(page.getByRole('button', { name: 'Ещё не найдено, Собрано частей: 4 из 5' })).toBeDisabled();
  await button(page, 'Уровень 5').tap();
  await winLevel(page, 4);
  await button(page, 'Открыть капсулу').tap();
  await expect(page.getByRole('heading', { name: 'Капсула открыта!' })).toBeVisible();
  await expect(page.getByText('Дом у реки')).toBeVisible();
  await page.locator('.capsule').getByRole('button', { name: 'Альбом' }).tap();
  await expect(page.locator('.photo.complete')).toHaveCount(1);
  await page.locator('.photo.complete').tap();
  await expect(page.getByText('Лето, когда мы все были вместе')).toBeVisible();
  await button(page, 'Закрыть').tap();
  await button(page, 'Назад').tap();
  // Повтор того же уровня капсулу заново не открывает.
  await button(page, 'Путешествие 5 / 100').tap();
  await button(page, 'Уровень 5, пройден без подсказок').tap();
  await winLevel(page, 4);
  await expect(button(page, 'Дальше')).toBeVisible();
});

test('сотый уровень завершает путешествие и открывает последнюю картину', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const done = Object.fromEntries(Array.from({ length: 99 }, (_, i) => [i, { bestMs: 60000, clean: true }]));
    localStorage.setItem('CapacitorStorage.progress', JSON.stringify(done));
  });
  await page.reload();
  await button(page, 'Путешествие 99 / 100').tap();
  await expect(button(page, 'Уровень 100')).toBeInViewport();
  await button(page, 'Уровень 100').tap();
  test.slow();
  await winLevel(page, 99);
  await expect(page.locator('.stage')).toHaveClass(/overview/);
  await expect(page.getByRole('heading', { name: 'Путешествие пройдено!' })).toBeVisible();
  await button(page, 'Открыть капсулу').tap();
  await expect(page.getByText('Теперь она ждёт тех, кто придёт после нас')).toBeVisible();
  await expect(page.getByText('Картин в альбоме: 20 из 20')).toBeVisible();
  await button(page, 'Дальше').tap();
  await expect(page.locator('.level.done')).toHaveCount(100);
});

async function openLevel(page: Page, index: number) {
  await page.goto('/');
  await page.evaluate((count) => {
    const done = Object.fromEntries(Array.from({ length: count }, (_, i) => [i, { bestMs: 60000, clean: true }]));
    localStorage.setItem('CapacitorStorage.progress', JSON.stringify(done));
  }, index);
  await page.reload();
  await button(page, `Путешествие ${index} / 100`).tap();
  await button(page, `Уровень ${index + 1}`).tap();
}

/** Клетка, которая сейчас ближе всего к середине экрана. */
async function middleCell(page: Page) {
  const box = (await page.locator('.stage').boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const n = await page.evaluate(({ x, y }) => Number(document.elementFromPoint(x, y)!.closest<HTMLElement>('[data-cell]')!.dataset.cell), point);
  return { ...point, n };
}

test('большое поле: сначала целиком, потом крупно, двигается пальцем', async ({ page }) => {
  await openLevel(page, 99);
  const stage = page.locator('.stage');
  await expect(stage).toHaveClass(/overview/);
  const [box, whole] = [(await stage.boundingBox())!, (await page.locator('.board').boundingBox())!];
  expect(whole.width).toBeLessThanOrEqual(box.width);
  expect(whole.height).toBeLessThanOrEqual(box.height);

  await expect(page.locator('.stage.overview, .stage.gliding')).toHaveCount(0);
  const size = (await cell(page, 200).boundingBox())!.width;
  expect(size).toBeGreaterThanOrEqual(40);
  // Приблизились к середине поля.
  expect([7, 8]).toContain((await middleCell(page)).n % 16);
  expect([11, 12]).toContain(Math.floor((await middleCell(page)).n / 16));

  // Палец ведёт поле по диагонали: оно едет, ни одна клетка не открывается и не помечается.
  const before = await middleCell(page);
  const finger = await Finger.on(page);
  await finger.send('touchStart', [before]);
  for (let i = 1; i <= 12; i++) {
    await finger.send('touchMove', [{ x: before.x - i * 9, y: before.y - i * 9 }]);
    await page.waitForTimeout(16);
  }
  await finger.send('touchEnd', []);
  await page.waitForTimeout(700);
  const after = await middleCell(page);
  expect(after.n % 16).toBeGreaterThan(before.n % 16);
  expect(Math.floor(after.n / 16)).toBeGreaterThan(Math.floor(before.n / 16));
  await expect(page.locator('.board .open, .board .flag')).toHaveCount(0);

  // Нажатие и долгое нажатие работают как обычно и попадают в ту клетку, что под пальцем.
  await page.touchscreen.tap(after.x, after.y);
  await expect(cell(page, after.n)).toHaveClass(/open/);
  expect((await middleCell(page)).n).toBe(after.n);
});

test('палец отпущен в другом месте: это не ход, даже если движение потерялось', async ({ page }) => {
  await openLevel(page, 0);
  await cell(page, 20).evaluate((e) => {
    const box = e.getBoundingClientRect();
    const send = (type: string, x: number, target: Element) =>
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, button: 0, clientX: x, clientY: box.top + 5 }));
    e.setPointerCapture = () => {};
    send('pointerdown', box.left + 5, e);
    send('pointerup', box.left + 105, e);
  });
  await expect(page.locator('.board .open')).toHaveCount(0);
  await cell(page, 20).tap();
  await expect(cell(page, 20)).toHaveClass(/open/);
});

test('«Всё поле» показывает поле целиком, нажатие приближает, а не ходит', async ({ page }) => {
  await openLevel(page, 79);
  await expect(page.locator('.stage.overview, .stage.gliding')).toHaveCount(0);
  await button(page, 'Всё поле').tap();
  await expect(page.locator('.stage.overview:not(.gliding)')).toHaveCount(1);
  const corner = await center(page, 0);
  await page.touchscreen.tap(corner.x, corner.y);
  await expect(page.locator('.stage.overview, .stage.gliding')).toHaveCount(0);
  await expect(page.locator('.board .open')).toHaveCount(0);
  await expect(cell(page, 0)).toBeInViewport();
  await cell(page, 0).tap();
  await expect(cell(page, 0)).toHaveClass(/open/);
});

test('на большом поле совет сам подвозит к нужному месту, отмена взрыва не уводит в сторону', async ({ page }) => {
  await openLevel(page, 99);
  await startLevel(page, 99);
  await page.locator('.stage').evaluate((e) => (e.scrollLeft = e.scrollTop = 2000));
  await button(page, 'Совет').tap();
  await page.waitForTimeout(700);
  await expect(page.locator('.board .look').first()).toBeInViewport();
  await page.locator('.advice').getByText('Закрыть').tap();
  const mine = [...levelGame(99).mines!][40]!;
  await cell(page, mine).tap();
  await page.getByText('Отменить').tap();
  await expect(page.locator('.stage')).not.toHaveClass(/overview/);
  await expect(cell(page, mine)).toBeInViewport();
});

test('обычное поле помещается целиком, лишней кнопки нет', async ({ page }) => {
  await openLevel(page, 44);
  await expect(page.locator('.board')).toBeVisible();
  await expect(page.locator('.stage.wide')).toHaveCount(0);
  await expect(button(page, 'Всё поле')).toHaveCount(0);
});

test('роковой ход на уровне можно отменить, но звезды не будет', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Путешествие 0 / 100').tap();
  await button(page, 'Уровень 1').tap();
  await startLevel(page, 0);
  const hidden = await page.locator('.board .hidden').count();
  await cell(page, [...levelGame(0).mines!][0]!).tap();
  await expect(page.locator('.board .exploded')).toHaveCount(1);
  await page.locator('.result .undo').tap();
  await expect(page.locator('.board .hidden')).toHaveCount(hidden);
  await winLevel(page, 0);
  await expect(page.locator('.result .badge')).toHaveText('с отменой взрыва');
  await page.locator('.result').getByText('Путешествие').tap();
  await expect(button(page, 'Уровень 1, пройден')).toBeVisible();
});

test('после трёх отмен четвёртый взрыв заканчивает игру', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Путешествие 0 / 100').tap();
  await button(page, 'Уровень 1').tap();
  await startLevel(page, 0);
  const mine = cell(page, [...levelGame(0).mines!][0]!);
  for (const left of [3, 2, 1]) {
    await expect(page.getByRole('img', { name: `Осталось отмен: ${left}` })).toBeVisible();
    await mine.tap();
    await expect(page.locator('.result .undo small')).toHaveText(`Осталось отмен: ${left} · без звезды`);
    await page.locator('.result .undo').tap();
  }
  await expect(page.locator('.life.spent')).toHaveCount(3);
  await mine.tap();
  await expect(page.getByRole('heading', { name: 'Игра окончена' })).toBeVisible();
  await expect(page.locator('.result .undo')).toHaveCount(0);
  await button(page, 'Начать заново').tap();
  await expect(page.locator('.board .hidden')).toHaveCount(63);
  await expect(page.locator('.life:not(.spent)')).toHaveCount(3);
});

test('музыка играет во время партии, молчит на паузе и отключается', async ({ page }) => {
  await page.addInitScript(() => {
    const create = AudioContext.prototype.createOscillator;
    Object.assign(window, { notes: 0 });
    AudioContext.prototype.createOscillator = function () {
      (window as unknown as { notes: number }).notes++;
      return create.call(this);
    };
  });
  const notes = () => page.evaluate(() => (window as unknown as { notes: number }).notes);
  const grows = async (wait: number) => {
    await page.waitForTimeout(300);
    const before = await notes();
    await page.waitForTimeout(wait);
    return (await notes()) > before;
  };
  await open(page);
  expect(await grows(5000)).toBe(true);
  await button(page, 'Пауза').tap();
  expect(await grows(5000)).toBe(false);
  await button(page, 'Настройки').tap();
  await page.getByLabel('Музыка').selectOption('Туман');
  expect(await grows(6000)).toBe(true);
  await page.getByLabel('Музыка').selectOption('Выключена');
  await button(page, 'Закрыть').tap();
  await button(page, 'Продолжить').tap();
  expect(await grows(5000)).toBe(false);
  expect(await saved(page, 'settings')).toMatchObject({ music: 'off', sound: true });
});

test('фон главного экрана подстраивается, если изменилась только высота', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 830 });
  await page.goto('/');
  await page.setViewportSize({ width: 393, height: 760 });
  await expect
    .poll(() => page.evaluate(() => {
      const height = (selector: string) => document.querySelector<HTMLElement>(selector)!.offsetHeight;
      return Math.abs(height('.home .backdrop') - height('.cover'));
    }))
    .toBeLessThan(4);
});

test('в свободной игре отмены нет', async ({ page }) => {
  await open(page);
  await cell(page, FIRST).tap();
  await cell(page, mines[0]!).tap();
  await expect(page.locator('.result')).toBeVisible();
  await expect(page.locator('.result .undo')).toHaveCount(0);
});

test('задача дня: решается, отмечается в календаре, прошлый день доступен', async ({ page }) => {
  await page.goto('/?today=2026-12-26');
  await button(page, 'Задача дня 26 декабря').tap();
  await expect(button(page, '27')).toBeDisabled();
  await button(page, 'Играть 26 декабря').tap();
  await expect(page.locator('.caption')).toHaveText('26 декабря');
  const { mines: placed, firstCell } = dailyGame('2026-12-26');
  const board = placed!;
  await expect(page.locator('.board .hidden')).toHaveCount(80);
  await cell(page, firstCell!).tap();
  await cell(page, [...board][0]!).tap();
  await button(page, 'Ещё раз').tap();
  await cell(page, firstCell!).tap();
  for (let c = 0; c < 80; c++) {
    if (!board.has(c) && (await cell(page, c).evaluate((e) => e.classList.contains('hidden')))) await cell(page, c).tap();
  }
  await expect(page.getByRole('heading', { name: 'Задача дня решена!' })).toBeVisible();
  await button(page, 'Дальше').tap();
  await expect(button(page, '26, сегодня, решена без подсказок')).toBeVisible();
  await button(page, '5').tap();
  await expect(page.locator('.caption')).toHaveText('5 декабря');
  await button(page, 'Назад').tap();
  await button(page, 'Назад').tap();
  await expect(button(page, 'Задача дня решена')).toBeVisible();
  await page.goto('/?today=2027-01-02');
  await button(page, 'Задача дня 2 января').tap();
  await button(page, 'Прошлый месяц').tap();
  await expect(page.locator('.date.done')).toHaveCount(1);
  await expect(button(page, 'Прошлый месяц')).toBeDisabled();
});

test('медали: победы прошлой версии в зачёте, новая видна в итоге', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('CapacitorStorage.stats', '{"played":9,"won":7,"streak":0,"best":{"medium":200000},"lastGameId":"z"}');
    const done = { bestMs: 5000, clean: true };
    localStorage.setItem('CapacitorStorage.progress', JSON.stringify({ 0: done, 1: done }));
    localStorage.removeItem('CapacitorStorage.awards');
  });
  await open(page);
  await winGame(page);
  await expect(page.locator('.award.new')).toContainText('Новая медаль');
  await page.locator('.award').tap();
  await expect(page.locator('.medal', { hasText: 'Быстрая победа: средняя' })).toContainText('золото');
  const wins = page.locator('.medal').filter({ has: page.getByText('Победы', { exact: true }) });
  await expect(wins).toContainText('бронза');
  await expect(wins).toContainText('10 из 50');
  await page.reload();
  await button(page, 'Медали').tap();
  await expect(wins).toContainText('10 из 50');
  await button(page, 'Статистика').tap();
  await button(page, 'Сбросить статистику').tap();
  await button(page, 'Сбросить').tap();
  await button(page, 'Закрыть').tap();
  await expect(wins).toContainText('бронза');
});

test('время в игре идёт только во время партии', async ({ page }) => {
  await open(page);
  await cell(page, FIRST).tap();
  await page.waitForTimeout(1500);
  await button(page, 'Пауза').tap();
  const first = (await saved(page, 'awards')).playMs;
  expect(first).toBeGreaterThan(900);
  expect(first).toBeLessThan(2600);
  await page.waitForTimeout(1200);
  await button(page, 'На главный').tap();
  expect((await saved(page, 'awards')).playMs).toBe(first);
});

test('дни подряд видны на главном', async ({ page }) => {
  for (const day of ['2026-12-26', '2026-12-27']) {
    await page.goto(`/?seed=${SEED}&today=${day}`);
    await startFree(page, 'Свободная игра', 'Средняя');
    await cell(page, FIRST).tap();
    await cell(page, mines[0]!).tap();
    await page.locator('.result').getByText('На главный').tap();
  }
  await expect(page.getByText('Дней подряд: 2')).toBeVisible();
});

test('оформление и долгое нажатие меняются в настройках и сохраняются', async ({ page }) => {
  await open(page);
  await button(page, 'Пауза').tap();
  await button(page, 'Настройки').tap();
  for (const [name, theme] of [['Контрастное', 'contrast'], ['Звёздная ночь', 'dark']] as const) {
    await page.getByLabel('Оформление').selectOption(name);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  }
  await page.getByLabel('Долгое нажатие').selectOption('Дольше');
  await button(page, 'Закрыть').tap();
  await button(page, 'Продолжить').tap();
  const finger = await Finger.on(page);
  await finger.send('touchStart', [await center(page, 12)]);
  await page.waitForTimeout(450);
  await expect(cell(page, 12)).not.toHaveClass(/flag/);
  await expect(cell(page, 12)).toHaveClass(/flag/, { timeout: 900 });
  await finger.send('touchEnd', []);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('победное касание не нажимает появившиеся под ним кнопки', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/');
  await button(page, 'Путешествие 0 / 100').tap();
  await button(page, 'Уровень 1').tap();
  await page.evaluate(() => {
    (window as any).clicks = 0;
    document.addEventListener('click', () => (window as any).clicks++, true);
  });
  await winLevel(page, 0);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window as any).clicks)).toBe(0);
  await expect(page.locator('.result')).toBeVisible();
});

for (const theme of ['dark', 'soft', 'light']) {
  test(`спецэффекты ${theme}: пыль, взрыв, потом итог; холст очищается`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    await page.evaluate((t) => localStorage.setItem('CapacitorStorage.settings', JSON.stringify({ theme: t })), theme);
    await open(page);
    const painted = () =>
      page.locator('.effects').evaluate((e: HTMLCanvasElement) => {
        if (!e.width || !e.height) return false;
        const copy = document.createElement('canvas');
        copy.width = e.width;
        copy.height = e.height;
        const context = copy.getContext('2d', { willReadFrequently: true })!;
        context.drawImage(e, 0, 0);
        return context.getImageData(0, 0, e.width, e.height).data.some((v) => v > 0);
      });
    await cell(page, FIRST).tap();
    await expect.poll(painted).toBe(true);
    await expect.poll(painted, { timeout: 4000 }).toBe(false);
    // Следующий ход можно делать, не дожидаясь конца искр.
    await cell(page, mines[0]!).tap();
    await expect(page.locator('.board .exploded')).toHaveCount(1);
    expect((await saved(page, 'stats')).played).toBe(1);
    await expect(page.locator('.result')).toHaveCount(0);
    await expect.poll(painted).toBe(true);
    await expect(page.locator('.result')).toBeVisible({ timeout: 3000 });
    // Касание поля пропускает взрыв и сразу показывает итог.
    await button(page, 'Ещё раз').tap();
    await cell(page, FIRST).tap();
    await cell(page, mines[0]!).tap();
    await cell(page, FIRST).tap();
    await expect(page.locator('.result')).toBeVisible({ timeout: 700 });
    // Победа тоже доходит до итога.
    await button(page, 'Ещё раз').tap();
    await winGame(page);
    await expect(page.getByRole('heading', { name: 'Поле чистое!' })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('новый игрок начинает со «Звёздной ночи»; в «Контрастном» эффектов нет', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.evaluate(() => localStorage.setItem('CapacitorStorage.settings', '{"theme":"contrast"}'));
  await open(page);
  await expect(page.locator('.effects')).toHaveCount(0);
  await cell(page, FIRST).tap();
  await cell(page, mines[0]!).tap();
  await expect(page.locator('.result')).toBeVisible({ timeout: 500 });
});

test('уход во время взрыва не показывает итог на чужом экране', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('CapacitorStorage.settings', '{"theme":"soft"}'));
  await open(page);
  await cell(page, FIRST).tap();
  await cell(page, mines[0]!).tap();
  await page.keyboard.press('Escape');
  await expect(page.locator('.result')).toBeVisible({ timeout: 700 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1700);
  await expect(page.locator('.home')).toBeVisible();
  await expect(page.locator('.result, .effects')).toHaveCount(0);
});

test('«Меньше движения» выключает эффекты, поле видно сразу', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('CapacitorStorage.settings', '{"theme":"soft","reduceMotion":true}'));
  await open(page);
  await expect(page.locator('.effects')).toHaveCount(0);
  await cell(page, FIRST).tap();
  expect(await cell(page, FIRST).evaluate((e) => getComputedStyle(e, '::before').display)).toBe('none');
  await cell(page, mines[0]!).tap();
  await expect(page.locator('.result')).toBeVisible({ timeout: 500 });
});

test('без сети игра идёт как обычно', async ({ page, context }) => {
  await open(page);
  await context.setOffline(true);
  await winGame(page);
  await expect(page.getByRole('heading', { name: 'Поле чистое!' })).toBeVisible();
});

test('нажатие из программы чтения с экрана открывает клетку', async ({ page }) => {
  await open(page);
  await page.waitForTimeout(800);
  await cell(page, FIRST).evaluate((e: HTMLElement) => e.click());
  await expect(cell(page, FIRST)).toHaveClass(/open/);
});

for (const [width, height, scale] of [
  [320, 568, 1],
  [360, 640, 1],
  [360, 640, 1.3],
  [393, 780, 1.3],
  [412, 860, 1],
  [600, 960, 1],
  [780, 360, 1],
] as const) {
  test(`размер ${width}×${height}, шрифт ×${scale}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript((s) => {
      new MutationObserver(() => {
        if (document.documentElement) document.documentElement.style.fontSize = `${16 * s}px`;
      }).observe(document, { childList: true });
    }, scale);
    const fits = async (selector: string) => {
      for (const element of await page.locator(selector).all()) {
        const box = (await element.boundingBox())!;
        expect(box.x, selector).toBeGreaterThanOrEqual(0);
        expect(box.y, selector).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, selector).toBeLessThanOrEqual(width);
        expect(box.y + box.height, selector).toBeLessThanOrEqual(height);
        expect(await element.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), selector).toBe(true);
      }
    };
    const shot = (name: string) =>
      page.screenshot({ path: `test-results/sizes/${width}x${height}@${scale}-${name}.png` });
    await page.goto(`/?seed=${SEED}`);
    await shot('home');
    if (height >= 780 && scale === 1) await fits('.home .button');
    await expect(page.locator('.home')).toHaveJSProperty('scrollLeft', 0);
    expect(await page.locator('.home').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await button(page, 'Путешествие 0 / 100').tap();
    await shot('levels');
    await button(page, 'Уровень 1').tap();
    await fits('.board, .bar .icon-button, .mode, .hint-button, .readout');
    // Первые уровни — с крупными клетками.
    if (width >= 360 && height > 400 && scale === 1) {
      expect((await cell(page, 0).boundingBox())!.width).toBeGreaterThanOrEqual(height >= 780 ? 50 : 42);
    }
    await winLevel(page, 0);
    await expect(page.locator('.result')).toBeVisible();
    await page.waitForTimeout(400);
    await shot('level-won');
    await fits('.board, .result .button');
    await button(page, 'Назад').tap();
    await button(page, 'Назад').tap();
    for (const name of ['Альбом', 'Медали', 'Задача дня']) {
      await page.locator('.home').getByRole('button', { name }).tap();
      await shot(name);
      expect(await page.locator('.scroll').evaluate((e) => e.scrollWidth <= e.clientWidth), name).toBe(true);
      await button(page, 'Назад').tap();
    }
    await startFree(page, 'Свободная игра', 'Трудная');
    await fits('.board, .bar .icon-button, .mode, .hint-button, .readout');
    const hard = [...noGuessMines(FREE_PLAY.hard, SEED, FIRST)];
    await cell(page, FIRST).tap();
    await button(page, 'Совет').tap();
    await button(page, 'Объяснить').tap();
    await page.waitForTimeout(300);
    await shot('hint');
    await fits('.board, .advice, .advice .button');
    await cell(page, hard[0]!).tap();
    await expect(page.locator('.result')).toBeVisible();
    await page.waitForTimeout(400);
    await shot('result');
    await fits('.board, .result .button');
  });
}
