/** Поле судоку: сторона и размер блока. Клетки нумеруются по рядам слева направо. */
export interface Shape {
  readonly size: number;
  readonly boxWidth: number;
  readonly boxHeight: number;
  readonly rows: readonly (readonly number[])[];
  readonly columns: readonly (readonly number[])[];
  readonly boxes: readonly (readonly number[])[];
  /** Все соседи клетки: её ряд, столбец и блок без неё самой. */
  readonly peers: readonly (readonly number[])[];
}

export type Size = 4 | 6 | 9;

function createShape(size: Size, boxWidth: number, boxHeight: number): Shape {
  const line = Array.from({ length: size }, (_, i) => i);
  const rows = line.map((y) => line.map((x) => y * size + x));
  const columns = line.map((x) => line.map((y) => y * size + x));
  const perRow = size / boxWidth;
  const boxes = line.map((box) => {
    const left = (box % perRow) * boxWidth;
    const top = Math.floor(box / perRow) * boxHeight;
    return line.map((i) => (top + Math.floor(i / boxWidth)) * size + left + (i % boxWidth));
  });
  const units = [...rows, ...columns, ...boxes];
  const peers = Array.from({ length: size * size }, (_, cell) => {
    const near = new Set(units.filter((unit) => unit.includes(cell)).flat());
    near.delete(cell);
    return [...near].sort((a, b) => a - b);
  });
  return { size, boxWidth, boxHeight, rows, columns, boxes, peers };
}

export const SHAPES: Readonly<Record<Size, Shape>> = {
  4: createShape(4, 2, 2),
  6: createShape(6, 3, 2),
  9: createShape(9, 3, 3),
};

export const rowOf = (shape: Shape, cell: number): number => Math.floor(cell / shape.size);
export const columnOf = (shape: Shape, cell: number): number => cell % shape.size;
export const boxOf = (shape: Shape, cell: number): number =>
  Math.floor(rowOf(shape, cell) / shape.boxHeight) * (shape.size / shape.boxWidth) +
  Math.floor(columnOf(shape, cell) / shape.boxWidth);

/** Набор цифр в одном числе: бит 1 — единица, бит 9 — девятка. */
export const bit = (digit: number): number => 1 << digit;
export const allDigits = (shape: Shape): number => (1 << (shape.size + 1)) - 2;
export function countDigits(mask: number): number {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count++;
  return count;
}
export const lowestDigit = (mask: number): number => 31 - Math.clz32(mask & -mask);

/** Задание одной строкой: цифры и точки. */
export const parseGrid = (text: string): number[] => [...text].map((c) => (c === '.' ? 0 : Number(c)));
export const formatGrid = (grid: readonly number[]): string => grid.map((v) => v || '.').join('');

export function shapeOf(grid: { readonly length: number }): Shape {
  const size = Math.sqrt(grid.length);
  if (size !== 4 && size !== 6 && size !== 9) throw new Error(`Нет поля на ${grid.length} клеток`);
  return SHAPES[size];
}
