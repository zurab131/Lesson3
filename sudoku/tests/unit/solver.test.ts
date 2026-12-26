import { describe, expect, it } from 'vitest';
import {
  adjacentMines,
  MAX_ATTEMPTS,
  newGame,
  presetGame,
  randomMines,
  reveal,
  toggleFlag,
  type Game,
} from '../../src/engine/game';
import { findHint, solve } from '../../src/engine/solver';
import { CHAPTER_STARTS, closedGame, DIFFICULTIES, FREE_PLAY, LEVEL_COUNT, levelGame, minesFrom } from '../../src/levels';

const hint = (game: Game) => findHint(game, (cell) => adjacentMines(game, cell));

/** Подсказка обязана быть верной и новой для игрока. */
function checkHint(game: Game) {
  const found = hint(game);
  if (!found) return null;
  expect(found.cells.length).toBeGreaterThan(0);
  for (const cell of found.cells) {
    expect(game.mines!.has(cell)).toBe(found.mine);
    expect(game.revealed.has(cell)).toBe(false);
    if (found.mine) expect(game.flagged.has(cell)).toBe(false);
  }
  for (const cell of found.sources) expect(game.revealed.has(cell)).toBe(true);
  expect(found.sources).toHaveLength({ single: 1, pair: 2, total: 0 }[found.rule]);
  return found;
}

function playByHints(start: Game): Game {
  let game = start;
  while (game.status === 'playing') {
    const found = checkHint(game);
    expect(found).not.toBeNull();
    for (const cell of found!.cells) {
      if (found!.mine) game = toggleFlag(game, cell);
      else game = reveal(game.flagged.has(cell) ? toggleFlag(game, cell) : game, cell);
    }
  }
  return game;
}

describe('решатель', () => {
  it('никогда не ошибается на 4 000 случайных полях, даже нерешаемых', () => {
    for (let i = 0; i < 4000; i++) {
      const config = { width: 5 + (i % 5), height: 5 + (i % 7), mines: 4 + (i % 9) };
      const first = (i * 13) % (config.width * config.height);
      let game = presetGame(config, 's', randomMines(config, `x${i}`, first), first);
      // Случайные лишние ходы и неверные флаги: игрок не обязан идти по плану.
      for (let k = 0; k < 3; k++) {
        const cell = (i * 31 + k * 17) % (config.width * config.height);
        if (k === 0) game = toggleFlag(game, cell);
        else if (!game.mines!.has(cell)) game = reveal(game, cell);
      }
      if (game.status === 'playing') checkHint(game);
    }
  });

  it('видит только открытое: одинаковый вид даёт одинаковый вывод', () => {
    // 1 1 . — мина может быть в любой из двух клеток, честный ответ «не знаю».
    const config = { width: 2, height: 2, mines: 1 };
    const views = [1, 2, 3].map((mine) => hint(presetGame(config, 's', [mine], 0)));
    expect(views).toEqual([null, null, null]);
    expect(solve(config, new Set([3]), 0).solved).toBe(false);
  });

  it('объясняет сравнение пары', () => {
    // Верхний ряд закрыт, под ним 1 1 1 у края: третья клетка безопасна.
    const config = { width: 5, height: 3, mines: 2 };
    const game = presetGame(config, 's', [1, 4], 10);
    const found = checkHint(game);
    expect(found).not.toBeNull();
  });
});

describe('свободная игра', () => {
  for (const difficulty of DIFFICULTIES) {
    it(`${difficulty}: 400 полей решаются по подсказкам от любой первой клетки`, () => {
      const config = FREE_PLAY[difficulty];
      const area = config.width * config.height;
      for (let i = 0; i < 400; i++) {
        const game = reveal(newGame(config, `free${i}`, 2), i % area);
        expect(playByHints(game).status).toBe('won');
      }
    });
  }

  it('поле находится задолго до предела попыток', () => {
    let worst = 0;
    for (const difficulty of DIFFICULTIES) {
      const config = FREE_PLAY[difficulty];
      const area = config.width * config.height;
      for (let first = 0; first < area; first++) {
        let solvable = 0;
        for (let i = 0; i < 40; i++) {
          if (solve(config, randomMines(config, `p${i}`, first), first).solved) solvable++;
        }
        worst = Math.max(worst, 1 - solvable / 40);
      }
    }
    // Даже для самой неудобной клетки вероятность не найти поле пренебрежимо мала.
    expect(worst ** MAX_ATTEMPTS).toBeLessThan(1e-30);
  });
});

