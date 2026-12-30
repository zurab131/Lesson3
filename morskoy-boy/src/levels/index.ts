import type { Puzzle } from '../engine/puzzle';
import { decodePuzzle, turnPuzzle } from './codec';
import { DAILY_DATA, LEVEL_DATA } from './data';

export const LEVEL_COUNT = LEVEL_DATA.length;
/** Каждые пять уровней — одна картина. */
export const PICTURE_SIZE = 5;
export const PICTURE_COUNT = LEVEL_COUNT / PICTURE_SIZE;
/** Первые уровни глав, считая с нуля. */
export const CHAPTER_STARTS = [0, 10, 22, 36, 50, 64, 78, 90] as const;
export const chapterOf = (level: number): number => CHAPTER_STARTS.filter((start) => start <= level).length - 1;
export const chapterEnd = (chapter: number): number => (CHAPTER_STARTS[chapter + 1] ?? LEVEL_COUNT) - 1;

export type Mode = { readonly kind: 'level'; readonly index: number } | { readonly kind: 'daily'; readonly day: string };

/** Понедельник, с которого идёт счёт задач дня. */
const DAILY_START = Date.UTC(2026, 11, 28);

/** Одинаковая дата даёт одинаковую задачу на любом телефоне без интернета. Запаса с поворотами хватает на 800 дней. */
export function dailyPuzzle(day: string): Puzzle {
  const number = Math.max(0, Math.round((Date.parse(`${day}T00:00:00Z`) - DAILY_START) / 86_400_000));
  const at = number % DAILY_DATA.length;
  return turnPuzzle(decodePuzzle(DAILY_DATA[at]!), (Math.floor(number / DAILY_DATA.length) + at) % 8);
}

export const puzzleOf = (mode: Mode): Puzzle => (mode.kind === 'level' ? decodePuzzle(LEVEL_DATA[mode.index]!) : dailyPuzzle(mode.day));
export const isSameMode = (a: Mode, b: Mode): boolean =>
  a.kind === 'level' ? b.kind === 'level' && a.index === b.index : b.kind === 'daily' && a.day === b.day;
