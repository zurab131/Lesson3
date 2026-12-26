// Подбирает поля для игры по выбранной трудности. Запуск: npm run pools
// Каждая трудность считается отдельным процессом. Уже выпущенные поля не пересоздавать: на них опираются сохранённые партии.
import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { formatGrid, SHAPES } from '../src/engine/grid';
import { grade, REACH, type Grade } from '../src/engine/logic';
import { createRandom, type Random } from '../src/engine/prng';
import { findSolutions } from '../src/engine/solver';
import { canonical } from '../src/engine/twins';
import { mix } from '../src/levels/shuffle';
import { fullGrid } from './full-grid';

const COUNT = 100;
interface Plan {
  /** Приёмы, которых должно хватать. */
  reach: number;
  /** Этих приёмов хватать не должно: без более трудных поле не решить. */
  beyond: number | null;
  /** Сколько данных цифр оставить. Ноль — убирать, пока решение единственное. */
  clues: (i: number) => number;
  /** Сколько полей найти, чтобы выбрать самые трудные. */
  pool: number;
}
const PLANS: Plan[] = [
  { reach: REACH.none, beyond: null, clues: (i) => 48 - Math.round((i * 6) / COUNT), pool: COUNT },
  { reach: REACH.none, beyond: null, clues: (i) => 38 - Math.round((i * 5) / COUNT), pool: COUNT },
  { reach: REACH.locked, beyond: REACH.none, clues: () => 0, pool: COUNT },
  { reach: REACH.sets, beyond: REACH.locked, clues: () => 0, pool: COUNT * 2 },
  { reach: REACH.all, beyond: REACH.sets, clues: () => 0, pool: COUNT * 3 },
];

/** Вес приёмов: чем реже и труднее, тем больше. */
const weigh = ({ uses: u }: Grade): number =>
  u.lockedBox + u.lockedLine + 3 * (u.pair + u.hiddenPair) + 5 * (u.triple + u.hiddenTriple) + 9 * u.rectangle + 11 * u.wing + 14 * u.net;

function carve(full: number[], clues: number, plan: Plan, random: Random): number[] | null {
  const grid = [...full];
  let left = 81;
  for (const cell of mix(random, grid.map((_, i) => i))) {
    if (left <= clues) break;
    const other = 80 - cell;
    const pair = left - clues >= 2 && other !== cell ? [cell, other] : [cell];
    if (pair.some((c) => !grid[c])) continue;
    for (const c of pair) grid[c] = 0;
    // Простым полям важно решаться простыми ходами, остальным сначала — иметь одно решение.
    const fine = plan.beyond === null ? grade(grid, plan.reach).solved : findSolutions(grid).length === 1;
    if (fine) left -= pair.length;
    else for (const c of pair) grid[c] = full[c]!;
  }
  return clues && left !== clues ? null : grid;
}

function pool(tier: number): string[] {
  const plan = PLANS[tier]!;
  const found: { text: string; weight: number }[] = [];
  const known = new Set<string>();
  const random = createRandom(`g003-pool-${tier}`);
  let tries = 0;
  while (found.length < plan.pool) {
    tries++;
    const grid = carve(fullGrid(SHAPES[9], random), plan.clues(found.length), plan, random);
    if (!grid) continue;
    const result = grade(grid, plan.reach);
    if (!result.solved || (plan.beyond !== null && grade(grid, plan.beyond).solved)) continue;
    const mark = canonical(grid);
    if (known.has(mark)) continue;
    known.add(mark);
    found.push({ text: formatGrid(grid), weight: weigh(result) });
  }
  const chosen = plan.beyond === null ? found : found.sort((a, b) => b.weight - a.weight).slice(0, COUNT).reverse();
  const clues = chosen.map(({ text }) => text.replace(/\./g, '').length);
  console.error(`трудность ${tier + 1}: попыток ${tries}, вес ${chosen[0]!.weight}–${chosen[COUNT - 1]!.weight}, данных ${Math.min(...clues)}–${Math.max(...clues)}`);
  return chosen.map(({ text }) => text);
}

const only = process.argv[2];
if (only !== undefined) {
  process.stdout.write(JSON.stringify(pool(Number(only))));
} else {
  const run = promisify(execFile);
  const parts = await Promise.all(
    PLANS.map(async (_, tier) => {
      const { stdout, stderr } = await run(process.execPath, [process.argv[1]!, String(tier)], { maxBuffer: 1e8 });
      process.stderr.write(stderr);
      return JSON.parse(stdout) as string[];
    }),
  );
  const text = parts.map((list) => `  [\n${list.map((line) => `    '${line}',`).join('\n')}\n  ],`).join('\n');
  writeFileSync('src/levels/pools.ts', `// Создано tools/make-pools.ts. Не править вручную.\nexport const POOLS = [\n${text}\n] as const;\n`);
}
