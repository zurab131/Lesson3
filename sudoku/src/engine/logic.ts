import { bit, countDigits, shapeOf, type Shape } from './grid';
import { candidates, findMove, type Deduction } from './solver';

/**
 * Трудные приёмы. Они не ставят цифру сразу, а исключают лишние, от простого к трудному:
 * box, line — цифра блока заперта в линии и наоборот; pair, triple — две или три клетки делят свои цифры;
 * hiddenPair, hiddenTriple — двум или трём цифрам остались две или три клетки;
 * rectangle — X-Wing; wing — XY-Wing; net — Swordfish.
 */
export const CLEARINGS = [
  'lockedBox', 'lockedLine', 'pair', 'hiddenPair', 'triple', 'hiddenTriple', 'rectangle', 'wing', 'net',
] as const;
export type ClearingRule = (typeof CLEARINGS)[number];
/** Сколько первых приёмов из списка можно применять. */
export const REACH = { none: 0, locked: 2, pairs: 4, sets: 6, rectangle: 7, all: 9 } as const;

export interface Clearing {
  rule: ClearingRule;
  /** Набор цифр, о которых речь. */
  digits: number;
  /** Клетки, на которых держится вывод. */
  cells: readonly number[];
  /** Блок, ряды или столбцы, где эти клетки стоят. */
  unit: readonly number[];
  /** Для pair, triple и wing: какие цифры могут быть в каждой из cells. */
  masks: readonly number[] | null;
  /** Что исключено: клетка и набор цифр. */
  removed: readonly (readonly [cell: number, mask: number])[];
}

/** Цепочка рассуждений до ближайшей цифры. */
export interface Reasoning {
  clearings: readonly Clearing[];
  move: Deduction;
}

type Possible = readonly number[];

function* choose<T>(list: readonly T[], count: number, from = 0): Generator<T[]> {
  if (count === 0) {
    yield [];
    return;
  }
  for (let i = from; i <= list.length - count; i++) {
    for (const rest of choose(list, count - 1, i + 1)) yield [list[i]!, ...rest];
  }
}

const merge = (possible: Possible, cells: readonly number[]): number => cells.reduce((mask, c) => mask | possible[c]!, 0);

/** Что приём убирает из клеток. Пусто — приём бесполезен. */
const strip = (possible: Possible, cells: readonly number[], mask: number): [number, number][] =>
  cells.flatMap((c): [number, number][] => (possible[c]! & mask ? [[c, possible[c]! & mask]] : []));

function locked(shape: Shape, possible: Possible, rule: 'lockedBox' | 'lockedLine'): Clearing | null {
  const lines = [...shape.rows, ...shape.columns];
  const [from, into] = rule === 'lockedBox' ? [shape.boxes, lines] : [lines, shape.boxes];
  for (const unit of from) {
    for (let digit = 1; digit <= shape.size; digit++) {
      const cells = unit.filter((c) => possible[c]! & bit(digit));
      if (cells.length < 2) continue;
      for (const other of into) {
        if (!cells.every((c) => other.includes(c))) continue;
        const removed = strip(possible, other.filter((c) => !unit.includes(c)), bit(digit));
        if (removed.length > 0) return { rule, digits: bit(digit), cells, unit, masks: null, removed };
      }
    }
  }
  return null;
}

function naked(shape: Shape, possible: Possible, count: 2 | 3): Clearing | null {
  for (const unit of [...shape.boxes, ...shape.rows, ...shape.columns]) {
    const small = unit.filter((c) => possible[c] && countDigits(possible[c]!) <= count);
    for (const cells of choose(small, count)) {
      const digits = merge(possible, cells);
      if (countDigits(digits) !== count) continue;
      const removed = strip(possible, unit.filter((c) => !cells.includes(c)), digits);
      if (removed.length > 0) {
        return { rule: count === 2 ? 'pair' : 'triple', digits, cells, unit, masks: cells.map(() => digits), removed };
      }
    }
  }
  return null;
}

function hidden(shape: Shape, possible: Possible, count: 2 | 3): Clearing | null {
  for (const unit of [...shape.boxes, ...shape.rows, ...shape.columns]) {
    const places = new Map<number, number[]>();
    for (let digit = 1; digit <= shape.size; digit++) {
      const cells = unit.filter((c) => possible[c]! & bit(digit));
      if (cells.length >= 1 && cells.length <= count) places.set(digit, cells);
    }
    for (const chosen of choose([...places.keys()], count)) {
      const cells = [...new Set(chosen.flatMap((digit) => places.get(digit)!))];
      if (cells.length !== count) continue;
      const digits = chosen.reduce((mask, digit) => mask | bit(digit), 0);
      const removed = strip(possible, cells, ~digits);
      if (removed.length > 0) return { rule: count === 2 ? 'hiddenPair' : 'hiddenTriple', digits, cells, unit, masks: null, removed };
    }
  }
  return null;
}

