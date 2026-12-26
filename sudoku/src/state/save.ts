import {
  generateMines,
  isValidConfig,
  type Config,
  type Game,
  type Generator,
  type Status,
} from '../engine/game';
import { closedGame, DIFFICULTIES, FREE_PLAY, LEVEL_COUNT, minesFrom, type Mode } from '../levels';
import { isDay } from './days';

export const SAVE_VERSION = 3;

export interface SavedGame {
  game: Game;
  mode: Mode;
  /** Своя метка каждой партии. */
  id: string;
  hints: number;
  undos: number;
  elapsedMs: number;
}

export function serializeGame({ game, mode, id, hints, undos, elapsedMs }: SavedGame): string {
  return JSON.stringify({
    v: SAVE_VERSION,
    mode,
    id,
    hints,
    undos,
    config: game.config,
    seed: game.seed,
    generator: game.generator,
    firstCell: game.firstCell,
    mines: game.mines && [...game.mines],
    revealed: [...game.revealed],
    flagged: [...game.flagged],
    explodedCell: game.explodedCell,
    status: game.status,
    elapsedMs,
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

/** Приводит сохранения версий 0.1 и 0.2 к нынешнему виду. */
function upgrade(s: Record<string, unknown>): Record<string, unknown> {
  if (s.v === 1) {
    return upgrade({ ...s, v: 2, mode: { kind: 'classic' }, hints: 0, generator: s.generatorVersion });
  }
  return s.v === 2 ? { ...s, v: SAVE_VERSION, id: s.seed, undos: 0 } : s;
}

function parseMode(raw: unknown): Mode | null {
  const m = raw as { kind?: unknown; index?: unknown; difficulty?: unknown; day?: unknown } | null;
  if (m?.kind === 'classic') return { kind: 'classic' };
  if (m?.kind === 'free') {
    const difficulty = DIFFICULTIES.find((d) => d === m.difficulty);
    return difficulty ? { kind: 'free', difficulty } : null;
  }
  if (m?.kind === 'daily') return isDay(m.day) ? { kind: 'daily', day: m.day } : null;
  if (m?.kind === 'level' && Number.isInteger(m.index)) {
    const index = m.index as number;
    return index >= 0 && index < LEVEL_COUNT ? { kind: 'level', index } : null;
  }
  return null;
}

const GENERATORS: Record<Mode['kind'], Generator> = { level: 0, daily: 0, classic: 1, free: 2 };

const sameConfig = (a: Config, b: Config) =>
  a.width === b.width && a.height === b.height && a.mines === b.mines;

/** Расклад должен быть ровно тем, который создала бы сама игра. */
function expectedMines(mode: Mode, config: Config, seed: string, first: number): ReadonlySet<number> {
  if (mode.kind === 'free' || mode.kind === 'classic') {
    return generateMines(GENERATORS[mode.kind], config, seed, first);
  }
  return minesFrom(mode, first);
}

function validate(raw: unknown): SavedGame | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const s = upgrade(raw as Record<string, unknown>);
  if (s.v !== SAVE_VERSION || typeof s.seed !== 'string' || typeof s.id !== 'string') return null;

  const c = s.config as Config | null;
  if (typeof c !== 'object' || c === null || !isValidConfig(c)) return null;
  const config: Config = { width: c.width, height: c.height, mines: c.mines };
  const mode = parseMode(s.mode);
  if (!mode || s.generator !== GENERATORS[mode.kind]) return null;
  if (mode.kind === 'free' && !sameConfig(config, FREE_PLAY[mode.difficulty])) return null;
  if ((mode.kind === 'level' || mode.kind === 'daily') && !sameConfig(config, closedGame(mode).config)) return null;
  const area = config.width * config.height;

  const isCell = (v: unknown): v is number =>
    Number.isInteger(v) && (v as number) >= 0 && (v as number) < area;
  const cells = (v: unknown): Set<number> | null => {
    if (!Array.isArray(v) || !v.every(isCell)) return null;
    const set = new Set<number>(v);
    return set.size === v.length ? set : null;
  };

  const { elapsedMs } = s;
  const hints = s.hints as number;
  const undos = s.undos as number;
  const status = s.status as Status;
  const firstCell = s.firstCell as number | null;
  const explodedCell = s.explodedCell as number | null;
  const revealed = cells(s.revealed);
  const flagged = cells(s.flagged);
  if (!revealed || !flagged || !Number.isSafeInteger(hints) || hints < 0) return null;
  if (!Number.isSafeInteger(undos) || undos < 0) return null;
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  for (const cell of flagged) if (revealed.has(cell)) return null;

  const base = { config, seed: s.seed, generator: GENERATORS[mode.kind], flagged };
  const extra = { mode, id: s.id, hints, undos, elapsedMs };

  if (status === 'ready') {
    if (firstCell !== null || s.mines !== null || explodedCell !== null || revealed.size > 0) {
      return null;
    }
    return { game: { ...base, firstCell, mines: null, revealed, explodedCell, status }, ...extra };
  }

  const mines = cells(s.mines);
  if (!mines || mines.size !== config.mines || !isCell(firstCell) || !revealed.has(firstCell)) {
    return null;
  }
  const expected = expectedMines(mode, config, s.seed, firstCell);
  if (![...expected].every((cell) => mines.has(cell))) return null;
  const openMines = [...revealed].filter((cell) => mines.has(cell));
  const allSafeOpen = revealed.size - openMines.length === area - config.mines;
  const consistent =
    status === 'lost'
      ? openMines.length === 1 && openMines[0] === explodedCell && !allSafeOpen
      : (status === 'playing' || status === 'won') &&
        openMines.length === 0 &&
        explodedCell === null &&
        allSafeOpen === (status === 'won');
  if (!consistent) return null;
  return { game: { ...base, firstCell, mines, revealed, explodedCell, status }, ...extra };
}
