import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { solve } from '../../src/engine/count';
import { emptyLines, erase, filledCount, isJoined, isSolved, isValid, joinedCount, owners, Stroke, type Lines } from '../../src/engine/lines';
import { decode, type Puzzle } from '../../src/engine/puzzle';
import { LEVELS } from '../../src/levels/data';

// 0 1 2 / 3 4 5 / 6 7 8: пара A 0–8, пара B 2–6 (решения нет, но для движений это не важно).
const P: Puzzle = { size: 3, pairs: [[0, 8], [2, 6]] };
const draw = (puzzle: Puzzle, lines: Lines, ...cells: number[]): Lines => {
  const stroke = Stroke.begin(puzzle, lines, cells[0]!);
  if (!stroke) return lines;
  cells.slice(1).forEach((c) => stroke.move(c));
  return stroke.lines;
};

describe('движение пальца', () => {
  test('линию можно начать с любого конца', () => {
    const a = draw(P, emptyLines(P), 0, 3, 4, 5, 8);
    const b = draw(P, emptyLines(P), 8, 5, 4, 3, 0);
    expect(a[0]).toEqual([[0, 3, 4, 5, 8], [8]]);
    expect(b[0]).toEqual(a[0]);
    expect(isJoined(P, a, 0)).toBe(true);
  });
  test('простое касание ничего не меняет', () => {
    const start = draw(P, emptyLines(P), 0, 3, 4);
    expect(draw(P, start, 3)).toBe(start);
  });
  test('чужая линия и чужая станция не пропускают и не портятся', () => {
    const start = draw(P, emptyLines(P), 0, 3, 4);
    const next = draw(P, start, 2, 5, 4, 3, 6);
    expect(next[0]).toEqual(start[0]);
    expect(next[1]).toEqual([[2, 5], [6]]);
    expect(draw(P, emptyLines(P), 0, 1, 2, 5)[0]).toEqual([[0, 1], [8]]);
  });
  test('по диагонали линия не идёт: уголок проходится через свободную клетку', () => {
    expect(draw(P, emptyLines(P), 0, 4)[0]).toEqual([[0, 1, 4], [8]]);
    const wall = draw(P, emptyLines(P), 2, 1);
    expect(draw(P, wall, 0, 4)[0]).toEqual([[0, 3, 4], [8]]);
    expect(draw(P, emptyLines(P), 2, 6)[1]).toEqual([[2], [6]]);
  });
  test('назад по себе — линия укорачивается, вернулись к станции — пусто', () => {
    expect(draw(P, emptyLines(P), 0, 3, 4, 3)[0]).toEqual([[0, 3], [8]]);
    expect(draw(P, emptyLines(P), 0, 3, 4, 3, 0)[0]).toEqual([[0], [8]]);
  });
  test('два куска одной пары встречаются', () => {
    const half = draw(P, emptyLines(P), 8, 5, 4);
    expect(draw(P, half, 0, 3, 4)[0]).toEqual([[0, 3, 4, 5, 8], [8]]);
    expect(draw(P, half, 0, 3, 4, 3)[0]).toEqual([[0, 3], [8, 5, 4]]);
  });
  test('провести пальцем вдоль готовой линии — ничего не изменить', () => {
    const done = draw(P, emptyLines(P), 0, 3, 4, 5, 8);
    for (const way of [[0, 3, 4, 5, 8], [8, 5, 4, 3, 0], [4, 5, 8], [4, 3, 0]]) expect(draw(P, done, ...way)[0]).toEqual(done[0]);
    const half = draw(P, emptyLines(P), 0, 3, 4);
    expect(draw(P, half, 0, 3, 4)[0]).toEqual(half[0]);
  });
  test('увести с середины: пройденное до этой клетки остаётся', () => {
    const done = draw(P, emptyLines(P), 0, 3, 4, 5, 8);
    expect(draw(P, done, 4, 7)[0]).toEqual([[0, 3, 4, 7], [8, 5]]);
    expect(draw(P, done, 4, 7, 8)[0]).toEqual([[0, 3, 4, 7, 8], [8]]);
  });
  test('увести от станции: линия начинается заново', () => {
    const done = draw(P, emptyLines(P), 0, 3, 4, 5, 8);
    expect(draw(P, done, 0, 1)[0]).toEqual([[0, 1], [8]]);
    expect(draw(P, done, 8, 7)[0]).toEqual([[0], [8, 7]]);
  });
  test('сквозь свой второй кусок и дальше вдоль него: клетка не занята дважды', () => {
    const own = decode(LEVELS.find((l) => decode(l)!.size === 6)!)!;
    const wide: Puzzle = { ...own, pairs: [[27, 10], [13, 21], [19, 14], [26, 17], [30, 23]] };
    const second = draw(wide, emptyLines(wide), 10, 16, 22, 28, 29);
    const through = draw(wide, second, 27, 28, 29);
    expect(through[0]).toEqual([[27, 28, 29], [10, 16, 22]]);
    expect(isValid(wide, through)).toBe(true);
    // На самой встрече куски смыкаются.
    expect(draw(wide, second, 27, 28)[0]).toEqual([[27, 28, 22, 16, 10], [10]]);
  });
  test('стереть убирает только свою линию', () => {
    const two = draw(P, draw(P, emptyLines(P), 0, 3), 2, 1);
    expect(erase(P, two, 0)).toEqual([[[0], [8]], two[1]]);
  });
  test('случайные движения никогда не ломают поле и не трогают чужое', async () => {
    const levels = [0, 6, 20, 45, 99].map((i) => decode(LEVELS[i]!)!);
    await fc.assert(fc.property(fc.constantFrom(...levels), fc.array(fc.array(fc.nat(80), { minLength: 1, maxLength: 14 }), { maxLength: 12 }), (puzzle, strokes) => {
      let lines = emptyLines(puzzle);
      const area = puzzle.size ** 2;
      for (const [first, ...moves] of strokes) {
        const stroke = Stroke.begin(puzzle, lines, first! % area);
        if (!stroke) continue;
        let at = first! % area;
        for (const move of moves) {
          at = [at + 1, at - 1, at + puzzle.size, at - puzzle.size, at + puzzle.size + 1, move % area][move % 6]!;
          if (at < 0 || at >= area) break;
          stroke.move(at);
          expect(isValid(puzzle, stroke.lines)).toBe(true);
        }
        stroke.lines.forEach((s, i) => { if (i !== stroke.pair) expect(s).toEqual(lines[i]); });
        lines = stroke.lines;
      }
    }), { numRuns: 400 });
  });
});

describe('победа', () => {
  test('нужны и все связи, и все клетки', () => {
    const puzzle = decode(LEVELS[0]!)!;
    let lines = emptyLines(puzzle);
    solve(puzzle)!.forEach((path, i, all) => {
      lines = draw(puzzle, lines, ...path);
      expect(isSolved(puzzle, lines)).toBe(i === all.length - 1);
    });
    expect(filledCount(puzzle, lines)).toBe(puzzle.size ** 2);
    const [gap] = [{ size: 3, pairs: [[0, 2], [3, 5]] } as Puzzle];
    const joined = draw(gap, draw(gap, emptyLines(gap), 0, 1, 2), 3, 4, 5);
    expect(joinedCount(gap, joined)).toBe(2);
    expect(isSolved(gap, joined)).toBe(false);
    expect([...owners(gap, joined)].filter((o) => o < 0)).toHaveLength(3);
  });
});