function fish(shape: Shape, possible: Possible, count: 2 | 3): Clearing | null {
  const sides = [[shape.rows, shape.columns], [shape.columns, shape.rows]] as const;
  for (let digit = 1; digit <= shape.size; digit++) {
    for (const [lines, crossing] of sides) {
      const fit = lines.filter((line) => {
        const n = line.filter((c) => possible[c]! & bit(digit)).length;
        return n >= 2 && n <= count;
      });
      for (const chosen of choose(fit, count)) {
        const unit = chosen.flat();
        const cells = unit.filter((c) => possible[c]! & bit(digit));
        const cover = crossing.filter((line) => line.some((c) => cells.includes(c)));
        if (cover.length !== count) continue;
        const removed = strip(possible, cover.flat().filter((c) => !unit.includes(c)), bit(digit));
        if (removed.length > 0) return { rule: count === 2 ? 'rectangle' : 'net', digits: bit(digit), cells, unit, masks: null, removed };
      }
    }
  }
  return null;
}

/** Три клетки по две цифры: какой бы ни была средняя, одна из крайних даст общую цифру. */
function wing(shape: Shape, possible: Possible): Clearing | null {
  const twos = possible.flatMap((mask, c) => (countDigits(mask) === 2 ? [c] : []));
  for (const pivot of twos) {
    const near = twos.filter((c) => shape.peers[pivot]!.includes(c));
    for (const [a, b] of choose(near, 2) as Generator<[number, number]>) {
      const shared = possible[a]! & possible[b]!;
      if (countDigits(shared) !== 1 || shared & possible[pivot]!) continue;
      if (countDigits(possible[a]! | possible[b]! | possible[pivot]!) !== 3) continue;
      const seen = shape.peers[a]!.filter((c) => c !== pivot && shape.peers[b]!.includes(c));
      const removed = strip(possible, seen, shared);
      const cells = [pivot, a, b];
      if (removed.length > 0) return { rule: 'wing', digits: shared, cells, unit: cells, masks: cells.map((c) => possible[c]!), removed };
    }
  }
  return null;
}

function findClearing(shape: Shape, possible: Possible, reach: number): Clearing | null {
  const finders: (() => Clearing | null)[] = [
    () => locked(shape, possible, 'lockedBox'),
    () => locked(shape, possible, 'lockedLine'),
    () => naked(shape, possible, 2),
    () => hidden(shape, possible, 2),
    () => naked(shape, possible, 3),
    () => hidden(shape, possible, 3),
    () => fish(shape, possible, 2),
    () => wing(shape, possible),
    () => fish(shape, possible, 3),
  ];
  for (const find of finders.slice(0, reach)) {
    const found = find();
    if (found) return found;
  }
  return null;
}

function apply(possible: number[], clearing: Clearing): void {
  for (const [cell, mask] of clearing.removed) possible[cell]! &= ~mask;
}

/** Держится ли вывод при том, что сейчас известно о клетках. */
export function holds(possible: Possible, { digits, cells, unit, masks }: Clearing): boolean {
  if (masks) return cells.every((c, i) => (possible[c]! & ~masks[i]!) === 0);
  return unit.every((c) => cells.includes(c) || (possible[c]! & digits) === 0);
}

function proves(possible: Possible, { rule, cell, digit, unit }: Deduction): boolean {
  if (rule === 'single') return possible[cell] === bit(digit);
  return unit.filter((c) => possible[c]! & bit(digit)).length === 1;
}

/** Ближайшая цифра и только те рассуждения, без которых к ней не прийти. */
export function findReasoning(values: readonly number[], reach: number = REACH.all): Reasoning | null {
  const shape = shapeOf(values);
  const start = candidates(shape, values);
  const possible = [...start];
  let clearings: Clearing[] = [];
  for (;;) {
    const move = findMove(shape, values, possible);
    if (move) {
      const enough = (list: Clearing[]) => {
        const known = [...start];
        for (const step of list) {
          if (!holds(known, step)) return false;
          apply(known, step);
        }
        return proves(known, move);
      };
      for (let i = clearings.length - 1; i >= 0; i--) {
        const shorter = clearings.filter((_, n) => n !== i);
        if (enough(shorter)) clearings = shorter;
      }
      return { clearings, move };
    }
    const clearing = findClearing(shape, possible, reach);
    if (!clearing) return null;
    clearings.push(clearing);
    apply(possible, clearing);
  }
}

export interface Grade {
  solved: boolean;
  values: number[];
  /** Сколько раз понадобился каждый трудный приём. */
  uses: Record<ClearingRule, number>;
}

/** Решает поле рассуждением и считает трудные приёмы. */
export function grade(givens: readonly number[], reach: number = REACH.all): Grade {
  const shape = shapeOf(givens);
  const values = [...givens];
  const possible = candidates(shape, values);
  const uses = Object.fromEntries(CLEARINGS.map((rule) => [rule, 0])) as Record<ClearingRule, number>;
  for (;;) {
    const move = findMove(shape, values, possible);
    if (move) {
      values[move.cell] = move.digit;
      possible[move.cell] = 0;
      for (const peer of shape.peers[move.cell]!) possible[peer]! &= ~bit(move.digit);
      continue;
    }
    const clearing = findClearing(shape, possible, reach);
    if (!clearing) break;
    uses[clearing.rule]++;
    apply(possible, clearing);
  }
  return { solved: values.every(Boolean), values, uses };
}
