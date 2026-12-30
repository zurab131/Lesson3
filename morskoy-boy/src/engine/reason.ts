import { cellsOf, columnOf, haloOf, rowOf, SIZE, type Ship } from './fleet';
import { Mark } from './match';
import { cellsIn, isInPuzzle, lineCells, lineCount, puzzleMarks, sidesOf, sunkIn, type Puzzle } from './puzzle';

/**
 * Решатель рассуждает как игрок: видит только числа, открытые клетки и список кораблей.
 * Он же проверяет уровни и объясняет советы.
 */
export type Reason =
  /** В линии осталось ровно столько закрытых клеток, сколько в ней ещё не найдено. */
  | 'all'
  /** Раненому кораблю некуда продолжаться, кроме одной клетки. */
  | 'extend'
  /** Самому большому кораблю почти негде стоять, и все места проходят через эти клетки. */
  | 'place'
  /** Как ни расставляй корабли в линии, эти клетки заняты (или пусты). */
  | 'line'
  /** Предположим обратное — и ничего не сходится. */
  | 'try';
/** Что именно не сходится. */
export type Clash = 'few' | 'many' | 'wounded' | 'long' | 'place';

export interface Step {
  readonly reason: Reason;
  /** Клетки, про которые всё стало ясно. */
  readonly cells: readonly number[];
  readonly ship: boolean;
  /** Куда смотреть. */
  readonly zone: readonly number[];
  readonly line: number | null;
  /** Для `place` — размер корабля. */
  readonly length: number;
  readonly clash: Clash | null;
  readonly depth: number;
}

const U = 0;
const W = 1;
const S = 2;

/** То, что знает игрок. `wounded` — попадания, после которых корабль ещё не потоплен. */
export interface Facts {
  readonly size: number;
  readonly counts: readonly (number | null)[];
  readonly known: Uint8Array;
  readonly wounded: Uint8Array;
  /** Размеры ещё не потопленных кораблей, от большого к малому. */
  readonly rest: readonly number[];
}

/** `notes` — вода, до которой игрок уже додумался сам. Неверные отметки сюда не передают. */
export function factsOf(puzzle: Puzzle, shots: readonly number[], notes: readonly number[] = []): Facts {
  const marks = puzzleMarks(puzzle, shots);
  const known = new Uint8Array(SIZE * SIZE);
  const wounded = new Uint8Array(SIZE * SIZE);
  marks.forEach((mark, cell) => {
    if (mark === Mark.HIT || mark === Mark.SUNK) known[cell] = S;
    else if (mark !== Mark.UNKNOWN || !isInPuzzle(puzzle.size, cell)) known[cell] = W;
    if (mark === Mark.HIT) wounded[cell] = 1;
  });
  for (const cell of notes) if (known[cell] === U) known[cell] = W;
  const sunk = sunkIn(puzzle, new Set([...puzzle.open, ...shots]));
  const rest = puzzle.ships.filter((ship) => !sunk.includes(ship)).map((ship) => ship.size).sort((a, b) => b - a);
  const counts = Array.from({ length: puzzle.size * 2 }, (_, line) => lineCount(puzzle, line));
  return { size: puzzle.size, counts, known, wounded, rest };
}

const LINES = new Map<number, number[][]>();
function linesOf(size: number): number[][] {
  let lines = LINES.get(size);
  if (!lines) LINES.set(size, (lines = Array.from({ length: size * 2 }, (_, line) => lineCells(size, line))));
  return lines;
}
/** Соседи по ряду и столбцу. */
const cross = (size: number, cell: number): number[] => [cell - SIZE, cell + SIZE, cell - 1, cell + 1].filter((c) => c >= 0 && isInPuzzle(size, c) && (rowOf(c) === rowOf(cell) || columnOf(c) === columnOf(cell)));

/** Клетки корабля подряд вместе с этой. */
function runOf(size: number, known: Uint8Array, cell: number): number[] {
  const run = [cell];
  for (let i = 0; i < run.length; i++) for (const next of cross(size, run[i]!)) if (known[next] === S && !run.includes(next)) run.push(next);
  return run;
}

