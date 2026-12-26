import { bit, shapeOf, type Shape } from './grid';
import { candidates, findSolutions } from './solver';

/** `stuck` — сердечки кончились, игрок решает: ещё одна попытка за рекламу или конец игры. */
export type Status = 'playing' | 'stuck' | 'won' | 'lost';
/** Третья ошибка забирает последнее сердечко и останавливает игру. */
export const HEARTS = 3;
/** Третью, четвёртую и пятую ошибку прощает просмотр рекламы. Шестая заканчивает игру. */
export const MAX_EXTRA = 3;

/** Какой была клетка до хода. */
export type Before = readonly [cell: number, value: number, notes: number];
export type Step = readonly Before[];

export interface Game {
  readonly shape: Shape;
  readonly givens: readonly number[];
  readonly solution: readonly number[];
  readonly values: readonly number[];
  /** Заметки: набор цифр для каждой клетки. */
  readonly notes: readonly number[];
  readonly history: readonly Step[];
  /** Сделанные ошибки: клетка и цифра. Одна и та же считается один раз. */
  readonly mistakes: readonly (readonly [cell: number, digit: number])[];
  /** Сколько раз игра продолжена за рекламу. */
  readonly extra: number;
}

export function newGame(givens: readonly number[]): Game {
  const solutions = findSolutions(givens, 2);
  if (solutions.length !== 1) throw new Error('У поля должно быть ровно одно решение');
  return {
    shape: shapeOf(givens),
    givens,
    solution: solutions[0]!,
    values: givens,
    notes: givens.map(() => 0),
    history: [],
    mistakes: [],
    extra: 0,
  };
}

export const heartsLeft = (game: Game): number => Math.max(0, HEARTS - game.mistakes.length);

export function statusOf(game: Game): Status {
  if (game.mistakes.length >= HEARTS + MAX_EXTRA) return 'lost';
  if (game.mistakes.length >= HEARTS + game.extra) return 'stuck';
  return game.values.every((value, cell) => value === game.solution[cell]) ? 'won' : 'playing';
}

export const isGiven = (game: Game, cell: number): boolean => game.givens[cell] !== 0;
export const isWrong = (game: Game, cell: number): boolean =>
  game.values[cell] !== 0 && game.values[cell] !== game.solution[cell];
export const isRight = (game: Game, cell: number): boolean => game.values[cell] === game.solution[cell];

/** Сколько раз цифру ещё предстоит поставить. Ошибочные не в счёт. */
export const digitsLeft = (game: Game, digit: number): number =>
  game.shape.size - game.values.filter((value, cell) => value === digit && isRight(game, cell)).length;

/** Меняет клетки и запоминает, какими они были. */
function change(game: Game, cells: readonly Before[]): Game {
  const real = cells.filter(([cell, value, notes]) => game.values[cell] !== value || game.notes[cell] !== notes);
  if (real.length === 0) return game;
  const values = [...game.values];
  const notes = [...game.notes];
  const step = real.map(([cell]): Before => [cell, values[cell]!, notes[cell]!]);
  for (const [cell, value, mask] of real) {
    values[cell] = value;
    notes[cell] = mask;
  }
  return { ...game, values, notes, history: [...game.history, step] };
}

/**
 * Ставит цифру. Данные и верно поставленные цифры не меняются: случайное касание их не испортит.
 * Верная цифра убирает такие же заметки у соседей, ошибочная ничего вокруг не трогает.
 */
export function place(game: Game, cell: number, digit: number): Game {
  if (statusOf(game) !== 'playing' || isRight(game, cell) || game.values[cell] === digit) return game;
  const right = game.solution[cell] === digit;
  const cleared = right
    ? game.shape.peers[cell]!.map((peer): Before => [peer, game.values[peer]!, game.notes[peer]! & ~bit(digit)])
    : [];
  const next = change(game, [[cell, digit, 0], ...cleared]);
  if (right || game.mistakes.some(([c, d]) => c === cell && d === digit)) return next;
  return { ...next, mistakes: [...game.mistakes, [cell, digit]] };
}

/** Прощает ошибку, на которой игра остановилась. */
export const forgive = (game: Game): Game => (statusOf(game) === 'stuck' ? { ...game, extra: game.extra + 1 } : game);

/** Ставит или убирает заметку в пустой клетке. */
export function toggleNote(game: Game, cell: number, digit: number): Game {
  if (statusOf(game) !== 'playing' || game.values[cell]) return game;
  return change(game, [[cell, 0, game.notes[cell]! ^ bit(digit)]]);
}

/** Стирает цифру игрока, а в пустой клетке — заметки. */
export function erase(game: Game, cell: number): Game {
  if (statusOf(game) !== 'playing' || isGiven(game, cell)) return game;
  return change(game, [[cell, 0, 0]]);
}

/** Записывает во все пустые клетки цифры, которых ещё нет рядом. */
export function fillNotes(game: Game): Game {
  if (statusOf(game) !== 'playing') return game;
  // Ошибочные цифры в расчёт не идут, иначе заметки обманут.
  const trusted = game.values.map((value, cell) => (isWrong(game, cell) ? 0 : value));
  const possible = candidates(game.shape, trusted);
  return change(game, game.values.map((value, cell): Before => [cell, value, value ? game.notes[cell]! : possible[cell]!]));
}

/** Возвращает поле на ход назад. Потраченное сердечко не возвращается. */
export function undo(game: Game): Game {
  const step = game.history[game.history.length - 1];
  if (!step || statusOf(game) !== 'playing') return game;
  const values = [...game.values];
  const notes = [...game.notes];
  for (const [cell, value, mask] of step) {
    values[cell] = value;
    notes[cell] = mask;
  }
  return { ...game, values, notes, history: game.history.slice(0, -1) };
}

/** Ряды, столбцы и блоки, которые закончил ход в этой клетке. */
export function completedUnits(game: Game, cell: number): readonly (readonly number[])[] {
  const { rows, columns, boxes } = game.shape;
  return [...rows, ...columns, ...boxes].filter((unit) => unit.includes(cell) && unit.every((c) => isRight(game, c)));
}
