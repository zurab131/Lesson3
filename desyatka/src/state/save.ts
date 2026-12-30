import { replay, type Game, type Move } from '../engine/game';
import { FIRST_DAILY, LEVEL_COUNT, modeGame, TIER_COUNT, type Mode } from '../levels';
import { isDay } from '../levels/days';
import { FREE_HINTS } from '../canon/rules';
import { IDLE_LIMIT_MS } from './session';

export const SAVE_VERSION = 1;

export interface SavedGame {
  game: Game;
  mode: Mode;
  /** Своя метка каждой партии. */
  id: string;
  hints: number;
  hintExtra: number;
  /** Номера выданных наград. */
  grants: string[];
  hintAt: string;
  selected: number | null;
  elapsedMs: number;
  /** Время с последнего хода; `null` — ходов не было. */
  idleMs: number | null;
}

/** Пишутся только начальное поле и ходы. Само поле, очки и добавления получаются из них. */
export function serializeGame({ game, ...rest }: SavedGame): string {
  const { start, extra, moves } = game;
  return JSON.stringify({ v: SAVE_VERSION, start: start.join(''), extra, moves, ...rest });
}

/** Возвращает null, если данные повреждены или ходы не по правилам. */
export function parseGame(text: string): SavedGame | null {
  try {
    return validate(JSON.parse(text));
  } catch {
    return null;
  }
}

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

function parseMode(raw: unknown): Mode | null {
  const { kind, tier, index, day } = (raw ?? {}) as Record<string, unknown>;
  if (kind === 'daily') return isDay(day) && day >= FIRST_DAILY ? { kind, day } : null;
  if (!isCount(index)) return null;
  if (kind === 'level') return index < LEVEL_COUNT ? { kind, index } : null;
  if (kind === 'free') return isCount(tier) && tier < TIER_COUNT ? { kind, tier, index } : null;
  return null;
}

const isMove = (v: unknown): v is Move =>
  v === 'add' || (Array.isArray(v) && v.length === 2 && isCount(v[0]) && isCount(v[1]) && v[0] < v[1]);

function validate(raw: unknown): SavedGame | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const s = raw as Record<string, unknown>;
  const mode = parseMode(s.mode);
  if (s.v !== SAVE_VERSION || typeof s.id !== 'string' || !mode) return null;

  const fresh = modeGame(mode);
  if (s.start !== fresh.start.join('')) return null;
  if (!isCount(s.extra) || !Array.isArray(s.moves) || !s.moves.every(isMove)) return null;
  const game = replay(fresh.start, fresh.limit, s.extra, s.moves);
  if (!game || (s.extra > 0 && s.moves.length === 0 && s.idleMs === null)) return null;

  const { hints, hintExtra, hintAt, selected, elapsedMs, idleMs } = s;
  // До версии 0.6.0 номеров не было.
  const grants = s.grants ?? [];
  if (!Array.isArray(grants) || !grants.every((id) => typeof id === 'string')) return null;
  if (!isCount(hints) || !isCount(hintExtra) || hints > FREE_HINTS + hintExtra) return null;
  if (typeof hintAt !== 'string') return null;
  if (selected !== null && !(isCount(selected) && game.board[selected])) return null;
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  if (idleMs === null) {
    if (elapsedMs > 0 || hints > 0 || s.moves.length > 0) return null;
  } else if (typeof idleMs !== 'number' || !(idleMs >= 0 && idleMs <= IDLE_LIMIT_MS)) return null;
  return { game, mode, id: s.id, hints, hintExtra, grants, hintAt, selected, elapsedMs, idleMs };
}
