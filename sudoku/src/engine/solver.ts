import { allDigits, bit, boxOf, countDigits, lowestDigit, shapeOf, type Shape } from './grid';

/**
 * Приёмы от простого к трудному:
 * single — в клетке возможна одна цифра; box — в блоке для цифры одно место; line — то же в ряду или столбце.
 */
export const RULES = ['single', 'box', 'line'] as const;
export type Rule = (typeof RULES)[number];

export interface Deduction {
  rule: Rule;
  cell: number;
  digit: number;
  /** Блок, ряд или столбец, о котором речь. Для single — сама клетка. */
  unit: readonly number[];
  /** Цифры на поле, из которых следует вывод. */
  reasons: readonly number[];
}

/** Что может стоять в каждой пустой клетке по правилам. В занятой — ноль. */
export function candidates(shape: Shape, values: readonly number[]): number[] {
  return values.map((value, cell) => {
    if (value) return 0;
    let mask = allDigits(shape);
    for (const peer of shape.peers[cell]!) if (values[peer]) mask &= ~bit(values[peer]!);
    return mask;
  });
}

/** Самый простой доступный ход или null. Видит только то же, что и игрок. */
export function findStep(values: readonly number[], allowed: readonly Rule[] = RULES): Deduction | null {
  const shape = shapeOf(values);
  return findMove(shape, values, candidates(shape, values), allowed);
}

/** То же, когда часть цифр в клетках уже исключена рассуждением. */
export function findMove(
  shape: Shape,
  values: readonly number[],
  possible: readonly number[],
  allowed: readonly Rule[] = RULES,
): Deduction | null {
  for (const rule of allowed) {
    const found = rule === 'single' ? findSingle(shape, values, possible) : findPlace(shape, values, possible, rule);
    if (found) return found;
  }
  return null;
}

function findSingle(shape: Shape, values: readonly number[], possible: readonly number[]): Deduction | null {
  // Из нескольких таких клеток берём ту, где соседей видно больше в одном месте: её легче проверить.
  let best: Deduction | null = null;
  let ease = -1;
  possible.forEach((mask, cell) => {
    if (countDigits(mask) !== 1) return;
    const filled = shape.peers[cell]!.filter((peer) => values[peer]);
    if (filled.length <= ease) return;
    ease = filled.length;
    const seen = new Set<number>();
    const reasons = filled.filter((peer) => !seen.has(values[peer]!) && seen.add(values[peer]!));
    best = { rule: 'single', cell, digit: lowestDigit(mask), unit: [cell], reasons };
  });
  return best;
}

function findPlace(shape: Shape, values: readonly number[], possible: readonly number[], rule: 'box' | 'line'): Deduction | null {
  const units = rule === 'box' ? shape.boxes : [...shape.rows, ...shape.columns];
  for (const unit of units) {
    for (let digit = 1; digit <= shape.size; digit++) {
      const places = unit.filter((cell) => possible[cell]! & bit(digit));
      if (places.length !== 1) continue;
      const cell = places[0]!;
      const blocked = unit.filter((other) => other !== cell && !values[other]);
      const reasons = new Set<number>();
      for (const other of blocked) {
        const reason = shape.peers[other]!.find((peer) => values[peer] === digit);
        if (reason !== undefined) reasons.add(reason);
      }
      return { rule, cell, digit, unit, reasons: [...reasons] };
    }
  }
  return null;
}

export interface Solved {
  solved: boolean;
  values: number[];
  /** Сколько раз понадобился каждый приём. */
  steps: Record<Rule, number>;
}

/** Решает поле рассуждением, каждый раз выбирая самый простой приём. */
export function solve(givens: readonly number[], allowed: readonly Rule[] = RULES): Solved {
  const values = [...givens];
  const steps: Record<Rule, number> = { single: 0, box: 0, line: 0 };
  for (;;) {
    const step = findStep(values, allowed);
    if (!step) break;
    values[step.cell] = step.digit;
    steps[step.rule]++;
  }
  return { solved: values.every(Boolean), values, steps };
}

/**
 * Полный перебор, от приёмов не зависит. Возвращает не больше limit решений:
 * двух достаточно, чтобы узнать, единственное ли решение.
 */
export function findSolutions(givens: readonly number[], limit = 2): number[][] {
  const shape = shapeOf(givens);
  const full = allDigits(shape);
  const { size } = shape;
  const rows = Array.from({ length: size }, () => full);
  const columns = Array.from({ length: size }, () => full);
  const boxes = Array.from({ length: size }, () => full);
  const values = [...givens];
  const boxIndex = values.map((_, cell) => boxOf(shape, cell));
  const take = (cell: number, mask: number) => {
    rows[Math.floor(cell / size)]! ^= mask;
    columns[cell % size]! ^= mask;
    boxes[boxIndex[cell]!]! ^= mask;
  };
  const free = (cell: number) => rows[Math.floor(cell / size)]! & columns[cell % size]! & boxes[boxIndex[cell]!]!;
  for (let cell = 0; cell < values.length; cell++) {
    const value = values[cell]!;
    if (!value) continue;
    if (!(free(cell) & bit(value))) return [];
    take(cell, bit(value));
  }
  const found: number[][] = [];
  const search = (): void => {
    let target = -1;
    let options = 0;
    let fewest = 99;
    for (let cell = 0; cell < values.length && fewest > 1; cell++) {
      if (values[cell]) continue;
      const mask = free(cell);
      const count = countDigits(mask);
      if (count < fewest) [target, options, fewest] = [cell, mask, count];
    }
    if (target < 0) {
      found.push([...values]);
      return;
    }
    for (let rest = options; rest && found.length < limit; rest &= rest - 1) {
      const mask = rest & -rest;
      values[target] = lowestDigit(mask);
      take(target, mask);
      search();
      take(target, mask);
      values[target] = 0;
    }
  };
  search();
  return found;
}
