import { CELLS, cellsOf, FLEET, haloOf, isCell, type Fleet, type Ship } from './fleet';

export type Side = 0 | 1;
export const other = (side: Side): Side => (side === 0 ? 1 : 0);

/** Ход: клетка чужого поля. PASS — время хода вышло, стреляет соперник. */
export const PASS = -1;

/** Партия целиком. Очередь и победитель всегда следуют из ходов. */
export interface Match {
  readonly fleets: readonly [Fleet, Fleet];
  readonly first: Side;
  readonly moves: readonly number[];
  /** Куда стреляла каждая сторона. */
  readonly shots: readonly [readonly number[], readonly number[]];
  readonly turn: Side;
  readonly winner: Side | null;
}

/** Что известно о клетке. CLEAR — туда не стреляли, но рядом потопленный корабль, значит, там вода. */
export const Mark = { UNKNOWN: 0, MISS: 1, HIT: 2, SUNK: 3, CLEAR: 4 } as const;
export type Mark = (typeof Mark)[keyof typeof Mark];
export type Result = 'miss' | 'hit' | 'sunk';

export const newMatch = (fleets: readonly [Fleet, Fleet], first: Side): Match => ({
  fleets,
  first,
  moves: [],
  shots: [[], []],
  turn: first,
  winner: null,
});

const isSunk = (ship: Ship, shots: readonly number[]) => cellsOf(ship).every((cell) => shots.includes(cell));
export const sunkShips = (fleet: Fleet, shots: readonly number[]): Ship[] => fleet.filter((ship) => isSunk(ship, shots));

/** Поле глазами того, кто по нему стреляет. */
export function marksOf(fleet: Fleet, shots: readonly number[]): Mark[] {
  const marks = new Array<Mark>(CELLS).fill(Mark.UNKNOWN);
  for (const cell of shots) marks[cell] = Mark.MISS;
  for (const ship of fleet) {
    const sunk = isSunk(ship, shots);
    for (const cell of cellsOf(ship)) if (shots.includes(cell)) marks[cell] = sunk ? Mark.SUNK : Mark.HIT;
    if (sunk) for (const cell of haloOf(ship)) if (marks[cell] === Mark.UNKNOWN) marks[cell] = Mark.CLEAR;
  }
  return marks;
}

export function resultOf(fleet: Fleet, shots: readonly number[], cell: number): Result {
  const ship = fleet.find((s) => cellsOf(s).includes(cell));
  return !ship ? 'miss' : isSunk(ship, shots) ? 'sunk' : 'hit';
}

/** Выстрел. Возвращает `null`, если он не по правилам: чужая очередь, конец партии, уже известная клетка. */
export function fire(match: Match, side: Side, cell: number): Match | null {
  if (match.winner !== null || match.turn !== side || !isCell(cell)) return null;
  const fleet = match.fleets[other(side)];
  if (marksOf(fleet, match.shots[side])[cell] !== Mark.UNKNOWN) return null;
  const mine = [...match.shots[side], cell];
  const done = fleet.every((ship) => isSunk(ship, mine));
  return {
    ...match,
    moves: [...match.moves, cell],
    shots: side === 0 ? [mine, match.shots[1]] : [match.shots[0], mine],
    // После попадания стреляет тот же игрок, после промаха — соперник.
    turn: resultOf(fleet, mine, cell) === 'miss' ? other(side) : side,
    winner: done ? side : null,
  };
}

/** Время хода вышло. */
export function pass(match: Match): Match {
  if (match.winner !== null) return match;
  return { ...match, moves: [...match.moves, PASS], turn: other(match.turn) };
}

/** Восстанавливает партию по ходам. Любой ход не по правилам портит всю запись. */
export function replay(fleets: readonly [Fleet, Fleet], first: Side, moves: readonly unknown[]): Match | null {
  let match = newMatch(fleets, first);
  for (const move of moves) {
    const next = move === PASS ? pass(match) : isCell(move) ? fire(match, match.turn, move) : null;
    if (!next || next === match) return null;
    match = next;
  }
  return match;
}

export type Who = 'me' | 'foe';
export interface Last {
  readonly by: Who;
  readonly cell: number;
  readonly result: Result;
}

/**
 * Всё, что может видеть один игрок. Больше ничего на его телефон не попадает:
 * непотопленные корабли соперника появляются здесь только после конца партии.
 */
export interface View {
  readonly turn: Who | null;
  readonly winner: Who | null;
  readonly fleet: Fleet;
  /** Выстрелы соперника по моему полю. */
  readonly myMarks: readonly Mark[];
  readonly foeMarks: readonly Mark[];
  readonly foeSunk: readonly Ship[];
  readonly foeRest: readonly Ship[];
  readonly last: Last | null;
  /** Сколько выстрелов сделал я. */
  readonly shots: number;
}

export function viewOf(match: Match, side: Side, winner: Side | null = match.winner): View {
  const foe = other(side);
  const who = (s: Side): Who => (s === side ? 'me' : 'foe');
  const [mine, theirs] = [match.shots[side], match.shots[foe]];
  const foeSunk = sunkShips(match.fleets[foe], mine);
  return {
    turn: winner === null ? who(match.turn) : null,
    winner: winner === null ? null : who(winner),
    fleet: match.fleets[side],
    myMarks: marksOf(match.fleets[side], theirs),
    foeMarks: marksOf(match.fleets[foe], mine),
    foeSunk,
    foeRest: winner === null ? [] : match.fleets[foe].filter((ship) => !foeSunk.includes(ship)),
    last: lastOf(match, who),
    shots: mine.length,
  };
}

function lastOf(match: Match, who: (side: Side) => Who): Last | null {
  let turn = match.first;
  let last: Last | null = null;
  const done: [number[], number[]] = [[], []];
  for (const cell of match.moves) {
    if (cell === PASS) {
      turn = other(turn);
      continue;
    }
    done[turn].push(cell);
    const result = resultOf(match.fleets[other(turn)], done[turn], cell);
    last = { by: who(turn), cell, result };
    if (result === 'miss') turn = other(turn);
  }
  return last;
}

/** Сколько кораблей каждого размера ещё на воде. */
export function sizesLeft(sunk: readonly Ship[]): number[] {
  const left = [...FLEET];
  for (const { size } of sunk) left.splice(left.indexOf(size), 1);
  return left;
}
