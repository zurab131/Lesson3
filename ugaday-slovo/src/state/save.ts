import { hintsUsed, replay, type Game, type Move } from '../engine/game';
import { FIRST_DAILY, LEVEL_COUNT, modePuzzle, TIER_COUNT, type Mode } from '../levels';
import { isDay } from '../levels/days';
import type { Lang } from '../words';
import { FREE_HINTS } from '../canon/rules';
import { IDLE_LIMIT_MS, type Ticket } from './session';

/** 2: метка ролика, начатого перед закрытием игры. Партии версии 1 открываются как прежде. */
export const SAVE_VERSION = 2;

export interface SavedGame {
  game: Game;
  lang: Lang;
  mode: Mode;
  /** Своя метка каждой партии. */
  id: string;
  hintExtra: number;
  /** Ролик, который смотрели в момент записи. Награды по нему нет, сам он не запускается. */
  pending: Ticket | null;
  elapsedMs: number;
  /** Время с последнего хода; `null` — ходов не было. */
  idleMs: number | null;
}

/** Пишутся только слово и ходы. Открытые буквы и попытки получаются из них. */
export function serializeGame({ game, ...rest }: SavedGame): string {
  const { puzzle, extra, moves } = game;
  return JSON.stringify({ v: SAVE_VERSION, word: puzzle.word, extra, moves, ...rest });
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

const isMove = (v: unknown): v is Move => typeof v === 'string' && /^(\?|!?[A-ZА-Я])$/.test(v);

/** Испорченная метка ролика партии не портит. */
function parseTicket(raw: unknown): Ticket | null {
  const { id, game, prize, after } = (raw ?? {}) as Record<string, unknown>;
  if (typeof id !== 'string' || typeof game !== 'string' || !isCount(after)) return null;
  return prize === 'continue_game' || prize === 'extra_hint' ? { id, game, prize, after } : null;
}

function validate(raw: unknown): SavedGame | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const s = raw as Record<string, unknown>;
  const { lang } = s;
  const mode = parseMode(s.mode);
  if ((s.v !== 1 && s.v !== SAVE_VERSION) || typeof s.id !== 'string' || !mode || (lang !== 'ru' && lang !== 'en')) return null;

  const puzzle = modePuzzle(lang, mode);
  if (s.word !== puzzle.word) return null;
  if (!isCount(s.extra) || !Array.isArray(s.moves) || !s.moves.every(isMove)) return null;
  const game = replay(puzzle, s.extra, s.moves);
  if (!game) return null;

  const { hintExtra, elapsedMs, idleMs } = s;
  if (!isCount(hintExtra) || hintsUsed(game) > FREE_HINTS + hintExtra) return null;
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  if (idleMs === null) {
    if (elapsedMs > 0 || s.moves.length > 0) return null;
  } else if (typeof idleMs !== 'number' || !(idleMs >= 0 && idleMs <= IDLE_LIMIT_MS)) return null;
  return { game, lang, mode, id: s.id, hintExtra, pending: parseTicket(s.pending), elapsedMs, idleMs };
}
