import { TIER_COUNT } from '../levels';

export interface TierRecord {
  /** Номер слова, которое ждёт игрока. */
  next: number;
  solved: number;
  lost: number;
  /** Побед подряд сейчас. */
  streak: number;
  /** Лучшее время без советов и стёртых палочек. */
  bestMs: number | null;
}
/** Успехи в игре по выбранной трудности, у каждой свои. */
export interface Free {
  /** Какую трудность игрок выбирал последней. */
  last: number | null;
  tiers: readonly TierRecord[];
}

const FRESH: TierRecord = { next: 0, solved: 0, lost: 0, streak: 0, bestMs: null };

const update = (free: Free, tier: number, change: Partial<TierRecord>): Free => ({
  ...free,
  tiers: free.tiers.map((old, i) => (i === tier ? { ...old, ...change } : old)),
});

/** Слово угадано. Повтор уже пройденного слова успехов не прибавляет. */
export function recordWin(free: Free, tier: number, index: number, ms: number, clean: boolean): Free {
  const old = free.tiers[tier]!;
  if (old.next !== index) return free;
  const bestMs = clean ? Math.min(ms, old.bestMs ?? ms) : old.bestMs;
  return update(free, tier, { next: index + 1, solved: old.solved + 1, streak: old.streak + 1, bestMs });
}

/** Рисунок закончен. Слово показано, поэтому дальше ждёт следующее. */
export function recordLoss(free: Free, tier: number, index: number): Free {
  const old = free.tiers[tier]!;
  if (old.next !== index) return free;
  return update(free, tier, { next: index + 1, lost: old.lost + 1, streak: 0 });
}

/** Игрок попросил другое слово. */
export const skipFree = (free: Free, tier: number, index: number): Free =>
  update(free, tier, { next: Math.max(free.tiers[tier]!.next, index + 1) });

/** Обнуляет статистику. Какое слово ждёт игрока, помнится: пройденные заново не начинаются. */
export const resetFree = (free: Free): Free => ({ ...free, tiers: free.tiers.map(({ next }) => ({ ...FRESH, next })) });

export const winPercent = ({ solved, lost }: TierRecord): number => (solved === 0 ? 0 : Math.round((100 * solved) / (solved + lost)));

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

export function parseFree(raw: unknown): Free {
  const { last, tiers } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const list: unknown[] = Array.isArray(tiers) ? tiers : [];
  return {
    last: isCount(last) && last < TIER_COUNT ? last : null,
    tiers: Array.from({ length: TIER_COUNT }, (_, i) => {
      const { next, solved, lost, streak, bestMs } = (list[i] ?? {}) as Record<string, unknown>;
      if (!isCount(next) || !isCount(solved) || solved > next) return FRESH;
      return {
        next,
        solved,
        lost: isCount(lost) ? lost : 0,
        streak: isCount(streak) && streak <= solved ? streak : 0,
        bestMs: isCount(bestMs) ? bestMs : null,
      };
    }),
  };
}
