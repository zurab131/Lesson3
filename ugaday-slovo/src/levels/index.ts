import { createRandom, randomBelow } from '../engine/prng';
import { lettersOf, type Puzzle } from '../engine/game';
import type { Lang } from '../words';
import { DAILY, JOURNEY, POOLS } from './data';
import { daysBetween } from './days';

export const LEVEL_COUNT = 100;
/** С какого уровня, считая с нуля, начинается каждая глава. */
export const CHAPTERS: readonly number[] = [0, 10, 20, 30, 45, 60, 75, 90];
/** За каждые пять уровней открывается одна картина. */
export const PICTURE_SIZE = 5;
export const PICTURE_COUNT = LEVEL_COUNT / PICTURE_SIZE;

/** Четыре трудности: сколько букв открыто сразу и видна ли туманная подсказка. */
export const TIERS = [
  { opened: 2, clues: 1 },
  { opened: 1, clues: 1 },
  { opened: 0, clues: 1 },
  { opened: 0, clues: 0 },
] as const;
export const TIER_COUNT = TIERS.length;

/** Помощь в путешествии убывает: две буквы, одна, ни одной, а в последней главе и подсказки сразу нет. */
const helpAt = (level: number): (typeof TIERS)[number] => TIERS[level < 10 ? 0 : level < 30 ? 1 : level < 90 ? 2 : 3]!;

/** Открывает первую и последнюю буквы, но угадать всегда остаётся не меньше двух. */
export function makePuzzle(word: string, { opened, clues }: { opened: number; clues: number }): Puzzle {
  const letters = lettersOf(word);
  const wish = [...new Set([word[0]!, word[word.length - 1]!])].slice(0, opened);
  return { word, opened: wish.slice(0, Math.max(0, letters.length - 2)), clues };
}

const list = (text: string): string[] => text.split(' ');
export const poolOf = (lang: Lang, tier: number): string[] => list(POOLS[lang][tier]!);
export const journeyWords = (lang: Lang): string[] => list(JOURNEY[lang]);

export const levelPuzzle = (lang: Lang, index: number): Puzzle => makePuzzle(journeyWords(lang)[index]!, helpAt(index));

/**
 * Слово выбранной трудности. Пока не пройден весь набор, слова не повторяются.
 * Следующий круг перемешан заново, но слова с конца прошлого круга в его начало не попадают.
 */
export function freePuzzle(lang: Lang, tier: number, index: number): Puzzle {
  const pool = poolOf(lang, tier);
  const [round, place] = [Math.floor(index / pool.length), index % pool.length];
  if (round === 0) return makePuzzle(pool[place]!, TIERS[tier]!);
  const half = Math.floor(pool.length / 2);
  const second = place >= half;
  const part = second ? pool.slice(half) : pool.slice(0, half);
  const random = createRandom(`g006-${lang}-${tier}-${round}-${second}`);
  for (let i = part.length - 1; i > 0; i--) {
    const j = randomBelow(random, i + 1);
    [part[i], part[j]] = [part[j]!, part[i]!];
  }
  return makePuzzle(part[second ? place - half : place]!, TIERS[tier]!);
}

/** Раньше этого дня задач не было. */
export const FIRST_DAILY = '2026-12-01';
/** Соседние дни берут далёкие слова. Повтор придёт только через сотни дней. */
export function dailyPuzzle(lang: Lang, day: string): Puzzle {
  const words = list(DAILY[lang]);
  return makePuzzle(words[Math.max(0, daysBetween(FIRST_DAILY, day)) % words.length]!, TIERS[1]);
}

/** Что за партия: уровень путешествия, слово выбранной трудности или задача дня. */
export type Mode =
  | { readonly kind: 'level'; readonly index: number }
  | { readonly kind: 'free'; readonly tier: number; readonly index: number }
  | { readonly kind: 'daily'; readonly day: string };

export const modePuzzle = (lang: Lang, mode: Mode): Puzzle =>
  mode.kind === 'level' ? levelPuzzle(lang, mode.index) : mode.kind === 'daily' ? dailyPuzzle(lang, mode.day) : freePuzzle(lang, mode.tier, mode.index);
