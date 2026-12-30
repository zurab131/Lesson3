import { CELLS, cellsOf, columnOf, haloOf, isInside, rowOf, SIZE } from './fleet';
import { Mark } from './match';
import { remaining } from './robot';

/**
 * Совет в партии с роботом. Функция получает только отметки, которые игрок и так видит на поле.
 * Расстановки робота среди аргументов нет, поэтому выдать её совет не может.
 */
export interface ShotHint {
  readonly cell: number;
  /** Куда смотреть: раненый корабль или четверть поля. */
  readonly zone: readonly number[];
  /**
   * sure — корабль тут при любой расстановке, которая сходится с отметками;
   * wounded — здесь раненый корабль продолжается чаще всего;
   * likely — через клетку проходит больше всего мест для оставшихся кораблей.
   */
  readonly reason: 'sure' | 'wounded' | 'likely';
  /** Сколько мест проходит через эту клетку. */
  readonly places: number;
}

const beside = (cell: number): number[] =>
  [columnOf(cell) > 0 ? cell - 1 : -1, columnOf(cell) < SIZE - 1 ? cell + 1 : -1, cell - SIZE, cell + SIZE].filter((c) => c >= 0 && c < CELLS);

/** Попадания, которые стоят вплотную, — всегда один корабль: чужие не касаются даже углами. */
function wound(marks: readonly Mark[]): number[] {
  const start = marks.indexOf(Mark.HIT);
  if (start < 0) return [];
  const group = [start];
  for (const cell of group) for (const c of beside(cell)) if (marks[c] === Mark.HIT && !group.includes(c)) group.push(c);
  return group;
}

/** Все места для оставшихся кораблей: для раненого — только через его клетки, иначе по чистой воде. */
function placesFor(marks: readonly Mark[], hits: readonly number[]): number[][] {
  const places: number[][] = [];
  for (const size of remaining(marks)) {
    for (let cell = 0; cell < CELLS; cell++) {
      for (const vertical of size > 1 ? [false, true] : [false]) {
        const ship = { cell, size, vertical };
        if (!isInside(ship)) continue;
        const own = cellsOf(ship);
        if (hits.length > 0 ? !hits.every((c) => own.includes(c)) || own.length <= hits.length : own.some((c) => marks[c] === Mark.HIT)) continue;
        if (own.some((c) => marks[c] !== Mark.UNKNOWN && marks[c] !== Mark.HIT)) continue;
        // Рядом не может быть клетки другого корабля.
        if (haloOf(ship).some((c) => marks[c] === Mark.HIT || marks[c] === Mark.SUNK)) continue;
        places.push(own);
      }
    }
  }
  return places;
}

/** Одна и та же позиция всегда даёт один и тот же совет. `null` — советовать нечего. */
export function findHint(marks: readonly Mark[]): ShotHint | null {
  const hits = wound(marks);
  const places = placesFor(marks, hits);
  const count = new Array<number>(CELLS).fill(0);
  for (const own of places) for (const c of own) if (marks[c] === Mark.UNKNOWN) count[c]!++;
  const most = Math.max(...count);
  if (most <= 0) return null;
  const middle = (c: number) => Math.abs(rowOf(c) - 4.5) + Math.abs(columnOf(c) - 4.5);
  const cell = count.reduce((best, n, c) => (n === most && (best < 0 || middle(c) < middle(best)) ? c : best), -1);
  if (hits.length > 0) return { cell, zone: hits, reason: most === places.length ? 'sure' : 'wounded', places: most };
  const [top, side] = [rowOf(cell) < SIZE / 2 ? 0 : SIZE / 2, columnOf(cell) < SIZE / 2 ? 0 : SIZE / 2];
  const zone = Array.from({ length: 25 }, (_, i) => (top + Math.floor(i / 5)) * SIZE + side + (i % 5));
  return { cell, zone, reason: 'likely', places: most };
}
