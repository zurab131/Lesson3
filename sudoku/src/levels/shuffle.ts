import { createRandom, randomBelow, type Random } from '../engine/prng';

export const mix = <T>(random: Random, list: T[]): T[] => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomBelow(random, i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
};

/**
 * Честный двойник поля 9×9: другие цифры, ряды и столбцы на других местах, но то же единственное решение и та же трудность.
 */
export function twin(grid: readonly number[], seed: string): number[] {
  const random = createRandom(seed);
  const names = [0, ...mix(random, [1, 2, 3, 4, 5, 6, 7, 8, 9])];
  const lines = () => mix(random, [0, 1, 2]).flatMap((band) => mix(random, [0, 1, 2]).map((line) => band * 3 + line));
  const [rows, columns] = [lines(), lines()];
  const turned = randomBelow(random, 2) === 1;
  return grid.map((_, cell) => {
    const [y, x] = [rows[Math.floor(cell / 9)]!, columns[cell % 9]!];
    return names[grid[turned ? x * 9 + y : y * 9 + x]!]!;
  });
}
