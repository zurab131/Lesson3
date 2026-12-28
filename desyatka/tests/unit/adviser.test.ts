import { describe, expect, it } from 'vitest';
import { replay, statusOf } from '../../src/engine/game';
import { HINT_WIDTH, solve } from '../../src/engine/solver';
import { freeGame, modeRoute, TIER_COUNT, type Mode } from '../../src/levels';
import { Adviser } from '../../src/state/adviser';
import { Session } from '../../src/state/session';
import { randomMoves } from '../helpers';

const free = (tier: number, index: number): Mode => ({ kind: 'free', tier, index });
const follow = (session: Session, moves: readonly unknown[]) => {
  for (const m of moves as (readonly [number, number] | 'add')[]) session.dispatch(m === 'add' ? { type: 'add' } : { type: 'pair', a: m[0], b: m[1] });
};

/** Только слушает советы. Возвращает, сколько раз пришлось возвращаться. */
function obey(session: Session): number {
  const adviser = new Adviser(session);
  let backs = 0;
  for (let i = 0; i < 300 && session.status !== 'won'; i++) {
    const step = adviser.next()!;
    expect(step).not.toBeNull();
    if ('keep' in step) {
      backs++;
      expect(session.dispatch({ type: 'back', keep: step.keep })).toBe(true);
    } else {
      expect(session.dispatch(step.move === 'add' ? { type: 'add' } : { type: 'pair', a: step.move[0], b: step.move[1] })).toBe(true);
    }
  }
  expect(session.status).toBe('won');
  return backs;
}

describe('советы не ходят по кругу', () => {
  it('поле игрока «Начинающий, 15»: из тупика советы ведут к победе, возвращаясь один раз', () => {
    const mode = free(0, 14);
    let tried = 0;
    for (let i = 0; i < 400 && tried < 5; i++) {
      const { moves, game } = randomMoves(mode, `loop-${i}`);
      if (statusOf(game) !== 'stuck') continue;
      tried++;
      // Перед самым концом: добавление ещё есть, но победить уже нельзя.
      const session = Session.start(mode, 'id', () => 0);
      follow(session, moves.slice(0, moves.lastIndexOf('add')));
      expect(obey(session)).toBeLessThanOrEqual(1);
    }
    expect(tried).toBeGreaterThan(0);
  });

  it.each(Array.from({ length: TIER_COUNT }, (_, i) => i))('трудность %i: с любого места и из тупика — победа, возврат не больше одного', (tier) => {
    for (let i = 0; i < 20; i++) {
      const mode = free(tier, i * 5 + (i % 2) * 100);
      const { moves } = randomMoves(mode, `from-${i}`);
      const session = Session.start(mode, 'id', () => 0);
      follow(session, moves.slice(0, i % 3 === 0 ? moves.length : Math.floor((moves.length * i) / 20)));
      if (session.status === 'won') continue;
      expect(obey(session)).toBeLessThanOrEqual(1);
    }
  }, 30_000);

  it.each([0, 1, 2, 3])('уровни путешествия, часть %i: с начала, с середины и из тупика советы ведут к победе', (part) => {
    for (let index = part * 25; index < part * 25 + 25; index++) {
      const mode: Mode = { kind: 'level', index };
      const { moves } = randomMoves(mode, `journey-${index}`);
      for (const keep of [0, Math.floor(moves.length / 2), moves.length]) {
        const session = Session.start(mode, 'id', () => 0);
        follow(session, moves.slice(0, keep));
        if (session.status !== 'won') expect(obey(session), `${index + 1}`).toBeLessThanOrEqual(1);
      }
    }
  }, 60_000);

  it('каждое поле, которое не даётся быстрому поиску, записано, и запись верна', () => {
    let hard = 0;
    for (const tier of [2, 3, 4]) {
      for (let i = 0; i < 100; i++) {
        const { start, limit } = freeGame(tier, i);
        const route = modeRoute(free(tier, i));
        if (route) {
          hard++;
          expect(statusOf(replay(start, limit, 0, route)!)).toBe('won');
          expect(modeRoute(free(tier, i + 100))).toEqual(route);
        } else expect(solve(start, limit, HINT_WIDTH), `${tier}-${i}`).not.toBeNull();
      }
    }
    expect(hard).toBeGreaterThan(0);
  }, 40_000);
});
