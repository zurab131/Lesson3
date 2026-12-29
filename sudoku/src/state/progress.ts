import { LEVEL_COUNT, PICTURE_COUNT, PICTURE_SIZE } from '../levels';

export interface LevelResult {
  bestMs: number;
  /** Пройден хотя бы раз без советов и ошибок. */
  clean: boolean;
}
export type Progress = Readonly<Record<number, LevelResult>>;

/** Открыты первый непройденный уровень и два за ним, чтобы никто не застрял. */
const OPEN_AHEAD = 3;

export const doneCount = (progress: Progress): number => Object.keys(progress).length;
export const starCount = (progress: Progress): number =>
  Object.values(progress).filter((result) => result.clean).length;

export const isUnlocked = (progress: Progress, index: number): boolean =>
  index in progress || index < doneCount(progress) + OPEN_AHEAD;

/** Какие из пяти частей картины уже открыты. */
export const pictureParts = (progress: Progress, picture: number): boolean[] =>
  Array.from({ length: PICTURE_SIZE }, (_, i) => picture * PICTURE_SIZE + i in progress);
export const isPictureDone = (progress: Progress, picture: number): boolean => pictureParts(progress, picture).every(Boolean);
export const pictureCount = (progress: Progress): number =>
  Array.from({ length: PICTURE_COUNT }, (_, i) => isPictureDone(progress, i)).filter(Boolean).length;

/** Первый непройденный уровень или null, если путешествие закончено. */
export function nextLevel(progress: Progress): number | null {
  for (let i = 0; i < LEVEL_COUNT; i++) if (!(i in progress)) return i;
  return null;
}

/**
 * Чистое прохождение всегда важнее прохождения с помощью или ошибками. Повторный вызов с тем же
 * результатом ничего не меняет.
 */
export function recordLevel(progress: Progress, index: number, ms: number, clean: boolean): Progress {
  const old = progress[index];
  let result: LevelResult = { bestMs: ms, clean };
  if (old && old.clean === clean) result = { bestMs: Math.min(ms, old.bestMs), clean };
  else if (old?.clean) result = old;
  return { ...progress, [index]: result };
}

export function parseProgress(raw: unknown): Progress {
  const result: Record<number, LevelResult> = {};
  if (typeof raw !== 'object' || raw === null) return result;
  for (let i = 0; i < LEVEL_COUNT; i++) {
    const item = (raw as Record<string, unknown>)[i] as Partial<LevelResult> | null | undefined;
    if (typeof item !== 'object' || item === null) continue;
    if (typeof item.bestMs !== 'number' || !Number.isFinite(item.bestMs) || item.bestMs < 0) continue;
    result[i] = { bestMs: item.bestMs, clean: item.clean === true };
  }
  return result;
}
