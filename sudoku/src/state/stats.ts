import type { Difficulty } from '../levels';

/** classic — лучшее время на поле 9×9 из версии 0.1. */
export type Board = Difficulty | 'classic';
const BOARDS: readonly Board[] = ['easy', 'medium', 'hard', 'classic'];

/** Статистика свободной игры. Уровни считаются отдельно, в progress. */
export interface Stats {
  played: number;
  won: number;
  streak: number;
  best: Partial<Record<Board, number>>;
  /** Последняя учтённая партия. Не даёт засчитать один результат дважды, даже после сбоя. */
  lastGameId: string | null;
}

export const EMPTY_STATS: Readonly<Stats> = {
  played: 0,
  won: 0,
  streak: 0,
  best: {},
  lastGameId: null,
};

export interface Result {
  gameId: string;
  board: Board;
  won: boolean;
  elapsedMs: number;
  /** Без советов: только такая победа ставит рекорд. */
  clean: boolean;
}

/** Победа с подсказками засчитывается, но рекордом времени не становится. */
export function recordResult(stats: Stats, r: Result): Stats {
  if (stats.lastGameId === r.gameId) return stats;
  const old = stats.best[r.board];
  const record = r.won && r.clean && (old === undefined || r.elapsedMs < old);
  return {
    played: stats.played + 1,
    won: stats.won + (r.won ? 1 : 0),
    streak: r.won ? stats.streak + 1 : 0,
    best: record ? { ...stats.best, [r.board]: r.elapsedMs } : stats.best,
    lastGameId: r.gameId,
  };
}

/** Сброс помнит последнюю партию, чтобы она не засчиталась повторно. */
export function resetStats(stats: Stats): Stats {
  return { ...EMPTY_STATS, lastGameId: stats.lastGameId };
}

export function winPercent(stats: Stats): number {
  return stats.played === 0 ? 0 : Math.round((stats.won / stats.played) * 100);
}

export function parseStats(raw: unknown): Stats {
  if (typeof raw !== 'object' || raw === null) return { ...EMPTY_STATS };
  const s = raw as Record<string, unknown>;
  const count = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
  const { played, won, streak, lastGameId } = s;
  if (!count(played) || !count(won) || !count(streak) || won > played || streak > won) {
    return { ...EMPTY_STATS };
  }
  // В версии 0.1 было одно поле и одно число bestMs.
  const saved = (s.best ?? { classic: s.bestMs }) as Record<string, unknown>;
  const best: Stats['best'] = {};
  for (const board of BOARDS) {
    const ms = saved[board];
    if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0) best[board] = ms;
  }
  return { played, won, streak, best, lastGameId: typeof lastGameId === 'string' ? lastGameId : null };
}
