import { createHash } from 'node:crypto';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseGrid, SHAPES } from '../../src/engine/grid';
import { candidates, findSolutions, findStep, RULES, solve } from '../../src/engine/solver';
import { canonical } from '../../src/engine/twins';
import { findReasoning, grade, REACH } from '../../src/engine/logic';
import { CHAPTERS, chapterOf, LEVEL_COUNT, levelGame, PICTURE_COUNT } from '../../src/levels';
import { LEVEL_DATA } from '../../src/levels/data';

/** Самый простой перебор, написанный отдельно от игры: клетка за клеткой, без хитростей. */
function plainSolutions(givens: number[], width: number, height: number, limit: number): string[] {
  const n = width * height;
  const grid = [...givens];
  const found: string[] = [];
  const fits = (cell: number, digit: number) => {
    const [x, y] = [cell % n, Math.floor(cell / n)];
    for (let other = 0; other < n * n; other++) {
      if (grid[other] !== digit || other === cell) continue;
      const [ox, oy] = [other % n, Math.floor(other / n)];
      if (ox === x || oy === y) return false;
      if (Math.floor(ox / width) === Math.floor(x / width) && Math.floor(oy / height) === Math.floor(y / height)) return false;
    }
    return true;
  };
  const walk = (cell: number): void => {
    if (found.length >= limit) return;
    if (cell === n * n) {
      found.push(grid.join(''));
      return;
    }
    if (grid[cell]) return walk(cell + 1);
    for (let digit = 1; digit <= n; digit++) {
      if (!fits(cell, digit)) continue;
      grid[cell] = digit;
      walk(cell + 1);
      grid[cell] = 0;
    }
  };
  walk(0);
  return found;
}

const EXPECTED_CLUES = [[6, 8], [14, 18], [36, 42], [32, 37], [29, 34], [27, 32], [25, 30], [24, 29]] as const;
const SIZES = [4, 6, 9] as const;
/** Первые два уровня главы дают осмотреться и нового приёма не требуют. */
const WARM_UP = 2;

describe('поле', () => {
  it.each(SIZES)('на поле %i каждая клетка входит в один ряд, столбец и блок', (size) => {
    const shape = SHAPES[size];
    for (const units of [shape.rows, shape.columns, shape.boxes]) {
      expect(units.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: size * size }, (_, i) => i));
    }
    const outside = size - shape.boxWidth + size - shape.boxHeight;
    for (const peers of shape.peers) expect(peers).toHaveLength(size - 1 + outside);
  });

  it('блок 6×6 шириной 3 и высотой 2', () => {
    expect(SHAPES[6].boxes[1]).toEqual([3, 4, 5, 9, 10, 11]);
  });
});

describe('перебор', () => {
  it('видит пустое, неоднозначное и невозможное поле', () => {
    expect(findSolutions(parseGrid('................'), 1000)).toHaveLength(288);
    expect(findSolutions(parseGrid('11..............'))).toHaveLength(0);
    expect(findSolutions(parseGrid('12..34..........'), 2)).toHaveLength(2);
  });
});

