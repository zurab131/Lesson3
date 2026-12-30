import { isAdjacent, stationMap, type Puzzle } from './puzzle';

/**
 * Проведённые линии. У каждой пары два куска: от первой станции и от второй, оба начинаются со станции.
 * Пара соединена, когда первый кусок дошёл до второй станции; второй кусок тогда — одна станция.
 */
export type Strands = readonly [readonly number[], readonly number[]];
export type Lines = readonly Strands[];

export const emptyLines = ({ pairs }: Puzzle): Lines => pairs.map(([a, b]) => [[a], [b]]);

export const isJoined = (puzzle: Puzzle, lines: Lines, pair: number): boolean => {
  const [first] = lines[pair]!;
  return first.length > 1 && first[first.length - 1] === puzzle.pairs[pair]![1];
};

/** Чья клетка: номер пары или −1. */
export function owners(puzzle: Puzzle, lines: Lines): Int8Array {
  const map = stationMap(puzzle);
  lines.forEach((strands, pair) => strands.forEach((strand) => strand.forEach((cell) => { map[cell] = pair; })));
  return map;
}

export const joinedCount = (puzzle: Puzzle, lines: Lines): number => lines.filter((_, i) => isJoined(puzzle, lines, i)).length;
export const filledCount = (puzzle: Puzzle, lines: Lines): number => owners(puzzle, lines).filter((o) => o >= 0).length;

/** Победа: все пары соединены и ни одной пустой клетки. */
export const isSolved = (puzzle: Puzzle, lines: Lines): boolean =>
  joinedCount(puzzle, lines) === puzzle.pairs.length && filledCount(puzzle, lines) === puzzle.size ** 2;

/**
 * Одно движение пальца. Линия растёт из клетки, где палец коснулся поля. Чужие линии и станции не трогает:
 * упёрлась — стоит. Назад по себе — укорачивается. Исходные линии хранятся, поэтому возврат ничего не портит.
 */
export class Stroke {
  readonly pair: number;
  /** Путь от станции до пальца. null, пока палец не сдвинулся: простое касание ничего не меняет. */
  private path: number[] | null = null;
  /** Который из двух кусков растёт. */
  private side: 0 | 1 = 0;
  /** Второй кусок, каким он был до движения. */
  private rest: readonly number[] = [];
  /** Палец пока идёт вперёд по уже проведённой линии: она остаётся целой. */
  private follow: readonly number[] | null = null;
  private readonly owner: Int8Array;
  /** Клетка, где палец был до этого. */
  private finger: number;

  private constructor(private readonly puzzle: Puzzle, private readonly before: Lines, private readonly start: number, pair: number) {
    this.pair = pair;
    this.finger = start;
    this.owner = owners(puzzle, before);
  }

  /** null — в этой клетке нет линии, вести нечего. */
  static begin(puzzle: Puzzle, lines: Lines, cell: number): Stroke | null {
    const pair = owners(puzzle, lines)[cell]!;
    return pair < 0 ? null : new Stroke(puzzle, lines, cell, pair);
  }

  /** Клетка, из которой линия продолжится. */
  get head(): number {
    return this.path ? this.path[this.path.length - 1]! : this.start;
  }

  /** Решает по первому шагу, какой кусок ведём. */
  private open(to: number): void {
    const { puzzle, before, start, pair } = this;
    const [a, b] = puzzle.pairs[pair]!;
    if (isJoined(puzzle, before, pair)) {
      const line = before[pair]![0];
      const at = line.indexOf(start);
      if (at === 0 || at === line.length - 1) {
        // От станции в новую сторону — начинаем заново. Вдоль линии — ничего не меняется.
        this.side = at === 0 ? 0 : 1;
        const along = at === 0 ? line : [...line].reverse();
        this.path = [start];
        this.rest = to === along[1] ? along.slice(1).reverse() : [at === 0 ? b : a];
        return;
      }
      // С середины: обе половины остаются, идём от той, что позади пальца.
      const back = to === line[at - 1];
      this.side = back ? 1 : 0;
      this.path = back ? line.slice(at).reverse() : line.slice(0, at + 1);
      this.rest = back ? line.slice(0, at) : line.slice(at + 1).reverse();
      return;
    }
    this.side = before[pair]![0].includes(start) ? 0 : 1;
    const own = before[pair]![this.side];
    this.rest = before[pair]![this.side === 0 ? 1 : 0];
    this.path = own.slice(0, own.indexOf(start) + 1);
    this.follow = own;
  }

  /** Палец вошёл в клетку. true, если линии изменились. */
  move(to: number): boolean {
    const { size } = this.puzzle;
    const from = this.finger;
    this.finger = to;
    if (to === this.head) return false;
    if (isAdjacent(size, this.head, to)) return this.step(to);
    const [dx, dy] = [(to % size) - (this.head % size), Math.floor(to / size) - Math.floor(this.head / size)];
    // Уголок: палец прошёл через угол клетки. Идём через ту из двух, что свободна.
    if (from === this.head && Math.abs(dx) === 1 && Math.abs(dy) === 1) {
      const corners = [this.head + dx, this.head + dy * size];
      const free = corners.find((c) => this.canEnter(c) && this.canEnter(to));
      if (free !== undefined) return this.step(free) && this.step(to);
    }
    return false;
  }

