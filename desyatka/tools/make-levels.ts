// Строит уровни, запас полей пяти трудностей и проверенные решения к ним.
// Запуск: npm run levels. Выпущенные уровни менять нельзя: запускать только до выпуска или для новых.
import { mkdirSync, writeFileSync } from 'node:fs';
import { hasPair, leftOn, pairsOf, replay, statusOf, withCopy, type Board, type Move } from '../src/engine/game';
import { createRandom, randomBelow } from '../src/engine/prng';
import { solve } from '../src/engine/solver';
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
const LEVELS: readonly Plan[] = [
  // Первая страница: только пары, потом первое добавление.
  p(8, 0, 0, 95, 100), p(10, 0, 0, 80, 100), p(12, 0, 0, 55, 75), p(12, 2, 1, 75, 95), p(14, 2, 1, 70, 85),
  p(14, 0, 0, 40, 60), p(16, 2, 1, 60, 75), p(18, 3, 1, 65, 80), p(16, 0, 0, 25, 40), p(18, 2, 1, 50, 62),
  // Поля в клетку
  p(18, 2, 1, 45, 55), p(20, 3, 1, 50, 60), p(22, 2, 1, 40, 50), p(18, 0, 0, 15, 25), p(24, 3, 2, 45, 55),
  p(24, 2, 1, 32, 42), p(27, 3, 1, 40, 50), p(20, 0, 0, 10, 18), p(27, 2, 1, 26, 34), p(27, 3, 2, 34, 42),
  // Перемена
  p(27, 2, 1, 22, 30), p(30, 3, 1, 32, 40), p(30, 2, 1, 20, 26), p(24, 0, 0, 6, 12), p(33, 3, 2, 26, 34),
  p(36, 3, 1, 24, 32), p(36, 2, 1, 14, 20), p(27, 1, 1, 8, 14), p(36, 0, 0, 3, 8), p(45, 2, 1, 10, 16),
];
const TIERS: readonly Plan[] = [p(18, 5, 1, 80, 100), p(27, 4, 1, 50, 65), p(36, 3, 1, 28, 42), p(45, 2, 1, 12, 20), p(54, 1, 1, 2, 7)];
const POOL = 100;

const text = (move: Move) => (move === 'add' ? '+' : move.join('-'));
const used = new Set<string>();
const levels = LEVELS.map((plan, i) => {
  const made = make(plan, `g004-level-${i}`, used);
  console.log(`уровень ${i + 1}: ${plan.size} чисел, добавлений ${plan.limit}, случайная победа ${made.luck}%`);
  return made;
});
const pools = TIERS.map((plan, tier) => {
  const list = Array.from({ length: POOL }, (_, i) => make(plan, `g004-tier-${tier}-${i}`, used));
  console.log(`трудность ${tier + 1}: в среднем ${(list.reduce((n, x) => n + x.luck, 0) / POOL).toFixed(1)}%`);
  return list;
});
writeFileSync(
  'src/levels/data.ts',
  `// Создано tools/make-levels.ts. Выпущенные уровни не менять.\n/** Числа по порядку чтения и сколько добавлений разрешено. */\nexport const LEVEL_DATA: readonly (readonly [string, number])[] = [\n${levels.map((l) => `  ['${l.board.join('')}', ${l.limit}],`).join('\n')}\n];\n`,
);
writeFileSync(
  'src/levels/pools.ts',
  `// Создано tools/make-levels.ts. Не править вручную.\nexport const TIER_LIMITS = [${TIERS.map((t) => t.limit).join(', ')}] as const;\nexport const POOLS: readonly (readonly string[])[] = [\n${pools.map((list) => `  [\n${list.map((x) => `    '${x.board.join('')}',`).join('\n')}\n  ],`).join('\n')}\n];\n`,
);
mkdirSync('tests/fixtures', { recursive: true });
const solutions = (list: readonly { moves: Move[] }[]) => list.map((x) => x.moves.map(text).join(' '));
writeFileSync('tests/fixtures/solutions.json', `${JSON.stringify({ levels: solutions(levels), pools: pools.map(solutions) }, null, 1)}\n`);
