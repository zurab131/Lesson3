import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { countSolutions, solve } from '../../src/engine/count';
import { applyHint, findHint } from '../../src/engine/hint';
import { emptyLines, isSolved, isValid } from '../../src/engine/lines';
import { measure, searchSolutions } from '../../src/engine/logic';
import { canonical, decode, encode, turnPuzzle, type Puzzle } from '../../src/engine/puzzle';
import { CHAPTER_STARTS, dailyPuzzle, DIFFICULTIES, freePuzzle, LEVEL_COUNT } from '../../src/levels';
import { DAILY, LEVELS, POOLS } from '../../src/levels/data';

/** Самый простой счёт: все линии подряд без единой хитрости. Для маленьких полей — судья обоим решателям. */
function bruteForce({ size, pairs }: Puzzle): number {
  const used = new Set(pairs.flat());
  let count = 0;
  const go = (pair: number, at: number): void => {
    if (at === pairs[pair]![1]) {
      if (pair + 1 < pairs.length) go(pair + 1, pairs[pair + 1]![0]);
      else if (used.size === size * size) count++;
      return;
    }
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      const x = (at % size) + dx;
      const y = Math.floor(at / size) + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const next = y * size + x;
      if (next === pairs[pair]![1]) { go(pair, next); continue; }
      if (used.has(next)) continue;
      used.add(next);
      go(pair, next);
      used.delete(next);
    }
  };
  go(0, pairs[0]![0]);
  return count;
}

describe('решатели', () => {
  test('оба счёта совпадают с простым перебором на случайных полях, в том числе нерешаемых и неоднозначных', () => {
    let seed = 7;
    const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const seen = { none: 0, one: 0, many: 0 };
    for (let i = 0; i < 260; i++) {
      const size = 3 + (i % 2);
      const cells = new Set<number>();
      while (cells.size < 2 * (1 + (i % 3))) cells.add(roll(size * size));
      const list = [...cells];
      const puzzle: Puzzle = { size, pairs: Array.from({ length: list.length / 2 }, (_, k) => [list[k * 2]!, list[k * 2 + 1]!] as const) };
      const truth = bruteForce(puzzle);
      expect(countSolutions(puzzle).solutions).toBe(truth);
      expect(searchSolutions(puzzle, Infinity).solutions).toBe(truth);
      seen[truth === 0 ? 'none' : truth === 1 ? 'one' : 'many']++;
    }
    expect(Math.min(seen.none, seen.one, seen.many)).toBeGreaterThan(5);
  });
  test('перебор подтверждает ответ на настоящих уровнях 5×5', () => {
    for (const text of LEVELS.slice(0, 12)) expect(bruteForce(decode(text)!)).toBe(1);
  });
});

describe('сто уровней', () => {
  test('ровно сто', () => expect(LEVEL_COUNT).toBe(100));
  test.each(LEVELS.map((text, i) => [i + 1, text] as const))('уровень %i: одно решение по двум решателям, угадывать не нужно', (_, text) => {
    const puzzle = decode(text)!;
    expect(encode(puzzle)).toBe(text);
    const { solutions, paths } = countSolutions(puzzle, true);
    expect(solutions).toBe(1);
    expect(searchSolutions(puzzle).solutions).toBe(1);
    const lines = paths!.map((path) => [path, [path[path.length - 1]!]] as const);
    expect(isValid(puzzle, lines)).toBe(true);
    expect(isSolved(puzzle, lines)).toBe(true);
    const effort = measure(puzzle);
    expect(effort.solved).toBe(true);
    expect(effort.trials, 'нужен хотя бы один настоящий выбор').toBeGreaterThan(0);
  });
  test('размеры и пары по плану глав', () => {
    const plan = [[0, 3, 5, 5, 3, 4], [3, 12, 5, 5, 4, 5], [12, 25, 6, 6, 4, 6], [25, 38, 6, 7, 5, 7], [38, 62, 7, 8, 5, 8], [62, 88, 8, 9, 6, 9], [88, 100, 9, 9, 6, 9]] as const;
    for (const [from, to, s1, s2, p1, p2] of plan) {
      for (const text of LEVELS.slice(from, to)) {
        const { size, pairs } = decode(text)!;
        expect(size).toBeGreaterThanOrEqual(s1);
        expect(size).toBeLessThanOrEqual(s2);
        expect(pairs.length).toBeGreaterThanOrEqual(p1);
        expect(pairs.length).toBeLessThanOrEqual(p2);
      }
    }
  });
  test('главы становятся труднее, а новая начинается легче, чем закончилась прошлая', () => {
    const score = readFileSync('docs/level-metrics.tsv', 'utf8').split('\n').slice(1, 101).map((line) => Number(line.split('\t')[9]));
    const ends = [...CHAPTER_STARTS.slice(1), 100];
    const mean = CHAPTER_STARTS.map((from, i) => score.slice(from, ends[i]).reduce((a, b) => a + b, 0) / (ends[i]! - from));
    for (let i = 1; i < 8; i++) {
      expect(mean[i]!).toBeGreaterThan(mean[i - 1]!);
      expect(score[CHAPTER_STARTS[i]!]!).toBeLessThan(score[CHAPTER_STARTS[i]! - 1]!);
    }
  });
});

