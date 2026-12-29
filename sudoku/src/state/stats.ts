import { TIER_COUNT } from '../levels';
import type { Free } from './free';

/** Счёт игр одной трудности. Лучшее время хранится вместе с номером поля, в free. */
export interface TierStats {
  played: number;
  won: number;
  streak: number;
}
export interface Stats {
  tiers: readonly TierStats[];
  /** Последняя учтённая партия: один результат не засчитывается дважды даже после сбоя. */
  lastGameId: string | null;
}
const ZERO: TierStats = { played: 0, won: 0, streak: 0 };

/** Победы из прошлых версий, где считали только решённые поля. */
export const firstStats = (free: Free): Stats => ({
  tiers: free.tiers.map(({ solved }) => ({ played: solved, won: solved, streak: 0 })),
  lastGameId: null,
});

export function recordResult(stats: Stats, gameId: string, tier: number, won: boolean): Stats {
  if (stats.lastGameId === gameId) return stats;
  const add = (s: TierStats): TierStats => ({ played: s.played + 1, won: s.won + (won ? 1 : 0), streak: won ? s.streak + 1 : 0 });
  return { tiers: stats.tiers.map((s, i) => (i === tier ? add(s) : s)), lastGameId: gameId };
}

/** Сброс помнит последнюю партию, чтобы она не засчиталась повторно. */
export const resetStats = (stats: Stats): Stats => ({ tiers: stats.tiers.map(() => ZERO), lastGameId: stats.lastGameId });

export const winPercent = ({ played, won }: TierStats): number => (played === 0 ? 0 : Math.round((won / played) * 100));

/** null — статистики ещё не было. */
export function parseStats(raw: unknown): Stats | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { tiers, lastGameId } = raw as Record<string, unknown>;
  const list: unknown[] = Array.isArray(tiers) ? tiers : [];
  const count = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
  return {
    tiers: Array.from({ length: TIER_COUNT }, (_, i) => {
      const { played, won, streak } = (list[i] ?? {}) as Record<string, unknown>;
      return count(played) && count(won) && count(streak) && won <= played && streak <= won ? { played, won, streak } : ZERO;
    }),
    lastGameId: typeof lastGameId === 'string' ? lastGameId : null,
  };
}