/** Места, куда ещё встаёт корабль такого размера. */
function placesOf(facts: Facts, length: number): number[][] {
  const { size, known, wounded, counts } = facts;
  const places: number[][] = [];
  const need = linesOf(size).map((cells, line) => (counts[line] === null ? size : counts[line]! - cells.filter((c) => known[c] === S).length));
  for (const cell of cellsIn(size))
    for (const vertical of length > 1 ? [false, true] : [false]) {
      const ship: Ship = { cell, size: length, vertical };
      if ((vertical ? rowOf(cell) : columnOf(cell)) + length > size) continue;
      const own = cellsOf(ship);
      if (own.some((c) => known[c] === W || (known[c] === S && !wounded[c]))) continue;
      // Корабль целиком из попаданий уже был бы потоплен.
      if (own.every((c) => known[c] === S)) continue;
      if (haloOf(ship).some((c) => isInPuzzle(size, c) && known[c] === S)) continue;
      const fresh = own.filter((c) => known[c] === U);
      const along = vertical ? size + columnOf(cell) : rowOf(cell);
      if (need[along]! < fresh.length || fresh.some((c) => need[vertical ? rowOf(c) : size + columnOf(c)]! < 1)) continue;
      places.push(own);
    }
  return places;
}

/** Раскладывает оставшиеся клетки линии всеми способами. Возвращает занятые всегда и пустые всегда. */
function lineChoices(facts: Facts, line: number): { always: number[]; never: number[] } | null {
  const { size, known, wounded, counts, rest } = facts;
  const cells = linesOf(size)[line]!;
  const count = counts[line];
  if (count === null || count === undefined) return null;
  const closed = cells.filter((c) => known[c] === U);
  const need = count - (cells.length - closed.length - cells.filter((c) => known[c] === W).length);
  if (need <= 0 || need >= closed.length) return null;
  const longest = rest[0] ?? 0;
  const seen = new Map<number, number>();
  let total = 0;
  const taken = new Set<number>();
  const fits = (): boolean => {
    let run: number[] = [];
    const good = (): boolean => {
      if (run.length === 0) return true;
      if (run.every((c) => known[c] === S && !wounded[c])) return true;
      if (run.length > longest) return false;
      // Два и больше подряд — корабль лежит вдоль линии, сбоку у него вода.
      if (run.length > 1) for (const c of run) for (const near of cross(size, c)) if (!cells.includes(near) && known[near] === S) return false;
      return true;
    };
    for (const c of cells) {
      if (known[c] === S || taken.has(c)) run.push(c);
      else {
        if (!good()) return false;
        run = [];
      }
    }
    return good();
  };
  const pick = (from: number, left: number): void => {
    if (left === 0) {
      if (!fits()) return;
      total++;
      for (const c of taken) seen.set(c, (seen.get(c) ?? 0) + 1);
      return;
    }
    for (let i = from; i <= closed.length - left; i++) {
      taken.add(closed[i]!);
      pick(i + 1, left - 1);
      taken.delete(closed[i]!);
    }
  };
  pick(0, need);
  if (total === 0) return null;
  return { always: closed.filter((c) => seen.get(c) === total), never: closed.filter((c) => !seen.has(c)) };
}

/** Проверяет предположение: дописывает очевидное, пока не упрётся в противоречие. */
function clashOf(facts: Facts, cell: number, value: number, rounds: number): { clash: Clash; line: number | null; at: number; depth: number } | null {
  const { size, counts, wounded, rest } = facts;
  const known = facts.known.slice();
  const longest = rest[0] ?? 0;
  const lines = linesOf(size);
  known[cell] = value;
  const isShip = (c: number) => known[c] === S;
  for (let depth = 0; depth <= rounds; depth++) {
    const next = new Map<number, number>();
    const set = (c: number, v: number) => void (known[c] === U && next.set(c, v));
    for (const c of cellsIn(size)) {
      if (known[c] !== S) continue;
      const sides = sidesOf(size, c, isShip);
      if (sides.some(isShip)) return { clash: 'long', line: null, at: c, depth };
      sides.forEach((s) => set(s, W));
      const run = runOf(size, known, c);
      if (run.length > longest && run.some((r) => wounded[r] || facts.known[r] === U)) return { clash: 'long', line: null, at: c, depth };
      if (wounded[c] && run.every((r) => wounded[r])) {
        const ways = [...new Set(run.flatMap((r) => cross(size, r)))].filter((w) => known[w] === U && (run.length === 1 || run.some((r) => rowOf(r) === rowOf(w)) === (rowOf(run[0]!) === rowOf(run[1]!))));
        if (ways.length === 0) return { clash: 'wounded', line: null, at: c, depth };
        if (ways.length === 1) set(ways[0]!, S);
      }
    }
    for (let line = 0; line < lines.length; line++) {
      const count = counts[line];
      if (count === null || count === undefined) continue;
      const cells = lines[line]!;
      const need = count - cells.filter(isShip).length;
      const closed = cells.filter((c) => known[c] === U);
      if (need < 0) return { clash: 'many', line, at: cell, depth };
      if (need > closed.length) return { clash: 'few', line, at: cell, depth };
      if (need === 0) closed.forEach((c) => set(c, W));
      else if (need === closed.length) closed.forEach((c) => set(c, S));
    }
    // Самому большому кораблю нужно место. Предположенные клетки считаем попаданиями.
    const guess = wounded.slice();
    for (const c of cellsIn(size)) if (known[c] === S && facts.known[c] === U) guess[c] = 1;
    if (longest > 1 && !hasPlace(size, known, guess, longest)) return { clash: 'place', line: null, at: cell, depth };
    if (next.size === 0) return null;
    next.forEach((v, c) => (known[c] = v));
  }
  return null;
}

