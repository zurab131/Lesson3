import { daysBetween, isDay } from './days';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Цели бронзы, серебра и золота. Уже полученная медаль не отнимается никогда.
 * Игра без перерыва награждается не дольше часа: дальше медалей нет намеренно.
 */
export const GOALS = {
  wins: [10, 50, 200],
  streak: [3, 7, 15],
  days: [3, 7, 30],
  daily: [5, 20, 60],
  stars: [10, 40, 100],
  sitting: [20 * MINUTE, 40 * MINUTE, HOUR],
  hours: [HOUR, 10 * HOUR, 50 * HOUR],
  // Меньше всего выстрелов до победы над роботом: у каждой силы своя мерка.
  beginner: [62, 52, 44],
  standard: [58, 48, 41],
  expert: [54, 45, 38],
} as const satisfies Record<string, readonly [number, number, number]>;

export type MedalId = keyof typeof GOALS;
export const MEDALS = Object.keys(GOALS) as MedalId[];
export const MEDAL_TOTAL = MEDALS.length * 3;
/** Меткость против роботов: выстрелов меньше — лучше. */
export const AIMS = ['beginner', 'standard', 'expert'] as const;
export type Aim = (typeof AIMS)[number];
export const isAim = (id: MedalId): id is Aim => (AIMS as readonly string[]).includes(id);

export interface Awards {
  wins: number;
  streak: number;
  bestStreak: number;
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
  day: string;
}

export function recordOutcome(a: Awards, o: Outcome): Awards {
  if (a.lastResult === o.resultId) return a;
  const streak = o.won ? a.streak + 1 : 0;
  const gap = a.lastDay === null ? null : daysBetween(a.lastDay, o.day);
  const days = gap === 0 ? a.days : gap === 1 ? a.days + 1 : 1;
  return {
    ...a,
    wins: a.wins + (o.won ? 1 : 0),
    streak,
    bestStreak: Math.max(a.bestStreak, streak),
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
  /** Лучшие победы над роботом по силам. */
  aims: readonly (number | null)[];
}

/** Нынешнее значение для медали. У меткости undefined, пока нет ни одной победы. */
export function medalValue(a: Awards, id: MedalId, c: Collected): number | undefined {
  if (isAim(id)) return c.aims[AIMS.indexOf(id)] ?? undefined;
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
  return GOALS[id].filter((goal) => (isAim(id) ? value <= goal : value >= goal)).length;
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
  return Math.min(1, isAim(id) ? goal / value : value / goal);
}

/** Самая близкая следующая медаль. Меткость не предлагаем: она зависит и от удачи. */
export function nearestMedal(a: Awards, c: Collected): MedalId | null {
  let nearest: MedalId | null = null;
  let best = 0;
  for (const id of MEDALS) {
    if (isAim(id) || tierOf(a, id) === 3) continue;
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
  const tiers: Awards['tiers'] = {};
  for (const id of MEDALS) if (count(map(s.tiers)[id]) > 0) tiers[id] = Math.min(3, count(map(s.tiers)[id]));
  return {
    wins: count(s.wins),
    streak: count(s.streak),
    bestStreak: count(s.bestStreak),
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
