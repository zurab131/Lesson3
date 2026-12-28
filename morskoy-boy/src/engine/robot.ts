import { CELLS, cellsOf, columnOf, FLEET, isInside, rowOf, SIZE } from './fleet';
import { Mark } from './match';
import { randomBelow, type Random } from './prng';

/** 0 — ищет наугад и отвлекается от найденного корабля, 1 — добивает найденный корабль, 2 — считает, где корабли вероятнее. */
export type Level = 0 | 1 | 2;
export const LEVELS: readonly Level[] = [0, 1, 2];

/**
 * Честный робот. Он получает ровно то, что видел бы на его месте человек: отметки своих выстрелов.
 * Поля игрока среди аргументов нет, поэтому подсмотреть он не может.
 */
export function choose(marks: readonly Mark[], level: Level, random: Random): number {
  const free = all((cell) => marks[cell] === Mark.UNKNOWN);
  const hits = all((cell) => marks[cell] === Mark.HIT);
  const pick = (cells: readonly number[]) => cells[randomBelow(random, cells.length)]!;
  // Начинающий, как рассеянный человек, добивает раненый корабль примерно одним выстрелом из четырёх.
  if (level === 0) return pick(hits.length > 0 && randomBelow(random, 4) === 0 ? nextTo(marks, hits) : free);
  if (level === 1) return pick(hits.length > 0 ? nextTo(marks, hits) : free);
  return pick(likeliest(marks, hits));
}

const all = (test: (cell: number) => boolean) => Array.from({ length: CELLS }, (_, cell) => cell).filter(test);

/**
 * Где может продолжаться раненый корабль: по бокам одной клетки или на концах линии.
 * Раненых бывает несколько, если робот отвлёкся, поэтому каждая клетка смотрит только на своих соседей.
 */
function nextTo(marks: readonly Mark[], hits: readonly number[]): number[] {
  return hits
    .flatMap((cell) => {
      const across = [columnOf(cell) > 0 ? cell - 1 : -1, columnOf(cell) < SIZE - 1 ? cell + 1 : -1];
      const along = [cell - SIZE, cell + SIZE];
      if (across.some((c) => marks[c] === Mark.HIT)) return across;
      return along.some((c) => marks[c] === Mark.HIT) ? along : [...across, ...along];
    })
    .filter((cell) => marks[cell] === Mark.UNKNOWN);
}

/** Размеры ещё не потопленных кораблей: потопленные видны на поле целиком. */
export function remaining(marks: readonly Mark[]): number[] {
  const left = [...FLEET];
  const seen = new Set<number>();
  for (let cell = 0; cell < CELLS; cell++) {
    if (marks[cell] !== Mark.SUNK || seen.has(cell)) continue;
    const step = columnOf(cell) < SIZE - 1 && marks[cell + 1] === Mark.SUNK ? 1 : SIZE;
    let size = 0;
    for (let c = cell; c < CELLS && marks[c] === Mark.SUNK && (step === SIZE || rowOf(c) === rowOf(cell)); c += step) {
      seen.add(c);
      size++;
    }
    left.splice(left.indexOf(size), 1);
  }
  return left;
}

/** Перебирает все места, где могут стоять оставшиеся корабли, и берёт самые вероятные клетки. */
function likeliest(marks: readonly Mark[], hits: readonly number[]): number[] {
  const weight = new Array<number>(CELLS).fill(0);
  for (const size of remaining(marks)) {
    const places: number[][] = [];
    for (let cell = 0; cell < CELLS; cell++) {
      for (const vertical of size > 1 ? [false, true] : [false]) {
        const ship = { cell, size, vertical };
        if (!isInside(ship)) continue;
        const own = cellsOf(ship);
        if (!own.every((c) => marks[c] === Mark.UNKNOWN || marks[c] === Mark.HIT)) continue;
        // Раненый корабль один, и он проходит через все попадания.
        if (!hits.every((hit) => own.includes(hit))) continue;
        places.push(own);
      }
    }
    // Корабль стоит ровно в одном из этих мест: чем их меньше, тем каждое вероятнее.
    for (const own of places) for (const c of own) if (marks[c] === Mark.UNKNOWN) weight[c]! += 1 / places.length;
  }
  const most = Math.max(...weight);
  return all((cell) => marks[cell] === Mark.UNKNOWN && weight[cell]! >= most - 1e-9);
}