/** Есть ли место хотя бы для одного корабля такой длины. Предположенные клетки могут уже составлять его целиком. */
function hasPlace(size: number, known: Uint8Array, open: Uint8Array, length: number): boolean {
  for (const cells of linesOf(size)) {
    let run = 0;
    for (const c of cells) {
      run = known[c] === U || (known[c] === S && open[c]) ? run + 1 : 0;
      if (run >= length) return true;
    }
  }
  return false;
}

const step = (reason: Reason, cells: readonly number[], ship: boolean, zone: readonly number[], more: Partial<Step> = {}): Step =>
  ({ reason, cells, ship, zone, line: null, length: 0, clash: null, depth: 0, ...more });

/** Сколько ходов вперёд разрешено держать в уме. */
export const DEEP = 6;

/** Самый простой следующий вывод. `null` — здесь нужен расчёт длиннее, чем `rounds`. */
export function reason(facts: Facts, rounds = DEEP): Step | null {
  const { size, known, wounded, counts, rest } = facts;
  const lines = linesOf(size);
  for (let line = 0; line < lines.length; line++) {
    const count = counts[line];
    if (count === null || count === undefined) continue;
    const closed = lines[line]!.filter((c) => known[c] === U);
    const need = count - lines[line]!.filter((c) => known[c] === S).length;
    if (need > 0 && need === closed.length) return step('all', closed, true, lines[line]!, { line });
  }
  for (const cell of cellsIn(size)) {
    if (!wounded[cell]) continue;
    const run = runOf(size, known, cell);
    const flat = run.length > 1 ? rowOf(run[0]!) === rowOf(run[1]!) : null;
    const ways = [...new Set(run.flatMap((c) => cross(size, c)))].filter((c) => known[c] === U && (flat === null || run.some((r) => rowOf(r) === rowOf(c)) === flat));
    if (ways.length === 1) return step('extend', ways, true, run);
  }
  const longest = rest[0] ?? 0;
  if (longest > 1 && rest[1] !== longest) {
    const places = placesOf(facts, longest);
    const common = (places[0] ?? []).filter((c) => known[c] === U && places.every((place) => place.includes(c)));
    if (common.length) return step('place', common, true, [...new Set(places.flat())], { length: longest });
  }
  let water: Step | null = null;
  for (let line = 0; line < lines.length; line++) {
    const found = lineChoices(facts, line);
    if (found?.always.length) return step('line', found.always, true, lines[line]!, { line });
    if (found?.never.length && !water) water = step('line', found.never, false, lines[line]!, { line });
  }
  if (water) return water;
  for (let limit = 0; limit <= rounds; limit++)
    for (const value of [W, S])
      for (const cell of cellsIn(size)) {
        if (known[cell] !== U) continue;
        const bad = clashOf(facts, cell, value, limit);
        if (bad) return step('try', [cell], value === W, bad.line === null ? [...new Set([cell, bad.at])] : lines[bad.line]!, { line: bad.line, clash: bad.clash, depth: bad.depth });
      }
  return null;
}

const COST: Record<Reason, number> = { all: 1, extend: 1, place: 3, line: 4, try: 6 };
const RANK: Record<Reason, number> = { all: 1, extend: 1, place: 2, line: 3, try: 4 };

export interface Grade {
  /** Общая трудность: чем больше, тем дольше думать. */
  score: number;
  /** Самый трудный нужный приём: 1–4 — приёмы по порядку, дальше прибавляется глубина предположения. */
  hardest: number;
  steps: number;
}

