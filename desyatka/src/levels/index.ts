import { newGame, type Game, type Move } from '../engine/game';
import { LEVEL_DATA } from './data';
import { POOLS, TIER_LIMITS } from './pools';
import { ROUTES } from './routes';
import { twin } from './shuffle';

export const LEVEL_COUNT = LEVEL_DATA.length;

/** С какого уровня, считая с нуля, начинается каждая глава. */
export const CHAPTERS: readonly number[] = [0, 10, 20];

const digits = (text: string): number[] => Array.from(text, Number);

export const levelGame = (index: number): Game => {
  const [text, limit] = LEVEL_DATA[index]!;
  return newGame(digits(text), limit);
};

/** Трудности, которые игрок выбирает сам: от «Начинающего» до «Меги». */
export const TIER_COUNT = POOLS.length;
export const tierSize = (tier: number): number => POOLS[tier]![0]!.length;
export const tierLimit = (tier: number): number => TIER_LIMITS[tier]!;

/** Поле выбранной трудности. После первой сотни идут честные двойники, поэтому поля не кончаются. */
export function freeGame(tier: number, index: number): Game {
  const pool = POOLS[tier]!;
  const base = digits(pool[index % pool.length]!);
  return newGame(index < pool.length ? base : twin(base, `g004-twin-${tier}-${index}`), tierLimit(tier));
}

/** Что за партия: уровень путешествия или поле выбранной трудности. */
export type Mode = { readonly kind: 'level'; readonly index: number } | { readonly kind: 'free'; readonly tier: number; readonly index: number };

export const modeGame = (mode: Mode): Game => (mode.kind === 'level' ? levelGame(mode.index) : freeGame(mode.tier, mode.index));

/** Записанное решение поля, которое быстрому поиску не даётся. Двойник решается теми же ходами. */
export function modeRoute(mode: Mode): Move[] | null {
  const text = mode.kind === 'free' ? ROUTES[`${mode.tier}-${mode.index % POOLS[mode.tier]!.length}`] : undefined;
  return text ? text.split(' ').map((move) => (move === '+' ? 'add' : (move.split('-').map(Number) as [number, number]))) : null;
}
