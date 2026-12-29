import { solve } from '../engine/count';
import { generate } from '../engine/generate';
import { measure } from '../engine/logic';
import { createRandom, randomBelow } from '../engine/prng';
import { decode, encode, recolour, turnPuzzle, type Puzzle } from '../engine/puzzle';
import { DAILY, LEVELS, POOLS } from './data';

export const LEVEL_COUNT = LEVELS.length;
/** Каждые пять уровней — одна картина. */
export const PICTURE_SIZE = 5;
export const PICTURE_COUNT = LEVEL_COUNT / PICTURE_SIZE;
/** Первые уровни глав, считая с нуля. */
export const CHAPTER_STARTS = [0, 12, 25, 38, 50, 62, 75, 88] as const;
export const chapterOf = (level: number): number => CHAPTER_STARTS.filter((start) => start <= level).length - 1;
export const chapterEnd = (chapter: number): number => (CHAPTER_STARTS[chapter + 1] ?? LEVEL_COUNT) - 1;

export const DIFFICULTIES = ['easy', 'medium', 'hard', 'master'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export type Mode =
  | { kind: 'level'; index: number }
  /** number — какое это по счёту поле данной трудности, с нуля. */
  | { kind: 'free'; difficulty: Difficulty; number: number }
  | { kind: 'daily'; day: string };

export const levelPuzzle = (index: number): Puzzle => decode(LEVELS[index]!)!;

/** Для новых полей свободной игры, когда запас пройден во всех поворотах. */
const RECIPES = {
  easy: { size: 6, pairs: 5, shortest: 3, steps: 60 },
  medium: { size: 7, pairs: 6, shortest: 3, steps: 60 },
  hard: { size: 8, pairs: 8, shortest: 3, steps: 60 },
  master: { size: 9, pairs: 9, shortest: 3, steps: 60 },
} as const;
export const FREE_SIZES: Readonly<Record<Difficulty, string>> = { easy: '5×5, 6×6', medium: '7×7', hard: '8×8', master: '9×9' };

/** Больше этого телефон новое поле не строит, а берёт из запаса. */
const BUILD_LIMIT_MS = 1500;
const TWINS = 8;

const topDown = (puzzle: Puzzle): Puzzle =>
  recolour(puzzle, puzzle.pairs.map((_, i) => i).sort((a, b) => Math.min(...puzzle.pairs[a]!) - Math.min(...puzzle.pairs[b]!)));

function fromStock(difficulty: Difficulty, number: number): Puzzle {
  const pool = POOLS[difficulty];
  // Круги по запасу: каждый со своим поворотом, а внутри круга поворот ещё сдвигается от поля к полю.
  const at = number % pool.length;
  const turn = (Math.floor(number / pool.length) + at) % TWINS;
  return topDown(turnPuzzle(decode(pool[at]!)!, turn));
}

/**
 * Поле свободной игры с номером number. Одинаковое на всех телефонах: сначала проверенный запас и его
 * повороты, потом новые поля из зерна. Новое поле проверяется обоими решателями прямо здесь.
 */
export function freePuzzle(difficulty: Difficulty, number: number, clock: () => number = () => performance.now()): Puzzle {
  const stock = POOLS[difficulty].length * TWINS;
  if (number < stock) return fromStock(difficulty, number);
  const until = clock() + BUILD_LIMIT_MS;
  for (let i = 0; i < 40 && clock() < until; i++) {
    const made = generate(createRandom(`free-1/${difficulty}/${number}/${i}`), RECIPES[difficulty]);
    if (!made || !solve(made.puzzle)) continue;
    const effort = measure(made.puzzle);
    if (effort.solved && effort.trials > 0) return topDown(made.puzzle);
  }
  return fromStock(difficulty, randomBelow(createRandom(`back/${difficulty}/${number}`), stock));
}

/** Первый день, на который есть задача, — понедельник. */
const DAILY_START = Date.UTC(2026, 10, 30);

export function dailyPuzzle(day: string): Puzzle {
  const number = Math.max(0, Math.round((Date.parse(`${day}T00:00:00Z`) - DAILY_START) / 86_400_000));
  const turn = Math.floor(number / DAILY.length) % TWINS;
  return topDown(turnPuzzle(decode(DAILY[number % DAILY.length]!)!, turn));
}

export const puzzleOf = (mode: Mode): Puzzle =>
  mode.kind === 'level' ? levelPuzzle(mode.index) : mode.kind === 'daily' ? dailyPuzzle(mode.day) : freePuzzle(mode.difficulty, mode.number);

export { encode };