/** Решает задачу целиком рассуждением. `null` — без угадывания не выходит. */
export function grade(puzzle: Puzzle, rounds: number): Grade | null {
  const shots: number[] = [];
  const notes: number[] = [];
  const result: Grade = { score: 0, hardest: 0, steps: 0 };
  while (sunkIn(puzzle, new Set([...puzzle.open, ...shots])).length < puzzle.ships.length) {
    const next = reason(factsOf(puzzle, shots, notes), rounds);
    if (!next) return null;
    (next.ship ? shots : notes).push(...next.cells);
    result.score += COST[next.reason] + next.depth * 3;
    result.hardest = Math.max(result.hardest, RANK[next.reason] + next.depth);
    result.steps++;
  }
  return result;
}

/** Независимая проверка перебором: сколько флотов подходит к числам и открытым клеткам. Дальше `limit` не считает, -1 — слишком долго. */
export function countSolutions(puzzle: Puzzle, limit = 2, budget = 400_000): number {
  const { size } = puzzle;
  const lengths = puzzle.ships.map((s) => s.size).sort((a, b) => b - a);
  const lines = linesOf(size);
  const need = lines.map((_, line) => lineCount(puzzle, line));
  const start = factsOf(puzzle, []);
  const blocked = new Uint8Array(SIZE * SIZE);
  const mustCover = new Set<number>();
  // Условие перебор берёт из открытых клеток, а не из выводов решателя.
  for (const cell of puzzle.open) {
    if (start.known[cell] === S) mustCover.add(cell);
    else blocked[cell] = 1;
  }
  const marks = puzzleMarks(puzzle, []);
  const all = lengths.map((length) => {
    const places: { own: number[]; halo: number[] }[] = [];
    for (const cell of cellsIn(size))
      for (const vertical of length > 1 ? [false, true] : [false]) {
        if ((vertical ? rowOf(cell) : columnOf(cell)) + length > size) continue;
        const ship = { cell, size: length, vertical };
        const own = cellsOf(ship);
        // Открытое попадание говорит и о том, потоплен ли корабль.
        const isWhole = own.every((c) => mustCover.has(c));
        if (own.some((c) => blocked[c] || (mustCover.has(c) && (marks[c] === Mark.SUNK) !== isWhole))) continue;
        places.push({ own, halo: haloOf(ship).filter((c) => isInPuzzle(size, c)) });
      }
    return places;
  });
  const busy = new Uint8Array(SIZE * SIZE);
  const left = need.map((n) => n ?? Infinity);
  let found = 0;
  let nodes = 0;
  let covered = 0;
  const cellsLeft = lengths.map((_, i) => lengths.slice(i).reduce((a, b) => a + b, 0));
  const search = (index: number, from: number): void => {
    if (found >= limit || nodes > budget) return;
    if (index === lengths.length) {
      if (covered === mustCover.size && left.every((n) => n === 0 || n === Infinity)) found++;
      return;
    }
    if (mustCover.size - covered > cellsLeft[index]!) return;
    // Линии, которым уже не набрать своё число, дальше не пробуем.
    for (let line = 0; line < lines.length; line++) {
      const n = left[line]!;
      if (n === Infinity || n === 0) continue;
      let room = 0;
      for (const c of lines[line]!) if (!busy[c] && !blocked[c] && left[line < size ? size + columnOf(c) : rowOf(c)]! > 0) room++;
      if (room < n) return;
    }
    const places = all[index]!;
    for (let i = from; i < places.length; i++) {
      const { own, halo } = places[i]!;
      if (own.some((c) => busy[c])) continue;
      nodes++;
      for (const c of own) {
        left[rowOf(c)]!--;
        left[size + columnOf(c)]!--;
      }
      if (own.every((c) => left[rowOf(c)]! >= 0 && left[size + columnOf(c)]! >= 0)) {
        const mine = own.filter((c) => mustCover.has(c)).length;
        covered += mine;
        for (const c of own) busy[c]!++;
        for (const c of halo) busy[c]!++;
        search(index + 1, lengths[index + 1] === lengths[index] ? i + 1 : 0);
        for (const c of own) busy[c]!--;
        for (const c of halo) busy[c]!--;
        covered -= mine;
      }
      for (const c of own) {
        left[rowOf(c)]!++;
        left[size + columnOf(c)]!++;
      }
    }
  };
  search(0, 0);
  return nodes > budget ? -1 : found;
}
