import { newGame, type Game } from '../engine/game';
import { parseGrid } from '../engine/grid';
import type { Rule } from '../engine/solver';
import { LEVEL_DATA } from './data';
import { POOLS } from './pools';
import { twin } from './shuffle';

export const LEVEL_COUNT = LEVEL_DATA.length;

export interface Chapter {
  /** Номер первого уровня, считая с нуля. */
  start: number;
  /** Приёмы, которых хватает для всех уровней главы. */
  rules: readonly Rule[];
}
export const CHAPTERS: readonly Chapter[] = [
  { start: 0, rules: ['single'] },
  { start: 5, rules: ['single', 'box'] },
  { start: 15, rules: ['single', 'box'] },
];

export const chapterOf = (index: number): number =>
  CHAPTERS.reduce((found, chapter, i) => (index >= chapter.start ? i : found), 0);

export const levelGame = (index: number): Game => newGame(parseGrid(LEVEL_DATA[index]!));

/** Трудности, которые игрок выбирает сам: от «Начинающего» до «Меги». */
export const TIER_COUNT = POOLS.length;

/** Поле выбранной трудности. После первой сотни идут честные двойники, поэтому поля не кончаются. */
export function freeGame(tier: number, index: number): Game {
  const pool = POOLS[tier]!;
  const base = parseGrid(pool[index % pool.length]!);
  return newGame(index < pool.length ? base : twin(base, `g003-twin-${tier}-${index}`));
}

/** Что за партия: уровень путешествия или поле выбранной трудности. */
export type Mode = { readonly kind: 'level'; readonly index: number } | { readonly kind: 'free'; readonly tier: number; readonly index: number };

export const modeGame = (mode: Mode): Game => (mode.kind === 'level' ? levelGame(mode.index) : freeGame(mode.tier, mode.index));
