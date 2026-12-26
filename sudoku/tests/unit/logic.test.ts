import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bit, parseGrid, shapeOf } from '../../src/engine/grid';
import { CLEARINGS, findReasoning, grade, holds, REACH, type ClearingRule } from '../../src/engine/logic';
import { candidates, findSolutions } from '../../src/engine/solver';
import { canonical } from '../../src/engine/twins';
import { clearingText, dictionaries } from '../../src/i18n';
import { freeGame, TIER_COUNT } from '../../src/levels';
import { POOLS } from '../../src/levels/pools';
import { twin } from '../../src/levels/shuffle';

/** Каких приёмов хватает и каких мало для каждой трудности. */
const NEEDS = [
  { reach: REACH.none, beyond: null, clues: [42, 48] },
  { reach: REACH.none, beyond: null, clues: [33, 38] },
  { reach: REACH.locked, beyond: REACH.none, clues: [17, 32] },
  { reach: REACH.sets, beyond: REACH.locked, clues: [17, 32] },
  { reach: REACH.all, beyond: REACH.sets, clues: [17, 32] },
] as const;

describe('поля по трудностям', () => {
  it.each(NEEDS.map((need, tier) => [tier, need] as const))('трудность %i: решение одно, логики хватает, более простой логики мало', (tier, need) => {
    expect(POOLS[tier]).toHaveLength(100);
    for (const text of POOLS[tier]!) {
      const grid = parseGrid(text);
      const clues = grid.filter(Boolean).length;
      expect(clues).toBeGreaterThanOrEqual(need.clues[0]);
      expect(clues).toBeLessThanOrEqual(need.clues[1]);
      const solutions = findSolutions(grid);
      expect(solutions).toHaveLength(1);
      const { solved, values } = grade(grid, need.reach);
      expect(solved, text).toBe(true);
      expect(values).toEqual(solutions[0]);
      if (need.beyond !== null) expect(grade(grid, need.beyond).solved, text).toBe(false);
    }
  });

  it('одинаковых полей нет, включая повёрнутые и переобозначенные', () => {
    const all = POOLS.flat().map((text) => canonical(parseGrid(text)));
    expect(new Set(all).size).toBe(TIER_COUNT * 100);
  });

  it('двойник после первой сотни: то же решение по сути и та же трудность, но другой вид', () => {
    for (let tier = 0; tier < TIER_COUNT; tier++) {
      for (let i = 0; i < 100; i += 9) {
        const base = parseGrid(POOLS[tier]![i]!);
        const copy = twin(base, `проверка-${i}`);
        expect(copy).not.toEqual(base);
        expect(canonical(copy)).toBe(canonical(base));
        expect(findSolutions(copy)).toHaveLength(1);
        expect(grade(copy, NEEDS[tier]!.reach).solved).toBe(true);
        const { beyond } = NEEDS[tier]!;
        if (beyond !== null) expect(grade(copy, beyond).solved).toBe(false);
      }
      expect(freeGame(tier, 100).givens).not.toEqual(freeGame(tier, 0).givens);
      expect(freeGame(tier, 137)).toEqual(freeGame(tier, 137));
    }
  });
});

describe('трудные советы', () => {
  /** Проверяет цепочку: каждый вывод держится, верная цифра нигде не исключена, последний ход доказан. */
  const check = (values: readonly number[], solution: readonly number[]) => {
    const found = findReasoning(values);
    if (!found) return null;
    const shape = shapeOf(values);
    const possible = candidates(shape, values);
    for (const step of found.clearings) {
      expect(holds(possible, step)).toBe(true);
      for (const [cell, mask] of step.removed) {
        expect(mask & bit(solution[cell]!)).toBe(0);
        possible[cell]! &= ~mask;
      }
    }
    const { rule, cell, digit, unit } = found.move;
    expect(solution[cell]).toBe(digit);
    if (rule === 'single') expect(possible[cell]).toBe(bit(digit));
    else expect(unit.filter((c) => possible[c]! & bit(digit))).toEqual([cell]);
    return found;
  };

  it('ведут от начала до конца каждое поле «Мастера» и «Меги», все приёмы встречаются', () => {
    const met = new Set<ClearingRule>();
    let longest = 0;
    for (const tier of [2, 3, 4]) {
      for (let i = 0; i < 100; i++) {
        const { givens, solution } = freeGame(tier, i);
        const values = [...givens];
        while (values.some((v) => !v)) {
          const found = check(values, solution);
          expect(found).not.toBeNull();
          values[found!.move.cell] = found!.move.digit;
          longest = Math.max(longest, found!.clearings.length);
          for (const step of found!.clearings) {
            met.add(step.rule);
            for (const t of Object.values(dictionaries)) expect(clearingText(t, step)).toMatch(/^[^%]{20,105}$/);
          }
        }
      }
    }
    expect([...met].sort()).toEqual([...CLEARINGS].sort());
    console.info(`самая длинная цепочка: ${longest}`);
  });

  it('из любого верного положения совет есть', () => {
    fc.assert(
      fc.property(fc.nat(TIER_COUNT - 1), fc.nat(99), fc.array(fc.nat(80), { maxLength: 50 }), (tier, index, filled) => {
        const { givens, solution } = freeGame(tier, index);
        const values = givens.map((v, cell) => v || (filled.includes(cell) ? solution[cell]! : 0));
        if (values.some((v) => !v)) expect(check(values, solution)).not.toBeNull();
      }),
      { numRuns: 600 },
    );
  });
});
