import { newGame, type Game } from '../engine/game';
import { parseGrid } from '../engine/grid';
import { REACH } from '../engine/logic';
import type { Rule } from '../engine/solver';
import { LEVEL_DATA } from './data';
import { daysBetween } from './days';
import { POOLS } from './pools';
import { twin } from './shuffle';

export const LEVEL_COUNT = LEVEL_DATA.length;

export interface Chapter {
  /** Номер первого уровня, считая с нуля. */
  start: number;
  /** Приёмы, которых хватает для всех уровней главы. */
  rules: readonly Rule[];
  /** Сколько трудных приёмов может понадобиться, по порядку из engine/logic. */
  reach: number;
}
export const CHAPTERS: readonly Chapter[] = [
  { start: 0, rules: ['single'], reach: REACH.none },
  { start: 5, rules: ['single', 'box'], reach: REACH.none },
  { start: 15, rules: ['single', 'box'], reach: REACH.none },
  { start: 30, rules: ['single', 'box', 'line'], reach: REACH.none },
  { start: 45, rules: ['single', 'box', 'line'], reach: REACH.locked },
  { start: 60, rules: ['single', 'box', 'line'], reach: REACH.pairs },
  { start: 75, rules: ['single', 'box', 'line'], reach: REACH.sets },
  { start: 90, rules: ['single', 'box', 'line'], reach: REACH.rectangle },
];

export const chapterOf = (index: number): number =>
  CHAPTERS.reduce((found, chapter, i) => (index >= chapter.start ? i : found), 0);

export const levelGame = (index: number): Game => newGame(parseGrid(LEVEL_DATA[index]!));

/** Каждые пять уровней открывают одну картину альбома. */
export const PICTURE_SIZE = 5;
export const PICTURE_COUNT = LEVEL_COUNT / PICTURE_SIZE;

/** Трудности, которые игрок выбирает сам: от «Начинающего» до «Меги». */
export const TIER_COUNT = POOLS.length;

/** Поле выбранной трудности. После первой сотни идут честные двойники, поэтому поля не кончаются. */
export function freeGame(tier: number, index: number): Game {
  const pool = POOLS[tier]!;
  const base = parseGrid(pool[index % pool.length]!);
  return newGame(index < pool.length ? base : twin(base, `g003-twin-${tier}-${index}`));
}

/** Раньше этого дня задач не было. */
export const FIRST_DAILY = '2026-12-01';
/** Трудность задачи дня: «Стандартный». */
const DAILY_TIER = 2;

/** Задача дня: одинаковая у всех, без интернета. Поле берётся из запаса вразбивку, перестановку задаёт дата. */
export function dailyGame(day: string): Game {
  const pool = POOLS[DAILY_TIER];
  const base = pool[(Math.max(0, daysBetween(FIRST_DAILY, day)) * 37) % pool.length]!;
  return newGame(twin(parseGrid(base), `g003-daily-${day}`), false);
}

/** Что за партия: уровень путешествия, задача дня или поле выбранной трудности. */
export type Mode =
  | { readonly kind: 'daily'; readonly day: string }
  | { readonly kind: 'level'; readonly index: number } | { readonly kind: 'free'; readonly tier: number; readonly index: number };

export const modeGame = (mode: Mode): Game => (mode.kind === 'level' ? levelGame(mode.index) : mode.kind === 'daily' ? dailyGame(mode.day) : freeGame(mode.tier, mode.index));
