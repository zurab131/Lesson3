import type { Grade } from '../src/engine/logic';

/** Вес уровня путешествия: пустые клетки и трудные приёмы, чем реже приём, тем он дороже. */
export const weigh = ({ uses: u }: Grade, clues: number): number =>
  (81 - clues) / 10 + u.lockedBox + u.lockedLine + 3 * (u.pair + u.hiddenPair) + 5 * (u.triple + u.hiddenTriple) + 9 * u.rectangle;