describe('путешествие', () => {
  it('100 уровней решаются только логикой, и подсказки доводят до победы', () => {
    expect(LEVEL_COUNT).toBe(100);
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const game = levelGame(i);
      expect(game.status).toBe('playing');
      expect(solve(game.config, game.mines!, game.firstCell!).solved).toBe(true);
      expect(playByHints(game).status).toBe('won');
    }
  });

  it('сложность растёт внутри каждой главы и от главы к главе, расклады не повторяются', () => {
    const levels = Array.from({ length: LEVEL_COUNT }, (_, i) => levelGame(i));
    const pairs = levels.map((g) => solve(g.config, g.mines!, g.firstCell!).steps.pair);
    const mines = levels.map((g) => g.config.mines);
    // Новая глава начинается чуть легче, чем кончилась прошлая, но её вершина не ниже.
    CHAPTER_STARTS.forEach((from, chapter) => {
      const to = CHAPTER_STARTS[chapter + 1] ?? LEVEL_COUNT;
      for (const values of [pairs.slice(from, to), mines.slice(from, to)]) {
        expect(values).toEqual([...values].sort((a, b) => a - b));
      }
    });
    expect(pairs.slice(0, 30)).toEqual(pairs.slice(0, 30).sort((a, b) => a - b));
    expect([pairs[44]! < pairs[59]!, pairs[59]! < pairs[79]!, pairs[79]! < pairs[99]!]).toEqual([true, true, true]);
    expect(new Set(levels.map((g) => [...g.mines!].join())).size).toBe(LEVEL_COUNT);
    expect(CHAPTER_STARTS.map((i) => levels[i]!.config.width)).toEqual([7, 8, 8, 9, 9, 10, 12, 14]);
  });

  it('уровень закрыт, первый ход в любую клетку безопасен и ведёт к победе логикой', () => {
    for (let index = 0; index < LEVEL_COUNT; index++) {
      const mode = { kind: 'level', index } as const;
      const { config, status, revealed, mines } = closedGame(mode);
      expect([status, revealed.size, mines]).toEqual(['ready', 0, null]);
      const area = config.width * config.height;
      // На больших полях берём каждую одиннадцатую клетку: полный перебор делает tools/check-levels.ts.
      for (let first = index % 11; first < area; first += area > 108 ? 11 : 1) {
        const placed = minesFrom(mode, first);
        const { solved, opening } = solve(config, placed, first);
        const label = `уровень ${index + 1}, клетка ${first}`;
        expect(placed.size, label).toBe(config.mines);
        expect(solved, label).toBe(true);
        expect(opening, label).toBeGreaterThan(3);
        // На первых, обучающих уровнях мин мало, и открывается больше.
        expect(opening / (area - config.mines), label).toBeLessThan(index < 5 ? 0.7 : 0.5);
      }
      const { firstCell, mines: known } = levelGame(index);
      expect(minesFrom(mode, firstCell!)).toEqual(known);
    }
  }, 60_000);

  it('выпущенные уровни не меняются', () => {
    const text = Array.from({ length: 30 }, (_, i) => {
      const g = levelGame(i);
      return `${g.config.width}x${g.config.height}@${g.firstCell}:${[...g.mines!].join()}`;
    }).join('\n');
    expect(text).toMatchSnapshot();
    const added = Array.from({ length: 70 }, (_, i) => {
      const g = levelGame(30 + i);
      return `${g.config.width}x${g.config.height}@${g.firstCell}:${[...g.mines!].join()}`;
    }).join('\n');
    expect(added).toMatchSnapshot('уровни 31–100');
  });

  it('с уровня 46 поля растут и больше экрана, до него помещаются целиком', () => {
    const sizes = Array.from({ length: LEVEL_COUNT }, (_, i) => levelGame(i).config);
    const area = sizes.slice(45).map((c) => c.width * c.height);
    expect(area).toEqual([...area].sort((a, b) => a - b));
    expect(sizes.slice(0, 45).every((c) => c.width <= 9 && c.height <= 12)).toBe(true);
    expect(sizes.slice(45).every((c) => c.width > 9 && c.height > 12)).toBe(true);
    expect(sizes[99]).toEqual({ width: 16, height: 24, mines: 75 });
  });
});
