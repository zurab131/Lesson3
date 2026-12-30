import { columnOf, rowOf, SIZE, type Ship } from '../engine/fleet';
import { countLines, type Puzzle } from '../engine/puzzle';

/**
 * Уровень одной строкой: размер, корабли, открытые клетки, скрытые числа.
 * Корабль — две цифры клетки, длина и направление: «034v». Числа рядов и столбцов считаются из кораблей.
 */
export function encodePuzzle({ size, ships, open, rows, columns }: Puzzle): string {
  const place = (cell: number) => `${rowOf(cell)}${columnOf(cell)}`;
  const hidden = [...rows, ...columns].flatMap((count, line) => (count === null ? [line] : []));
  return [size, ships.map((s) => `${place(s.cell)}${s.size}${s.vertical ? 'v' : 'h'}`).join(''), open.map(place).join(''), hidden.join(',')].join(';');
}

const cellOf = (text: string): number => Number(text[0]) * SIZE + Number(text[1]);

export function decodePuzzle(text: string): Puzzle {
  const [size = '', ships = '', open = '', hidden = ''] = text.split(';');
  const fleet = (ships.match(/.{4}/g) ?? []).map((s): Ship => ({ cell: cellOf(s), size: Number(s[2]), vertical: s[3] === 'v' }));
  return hide(Number(size), fleet, (open.match(/../g) ?? []).map(cellOf), hidden ? hidden.split(',').map(Number) : []);
}

export function hide(size: number, ships: readonly Ship[], open: readonly number[], hidden: readonly number[]): Puzzle {
  const { rows, columns } = countLines(size, ships);
  return {
    size,
    ships,
    open: [...open].sort((a, b) => a - b),
    rows: rows.map((n, line) => (hidden.includes(line) ? null : n)),
    columns: columns.map((n, line) => (hidden.includes(line + size) ? null : n)),
  };
}

/** Один из восьми поворотов и отражений. Единственность решения и нужные приёмы при этом те же. */
export function turnPuzzle(puzzle: Puzzle, turn: number): Puzzle {
  const { size } = puzzle;
  const flip = (i: number) => size - 1 - i;
  const move = (cell: number): number => {
    let row = rowOf(cell);
    let column = columnOf(cell);
    if (turn & 1) row = flip(row);
    if (turn & 2) column = flip(column);
    return turn & 4 ? column * SIZE + row : row * SIZE + column;
  };
  const ships = puzzle.ships.map((ship): Ship => {
    const last = ship.cell + (ship.size - 1) * (ship.vertical ? SIZE : 1);
    return { cell: Math.min(move(ship.cell), move(last)), size: ship.size, vertical: ship.size > 1 && ship.vertical !== !!(turn & 4) };
  });
  const line = (index: number): number => {
    const column = index >= size;
    const at = column ? (turn & 2 ? flip(index - size) : index - size) : turn & 1 ? flip(index) : index;
    return at + (column !== !!(turn & 4) ? size : 0);
  };
  const hidden = [...puzzle.rows, ...puzzle.columns].flatMap((count, index) => (count === null ? [line(index)] : []));
  return hide(size, ships, puzzle.open.map(move), hidden.sort((a, b) => a - b));
}

/** Одинаковый у всех поворотов одной и той же задачи. */
export const canonical = (puzzle: Puzzle): string =>
  Array.from({ length: 8 }, (_, turn) => {
    const { ships, ...rest } = turnPuzzle(puzzle, turn);
    return encodePuzzle({ ...rest, ships: [...ships].sort((a, b) => a.cell - b.cell) });
  }).sort()[0]!;
