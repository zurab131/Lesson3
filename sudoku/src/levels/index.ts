import { neighbours, newGame, noGuessMines, presetGame, type Config, type Game } from '../engine/game';
import { createRandom, randomBelow } from '../engine/prng';
import { solve } from '../engine/solver';
import { LEVEL_DATA } from './data';

export type Difficulty = 'easy' | 'medium' | 'hard';

/** Что за партия идёт. classic — поле 9×9 из версии 0.1, его можно только доиграть. */
export type Mode =
  | { kind: 'level'; index: number }
  | { kind: 'free'; difficulty: Difficulty }
  | { kind: 'daily'; day: string }
  | { kind: 'classic' };

export const FREE_PLAY: Readonly<Record<Difficulty, Config>> = {
  easy: { width: 7, height: 9, mines: 8 },
  medium: { width: 8, height: 10, mines: 12 },
  hard: { width: 9, height: 12, mines: 20 },
};
export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

export const LEVEL_COUNT = LEVEL_DATA.length;
/** Номера первых уровней в главах. */
export const CHAPTER_STARTS = [0, 5, 15, 25, 30, 45, 60, 80] as const;

/** За каждые пять уровней открывается одна картина. */
export const PICTURE_SIZE = 5;
export const PICTURE_COUNT = LEVEL_COUNT / PICTURE_SIZE;

export const DAILY_BOARD: Config = { width: 8, height: 10, mines: 12 };
/** Меняется, если изменится способ создания: старые дни тогда создаются по-старому. */
const DAILY_VERSION = 1;

/** Одна и та же дата даёт одно и то же поле на любом телефоне. */
export function dailyGame(day: string): Game {
  const seed = `daily-${DAILY_VERSION}-${day}`;
  const start = randomBelow(createRandom(`${seed}|start`), DAILY_BOARD.width * DAILY_BOARD.height);
  return presetGame(DAILY_BOARD, seed, noGuessMines(DAILY_BOARD, seed, start), start);
}

export function levelGame(index: number): Game {
  const level = LEVEL_DATA[index];
  if (!level) throw new RangeError(`No level ${index}`);
  const { width, height, mines, start } = level;
  return presetGame({ width, height, mines: mines.length }, `level-${index + 1}`, mines, start);
}

/** Какую долю поля может открыть первый ход. */
const OPENING_LIMIT = 0.4;

/** Партия с заранее придуманным полем: уровень или задача дня. */
export type SetMode = Extract<Mode, { kind: 'level' | 'daily' }>;

const original = (mode: SetMode): Game => (mode.kind === 'level' ? levelGame(mode.index) : dailyGame(mode.day));

/** Поле до первого хода: всё закрыто, мины ещё не расставлены. */
export function closedGame(mode: SetMode): Game {
  const { config, seed } = original(mode);
  return newGame(config, seed, 0);
}

/**
 * Мины для первого хода в клетку first. Расклад уровня тот же, но отражён или сдвинут так,
 * чтобы здесь открылась пустая область, поле решалось логикой и осталось таким же трудным.
 * Одна и та же клетка всегда даёт одно и то же поле.
 */
export function minesFrom(mode: SetMode, first: number): ReadonlySet<number> {
  const { config, seed, mines, firstCell } = original(mode);
  return arrange(config, seed, mines!, firstCell!, first);
}

/** start — клетка, с которой расклад придуман, first — куда нажал игрок. */
export function arrange(config: Config, seed: string, mines: ReadonlySet<number>, start: number, first: number): ReadonlySet<number> {
  if (first === start) return mines;
  const { width, height } = config;
  const goal = solve(config, mines, start).steps.pair;
  const cells = [...mines];
  // На большом поле разница в пару приёмов незаметна, а искать точное совпадение долго.
  const enough = width * height > 108 ? Math.round(goal * 0.15) : 0;
  let best: ReadonlySet<number> | null = null;
  let bestGap = Infinity;
  for (let shift = 0; shift < width * height; shift++) {
    for (let flip = 0; flip < 4; flip++) {
      const moved = new Set(
        cells.map((cell) => {
          const x = cell % width;
          const y = Math.floor(cell / width);
          const column = ((flip & 1 ? width - 1 - x : x) + shift) % width;
          const row = ((flip & 2 ? height - 1 - y : y) + Math.floor(shift / width)) % height;
          return row * width + column;
        }),
      );
      if (moved.has(first) || neighbours(config, first).some((cell) => moved.has(cell))) continue;
      const { solved, steps, opening } = solve(config, moved, first);
      // Если сразу открылось почти всё, решать уже нечего.
      const share = opening / (width * height - config.mines);
      const gap = Math.abs(steps.pair - goal) + (share > OPENING_LIMIT ? 3 + share * 10 : 0);
      if (!solved || gap >= bestGap) continue;
      if (gap <= enough) return moved;
      best = moved;
      bestGap = gap;
    }
  }
  return best ?? noGuessMines(config, seed, first);
}
