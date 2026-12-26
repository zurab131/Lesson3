// Подбирает уровни глав. Запуск: npm run levels
// Печатает готовый src/levels/data.ts. Уже выпущенные уровни не пересоздавать: на них опираются сохранённые партии.
import { allDigits, countDigits, formatGrid, SHAPES, type Shape, type Size } from '../src/engine/grid';
import { createRandom, randomBelow, type Random } from '../src/engine/prng';
import { findSolutions, solve, type Rule } from '../src/engine/solver';
import { canonical } from '../src/engine/twins';

interface Plan { size: Size; rules: Rule[]; clues: number[]; boxSteps: [number, number][] }
const ramp = (count: number, from: number, to: number) =>
  Array.from({ length: count }, (_, i) => Math.round(from + ((to - from) * i) / (count - 1)));
/** boxSteps — сколько раз должен понадобиться приём «одно место в блоке». */
const PLANS: Plan[] = [
  { size: 4, rules: ['single'], clues: [8, 7, 7, 6, 6], boxSteps: ramp(5, 0, 0).map((n) => [n, n]) },
  { size: 6, rules: ['single', 'box'], clues: ramp(10, 18, 14), boxSteps: ramp(10, 1, 7).map((n) => [n, n + 1]) },
  { size: 9, rules: ['single', 'box'], clues: ramp(15, 42, 36), boxSteps: ramp(15, 1, 14).map((n) => [n, n + 2]) },
];

const shuffle = <T>(random: Random, list: T[]): T[] => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomBelow(random, i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
};

function fullGrid(shape: Shape, random: Random): number[] {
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
    for (const digit of shuffle(random, Array.from({ length: shape.size }, (_, i) => i + 1))) {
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

/** Убирает цифры парами, симметричными относительно середины. */
function carve(full: number[], clues: number, rules: Rule[], random: Random): number[] | null {
  const grid = [...full];
  let left = grid.length;
  for (const cell of shuffle(random, grid.map((_, i) => i))) {
    if (left <= clues) break;
    const twin = grid.length - 1 - cell;
    const pair = left - clues >= 2 && twin !== cell ? [cell, twin] : [cell];
    if (pair.some((c) => !grid[c])) continue;
    for (const c of pair) grid[c] = 0;
    if (solve(grid, rules).solved) left -= pair.length;
    else for (const c of pair) grid[c] = full[c]!;
  }
  return left === clues ? grid : null;
}

const known = new Set<string>();
const lines: string[] = [];
for (const { size, rules, clues, boxSteps } of PLANS) {
  clues.forEach((count, i) => {
    const random = createRandom(`g003-level-${lines.length + 1}`);
    const [least, most] = boxSteps[i]!;
    for (let attempt = 0; ; attempt++) {
      if (attempt > 200_000) throw new Error(`Уровень ${lines.length + 1} не нашёлся`);
      const grid = carve(fullGrid(SHAPES[size], random), count, rules, random);
      if (!grid) continue;
      const { steps } = solve(grid, rules);
      if (steps.box < least || steps.box > most || findSolutions(grid).length !== 1) continue;
      const twin = canonical(grid);
      if (known.has(twin)) continue;
      known.add(twin);
      lines.push(`  '${formatGrid(grid)}',`);
      console.error(`${lines.length}: ${size}×${size}, данных ${count}, приёмов в блоке ${steps.box}, попыток ${attempt + 1}`);
      break;
    }
  });
}
console.log(`// Создано tools/make-levels.ts. Не править вручную.\nexport const LEVEL_DATA = [\n${lines.join('\n')}\n] as const;`);
