import { boxOf, shapeOf } from './grid';

/**
 * Подпись поля, одинаковая у всех его повёрнутых, отражённых, переставленных и переобозначенных двойников.
 * Разные подписи доказывают, что поля разные. Нужна инструментам и тестам.
 */
export function canonical(grid: readonly number[]): string {
  const shape = shapeOf(grid);
  const { rows, columns, boxes, size } = shape;
  const filled = (unit: readonly number[]) => unit.filter((cell) => grid[cell]).length;
  const rowSizes = rows.map(filled);
  const columnSizes = columns.map(filled);
  const boxSizes = boxes.map(filled);
  // Цвет клетки уточняется по цветам соседей несколько раз. Номера цифр и рядов в него не входят.
  let colors = grid.map((value, cell) => {
    const lines = [rowSizes[Math.floor(cell / size)]!, columnSizes[cell % size]!].sort((a, b) => a - b);
    return `${value ? 1 : 0}|${lines.join(',')}|${boxSizes[boxOf(shape, cell)]}`;
  });
  for (let round = 0; round < 4; round++) {
    const gather = (cells: readonly number[]) => hash(cells.map((c) => colors[c]!).sort().join(';'));
    const [byRow, byColumn, byBox] = [rows.map(gather), columns.map(gather), boxes.map(gather)];
    const byDigit = new Map<number, string>();
    for (let digit = 1; digit <= size; digit++) byDigit.set(digit, gather(grid.flatMap((v, c) => (v === digit ? [c] : []))));
    colors = colors.map((color, cell) => {
      const lines = [byRow[Math.floor(cell / size)]!, byColumn[cell % size]!].sort().join(',');
      return hash(`${color}|${lines}|${byBox[boxOf(shape, cell)]}|${byDigit.get(grid[cell]!) ?? ''}`);
    });
  }
  return `${size}:${hash([...colors].sort().join(';'))}`;
}

function hash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x1b873593;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b) ^ (b >>> 13);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
