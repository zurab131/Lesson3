import { isDay } from './days';
import type { LevelResult } from './progress';

/** Решённые задачи дня. Пропущенный день можно решить позже, он ничего не отнимает. */
export type DailyLog = Readonly<Record<string, LevelResult>>;

/** Раньше этого дня задач не было. */
export const FIRST_DAILY = '2026-12-01';

export function recordDaily(log: DailyLog, day: string, ms: number, clean: boolean): DailyLog {
  const old = log[day];
  if (old?.clean && !clean) return log;
  const bestMs = old && old.clean === clean ? Math.min(old.bestMs, ms) : ms;
  return { ...log, [day]: { bestMs, clean } };
}

export function parseDaily(raw: unknown): DailyLog {
  const log: Record<string, LevelResult> = {};
  if (typeof raw !== 'object' || raw === null) return log;
  for (const [day, value] of Object.entries(raw)) {
    const item = value as Partial<LevelResult> | null;
    if (!isDay(day) || typeof item?.bestMs !== 'number' || !Number.isFinite(item.bestMs) || item.bestMs < 0) continue;
    log[day] = { bestMs: item.bestMs, clean: item.clean === true };
  }
  return log;
}