describe('весь запас', () => {
  const stock = [...LEVELS, ...Object.values(POOLS).flat(), ...DAILY];
  test('повторов нет, даже повёрнутых и перекрашенных', () => {
    expect(new Set(stock.map((text) => canonical(decode(text)!))).size).toBe(stock.length);
    expect(canonical(turnPuzzle(decode(LEVELS[50]!)!, 5))).toBe(canonical(decode(LEVELS[50]!)!));
  });
  test.each(DIFFICULTIES)('свободная игра %s: у каждого поля одно решение', (d) => {
    for (const text of POOLS[d]) {
      expect(countSolutions(decode(text)!).solutions).toBe(1);
      if (d !== 'master') expect(searchSolutions(decode(text)!).solutions).toBe(1);
    }
  });
  test('у каждой задачи дня одно решение', () => {
    for (const text of DAILY) expect(countSolutions(decode(text)!).solutions).toBe(1);
  });
});

describe('выдача полей', () => {
  test('тот же день и тот же номер всегда дают то же поле', () => {
    expect(encode(dailyPuzzle('2026-12-28'))).toBe(encode(dailyPuzzle('2026-12-28')));
    expect(dailyPuzzle('2027-01-03').size).toBe(9);
    // Записано навсегда: если проверка упала, старые задачи изменились, а это запрещено.
    expect([encode(dailyPuzzle('2026-12-29')), encode(freePuzzle('easy', 0)), encode(freePuzzle('master', 500)), LEVELS[0], LEVELS[99]]).toMatchSnapshot();
  });
  test('первые триста полей свободной игры не повторяются', () => {
    expect(new Set(Array.from({ length: 300 }, (_, n) => encode(freePuzzle('easy', n)))).size).toBe(300);
  });
  test('когда запас кончился, телефон строит новое поле или честно берёт запасное', () => {
    for (const d of DIFFICULTIES) {
      const number = 5000;
      const made = freePuzzle(d, number, () => 0);
      expect(solve(made)).not.toBeNull();
      expect(encode(made)).toBe(encode(freePuzzle(d, number, () => 0)));
      let t = 0;
      expect(solve(freePuzzle(d, number, () => (t += 1e6)))).not.toBeNull();
    }
  });
});

describe('советы', () => {
  test.each([1, 2, 3, 8, 12, 20, 33, 47, 60, 75, 88, 100])('уровень %i решается одними советами, и каждый верен', (level) => {
    const puzzle = decode(LEVELS[level - 1]!)!;
    const solution = solve(puzzle)!;
    let lines = emptyLines(puzzle);
    let count = 0;
    while (!isSolved(puzzle, lines)) {
      const hint = findHint(puzzle, lines, solution)!;
      expect(hint.kind).not.toBe('wrong');
      lines = applyHint(lines, hint, puzzle);
      expect(isValid(puzzle, lines)).toBe(true);
      expect(++count).toBeLessThan(90);
    }
  });
  test('ошибка замечена раньше, чем предложен новый ход', () => {
    const puzzle = decode(LEVELS[4]!)!;
    const solution = solve(puzzle)!;
    const start = emptyLines(puzzle);
    const [first, second] = solution[0]!;
    const side = [first! + 1, first! - 1, first! + puzzle.size, first! - puzzle.size].find((c) => c >= 0 && c < 25 && c !== second && Math.abs((c % 5) - (first! % 5)) < 2 && !puzzle.pairs.flat().includes(c));
    if (side === undefined) return;
    const lines = start.map((s, i) => (i === 0 ? ([[first!, side], s[1]] as const) : s));
    const hint = findHint(puzzle, lines, solution)!;
    expect(hint).toMatchObject({ kind: 'wrong', pair: 0, keep: 1 });
    expect(applyHint(lines, hint, puzzle)[0]).toEqual(start[0]);
  });
});
