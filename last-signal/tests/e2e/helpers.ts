import type { Page } from '@playwright/test';
import { solve } from '../../src/engine/count';
import { neighbours, stationMap } from '../../src/engine/puzzle';
import { levelPuzzle } from '../../src/levels';

export type Point = [number, number];
/** Ответ уровня: путь каждой пары. Решатель тот же, что проверял уровни. */
export const answer = (level: number): number[][] => solve(levelPuzzle(level))!;

/** Все неверные первые шаги от станций: [станция, соседняя клетка]. */
export function wrongSteps(level: number): [number, number][] {
  const puzzle = levelPuzzle(level);
  const station = stationMap(puzzle);
  return answer(level).flatMap((path) => [path, [...path].reverse()].flatMap(([from, right]) =>
    neighbours(puzzle.size, from!).filter((to) => to !== right && station[to]! < 0).map((to): [number, number] => [from!, to])));
}

/** Настоящий палец: события касания идут через браузер, а не подделываются в странице. */
export async function touch(page: Page) {
  const client = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: Point[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  return {
    send,
    /** Ведёт палец по точкам. steps — сколько касаний между ними: 1 — очень быстро, с пропуском клеток. */
    async drag(points: Point[], steps = 1) {
      await send('touchStart', [points[0]!]);
      for (let i = 1; i < points.length; i++) {
        const [[x0, y0], [x1, y1]] = [points[i - 1]!, points[i]!];
        for (let s = 1; s <= steps; s++) await send('touchMove', [[x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps]]);
      }
      await send('touchEnd', []);
    },
  };
}

/** Середины клеток поля на экране. */
export async function centers(page: Page): Promise<Point[]> {
  const box = (await page.locator('.board').boundingBox())!;
  const count = await page.locator('.board .cell').count();
  const size = Math.sqrt(count);
  return Array.from({ length: count }, (_, i): Point => [box.x + ((i % size) + 0.5) * (box.width / size), box.y + (Math.floor(i / size) + 0.5) * (box.height / size)]);
}

/** Точки только на поворотах: так палец несётся через всё поле одним махом. */
export function corners(path: number[]): number[] {
  return path.filter((cell, i) => i === 0 || i === path.length - 1 || path[i + 1]! - cell !== cell - path[i - 1]!);
}

export async function seed(page: Page, data: { done?: number; settings?: object; clean?: boolean } = {}) {
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const progress: Record<number, object> = {};
    for (let i = 0; i < (d.done ?? 0); i++) progress[i] = { bestMs: 60_000, clean: d.clean ?? true };
    localStorage.setItem('CapacitorStorage.progress', JSON.stringify(progress));
    if (d.settings) localStorage.setItem('CapacitorStorage.settings', JSON.stringify(d.settings));
  }, data);
}

/** Заставка убрана, на экране главный. */
export async function home(page: Page, query = '') {
  await page.goto(`/${query}`);
  await page.locator('.splash').tap();
  await page.locator('.splash').waitFor({ state: 'detached' });
}

export async function openLevel(page: Page, level: number) {
  await home(page);
  await page.getByRole('button', { name: /^(Путешествие|Journey)/ }).tap();
  await page.locator('.level').nth(level).tap();
  await page.locator('.moment, .game').waitFor();
  if (await page.locator('.moment').count()) await page.locator('.moment .primary').tap();
  await page.locator('.game').waitFor();
}

export const saved = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`CapacitorStorage.${k}`) || 'null'), key);
