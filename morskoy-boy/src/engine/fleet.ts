import { randomBelow, type Random } from './prng';

/** Поле 10×10 в порядке чтения: клетка = ряд × 10 + столбец. */
export const SIZE = 10;
export const CELLS = SIZE * SIZE;
/** Состав флота: один на четыре клетки, два на три, три на две, четыре на одну. */
export const FLEET: readonly number[] = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];

export interface Ship {
  /** Верхняя левая клетка. */
  readonly cell: number;
  readonly size: number;
  readonly vertical: boolean;
}
export type Fleet = readonly Ship[];

export const rowOf = (cell: number) => Math.floor(cell / SIZE);
export const columnOf = (cell: number) => cell % SIZE;
export const isCell = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < CELLS;

export const cellsOf = ({ cell, size, vertical }: Ship): number[] =>
  Array.from({ length: size }, (_, i) => cell + i * (vertical ? SIZE : 1));

/** Помещается ли корабль на поле целиком. */
export const isInside = ({ cell, size, vertical }: Ship): boolean =>
  isCell(cell) && (vertical ? rowOf(cell) : columnOf(cell)) + size <= SIZE;

/** Соседи клетки, включая угловых. */
export function around(cell: number): number[] {
  const near: number[] = [];
  for (let row = Math.max(0, rowOf(cell) - 1); row <= Math.min(SIZE - 1, rowOf(cell) + 1); row++)
    for (let column = Math.max(0, columnOf(cell) - 1); column <= Math.min(SIZE - 1, columnOf(cell) + 1); column++)
      if (row * SIZE + column !== cell) near.push(row * SIZE + column);
  return near;
}

/** Вода вокруг корабля: другого корабля там быть не может. */
export function haloOf(ship: Ship): number[] {
  const own = cellsOf(ship);
  return [...new Set(own.flatMap(around))].filter((cell) => !own.includes(cell));
}

/** Клетки, где нет ни кораблей, ни воды вокруг них. */
function freeCells(fleet: Fleet): boolean[] {
  const free = new Array<boolean>(CELLS).fill(true);
  for (const ship of fleet) for (const cell of cellsOf(ship)) for (const near of [cell, ...around(cell)]) free[near] = false;
  return free;
}

/** Корабль целиком на поле и не касается остальных даже углом. */
export function fits(others: Fleet, ship: Ship): boolean {
  if (!isInside(ship)) return false;
  const free = freeCells(others);
  return cellsOf(ship).every((cell) => free[cell]);
}

/** Проверяет чужие данные: из сети или из сохранения. Правильный флот возвращает чистой копией. */
export function parseFleet(raw: unknown): Fleet | null {
  if (!Array.isArray(raw) || raw.length !== FLEET.length) return null;
  const fleet: Ship[] = [];
  for (const item of raw as unknown[]) {
    const { cell, size, vertical } = (item ?? {}) as Record<string, unknown>;
    if (!isCell(cell) || !Number.isInteger(size) || (size as number) < 1 || typeof vertical !== 'boolean') return null;
    const ship: Ship = { cell, size: size as number, vertical };
    if (!fits(fleet, ship)) return null;
    fleet.push(ship);
  }
  const sizes = fleet.map((ship) => ship.size).sort((a, b) => b - a);
  return sizes.every((size, i) => size === FLEET[i]) ? fleet : null;
}

/** Случайная расстановка. Каждое место, куда корабль ещё встаёт, равновероятно. */
export function randomFleet(random: Random): Fleet {
  for (;;) {
    const fleet: Ship[] = [];
    for (const size of FLEET) {
      const places: Ship[] = [];
      const free = freeCells(fleet);
      for (let cell = 0; cell < CELLS; cell++)
        for (const vertical of size > 1 ? [false, true] : [false]) {
          const ship = { cell, size, vertical };
          if (isInside(ship) && cellsOf(ship).every((c) => free[c])) places.push(ship);
        }
      if (places.length === 0) break;
      fleet.push(places[randomBelow(random, places.length)]!);
    }
    if (fleet.length === FLEET.length) return fleet;
  }
}

/** Поворачивает корабль. Если на месте не выходит, ищет ближайшее место; `null` — нигде рядом не встаёт. */
export function turned(others: Fleet, ship: Ship): Ship | null {
  const vertical = !ship.vertical;
  let best: Ship | null = null;
  let bestFar = 4;
  for (let cell = 0; cell < CELLS; cell++) {
    const far = Math.abs(rowOf(cell) - rowOf(ship.cell)) + Math.abs(columnOf(cell) - columnOf(ship.cell));
    const next = { ...ship, cell, vertical };
    if (far < bestFar && fits(others, next)) [best, bestFar] = [next, far];
  }
  return best;
}
