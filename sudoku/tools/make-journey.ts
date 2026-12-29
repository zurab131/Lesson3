// Подбирает главы 4–8 путешествия. Запуск: npm run journey
// Печатает строки уровней 31–100. Выпущенные уровни не пересоздавать: на них опираются сохранённые партии.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { formatGrid, parseGrid, SHAPES } from '../src/engine/grid';
import { grade, REACH } from '../src/engine/logic';
import { createRandom, type Random } from '../src/engine/prng';
import { findSolutions, solve } from '../src/engine/solver';
import { canonical } from '../src/engine/twins';
import { LEVEL_DATA } from '../src/levels/data';
import { POOLS } from '../src/levels/pools';
import { mix } from '../src/levels/shuffle';
import { fullGrid } from './full-grid';
import { weigh } from './weigh';

interface Plan {
  count: number;
  /** Приёмы главы: их хватает для каждого уровня. */
  reach: number;
  /** Без самого трудного приёма главы уровень не решается. */
  tooEasy: (grid: number[]) => boolean;
  /** Данных цифр, от и до включительно. */
  clues: [number, number];
  /** Сколько полей найти, чтобы выстроить главу от лёгких к трудным. */
  pool: number;
}
const without = (reach: number) => (grid: number[]) => grade(grid, reach).solved;
/** Столько первых уровней главы обходятся без её нового приёма: глава начинается легче, чем кончилась прошлая. */
const WARM_UP = 2;
const FIRST: Omit<Plan, 'count' | 'pool' | 'clues'> = { reach: REACH.none, tooEasy: (grid) => solve(grid, ['single']).solved };
const PLANS: Plan[] = [
  { count: 15, reach: REACH.none, tooEasy: (grid) => solve(grid, ['single', 'box']).solved, clues: [32, 37], pool: 60 },
  { count: 15, reach: REACH.locked, tooEasy: without(REACH.none), clues: [29, 34], pool: 60 },
  { count: 15, reach: REACH.pairs, tooEasy: without(REACH.locked), clues: [27, 32], pool: 60 },
  { count: 15, reach: REACH.sets, tooEasy: without(REACH.pairs), clues: [25, 30], pool: 45 },
  { count: 10, reach: REACH.rectangle, tooEasy: without(REACH.sets), clues: [24, 29], pool: 30 },
];

/** Убирает цифры симметричными парами, пока решение единственное и цифр не меньше clues. */
function carve(full: number[], clues: number, random: Random): number[] | null {
  const grid = [...full];
  let left = 81;
  for (const cell of mix(random, grid.map((_, i) => i))) {
    if (left <= clues) break;
    const other = 80 - cell;
    const pair = left - clues >= 2 && other !== cell ? [cell, other] : [cell];
    if (pair.some((c) => !grid[c])) continue;
    for (const c of pair) grid[c] = 0;
    if (findSolutions(grid).length === 1) left -= pair.length;
    else for (const c of pair) grid[c] = full[c]!;
  }
  return left === clues ? grid : null;
}

function search(plan: Plan, random: Random, known: Set<string>): string[] {
  const found: { text: string; weight: number }[] = [];
  const [least, most] = plan.clues;
  for (let tries = 0; found.length < plan.pool; tries++) {
    const grid = carve(fullGrid(SHAPES[9], random), most - (tries % (most - least + 1)), random);
    if (!grid) continue;
    const result = grade(grid, plan.reach);
    if (!result.solved || plan.tooEasy(grid)) continue;
    const mark = canonical(grid);
    if (known.has(mark)) continue;
    known.add(mark);
    found.push({ text: formatGrid(grid), weight: weigh(result, grid.filter(Boolean).length) });
  }
  // От лёгкого к трудному, равномерно по всему найденному.
  found.sort((a, b) => a.weight - b.weight || (a.text < b.text ? -1 : 1));
  const last = Math.max(1, plan.count - 1);
  return Array.from({ length: plan.count }, (_, i) => found[Math.round((i * (found.length - 1)) / last)]!.text);
}

function chapter(n: number): string[] {
  const plan = PLANS[n]!;
  const random = createRandom(`g003-journey-${n + 4}`);
  const known = new Set([...LEVEL_DATA.slice(0, 30), ...POOLS.flat()].map((text) => canonical(parseGrid(text))));
  const before = n === 0 ? FIRST : PLANS[n - 1]!;
  const most = plan.clues[1];
  // Разминка — самые лёгкие поля прошлого вида.
  const tooHard = (grid: number[]) => n === 0 && !solve(grid, ['single', 'box']).solved;
  const easy = search({ ...before, tooEasy: (grid) => before.tooEasy(grid) || tooHard(grid), clues: [most - 1, most], pool: 12, count: 12 }, random, known);
  const lines = [...easy.slice(0, WARM_UP), ...search({ ...plan, count: plan.count - WARM_UP }, random, known)];
  const weights = lines.map((text) => weigh(grade(parseGrid(text)), text.replace(/\./g, '').length).toFixed(1));
  console.error(`глава ${n + 4}: вес ${weights.join(' ')}`);
  return lines;
}

const only = process.argv[2];
if (only !== undefined) {
  process.stdout.write(JSON.stringify(chapter(Number(only))));
} else {
  const run = promisify(execFile);
  const parts = await Promise.all(
    PLANS.map(async (_, n) => {
      const { stdout, stderr } = await run(process.execPath, [process.argv[1]!, String(n)], { maxBuffer: 1e8 });
      process.stderr.write(stderr);
      return JSON.parse(stdout) as string[];
    }),
  );
  console.log(parts.flat().map((line) => `  '${line}',`).join('\n'));
}
