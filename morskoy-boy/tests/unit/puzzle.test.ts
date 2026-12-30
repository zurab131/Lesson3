import { describe, expect, test } from 'vitest';
import { cellsOf, columnOf, haloOf, rowOf } from '../../src/engine/fleet';
import { Mark } from '../../src/engine/match';
import { createRandom, randomBelow } from '../../src/engine/prng';
import { cellsIn, countLines, isInPuzzle, isShipCell, isSolved, puzzleMarks } from '../../src/engine/puzzle';
import { countSolutions, DEEP, factsOf, reason } from '../../src/engine/reason';
import { CHAPTER_STARTS, dailyPuzzle, LEVEL_COUNT, PICTURE_COUNT, puzzleOf } from '../../src/levels';
import { canonical, decodePuzzle, encodePuzzle, turnPuzzle } from '../../src/levels/codec';
import { DAILY_DATA, LEVEL_DATA } from '../../src/levels/data';

const LEVELS = LEVEL_DATA.map(decodePuzzle);
const DAILY = DAILY_DATA.map(decodePuzzle);

test('сто уровней в восьми главах и сто задач дня, все разные даже после поворотов', () => {
  expect([LEVEL_COUNT, PICTURE_COUNT, CHAPTER_STARTS.length, DAILY.length]).toEqual([100, 20, 8, 100]);
  expect(new Set([...LEVELS, ...DAILY].map(canonical)).size).toBe(200);
  for (const text of [...LEVEL_DATA, ...DAILY_DATA]) expect(encodePuzzle(decodePuzzle(text))).toBe(text);
});

test('флот стоит по правилам, числа у краёв верные', () => {
  for (const { size, ships, rows, columns, open } of [...LEVELS, ...DAILY]) {
    const all = ships.flatMap(cellsOf);
    expect(new Set(all).size).toBe(all.length);
    expect(all.every((c) => isInPuzzle(size, c))).toBe(true);
    for (const ship of ships) expect(haloOf(ship).some((c) => all.includes(c))).toBe(false);
    const real = countLines(size, ships);
    rows.forEach((n, i) => expect(n === null || n === real.rows[i]).toBe(true));
    columns.forEach((n, i) => expect(n === null || n === real.columns[i]).toBe(true));
    expect(open.every((c) => isInPuzzle(size, c))).toBe(true);
  }
});

test('у каждой задачи ровно одно решение: независимый перебор', () => {
  [...LEVELS, ...DAILY].forEach((puzzle, i) => expect(countSolutions(puzzle, 2, 5_000_000), `задача ${i}`).toBe(1));
}, 60_000);

test('двенадцать клеток воды закрыты: есть над чем думать и в чём ошибиться', () => {
  for (const puzzle of LEVELS) {
    const marks = puzzleMarks(puzzle, []);
    expect(cellsIn(puzzle.size).filter((c) => marks[c] === Mark.UNKNOWN && !isShipCell(puzzle, c)).length).toBeGreaterThanOrEqual(12);
  }
});

describe('советы', () => {
  test.each([0, 1, 2, 3])('каждая задача решается одними советами, совет ни разу не ошибся (часть %i)', (part) => {
    [...LEVELS, ...DAILY].forEach((puzzle, i) => {
      if (i % 4 !== part) return;
      const shots: number[] = [];
      const notes: number[] = [];
      let steps = 0;
      while (!isSolved(puzzle, shots)) {
        const step = reason(factsOf(puzzle, shots, notes), DEEP);
        expect(step, `задача ${i}, шаг ${steps}`).not.toBeNull();
        expect(step!.cells.length).toBeGreaterThan(0);
        for (const cell of step!.cells) expect(isShipCell(puzzle, cell)).toBe(step!.ship);
        (step!.ship ? shots : notes).push(...step!.cells);
        steps++;
      }
      expect(steps).toBeGreaterThanOrEqual(6);
    });
  }, 60_000);

  test('совет верен и находится с любого места: ходы и промахи случайные', () => {
    LEVELS.forEach((puzzle, i) => {
      const random = createRandom(`any-${i}`);
      const shots: number[] = [];
      for (let n = 0; n < 8 && !isSolved(puzzle, shots); n++) {
        const step = reason(factsOf(puzzle, shots), DEEP);
        expect(step, `уровень ${i + 1}, ход ${n}`).not.toBeNull();
        for (const cell of step!.cells) expect(isShipCell(puzzle, cell)).toBe(step!.ship);
        const marks = puzzleMarks(puzzle, shots);
        const closed = cellsIn(puzzle.size).filter((c) => marks[c] === Mark.UNKNOWN);
        shots.push(closed[randomBelow(random, closed.length)]!);
      }
    });
  }, 60_000);

  test('решателю дают только видимое: спрятанный флот в подсказку не попадает', () => {
    const facts = factsOf(LEVELS[30]!, []);
    expect(Object.keys(facts).sort()).toEqual(['counts', 'known', 'rest', 'size', 'wounded']);
    cellsIn(facts.size).forEach((c) => facts.known[c] === 2 && expect(LEVELS[30]!.open).toContain(c));
  });
});

test('подсказанная сама вода — действительно вода', () => {
  LEVELS.forEach((puzzle, i) => {
    const random = createRandom(`auto-${i}`);
    const shots: number[] = [];
    while (!isSolved(puzzle, shots)) {
      const marks = puzzleMarks(puzzle, shots);
      cellsIn(puzzle.size).forEach((c) => (marks[c] === Mark.CLEAR || marks[c] === Mark.MISS) && expect(isShipCell(puzzle, c)).toBe(false));
      const closed = cellsIn(puzzle.size).filter((c) => marks[c] === Mark.UNKNOWN);
      shots.push(closed[randomBelow(random, closed.length)]!);
    }
  });
});

test('повороты сохраняют задачу: числа переезжают вместе с кораблями', () => {
  for (const puzzle of LEVELS.slice(40, 60))
    for (let turn = 0; turn < 8; turn++) {
      const next = turnPuzzle(puzzle, turn);
      const real = countLines(next.size, next.ships);
      next.rows.forEach((n, i) => expect(n === null || n === real.rows[i]).toBe(true));
      const shown = (list: readonly (number | null)[]) => list.filter((n) => n !== null).length;
      expect(shown(next.rows) + shown(next.columns)).toBe(shown(puzzle.rows) + shown(puzzle.columns));
      expect(countSolutions(next)).toBe(1);
    }
});

test('задача дня: одна дата — одно поле, соседние дни и прошлые круги разные', () => {
  expect(encodePuzzle(dailyPuzzle('2026-12-30'))).toBe(encodePuzzle(puzzleOf({ kind: 'daily', day: '2026-12-30' })));
  const days = Array.from({ length: 800 }, (_, i) => new Date(Date.UTC(2026, 11, 28 + i)).toISOString().slice(0, 10));
  expect(new Set(days.map((day) => encodePuzzle(dailyPuzzle(day)))).size).toBeGreaterThan(780);
});

test('координаты клеток меньшего поля те же, что в бою', () => {
  expect(cellsIn(7).every((c) => rowOf(c) < 7 && columnOf(c) < 7)).toBe(true);
  expect(cellsIn(7).length).toBe(49);
});
