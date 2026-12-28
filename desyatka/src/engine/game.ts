/** Правила «Десятки». Поле — числа в порядке чтения по девять в ряду, 0 — зачёркнутая клетка. */
export const COLUMNS = 9;
export type Board = readonly number[];
/** Пара клеток (меньшая первой) или добавление чисел. */
export type Move = readonly [number, number] | 'add';
export type Status = 'playing' | 'stuck' | 'won';

export interface Game {
  readonly start: Board;
  /** Сколько добавлений разрешено условием поля. */
  readonly limit: number;
  /** Добавления сверх условия, полученные за рекламу. */
  readonly extra: number;
  readonly board: Board;
  /** Ходы от начала. Поле всегда можно получить из них заново. */
  readonly moves: readonly Move[];
  readonly added: number;
  readonly score: number;
}

export const PAIR_POINTS = 10;
export const ROW_POINTS = 50;
export const CLEAR_POINTS = 200;
/** За каждое сбережённое добавление, когда поле пусто. */
export const SPARE_POINTS = 100;

export const rowOf = (cell: number): number => Math.floor(cell / COLUMNS);
export const columnOf = (cell: number): number => cell % COLUMNS;

/** Числа подходят друг другу: равны или вместе дают десять. */
export const suits = (a: number, b: number): boolean => a > 0 && b > 0 && (a === b || a + b === 10);

/** По порядку чтения (ряд и переход на следующий), вниз и две диагонали. Назад смотреть не нужно: пару найдёт первая клетка. */
const STEPS = [1, COLUMNS, COLUMNS + 1, COLUMNS - 1] as const;
export type Way = 'row' | 'wrap' | 'column' | 'diagonal';

/** Клетки от cell по одному направлению до первого числа включительно. Пусто, если числа там нет. */
function ray(board: Board, cell: number, step: number): number[] {
  const path: number[] = [];
  for (let at = cell + step; at < board.length; at += step) {
    if (step === COLUMNS + 1 && columnOf(at) === 0) break;
    if (step === COLUMNS - 1 && columnOf(at) === COLUMNS - 1) break;
    path.push(at);
    if (board[at]) return path;
  }
  return [];
}

export interface Link {
  way: Way;
  /** Пустые клетки между двумя числами. */
  between: readonly number[];
}

/** Как два числа видят друг друга, или null, если между ними есть число или они не на одной линии. */
export function linkOf(board: Board, a: number, b: number): Link | null {
  const [from, to] = a < b ? [a, b] : [b, a];
  if (from === to || !board[from] || !board[to]) return null;
  let best: Link | null = null;
  for (const step of STEPS) {
    const path = ray(board, from, step);
    if (path[path.length - 1] !== to) continue;
    const way = step === 1 ? (rowOf(from) === rowOf(to) ? 'row' : 'wrap') : step === COLUMNS ? 'column' : 'diagonal';
    // Самая короткая связь понятнее: прямая линия раньше перехода на новый ряд.
    if (!best || path.length - 1 < best.between.length || best.way === 'wrap') best = { way, between: path.slice(0, -1) };
  }
  return best;
}

export const canPair = (board: Board, a: number, b: number): boolean =>
  suits(board[a] ?? 0, board[b] ?? 0) && linkOf(board, a, b) !== null;

/** Все пары на поле, каждая один раз. */
export function pairsOf(board: Board): (readonly [number, number])[] {
  const found: (readonly [number, number])[] = [];
  for (let cell = 0; cell < board.length; cell++) {
    const value = board[cell]!;
    if (!value) continue;
    const seen: number[] = [];
    for (const step of STEPS) {
      let at = cell + step;
      while (at < board.length) {
        const column = at % COLUMNS;
        if ((step === COLUMNS + 1 && column === 0) || (step === COLUMNS - 1 && column === COLUMNS - 1)) at = board.length;
        else if (board[at]) break;
        else at += step;
      }
      if (at >= board.length || seen.includes(at)) continue;
      seen.push(at);
      if (suits(value, board[at]!)) found.push([cell, at]);
    }
  }
  return found;
}

export const hasPair = (board: Board): boolean => pairsOf(board).length > 0;
export const leftOn = (board: Board): number => board.reduce((n, v) => n + (v ? 1 : 0), 0);

/** Копия оставшихся чисел по порядку встаёт сразу за последней клеткой. Остальное остаётся на местах. */
export const withCopy = (board: Board): number[] => [...board, ...board.filter(Boolean)];

export const newGame = (start: Board, limit: number, extra = 0): Game => ({ start, limit, extra, board: start, moves: [], added: 0, score: 0 });

export const addsLeft = (game: Game): number => game.limit + game.extra - game.added;

export function statusOf(game: Game): Status {
  if (!game.board.some(Boolean)) return 'won';
  return addsLeft(game) > 0 || hasPair(game.board) ? 'playing' : 'stuck';
}

/** Полные ряды, где пропало последнее число. */
export function emptiedRows(before: Board, after: Board, cells: readonly number[]): number[] {
  return [...new Set(cells.map(rowOf))].filter((row) => {
    const from = row * COLUMNS;
    if (from + COLUMNS > after.length) return false;
    return before.slice(from, from + COLUMNS).some(Boolean) && !after.slice(from, from + COLUMNS).some(Boolean);
  });
}

/** Зачеркнуть пару. Ход не по правилам возвращает ту же игру. */
export function pair(game: Game, one: number, two: number): Game {
  const { board } = game;
  if (!canPair(board, one, two)) return game;
  const [a, b] = one < two ? [one, two] : [two, one];
  const next = board.slice();
  next[a] = next[b] = 0;
  let score = game.score + PAIR_POINTS + ROW_POINTS * emptiedRows(board, next, [a, b]).length;
  if (!next.some(Boolean)) score += CLEAR_POINTS + SPARE_POINTS * Math.max(0, game.limit - game.added);
  return { ...game, board: next, moves: [...game.moves, [a, b]], score };
}

/** Дописать числа. Только когда пар нет и добавления остались. */
export function add(game: Game): Game {
  const { board } = game;
  if (addsLeft(game) <= 0 || !board.some(Boolean) || hasPair(board)) return game;
  return { ...game, board: withCopy(board), moves: [...game.moves, 'add'], added: game.added + 1 };
}

export const play = (game: Game, move: Move): Game => (move === 'add' ? add(game) : pair(game, move[0], move[1]));

/** Повторяет ходы с начала. null, если хоть один из них не по правилам. */
export function replay(start: Board, limit: number, extra: number, moves: readonly Move[]): Game | null {
  let game = newGame(start, limit, extra);
  for (const move of moves) {
    const next = play(game, move);
    if (next === game) return null;
    game = next;
  }
  return game;
}

/** Партия после первых count ходов. */
export const backTo = (game: Game, count: number): Game =>
  count < 0 || count >= game.moves.length ? game : (replay(game.start, game.limit, game.extra, game.moves.slice(0, count)) ?? game);

export const undo = (game: Game): Game => backTo(game, game.moves.length - 1);

/** Ещё одно добавление сверх условия, когда ходов больше нет. */
export const grant = (game: Game): Game => (statusOf(game) === 'stuck' ? { ...game, extra: game.extra + 1 } : game);
