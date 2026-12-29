/** Поле «Последнего сигнала»: квадрат и пары станций. Клетка — номер слева направо, сверху вниз. */
export interface Puzzle {
  readonly size: number;
  /** Пары станций. Номер пары задаёт её цвет и знак. */
  readonly pairs: readonly (readonly [number, number])[];
}

export const MAX_SIZE = 9;
export const MAX_PAIRS = 9;

/** 81 знак: каждая клетка поля записывается одним. */
const CELLS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+,-./:;<=>?';

/** Запись поля: размер и по два знака на пару, например «50Ma7…». */
export const encode = ({ size, pairs }: Puzzle): string =>
  size + pairs.map(([a, b]) => CELLS[a]! + CELLS[b]!).join('');

/** null, если запись испорчена. */
export function decode(text: string): Puzzle | null {
  const size = Number(text[0]);
  if (!Number.isInteger(size) || size < 3 || size > MAX_SIZE || text.length % 2 !== 1 || text.length < 3) return null;
  const pairs: [number, number][] = [];
  const seen = new Set<number>();
  for (let i = 1; i < text.length; i += 2) {
    const pair: [number, number] = [CELLS.indexOf(text[i]!), CELLS.indexOf(text[i + 1]!)];
    for (const cell of pair) {
      if (cell < 0 || cell >= size * size || seen.has(cell)) return null;
      seen.add(cell);
    }
    pairs.push(pair);
  }
  return pairs.length <= MAX_PAIRS ? { size, pairs } : null;
}

/** Соседи по сторонам: вверх, вправо, вниз, влево. По диагонали линий не бывает. */
export function neighbours(size: number, cell: number): number[] {
  const x = cell % size;
  const list: number[] = [];
  if (cell >= size) list.push(cell - size);
  if (x < size - 1) list.push(cell + 1);
  if (cell < size * (size - 1)) list.push(cell + size);
  if (x > 0) list.push(cell - 1);
  return list;
}

export const isAdjacent = (size: number, a: number, b: number): boolean =>
  Math.abs((a % size) - (b % size)) + Math.abs(Math.floor(a / size) - Math.floor(b / size)) === 1;

/** Какой паре принадлежит станция в клетке; −1, если клетка обычная. */
export function stationMap({ size, pairs }: Puzzle): Int8Array {
  const map = new Int8Array(size * size).fill(-1);
  pairs.forEach(([a, b], i) => { map[a] = i; map[b] = i; });
  return map;
}

/** Поворот и отражение поля: turn 0..7. */
export function turnCell(size: number, cell: number, turn: number): number {
  let x = cell % size;
  let y = Math.floor(cell / size);
  if (turn & 4) x = size - 1 - x;
  for (let i = 0; i < (turn & 3); i++) [x, y] = [size - 1 - y, x];
  return y * size + x;
}

export const turnPuzzle = ({ size, pairs }: Puzzle, turn: number): Puzzle => ({
  size,
  pairs: pairs.map(([a, b]) => [turnCell(size, a, turn), turnCell(size, b, turn)] as const),
});

/** Одинакова у всех поворотов, отражений и перекрасок одного поля: по ней ищем повторы. */
export function canonical(puzzle: Puzzle): string {
  let best = '';
  for (let turn = 0; turn < 8; turn++) {
    const { size, pairs } = turnPuzzle(puzzle, turn);
    const text = encode({
      size,
      pairs: pairs.map(([a, b]) => (a < b ? [a, b] : [b, a]) as [number, number]).sort((p, q) => p[0] - q[0]),
    });
    if (!best || text < best) best = text;
  }
  return best;
}

/** Порядок пар «сверху вниз»: цвета на разных полях ложатся по-разному, но всегда одинаково для одного поля. */
export function recolour(puzzle: Puzzle, order: readonly number[]): Puzzle {
  return { size: puzzle.size, pairs: order.map((i) => puzzle.pairs[i]!) };
}
