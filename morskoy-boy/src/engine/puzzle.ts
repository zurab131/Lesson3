import { around, cellsOf, columnOf, haloOf, rowOf, SIZE, type Ship } from './fleet';
import { Mark } from './match';

/**
 * Морская задача: найти спрятанный флот рассуждением. У рядов и столбцов написано, сколько в них клеток кораблей.
 * Поле меньше 10×10 занимает левый верхний угол обычного, поэтому номера клеток те же, что в бою.
 */
export interface Puzzle {
  readonly size: number;
  readonly ships: readonly Ship[];
  /** Клетки, открытые с самого начала. */
  readonly open: readonly number[];
  /** Сколько клеток кораблей в ряду и столбце. `null` — число скрыто. */
  readonly rows: readonly (number | null)[];
  readonly columns: readonly (number | null)[];
}

export const cellsIn = (size: number): number[] => {
  const all: number[] = [];
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) all.push(row * SIZE + column);
  return all;
};
export const isInPuzzle = (size: number, cell: unknown): cell is number =>
  Number.isInteger(cell) && (cell as number) >= 0 && rowOf(cell as number) < size && columnOf(cell as number) < size;

/** Линия поля: сначала ряды сверху вниз, потом столбцы слева направо. */
export const lineCells = (size: number, line: number): number[] =>
  Array.from({ length: size }, (_, i) => (line < size ? line * SIZE + i : i * SIZE + line - size));
export const lineCount = ({ size, rows, columns }: Pick<Puzzle, 'size' | 'rows' | 'columns'>, line: number): number | null =>
  line < size ? rows[line]! : columns[line - size]!;

export const isShipCell = (puzzle: Puzzle, cell: number): boolean => puzzle.ships.some((ship) => cellsOf(ship).includes(cell));

export function sunkIn(puzzle: Puzzle, shots: ReadonlySet<number>): Ship[] {
  return puzzle.ships.filter((ship) => cellsOf(ship).every((cell) => shots.has(cell)));
}

/**
 * Поле глазами игрока. Очевидную воду игра отмечает сама: вокруг потопленного корабля, по углам от попадания,
 * по бокам от двух попаданий подряд и в ряду, где все корабли уже найдены.
 */
export function puzzleMarks(puzzle: Puzzle, shots: readonly number[]): Mark[] {
  const { size, open } = puzzle;
  const fired = new Set([...open, ...shots]);
  const marks = new Array<Mark>(SIZE * SIZE).fill(Mark.UNKNOWN);
  for (const cell of fired) marks[cell] = open.includes(cell) ? Mark.CLEAR : Mark.MISS;
  const sunk = sunkIn(puzzle, fired);
  for (const ship of puzzle.ships) for (const cell of cellsOf(ship)) if (fired.has(cell)) marks[cell] = sunk.includes(ship) ? Mark.SUNK : Mark.HIT;
  const clear = (cell: number) => {
    if (isInPuzzle(size, cell) && marks[cell] === Mark.UNKNOWN) marks[cell] = Mark.CLEAR;
  };
  for (const ship of sunk) haloOf(ship).forEach(clear);
  const found = (cell: number) => marks[cell] === Mark.HIT || marks[cell] === Mark.SUNK;
  for (const cell of cellsIn(size)) if (marks[cell] === Mark.HIT) sidesOf(size, cell, found).forEach(clear);
  for (let line = 0; line < size * 2; line++) {
    const cells = lineCells(size, line);
    const count = lineCount(puzzle, line);
    if (count !== null && cells.filter(found).length === count) cells.forEach(clear);
  }
  return marks;
}

/** Где рядом с клеткой корабля точно вода: углы, а если корабль уже виден в линию, то и бока. */
export function sidesOf(size: number, cell: number, isShip: (cell: number) => boolean): number[] {
  const near = around(cell).filter((c) => isInPuzzle(size, c));
  const inRow = near.some((c) => rowOf(c) === rowOf(cell) && isShip(c));
  const inColumn = near.some((c) => columnOf(c) === columnOf(cell) && isShip(c));
  return near.filter((c) => {
    if (rowOf(c) === rowOf(cell)) return inColumn;
    if (columnOf(c) === columnOf(cell)) return inRow;
    return true;
  });
}

export const isSolved = (puzzle: Puzzle, shots: readonly number[]): boolean =>
  sunkIn(puzzle, new Set([...puzzle.open, ...shots])).length === puzzle.ships.length;

/** Числа у рядов и столбцов получаются из самого флота. */
export function countLines(size: number, ships: readonly Ship[]): { rows: number[]; columns: number[] } {
  const rows = new Array<number>(size).fill(0);
  const columns = new Array<number>(size).fill(0);
  for (const cell of ships.flatMap(cellsOf)) {
    rows[rowOf(cell)]!++;
    columns[columnOf(cell)]!++;
  }
  return { rows, columns };
}
