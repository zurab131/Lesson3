import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hasPair, pairsOf, replay, statusOf, suits, type Board, type Game, type Move } from '../../src/engine/game';
import { search, solve } from '../../src/engine/solver';
import { CHAPTERS, freeGame, LEVEL_COUNT, levelGame, TIER_COUNT, tierLimit, tierSize } from '../../src/levels';
import { LEVEL_DATA } from '../../src/levels/data';
import { twin } from '../../src/levels/shuffle';
import { field, freeSolution, levelSolution } from '../helpers';

const clears = ({ start, limit }: Game, moves: Move[]) => {
  const end = replay(start, limit, 0, moves);
  expect(end && statusOf(end)).toBe('won');
  expect(end!.added).toBeLessThanOrEqual(limit);
};
const tiers = Array.from({ length: TIER_COUNT }, (_, i) => i);
const all = Array.from({ length: LEVEL_COUNT }, (_, i) => i);

describe('путешествие', () => {
  it('каждый из 30 уровней очищается в пределах своих добавлений', () => {
    expect(LEVEL_COUNT).toBe(30);
    for (const i of all) clears(levelGame(i), levelSolution(i));
  });

  it('есть уровни совсем без добавлений, первый — такой', () => {
    const none = all.filter((i) => levelGame(i).limit === 0);
    expect(none.length).toBeGreaterThanOrEqual(6);
    expect(none[0]).toBe(0);
  });

  it('первые два уровня проходятся любыми ходами', () => {
    const everyWay = (board: Board): boolean => {
      const pairs = pairsOf(board);
      if (pairs.length === 0) return !board.some(Boolean);
      return pairs.every(([a, b]) => everyWay(board.map((v, c) => (c === a || c === b ? 0 : v))));
    };
    for (const i of [0, 1]) expect(everyWay(levelGame(i).start)).toBe(true);
  });

  it('главы идут по порядку и начинаются с первого уровня', () => {
    expect(CHAPTERS[0]).toBe(0);
    expect([...CHAPTERS].sort((a, b) => a - b)).toEqual(CHAPTERS);
    expect(CHAPTERS[CHAPTERS.length - 1]).toBeLessThan(LEVEL_COUNT);
  });

  it('выпущенные уровни не меняются', () => {
    // Изменилась эта строка — изменились уровни, которые люди уже прошли. Так нельзя.
    expect(createHash('sha256').update(JSON.stringify(LEVEL_DATA)).digest('hex').slice(0, 16)).toBe('2b332b27db92e70c');
  });
});

describe('игра по трудностям', () => {
  it('все 500 полей очищаются в пределах добавлений, одинаковых нет', () => {
    const seen = new Set<string>();
    for (const tier of tiers) {
      for (let i = 0; i < 100; i++) {
        const game = freeGame(tier, i);
        expect([game.start.length, game.limit]).toEqual([tierSize(tier), tierLimit(tier)]);
        expect(hasPair(game.start)).toBe(true);
        clears(game, freeSolution(tier, i));
        seen.add(game.start.join(''));
      }
    }
    expect(seen.size).toBe(500);
  });

  it('двойники после первой сотни решаются теми же ходами и отличаются от образца', () => {
    let other = 0;
    for (const tier of tiers) {
      for (const i of [100, 137, 199, 250, 5321]) {
        const game = freeGame(tier, i);
        clears(game, freeSolution(tier, i % 100));
        if (game.start.join('') !== freeGame(tier, i % 100).start.join('')) other++;
      }
    }
    expect(other).toBeGreaterThanOrEqual(24);
  });

  it('двойник сохраняет, какие числа подходят друг другу', () => {
    const row = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let s = 0; s < 40; s++) {
      const names = twin(row, `s${s}`);
      expect([...names].sort()).toEqual(row);
      for (const a of row) for (const b of row) expect(suits(names[a - 1]!, names[b - 1]!)).toBe(suits(a, b));
    }
  });

  it('от «Начинающего» к «Меге» чисел больше, а добавлений меньше', () => {
    for (const tier of tiers.slice(1)) {
      expect(tierSize(tier)).toBeGreaterThan(tierSize(tier - 1));
      expect(tierLimit(tier)).toBeLessThanOrEqual(tierLimit(tier - 1));
    }
  });
});

describe('решатель', () => {
  it('находит решения сам, и они верны', () => {
    for (const i of all) {
      const game = levelGame(i);
      clears(game, solve(game.start, game.limit, 60)!);
    }
  });

  it('узкий поиск совета тоже справляется почти всегда', () => {
    const found = tiers.flatMap((tier) => Array.from({ length: 12 }, (_, i) => freeGame(tier, i))).filter((g) => solve(g.start, g.limit, 30));
    expect(found.length).toBeGreaterThanOrEqual(54);
  });

  it('говорит «не очистить», только когда перебрал всё', () => {
    expect(search(field('112'), 0, 30)).toEqual({ moves: null, sure: true });
    expect(search(field('12'), 0, 30)).toEqual({ moves: null, sure: true });
    // Та же проверка полным перебором на маленьких полях.
    const canClear = (board: Board): boolean =>
      !board.some(Boolean) || pairsOf(board).some(([a, b]) => canClear(board.map((v, c) => (c === a || c === b ? 0 : v))));
    let dead = 0;
    for (let s = 0; s < 300; s++) {
      const board = Array.from({ length: 10 }, (_, i) => ((s * 7 + i * i * 3 + ((s >> (i % 6)) & 3)) % 9) + 1);
      const { moves, sure } = search(board, 0, 30);
      if (moves) expect(canClear(board)).toBe(true);
      else if (sure) {
        dead++;
        expect(canClear(board)).toBe(false);
      }
    }
    expect(dead).toBeGreaterThan(50);
  });
});
