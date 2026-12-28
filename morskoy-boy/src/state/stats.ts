import { LEVELS, type Level } from '../engine/robot';

export interface Tally {
  games: number;
  wins: number;
  streak: number;
  /** Меньше всего выстрелов до победы. */
  best: number | null;
}
export interface Stats {
  robot: readonly [Tally, Tally, Tally];
  friend: Tally;
  /** Последняя выбранная трудность. */
  last: Level | null;
}

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

function parseTally(raw: unknown): Tally {
  const { games, wins, streak, best } = (raw ?? {}) as Record<string, unknown>;
  if (!isCount(games) || !isCount(wins) || !isCount(streak) || wins > games || streak > wins) return { games: 0, wins: 0, streak: 0, best: null };
  return { games, wins, streak, best: isCount(best) && best > 0 ? best : null };
}

/** Каждая строка проверяется отдельно: одна испорченная не сбрасывает остальные. */
export function parseStats(raw: unknown): Stats {
  const { robot, friend, last } = (raw ?? {}) as Record<string, unknown>;
  const list = Array.isArray(robot) ? (robot as unknown[]) : [];
  return {
    robot: [parseTally(list[0]), parseTally(list[1]), parseTally(list[2])],
    friend: parseTally(friend),
    last: LEVELS.find((level) => level === last) ?? null,
  };
}

/** `shots` — `null`, если партия кончилась не в бою, а сдачей или обрывом: рекордом она не станет. */
const counted = ({ games, wins, streak, best }: Tally, won: boolean, shots: number | null): Tally => ({
  games: games + 1,
  wins: wins + (won ? 1 : 0),
  streak: won ? streak + 1 : 0,
  best: won && shots !== null ? Math.min(best ?? Infinity, shots) : best,
});

export function recordRobot(stats: Stats, level: Level, won: boolean, shots: number | null): Stats {
  const robot = stats.robot.map((tally, i) => (i === level ? counted(tally, won, shots) : tally)) as unknown as Stats['robot'];
  return { ...stats, robot };
}
export const recordFriend = (stats: Stats, won: boolean, shots: number | null): Stats => ({ ...stats, friend: counted(stats.friend, won, shots) });
