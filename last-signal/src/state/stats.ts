import { DIFFICULTIES, type Difficulty } from '../levels';

/** Статистика свободной игры. Путешествие и задачи дня считаются отдельно. */
export interface Tally {
  played: number;
  won: number;
  /** Побед подряд. Прерывает только поле, оставленное ради нового. */
  streak: number;
  bestMs: number | null;
}
export interface Stats {
  by: Partial<Record<Difficulty, Tally>>;
  /** Последняя учтённая партия: один результат не считается дважды, даже после сбоя. */
  lastGameId: string | null;
}
export const NO_GAMES: Readonly<Tally> = { played: 0, won: 0, streak: 0, bestMs: null };
export const EMPTY_STATS: Readonly<Stats> = { by: {}, lastGameId: null };

export interface Result {
  gameId: string;
  difficulty: Difficulty;
  won: boolean;
  elapsedMs: number;
  /** Без советов: только такая победа ставит рекорд. */
  clean: boolean;
}

export function recordResult(stats: Stats, r: Result): Stats {
  if (stats.lastGameId === r.gameId) return stats;
  const old = stats.by[r.difficulty] ?? NO_GAMES;
  const better = r.won && r.clean && (old.bestMs === null || r.elapsedMs < old.bestMs);
  const tally: Tally = {
    played: old.played + 1,
    won: old.won + (r.won ? 1 : 0),
    streak: r.won ? old.streak + 1 : 0,
    bestMs: better ? r.elapsedMs : old.bestMs,
  };
  return { by: { ...stats.by, [r.difficulty]: tally }, lastGameId: r.gameId };
}

export const playedCount = (stats: Stats): number => Object.values(stats.by).reduce((sum, t) => sum + t.played, 0);
export const winPercent = ({ played, won }: Tally): number => (played === 0 ? 0 : Math.round((won / played) * 100));
export const resetStats = (stats: Stats): Stats => ({ by: {}, lastGameId: stats.lastGameId });

export function parseStats(raw: unknown): Stats {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as { by?: Record<string, unknown>; lastGameId?: unknown };
  const by: Stats['by'] = {};
  const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
  for (const d of DIFFICULTIES) {
    const t = s.by?.[d] as Partial<Tally> | undefined;
    if (!t || !isCount(t.played) || !isCount(t.won) || !isCount(t.streak) || t.won > t.played || t.streak > t.won) continue;
    const bestMs = typeof t.bestMs === 'number' && Number.isFinite(t.bestMs) && t.bestMs >= 0 ? t.bestMs : null;
    by[d] = { played: t.played, won: t.won, streak: t.streak, bestMs };
  }
  return { by, lastGameId: typeof s.lastGameId === 'string' ? s.lastGameId : null };
}

/** Сколько полей каждой трудности уже начато: с этого номера берётся следующее. */
export type FreeCount = Readonly<Partial<Record<Difficulty, number>>>;
export function parseFree(raw: unknown): FreeCount {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(DIFFICULTIES.filter((d) => Number.isSafeInteger(s[d]) && (s[d] as number) >= 0).map((d) => [d, s[d]]));
}
