import { newGame, type Game, type Move } from '../engine/game';
import { LEVEL_DATA } from './data';
import { daysBetween } from './days';
import { POOLS, TIER_LIMITS } from './pools';
import { ROUTES } from './routes';
import { twin } from './shuffle';

export const LEVEL_COUNT = LEVEL_DATA.length;

/** С какого уровня, считая с нуля, начинается каждая глава. */
export const CHAPTERS: readonly number[] = [0, 10, 20, 30, 45, 60, 75, 90];

/** За каждые пять уровней открывается одна картина. */
export const PICTURE_SIZE = 5;
export const PICTURE_COUNT = LEVEL_COUNT / PICTURE_SIZE;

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

/** Раньше этого дня задач не было. */
export const FIRST_DAILY = '2026-12-01';
/** Задача дня — двойник поля «Стандартного». */
const DAILY_TIER = 2;
/** Соседние дни берут далёкие поля, за сто дней образец не повторяется. */
const dailyField = (day: string): number => (Math.max(0, daysBetween(FIRST_DAILY, day)) * 37 + 11) % POOLS[DAILY_TIER]!.length;
/** Одна и та же дата даёт одно и то же поле на любом телефоне. Новый способ создания получит новый номер. */
export const dailyGame = (day: string): Game =>
  newGame(twin(digits(POOLS[DAILY_TIER]![dailyField(day)]!), `g004-daily-1-${day}`), tierLimit(DAILY_TIER));

/** Что за партия: уровень путешествия, поле выбранной трудности или задача дня. */
export type Mode =
  | { readonly kind: 'level'; readonly index: number }
  | { readonly kind: 'free'; readonly tier: number; readonly index: number }
  | { readonly kind: 'daily'; readonly day: string };

export const modeGame = (mode: Mode): Game =>
  mode.kind === 'level' ? levelGame(mode.index) : mode.kind === 'daily' ? dailyGame(mode.day) : freeGame(mode.tier, mode.index);

function routeKey(mode: Mode): string {
  if (mode.kind === 'level') return `level-${mode.index}`;
  if (mode.kind === 'daily') return `${DAILY_TIER}-${dailyField(mode.day)}`;
  return `${mode.tier}-${mode.index % POOLS[mode.tier]!.length}`;
}

/** Записанное решение поля, которое быстрому поиску не даётся. Двойник решается теми же ходами. */
export function modeRoute(mode: Mode): Move[] | null {
  const text = ROUTES[routeKey(mode)];
  return text ? text.split(' ').map((move) => (move === '+' ? 'add' : (move.split('-').map(Number) as [number, number]))) : null;
}
