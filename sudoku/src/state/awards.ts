import { daysBetween, isDay } from '../levels/days';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Цели бронзы, серебра и золота. Уже полученная медаль не отнимается никогда.
 * Игра без перерыва награждается не дольше часа: дальше медалей нет намеренно.
 */
export const GOALS = {
  beginner: [12 * MINUTE, 8 * MINUTE, 5 * MINUTE],
  learner: [12 * MINUTE, 8 * MINUTE, 5 * MINUTE],
  standard: [20 * MINUTE, 14 * MINUTE, 9 * MINUTE],
  master: [35 * MINUTE, 25 * MINUTE, 15 * MINUTE],
  mega: [35 * MINUTE, 25 * MINUTE, 15 * MINUTE],
  wins: [10, 50, 200],
  streak: [3, 7, 15],
  days: [3, 7, 30],
  daily: [5, 20, 60],
  stars: [10, 40, 100],
  sitting: [20 * MINUTE, 40 * MINUTE, HOUR],
  hours: [HOUR, 10 * HOUR, 50 * HOUR],
} as const satisfies Record<string, readonly [number, number, number]>;

/** Медали за скорость, по трудностям. */
export const SPEEDS = ['beginner', 'learner', 'standard', 'master', 'mega'] as const;
export type Speed = (typeof SPEEDS)[number];
export type MedalId = keyof typeof GOALS;
export const MEDALS = Object.keys(GOALS) as MedalId[];
export const MEDAL_TOTAL = MEDALS.length * 3;
/** Для скорости меньше — лучше. */
export const isSpeed = (id: MedalId): id is Speed => (SPEEDS as readonly string[]).includes(id);

export interface Awards {
  wins: number;
  streak: number;
  bestStreak: number;
  best: Partial<Record<Speed, number>>;
  lastDay: string | null;
  days: number;
  bestDays: number;
  playMs: number;
  sittingMs: number;
  bestSittingMs: number;
  /** Время последней игры по часам телефона, мс. */
  lastPlayAt: number;
  /** Последний учтённый итог, чтобы не засчитать его дважды после сбоя. */
  lastResult: string | null;
  tiers: Partial<Record<MedalId, number>>;
}

export const EMPTY_AWARDS: Readonly<Awards> = {
  wins: 0,
  streak: 0,
  bestStreak: 0,
  best: {},
  lastDay: null,
  days: 0,
  bestDays: 0,
  playMs: 0,
  sittingMs: 0,
  bestSittingMs: 0,
  lastPlayAt: 0,
  lastResult: null,
  tiers: {},
};

/** Перерыв длиннее этого начинает новый отсчёт игры без остановки. */
const BREAK_MS = 5 * MINUTE;

export interface Outcome {
  resultId: string;
  won: boolean;
  /** Трудность, если рекорд скорости может пойти в зачёт. */
  board: Speed | null;
  elapsedMs: number;
  day: string;
}

export function recordOutcome(a: Awards, o: Outcome): Awards {
  if (a.lastResult === o.resultId) return a;
  const streak = o.won ? a.streak + 1 : 0;
  const gap = a.lastDay === null ? null : daysBetween(a.lastDay, o.day);
  const days = gap === 0 ? a.days : gap === 1 ? a.days + 1 : 1;
  const old = o.board && a.best[o.board];
  const faster = o.won && o.board && (old === null || old === undefined || o.elapsedMs < old);
  return {
    ...a,
    wins: a.wins + (o.won ? 1 : 0),
    streak,
    bestStreak: Math.max(a.bestStreak, streak),
    best: faster ? { ...a.best, [o.board!]: o.elapsedMs } : a.best,
    lastDay: o.day,
    days,
    bestDays: Math.max(a.bestDays, days),
    lastResult: o.resultId,
  };
}

/** Добавляет время, когда игрок действительно играл. */
export function addPlay(a: Awards, ms: number, now: number): Awards {
  const pause = now - a.lastPlayAt;
  const sittingMs = (pause < 0 || pause > BREAK_MS ? 0 : a.sittingMs) + ms;
  return {
    ...a,
    playMs: a.playMs + ms,
    sittingMs,
    bestSittingMs: Math.max(a.bestSittingMs, sittingMs),
    lastPlayAt: now,
  };
}

