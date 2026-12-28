import { parseFleet } from '../engine/fleet';
import { replay } from '../engine/match';
import { LEVELS, type Level } from '../engine/robot';
import type { Ticket } from '../net/client';
import { isCode } from '../net/protocol';
import type { SavedDuel } from './duel';
import { IDLE_LIMIT_MS } from './stopwatch';

export const SAVE_VERSION = 1;

/** Пишутся расстановки и ходы. Всё остальное получается из них. */
export function serializeDuel({ match, ...rest }: SavedDuel): string {
  const { fleets, first, moves } = match;
  return JSON.stringify({ v: SAVE_VERSION, fleets, first, moves, ...rest });
}

/** Возвращает `null`, если запись повреждена или ходы не по правилам. */
export function parseDuel(raw: unknown): SavedDuel | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { v, fleets, first, moves, level, id, elapsedMs, idleMs } = raw as Record<string, unknown>;
  if (v !== SAVE_VERSION || !Array.isArray(fleets) || fleets.length !== 2 || !Array.isArray(moves)) return null;
  const [mine, theirs] = [parseFleet(fleets[0]), parseFleet(fleets[1])];
  if (!mine || !theirs || (first !== 0 && first !== 1)) return null;
  if (!LEVELS.includes(level as Level) || typeof id !== 'string') return null;
  const match = replay([mine, theirs], first, moves);
  if (!match) return null;
  if (typeof elapsedMs !== 'number' || !(elapsedMs >= 0 && Number.isFinite(elapsedMs))) return null;
  if (idleMs === null ? elapsedMs > 0 || moves.length > 0 : !(typeof idleMs === 'number' && idleMs >= 0 && idleMs <= IDLE_LIMIT_MS)) return null;
  return { match, level: level as Level, id, elapsedMs, idleMs: idleMs as number | null };
}

export function parseTicket(raw: unknown): Ticket | null {
  const { code, token } = (raw ?? {}) as Record<string, unknown>;
  return isCode(code) && typeof token === 'string' && token.length > 0 ? { code, token } : null;
}
