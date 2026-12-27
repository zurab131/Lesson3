import { createRandom, randomBelow, type Random } from '../engine/prng';

export const mix = <T>(random: Random, list: T[]): T[] => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomBelow(random, i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
};

/**
 * Честный двойник поля. Пары 1–9, 2–8, 3–7 и 4–6 меняются местами целиком, пятёрка остаётся собой:
 * равные числа остаются равными, а дающие десять по-прежнему дают десять. Поэтому решение и трудность те же.
 */
export function twin(board: readonly number[], seed: string): number[] {
  const random = createRandom(seed);
  const names = [0, 0, 0, 0, 0, 5, 0, 0, 0, 0];
  mix(random, [1, 2, 3, 4]).forEach((to, i) => {
    const turned = randomBelow(random, 2) === 1;
    names[i + 1] = turned ? 10 - to : to;
    names[9 - i] = turned ? to : 10 - to;
  });
  return board.map((value) => names[value]!);
}
