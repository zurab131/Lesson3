import { newGame, type Game } from '../engine/game';
import { parseGrid } from '../engine/grid';
import type { Rule } from '../engine/solver';
import { LEVEL_DATA } from './data';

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