/** Дни подряд на сегодня: серия жива, если последняя игра была сегодня или вчера. */
export function currentDays(a: Awards, today: string): number {
  if (a.lastDay === null) return 0;
  const gap = daysBetween(a.lastDay, today);
  return gap === 0 || gap === 1 ? a.days : 0;
}

export interface Collected {
  stars: number;
  daily: number;
}

/** Нынешнее значение для медали. У скорости undefined, пока нет ни одной победы. */
export function medalValue(a: Awards, id: MedalId, c: Collected): number | undefined {
  if (isSpeed(id)) return a.best[id];
  switch (id) {
    case 'wins': return a.wins;
    case 'streak': return a.bestStreak;
    case 'days': return a.bestDays;
    case 'daily': return c.daily;
    case 'stars': return c.stars;
    case 'sitting': return a.bestSittingMs;
    case 'hours': return a.playMs;
  }
}

function earnedTier(a: Awards, id: MedalId, c: Collected): number {
  const value = medalValue(a, id, c);
  if (value === undefined) return 0;
  return GOALS[id].filter((goal) => (isSpeed(id) ? value <= goal : value >= goal)).length;
}

export const tierOf = (a: Awards, id: MedalId): number => a.tiers[id] ?? 0;
export const medalCount = (a: Awards): number => MEDALS.reduce((sum, id) => sum + tierOf(a, id), 0);

/** Вручает заслуженное и сообщает, что нового. */
export function settle(a: Awards, c: Collected): { awards: Awards; fresh: MedalId[] } {
  const fresh = MEDALS.filter((id) => earnedTier(a, id, c) > tierOf(a, id));
  if (fresh.length === 0) return { awards: a, fresh };
  const tiers = { ...a.tiers };
  for (const id of fresh) tiers[id] = earnedTier(a, id, c);
  return { awards: { ...a, tiers }, fresh };
}

/** Доля пути к следующей ступени, 0..1. */
export function medalProgress(a: Awards, id: MedalId, c: Collected): number {
  const goal = GOALS[id][tierOf(a, id)];
  const value = medalValue(a, id, c);
  if (goal === undefined) return 1;
  if (value === undefined) return 0;
  return Math.min(1, isSpeed(id) ? goal / value : value / goal);
}

/** Самая близкая следующая медаль. Скорость не предлагаем, чтобы не торопить. */
export function nearestMedal(a: Awards, c: Collected): MedalId | null {
  let nearest: MedalId | null = null;
  let best = 0;
  for (const id of MEDALS) {
    if (isSpeed(id) || tierOf(a, id) === 3) continue;
    const progress = medalProgress(a, id, c);
    if (progress > best) [nearest, best] = [id, progress];
  }
  return nearest;
}

export function parseAwards(raw: unknown): Awards | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const s = raw as Record<string, unknown>;
  const number = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  const count = (v: unknown): number => Math.floor(number(v));
  const map = (v: unknown) => (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  const best: Awards['best'] = {};
  for (const d of SPEEDS) if (number(map(s.best)[d]) > 0) best[d] = number(map(s.best)[d]);
  const tiers: Awards['tiers'] = {};
  for (const id of MEDALS) if (count(map(s.tiers)[id]) > 0) tiers[id] = Math.min(3, count(map(s.tiers)[id]));
  return {
    wins: count(s.wins),
    streak: count(s.streak),
    bestStreak: count(s.bestStreak),
    best,
    lastDay: isDay(s.lastDay) ? s.lastDay : null,
    days: count(s.days),
    bestDays: count(s.bestDays),
    playMs: number(s.playMs),
    sittingMs: number(s.sittingMs),
    bestSittingMs: number(s.bestSittingMs),
    lastPlayAt: number(s.lastPlayAt),
    lastResult: typeof s.lastResult === 'string' ? s.lastResult : null,
    tiers,
  };
}
