import { HEARTS, type Before, type Game } from '../engine/game';
import { allDigits, formatGrid, parseGrid } from '../engine/grid';
import { FREE_HINTS, IDLE_LIMIT_MS } from './session';
import { LEVEL_COUNT, modeGame, TIER_COUNT, type Mode } from '../levels';

/**
 * Вторая версия добавила партии выбранной трудности. Третья — предложение рекламы уже на третьей ошибке.
 * Четвёртая — продолжения без ограничения и время без ходов. Прежние записи читаются.
 */
export const SAVE_VERSION = 4;
/** До четвёртой версии шестая ошибка заканчивала игру. */
const OLD_LIMIT = 6;

export interface SavedGame {
  game: Game;
  mode: Mode;
  /** Своя метка каждой партии. */
  id: string;
  hints: number;
  hintExtra: number;
  hintAt: string;
  /** Игрок попросил заполнить заметки. */
  filled: boolean;
  elapsedMs: number;
  /** Время с последнего хода; `null` — ходов не было. */
  idleMs: number | null;
}

/** Решения в сохранении нет: его находит решатель. */
export function serializeGame({ game, mode, id, hints, hintExtra, hintAt, filled, elapsedMs, idleMs }: SavedGame): string {
  return JSON.stringify({
    v: SAVE_VERSION,
    mode,
    id,
    size: game.shape.size,
    givens: formatGrid(game.givens),
    values: formatGrid(game.values),
    notes: game.notes,
    history: game.history,
    mistakes: game.mistakes,
    extra: game.extra,
    hints,
    hintExtra,
    hintAt,
    filled,
    elapsedMs,
    idleMs,
  });
}

/** Партия, законченная по прежним правилам. Её не продолжают, но и испорченной она не считается. */
export function isOldLoss(raw: unknown): boolean {
  const { v, mistakes } = (raw ?? {}) as Record<string, unknown>;
  return typeof v === 'number' && v < 4 && Array.isArray(mistakes) && mistakes.length >= OLD_LIMIT;
}

/** Возвращает null, если данные повреждены или внутренне противоречивы. */
export function parseGame(text: string): SavedGame | null {
  try {
    return validate(JSON.parse(text));
  } catch {
    return null;
  }
}

const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

function parseMode(raw: unknown): Mode | null {
  const { kind, tier, index } = (raw ?? {}) as Record<string, unknown>;
  if (!isCount(index)) return null;
  if (kind === 'level') return index < LEVEL_COUNT ? { kind, index } : null;
  if (kind === 'free') return isCount(tier) && tier < TIER_COUNT ? { kind, tier, index } : null;
  return null;
}

function validate(raw: unknown): SavedGame | null {
  if (typeof raw !== 'object' || raw === null || isOldLoss(raw)) return null;
  const s = raw as Record<string, unknown>;
  const mode = parseMode(s.mode);
  if (!isCount(s.v) || s.v < 1 || s.v > SAVE_VERSION || typeof s.id !== 'string' || !mode) return null;

  const fresh = modeGame(mode);
  const { shape, givens, solution } = fresh;
  const area = givens.length;
  if (s.size !== shape.size || s.givens !== formatGrid(givens)) return null;
  if (typeof s.values !== 'string' || s.values.length !== area) return null;
  const isCell = (v: unknown): v is number => isCount(v) && v < area;
  const isDigit = (v: unknown): v is number => isCount(v) && v >= 1 && v <= shape.size;
  const isNotes = (v: unknown): v is number => isCount(v) && (v & ~allDigits(shape)) === 0;
  const isList = (v: unknown): v is unknown[] => Array.isArray(v);
  /** Клетка с цифрой заметок не держит, данные цифры неизменны. */
  const fits = (cell: number, value: unknown, notes: unknown): boolean =>
    (value === 0 || isDigit(value)) &&
    isNotes(notes) &&
    (value === 0 || notes === 0) &&
    (givens[cell] === 0 || value === givens[cell]);

  const values = parseGrid(s.values);
  if (!isList(s.notes) || s.notes.length !== area) return null;
  const notes = s.notes as number[];
  if (!values.every((value, cell) => fits(cell, value, notes[cell]))) return null;

  if (!isList(s.history) || !isList(s.mistakes)) return null;
  const isStep = (step: unknown): boolean =>
    isList(step) &&
    step.length > 0 &&
    step.every((b) => isList(b) && b.length === 3 && isCell(b[0]) && givens[b[0]] === 0 && fits(b[0], b[1], b[2]));
  if (!s.history.every(isStep)) return null;
  const seen = new Set<string>();
  const isMistake = (m: unknown): boolean =>
    isList(m) &&
    m.length === 2 &&
    isCell(m[0]) &&
    isDigit(m[1]) &&
    givens[m[0]] === 0 &&
    solution[m[0]] !== m[1] &&
    !seen.has(m.join()) &&
    Boolean(seen.add(m.join()));
  if (!s.mistakes.every(isMistake)) return null;
  // Прощают только ту ошибку, на которой игра остановилась, поэтому числа связаны.
  if (!isCount(s.extra)) return null;
  // Раньше третья ошибка рекламы не требовала: в старых записях она считается прощённой.
  const extra = s.extra + (s.v < 3 && s.mistakes.length >= HEARTS ? 1 : 0);
  const beyond = Math.max(0, s.mistakes.length - HEARTS + 1);
  if (extra !== beyond && extra !== beyond - 1) return null;
  // Каждая ошибка на поле должна быть и в списке ошибок.
  if (!values.every((value, cell) => value === 0 || value === solution[cell] || seen.has(`${cell},${value}`))) return null;

  const { hints, hintExtra, hintAt, filled, elapsedMs } = s;
  if (!isCount(hints) || !isCount(hintExtra) || hints > FREE_HINTS + hintExtra) return null;
  if (typeof hintAt !== 'string' || typeof filled !== 'boolean') return null;
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  // Раньше время без ходов не записывали, а нетронутые партии не сохраняли.
  const idleMs = s.v < 4 ? 0 : s.idleMs;
  if (idleMs === null) {
    if (elapsedMs > 0 || hints > 0 || s.history.length > 0 || s.mistakes.length > 0) return null;
  } else if (typeof idleMs !== 'number' || !(idleMs >= 0 && idleMs <= IDLE_LIMIT_MS)) return null;
  const game: Game = {
    ...fresh,
    values,
    notes,
    history: s.history as (readonly Before[])[],
    mistakes: s.mistakes as [number, number][],
    extra,
  };
  return { game, mode, id: s.id, hints, hintExtra, hintAt, filled, elapsedMs, idleMs };
}