  private canEnter(cell: number): boolean {
    const owner = this.owner[cell]!;
    return owner < 0 || owner === this.pair;
  }

  private step(to: number): boolean {
    if (!this.canEnter(to)) return false;
    if (!this.path) this.open(to);
    const path = this.path!;
    const inside = path.indexOf(to);
    if (this.follow) {
      const forward = this.follow[path.length] === to;
      if (!forward) this.follow = null;
    }
    if (inside >= 0) {
      path.length = inside + 1;
      return true;
    }
    const goal = this.rest[0]!;
    // Дошли до второй станции: дальше линии идти некуда, только назад.
    if (path[path.length - 1] === goal) return false;
    path.push(to);
    return true;
  }

  /** Линии вместе с этим движением. */
  get lines(): Lines {
    const { path, before, pair } = this;
    if (!path) return before;
    const mine: readonly number[] = this.follow ?? path;
    let grown = mine;
    let other: readonly number[] = this.rest;
    // Первая от своей станции клетка второго куска, которой коснулась линия.
    const met = this.follow ? -1 : this.rest.findIndex((cell) => path.includes(cell));
    if (met >= 0 && this.rest[met] === path[path.length - 1]) {
      // Палец сейчас на ней: куски сомкнулись.
      grown = [...path, ...this.rest.slice(0, met).reverse()];
      other = [this.rest[0]!];
    } else if (met >= 0) {
      // Прошли насквозь: от второго куска остаётся то, что до встречи.
      other = this.rest.slice(0, met);
    }
    const joined = other.length === 1 && grown.length > 1 && grown[grown.length - 1] === other[0];
    const strands: Strands = this.side === 0 || joined
      ? [this.side === 0 ? grown : [...grown].reverse(), joined ? [this.puzzle.pairs[pair]![1]] : other]
      : [other, grown];
    return before.map((old, i) => (i === pair ? strands : old));
  }
}

/** Стирает линию пары целиком. */
export const erase = (puzzle: Puzzle, lines: Lines, pair: number): Lines =>
  lines.map((old, i) => (i === pair ? [[puzzle.pairs[pair]![0]], [puzzle.pairs[pair]![1]]] : old));

export const sameLines = (a: Lines, b: Lines): boolean =>
  a === b || a.every((strands, i) => strands.every((strand, s) => {
    const other = b[i]![s as 0 | 1];
    return strand.length === other.length && strand.every((cell, k) => cell === other[k]);
  }));

/** Проверяет линии из сохранения: только соседние клетки, без повторов и чужих станций. */
export function isValid(puzzle: Puzzle, lines: Lines): boolean {
  if (lines.length !== puzzle.pairs.length) return false;
  const used = new Set<number>();
  const station = stationMap(puzzle);
  return lines.every((strands, pair) => {
    if (strands.length !== 2) return false;
    const joined = isJoined(puzzle, lines, pair);
    if (joined && strands[1].length !== 1) return false;
    return strands.every((strand, side) => {
      if (strand[0] !== puzzle.pairs[pair]![side]) return false;
      return strand.every((cell, i) => {
        if (!Number.isInteger(cell) || cell < 0 || cell >= puzzle.size ** 2) return false;
        if (i > 0 && !isAdjacent(puzzle.size, strand[i - 1]!, cell)) return false;
        const end = side === 0 && joined && i === strand.length - 1;
        if (i > 0 && station[cell]! >= 0 && !end) return false;
        if (end) return true;
        if (used.has(cell)) return false;
        used.add(cell);
        return true;
      });
    });
  });
}

/**
 * Ход касаниями, без ведения пальцем: от выбранной клетки линия идёт к соседней или дальше по прямой.
 * Если туда не пройти, касание только выбирает линию. cursor — клетка, от которой пойдёт следующий ход.
 */
export function tapLine(puzzle: Puzzle, lines: Lines, cursor: number | null, cell: number): { lines: Lines; cursor: number | null } {
  const { size } = puzzle;
  const owner = owners(puzzle, lines);
  const pick = owner[cell]! >= 0 ? cell : cursor;
  if (cursor === null || cursor === cell) return { lines, cursor: pick };
  const [dx, dy] = [(cell % size) - (cursor % size), Math.floor(cell / size) - Math.floor(cursor / size)];
  const stroke = dx === 0 || dy === 0 ? Stroke.begin(puzzle, lines, cursor) : null;
  if (!stroke) return { lines, cursor: pick };
  const step = Math.sign(dx) + Math.sign(dy) * size;
  for (let at = cursor + step; ; at += step) {
    if (!stroke.move(at)) return { lines, cursor: pick };
    if (at === cell) break;
  }
  const next = stroke.lines;
  // Связь готова: следующее случайное касание рядом не должно её начать заново.
  return { lines: next, cursor: isJoined(puzzle, next, stroke.pair) ? null : cell };
}
