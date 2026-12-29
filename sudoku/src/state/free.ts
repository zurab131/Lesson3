import { TIER_COUNT } from '../levels';

export interface TierRecord {
  /** Номер поля, которое ждёт игрока. */
  next: number;
  solved: number;
  /** Лучшее время без советов и ошибок. */
  bestMs: number | null;
}
/** Успехи в игре по выбранной трудности. */
export interface Free {
  /** Какую трудность игрок выбирал последней. */
  last: number | null;
  tiers: readonly TierRecord[];
}

const FRESH: TierRecord = { next: 0, solved: 0, bestMs: null };

const update = (free: Free, tier: number, record: TierRecord): Free => ({
  ...free,
  tiers: free.tiers.map((old, i) => (i === tier ? record : old)),
});

/** Поле решено. Повтор уже решённого поля ничего не меняет. */
export function recordFree(free: Free, tier: number, index: number, ms: number, clean: boolean): Free {
  const old = free.tiers[tier]!;
  if (old.next !== index) return free;
  const bestMs = clean ? Math.min(ms, old.bestMs ?? ms) : old.bestMs;
  return update(free, tier, { next: index + 1, solved: old.solved + 1, bestMs });
}

/** Игрок попросил другое поле. */
export function skipFree(free: Free, tier: number, index: number): Free {
  const old = free.tiers[tier]!;
  return update(free, tier, { ...old, next: Math.max(old.next, index + 1) });
}

/** Сброс статистики: очередь полей остаётся, чтобы решённые не повторялись. */
export const forgetTimes = (free: Free): Free => ({ ...free, tiers: free.tiers.map(({ next }) => ({ next, solved: 0, bestMs: null })) });

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

export function parseFree(raw: unknown): Free {
  const { last, tiers } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const list: unknown[] = Array.isArray(tiers) ? tiers : [];
  return {
    last: isCount(last) && last < TIER_COUNT ? last : null,
    tiers: Array.from({ length: TIER_COUNT }, (_, i) => {
      const { next, solved, bestMs } = (list[i] ?? {}) as Record<string, unknown>;
      if (!isCount(next) || !isCount(solved) || solved > next) return FRESH;
      return { next, solved, bestMs: isCount(bestMs) ? bestMs : null };
    }),
  };
}
