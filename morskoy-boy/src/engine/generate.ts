import { cellsOf, columnOf, haloOf, rowOf, type Ship } from './fleet';
import { randomBelow, type Random } from './prng';
import { cellsIn, isShipCell, puzzleMarks, type Puzzle } from './puzzle';
import { hide } from '../levels/codec';
import { countSolutions, grade, type Grade } from './reason';
import { Mark } from './match';

export interface Recipe {
  size: number;
  fleet: readonly number[];
  /** Сколько чисел у края скрыть. */
  hidden: number;
  /** Насколько далеко игроку придётся держать в уме предположение. */
  rounds: number;
}
export interface Made {
  puzzle: Puzzle;
  grade: Grade;
}

function shuffle<T>(random: Random, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomBelow(random, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function placeFleet(random: Random, size: number, fleet: readonly number[]): Ship[] | null {
  const busy = new Set<number>();
  const ships: Ship[] = [];
  for (const length of fleet) {
    const places: Ship[] = [];
    for (const cell of cellsIn(size))
      for (const vertical of length > 1 ? [false, true] : [false]) {
        const ship = { cell, size: length, vertical };
        if ((vertical ? rowOf(cell) : columnOf(cell)) + length <= size && cellsOf(ship).every((c) => !busy.has(c))) places.push(ship);
      }
    if (!places.length) return null;
    const ship = places[randomBelow(random, places.length)]!;
    ships.push(ship);
    for (const c of [...cellsOf(ship), ...haloOf(ship)]) busy.add(c);
  }
  return ships;
}

/** Меньше стольких закрытых клеток воды не оставляем: иначе не в чем ошибиться и не над чем думать. */
export const LEAST_WATER = 12;
export const LEAST_STEPS = 6;

/** Прячет флот, открывает лишнее и убирает подсказки по одной, пока задача решается рассуждением. */
export function generate(random: Random, { size, fleet, hidden, rounds }: Recipe): Made | null {
  const ships = placeFleet(random, size, fleet);
  if (!ships) return null;
  const all = hide(size, ships, [], []);
  const cells = shuffle(random, cellsIn(size));
  const water = cells.filter((c) => !isShipCell(all, c));
  const found = cells.filter((c) => isShipCell(all, c));
  // Открываем понемногу, пока не начнёт решаться.
  let open: number[] = [];
  let best = all;
  let level = grade(all, rounds);
  for (let more = 4; !level && more <= size * 3; more += 4) {
    open = [...water.slice(0, more), ...found.slice(0, Math.floor(more / 6))];
    best = hide(size, ships, open, []);
    level = grade(best, rounds);
  }
  if (!level) return null;
  let lines: number[] = [];
  // Числа прячем первыми: без них интереснее, чем без открытых клеток.
  for (const line of shuffle(random, Array.from({ length: size * 2 }, (_, i) => i))) {
    if (lines.length >= hidden) break;
    const next = hide(size, ships, open, [...lines, line]);
    const result = grade(next, rounds);
    if (result) [best, level, lines] = [next, result, [...lines, line]];
  }
  for (const cell of [...open]) {
    const less = open.filter((c) => c !== cell);
    const next = hide(size, ships, less, lines);
    const result = grade(next, rounds);
    if (result) [best, level, open] = [next, result, less];
  }
  // Попадание говорит, потоплен ли корабль. Ответ должен быть один и без этой подсказки, с самого начала.
  for (let spare = water.filter((c) => !open.includes(c)); countSolutions(best) !== 1; spare = spare.slice(1)) {
    if (open.length > size || !spare.length) return null;
    open = [...open, spare[0]!];
    best = hide(size, ships, open, lines);
    level = grade(best, rounds);
    if (!level) return null;
  }
  const marks = puzzleMarks(best, []);
  const closed = cells.filter((c) => marks[c] === Mark.UNKNOWN && !isShipCell(best, c)).length;
  if (closed < LEAST_WATER || level.steps < LEAST_STEPS) return null;
  return { puzzle: best, grade: level };
}
