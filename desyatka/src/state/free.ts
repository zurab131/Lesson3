import { TIER_COUNT } from '../levels';

export interface TierRecord {
  /** Номер поля, которое ждёт игрока. */
  next: number;
  solved: number;
  lost: number;
  /** Побед подряд сейчас. */
  streak: number;
  /** Лучшее время без советов и лишних добавлений. */
  bestMs: number | null;
  /** Больше всего очков за партию. Ноль рекордом не бывает. */
  bestScore: number | null;
}
/** Успехи в игре по выбранной трудности, у каждой свои. */
export interface Free {
  /** Какую трудность игрок выбирал последней. */
  last: number | null;
  tiers: readonly TierRecord[];
}

const FRESH: TierRecord = { next: 0, solved: 0, lost: 0, streak: 0, bestMs: null, bestScore: null };

const update = (free: Free, tier: number, change: Partial<TierRecord>): Free => ({
  ...free,
  tiers: free.tiers.map((old, i) => (i === tier ? { ...old, ...change } : old)),
});
const best = (score: number, old: number | null): number | null => (score > 0 ? Math.max(score, old ?? 0) : old);

/** Поле очищено. Повтор уже пройденного поля успехов не прибавляет, но рекорд очков может. */
export function recordWin(free: Free, tier: number, index: number, ms: number, clean: boolean, score: number): Free {
  const old = free.tiers[tier]!;
  const bestScore = best(score, old.bestScore);
  if (old.next !== index) return update(free, tier, { bestScore });
  const bestMs = clean ? Math.min(ms, old.bestMs ?? ms) : old.bestMs;
  return update(free, tier, { next: index + 1, solved: old.solved + 1, streak: old.streak + 1, bestMs, bestScore });
}

/** Игрок закончил партию, когда ходов не осталось. Поле остаётся тем же. */
export function recordLoss(free: Free, tier: number, score: number): Free {
  const old = free.tiers[tier]!;
  return update(free, tier, { lost: old.lost + 1, streak: 0, bestScore: best(score, old.bestScore) });
}

/** Игрок попросил другое поле. */
export const skipFree = (free: Free, tier: number, index: number): Free =>
  update(free, tier, { next: Math.max(free.tiers[tier]!.next, index + 1) });

/** Обнуляет статистику. Какое поле ждёт игрока, помнится: пройденные заново не начинаются. */
export const resetFree = (free: Free): Free => ({ ...free, tiers: free.tiers.map(({ next }) => ({ ...FRESH, next })) });

export const winPercent = ({ solved, lost }: TierRecord): number => (solved === 0 ? 0 : Math.round((100 * solved) / (solved + lost)));

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

export function parseFree(raw: unknown): Free {
  const { last, tiers } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const list: unknown[] = Array.isArray(tiers) ? tiers : [];
  return {
    last: isCount(last) && last < TIER_COUNT ? last : null,
    tiers: Array.from({ length: TIER_COUNT }, (_, i) => {
      const { next, solved, lost, streak, bestMs, bestScore } = (list[i] ?? {}) as Record<string, unknown>;
      if (!isCount(next) || !isCount(solved) || solved > next) return FRESH;
      return {
        next,
        solved,
        lost: isCount(lost) ? lost : 0,
        streak: isCount(streak) && streak <= solved ? streak : 0,
        bestMs: isCount(bestMs) ? bestMs : null,
        bestScore: isCount(bestScore) && bestScore > 0 ? bestScore : null,
      };
    }),
  };
}
