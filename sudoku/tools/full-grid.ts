import { allDigits, countDigits, type Shape } from '../src/engine/grid';
import type { Random } from '../src/engine/prng';
import { mix } from '../src/levels/shuffle';

/** Случайное полностью заполненное поле. */
export function fullGrid(shape: Shape, random: Random): number[] {
  const values = Array.from({ length: shape.size ** 2 }, () => 0);
  const fill = (): boolean => {
    let target = -1;
    let options = 0;
    let fewest = 99;
    values.forEach((value, cell) => {
      if (value) return;
      let mask = allDigits(shape);
      for (const peer of shape.peers[cell]!) mask &= ~(1 << values[peer]!);
      if (countDigits(mask) < fewest) [target, options, fewest] = [cell, mask, countDigits(mask)];
    });
    if (target < 0) return true;
    for (const digit of mix(random, Array.from({ length: shape.size }, (_, i) => i + 1))) {
      if (!(options & (1 << digit))) continue;
      values[target] = digit;
      if (fill()) return true;
    }
    values[target] = 0;
    return false;
  };
  fill();
  return values;
}
