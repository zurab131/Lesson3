import type { Move } from '../engine/game';
import { common, findWay } from '../engine/solver';
import { modeRoute } from '../levels';
import type { Session } from './session';

/** Что делать дальше: сделать ход или вернуться к полю после keep ходов. */
export type Step = { move: Move } | { keep: number; dead: boolean };

/**
 * Советчик помнит найденный путь и ведёт по нему до конца. Поэтому, если только слушать советы,
 * партия всегда заканчивается победой и не ходит по кругу.
 */
export class Adviser {
  private plan: readonly Move[] | null = null;

  constructor(private readonly session: Session) {}

  next(): Step | null {
    const { game, mode } = this.session;
    const { length } = game.moves;
    if (this.plan && this.plan.length > length && common(game.moves, this.plan) === length) return { move: this.plan[length]! };
    const { keep, dead, plan } = findWay(game, modeRoute(mode));
    this.plan = plan;
    if (keep < length) return { keep, dead };
    return plan ? { move: plan[length]! } : null;
  }
}
