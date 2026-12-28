// Строит новые уровни путешествия и проверенные решения к ним.
// Запуск: npm run levels. Выпущенное не меняется: уровни 1–30 (0.1.0) и запас полей по трудностям берутся готовыми.
import { readFileSync, writeFileSync } from 'node:fs';
import { hasPair, leftOn, pairsOf, replay, statusOf, withCopy, type Board, type Move } from '../src/engine/game';
import { createRandom, randomBelow } from '../src/engine/prng';
import { solve } from '../src/engine/solver';
import { LEVEL_DATA } from '../src/levels/data';
import { POOLS } from '../src/levels/pools';
import { mix } from '../src/levels/shuffle';

interface Plan {
  size: number;
  limit: number;
  /** Сколько добавлений нужно на самом деле. */
  need: number;
  /** Доля случайных партий, которые кончаются победой, в процентах: чем меньше, тем труднее. */
  luck: readonly [number, number];
}

/** Играет наугад и считает победы. */
function luckOf(board: Board, limit: number, games: number, seed: string): number {
  const random = createRandom(seed);
  let wins = 0;
  for (let i = 0; i < games; i++) {
    let now = board.slice();
    for (let added = 0; ; ) {
      const pairs = pairsOf(now);
      if (pairs.length === 0) {
        if (leftOn(now) === 0) wins++;
        if (leftOn(now) === 0 || added++ >= limit) break;
        now = withCopy(now);
        continue;
      }
      const [a, b] = pairs[randomBelow(random, pairs.length)]!;
      now[a] = now[b] = 0;
    }
  }
  return (100 * wins) / games;
}

function make(plan: Plan, seed: string, used: Set<string>): { board: Board; limit: number; moves: Move[]; luck: number } {
  for (let attempt = 0; attempt < 200_000; attempt++) {
    const random = createRandom(`${seed}-${attempt}`);
    // Без добавлений поле решается, только если у каждого числа есть пара.
    const board =
      plan.need === 0
        ? mix(random, Array.from({ length: plan.size / 2 }, () => 1 + randomBelow(random, 9)).flatMap((v) => [v, randomBelow(random, 2) ? v : 10 - v]))
        : Array.from({ length: plan.size }, () => 1 + randomBelow(random, 9));
    if (used.has(board.join('')) || !hasPair(board)) continue;
    const luck = luckOf(board, plan.limit, 200, seed);
    if (luck < plan.luck[0] || luck > plan.luck[1]) continue;
    const moves = solve(board, plan.limit, 60);
    if (!moves || moves.filter((m) => m === 'add').length !== plan.need) continue;
    const end = replay(board, plan.limit, 0, moves);
    if (!end || statusOf(end) !== 'won') throw new Error('решатель ошибся');
    used.add(board.join(''));
    return { board, limit: plan.limit, moves, luck };
  }
  throw new Error(`не нашлось поля ${seed} ${JSON.stringify(plan)}`);
}

const p = (size: number, limit: number, need: number, low: number, high: number): Plan => ({ size, limit, need, luck: [low, high] });
/** Сколько уровней вышло раньше. */
const KEEP = 30;
/**
 * Главы 4–8: сколько уровней, размер поля и доля случайных побед в начале и в конце. Каждая начинается легче,
 * чем кончилась прошлая.
 */
const CHAPTERS = [
  { count: 15, size: [24, 42], luck: [44, 16] },
  { count: 15, size: [27, 45], luck: [36, 12] },
  { count: 15, size: [30, 48], luck: [30, 9] },
  { count: 15, size: [33, 54], luck: [25, 6] },
  { count: 10, size: [36, 63], luck: [20, 3] },
] as const;
/** Добавлений разрешено и нужно на самом деле. Поле без добавлений короче и коварнее. */
const KINDS = [[2, 1], [3, 1], [0, 0], [3, 2], [2, 1], [1, 1], [2, 1]] as const;
const PLANS = CHAPTERS.flatMap(({ count, size, luck }, chapter) =>
  Array.from({ length: count }, (_, i) => {
    const part = i / (count - 1);
    const [limit, need] = KINDS[(i + chapter) % KINDS.length]!;
    let numbers = Math.round(size[0] + (size[1] - size[0]) * part);
    let middle = luck[0] + (luck[1] - luck[0]) * part;
    if (need === 0) [numbers, middle] = [Math.round(numbers * 0.38) * 2, middle * 0.6];
    if (need === 2) [numbers, middle] = [Math.min(numbers, 42), middle * 1.1];
    return p(numbers, limit, need, middle * 0.75, middle * 1.25);
  }),
);

const text = (move: Move) => (move === 'add' ? '+' : move.join('-'));
const FIXTURE = 'tests/fixtures/solutions.json';
const solutions = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { levels: string[]; pools: string[][] };
const kept = LEVEL_DATA.slice(0, KEEP);
const used = new Set<string>([...kept.map(([board]) => board), ...POOLS.flat()]);
const fresh = PLANS.map((plan, i) => {
  const made = make(plan, `g004-level-${KEEP + i}`, used);
  console.log(`уровень ${KEEP + i + 1}: ${plan.size} чисел, добавлений ${plan.limit}, случайная победа ${made.luck}%`);
  return made;
});
const rows = [...kept, ...fresh.map((l) => [l.board.join(''), l.limit] as const)];
writeFileSync(
  'src/levels/data.ts',
  `// Создано tools/make-levels.ts. Выпущенные уровни не менять.\n/** Числа по порядку чтения и сколько добавлений разрешено. */\nexport const LEVEL_DATA: readonly (readonly [string, number])[] = [\n${rows.map(([board, limit]) => `  ['${board}', ${limit}],`).join('\n')}\n];\n`,
);
const levels = [...solutions.levels.slice(0, KEEP), ...fresh.map((l) => l.moves.map(text).join(' '))];
writeFileSync(FIXTURE, `${JSON.stringify({ levels, pools: solutions.pools }, null, 1)}\n`);
