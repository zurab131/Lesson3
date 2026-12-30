import { FREE_HINTS } from '../canon/rules';
import { solve } from '../engine/count';
import { isValid, type Lines } from '../engine/lines';
import { decode, encode, type Puzzle } from '../engine/puzzle';
import { DIFFICULTIES, LEVEL_COUNT, puzzleOf, type Mode } from '../levels';
import { isDay } from './days';

export const SAVE_VERSION = 1;

/** Могли ли советы быть такими: реклама даёт следующий, только когда прежние потрачены. */
const isHintsPossible = (hints: number, bonus: number): boolean =>
  hints >= 0 && bonus >= 0 && hints <= FREE_HINTS + bonus && (bonus === 0 || hints >= FREE_HINTS + bonus - 1);

export interface SavedGame {
  puzzle: Puzzle;
  mode: Mode;
  id: string;
  lines: Lines;
  /** Прежние положения для «Отменить», последнее в конце. */
  past: readonly Lines[];
  hints: number;
  /** Советы, полученные за рекламу. */
  bonus: number;
  grants: readonly string[];
  elapsedMs: number;
}

// Клетка — один знак, поэтому сорок отмен занимают пару килобайт. Решения в записи нет.
const packLines = (lines: Lines): string =>
  lines.map((strands) => strands.map((strand) => String.fromCharCode(...strand.map((cell) => cell + 40))).join(' ')).join('!');
const unpackLines = (text: string): Lines =>
  text.split('!').map((pair) => {
    const [first = '', second = ''] = pair.split(' ').map((strand) => [...strand].map((c) => c.charCodeAt(0) - 40));
    return [first || [], second || []] as [number[], number[]];
  });

export function serializeGame(s: SavedGame): string {
  return JSON.stringify({
    v: SAVE_VERSION,
    mode: s.mode,
    id: s.id,
    puzzle: encode(s.puzzle),
    lines: packLines(s.lines),
    past: s.past.map(packLines),
    hints: s.hints,
    bonus: s.bonus,
    grants: s.grants,
    elapsedMs: s.elapsedMs,
  });
}

/** Возвращает null, если данные повреждены или внутренне противоречивы. */
export function parseGame(text: string): SavedGame | null {
  try {
    return validate(JSON.parse(text));
  } catch {
    return null;
  }
}

function parseMode(raw: unknown): Mode | null {
  const m = raw as { kind?: unknown; index?: unknown; difficulty?: unknown; number?: unknown; day?: unknown } | null;
  const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
  if (m?.kind === 'level' && isCount(m.index) && m.index < LEVEL_COUNT) return { kind: 'level', index: m.index };
  if (m?.kind === 'daily' && isDay(m.day)) return { kind: 'daily', day: m.day };
  if (m?.kind === 'free' && isCount(m.number)) {
    const difficulty = DIFFICULTIES.find((d) => d === m.difficulty);
    return difficulty ? { kind: 'free', difficulty, number: m.number } : null;
  }
  return null;
}

function validate(raw: unknown): SavedGame | null {
  const s = raw as Record<string, unknown> | null;
  if (typeof s !== 'object' || s === null || s.v !== SAVE_VERSION) return null;
  const mode = parseMode(s.mode);
  const puzzle = typeof s.puzzle === 'string' ? decode(s.puzzle) : null;
  if (!mode || !puzzle || typeof s.id !== 'string' || typeof s.lines !== 'string' || !Array.isArray(s.past)) return null;
  // Уровень и задача дня должны быть ровно теми, что в игре. Поле свободной игры — честным.
  if (mode.kind !== 'free' && encode(puzzleOf(mode)) !== s.puzzle) return null;
  if (mode.kind === 'free' && !solve(puzzle)) return null;
  const lines = unpackLines(s.lines);
  if (!isValid(puzzle, lines)) return null;
  const { hints, bonus, elapsedMs } = s as { hints: number; bonus: number; elapsedMs: number };
  if (!Number.isSafeInteger(hints) || !Number.isSafeInteger(bonus) || !isHintsPossible(hints, bonus)) return null;
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  // Испорченная история отмен — не повод терять партию.
  const past = (s.past as unknown[]).filter((v): v is string => typeof v === 'string').map(unpackLines).filter((l) => isValid(puzzle, l));
  const grants = Array.isArray(s.grants) ? s.grants.filter((g): g is string => typeof g === 'string') : [];
  return { puzzle, mode, id: s.id, lines, past, hints, bonus, grants, elapsedMs };
}