describe('уровни', () => {
  it('сто, главы начинаются там, где сказано в Библии', () => {
    expect(LEVEL_COUNT).toBe(100);
    expect(CHAPTERS.map((c) => c.start + 1)).toEqual([1, 6, 16, 31, 46, 61, 76, 91]);
    expect(PICTURE_COUNT).toBe(20);
  });

  it('первые тридцать те же, что в 0.1.5', () => {
    const old = createHash('sha256').update(LEVEL_DATA.slice(0, 30).join('\n')).digest('hex');
    expect(old).toBe('1429db8d1a155ce2492fc20909280def02fb5f14259636bc3e836dab1ec97849');
  });

  it.each(LEVEL_DATA.map((text, i) => [i + 1, text] as const))('уровень %i: решение одно, хватает приёмов главы', (n, text) => {
    const givens = parseGrid(text);
    const { shape, solution } = levelGame(n - 1);
    const chapter = chapterOf(n - 1);
    expect(shape.size).toBe(SIZES[Math.min(chapter, 2)]);
    const [least, most] = EXPECTED_CLUES[chapter]!;
    const clues = givens.filter(Boolean).length;
    expect(clues).toBeGreaterThanOrEqual(least);
    expect(clues).toBeLessThanOrEqual(most);
    // Решатель и независимый перебор согласны, второго решения нет.
    expect(plainSolutions(givens, shape.boxWidth, shape.boxHeight, 2)).toEqual([solution.join('')]);
    const { rules, reach } = CHAPTERS[chapter]!;
    const solved = reach === REACH.none ? solve(givens, rules) : grade(givens, reach);
    expect(solved.solved, 'дальше только угадывать').toBe(true);
    expect(solved.values).toEqual(solution);
    // Главный приём главы действительно нужен.
    if (chapter === 1 || chapter === 2) expect(solve(givens, rules).steps.box).toBeGreaterThan(0);
    if (chapter < 3 || n - 1 < CHAPTERS[chapter]!.start + WARM_UP) return;
    const before = CHAPTERS[chapter - 1]!;
    const easier = chapter === 3 ? solve(givens, before.rules) : grade(givens, before.reach);
    expect(easier.solved, 'хватило бы приёмов прошлой главы').toBe(false);
  });

  it('одинаковых нет, включая повёрнутые и переобозначенные', () => {
    expect(new Set(LEVEL_DATA.map((text) => canonical(parseGrid(text)))).size).toBe(LEVEL_COUNT);
    // Подпись узнаёт двойника: цифры переименованы, ряды переставлены, поле отражено.
    const grid = parseGrid(LEVEL_DATA[29]);
    const renamed = grid.map((v) => (v ? (v % 9) + 1 : 0));
    const order = [2, 0, 1, 6, 8, 7, 3, 5, 4];
    const moved = order.flatMap((y) => order.map((x) => renamed[x * 9 + y]!));
    expect(moved).not.toEqual(grid);
    expect(canonical(moved)).toBe(canonical(grid));
  });
});

describe('рассуждение', () => {
  it('из любого верного положения есть ход, и он совпадает с решением', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: LEVEL_COUNT - 1 }), fc.array(fc.boolean(), { minLength: 81, maxLength: 81 }), (level, filled) => {
        const { givens, solution } = levelGame(level);
        const values = givens.map((v, cell) => v || (filled[cell] ? solution[cell]! : 0));
        const step = findReasoning(values, CHAPTERS[chapterOf(level)]!.reach)?.move;
        if (!step) return values.every(Boolean);
        expect(values[step.cell]).toBe(0);
        expect(step.digit).toBe(solution[step.cell]);
        return true;
      }),
      { numRuns: 400 },
    );
  });

  it('причины вывода стоят на поле и действительно его доказывают', () => {
    for (let level = 0; level < LEVEL_COUNT; level++) {
      const { givens, shape } = levelGame(level);
      const values = [...givens];
      for (let step = findStep(values); step; step = findStep(values)) {
        // Оставляем только цифры-причины и сам блок или ряд: вывод должен устоять.
        const keep = new Set([...step.reasons, ...step.unit]);
        const bare = values.map((v, cell) => (keep.has(cell) ? v : 0));
        const possible = candidates(shape, bare);
        if (step.rule === 'single') expect(possible[step.cell]).toBe(1 << step.digit);
        else expect(step.unit.filter((c) => possible[c]! & (1 << step!.digit))).toEqual([step.cell]);
        values[step.cell] = step.digit;
      }
    }
  });

  it('«одно место в ряду» работает и называет ряд', () => {
    const empty = Array.from({ length: 81 }, () => 0);
    // Пятёрки в столбцах 0–7 закрывают весь верхний ряд, кроме последней клетки.
    const values = [...empty];
    [[1, 0], [2, 3], [3, 1], [4, 4], [5, 6], [6, 2], [7, 5], [8, 7]].forEach(([y, x]) => (values[y! * 9 + x!] = 5));
    const step = findStep(values, ['line']);
    expect(step).toMatchObject({ rule: 'line', cell: 8, digit: 5 });
    expect(RULES).toEqual(['single', 'box', 'line']);
  });
});
