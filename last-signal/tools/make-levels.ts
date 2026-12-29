// Собирает проверенный запас полей: 100 уровней, четыре трудности, задачи дня.
// npm run levels. Зёрна постоянные, поэтому результат всегда один и тот же.
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { generate } from '../src/engine/generate';
import { measure } from '../src/engine/logic';
import { createRandom } from '../src/engine/prng';
import { canonical, encode, recolour, type Puzzle } from '../src/engine/puzzle';

/** Сколько попыток на каждый вид поля: размер, пары, число. */
const TRIES = [
  [5, 3, 160], [5, 4, 500], [5, 5, 700],
  [6, 4, 160], [6, 5, 420], [6, 6, 500], [6, 7, 300],
  [7, 5, 260], [7, 6, 340], [7, 7, 400], [7, 8, 160],
  [8, 6, 170], [8, 7, 300], [8, 8, 360],
  [9, 7, 110], [9, 8, 260], [9, 9, 420],
] as const;

interface Found {
  text: string;
  key: string;
  size: number;
  pairs: number;
  forced: number;
  trials: number;
  chain: number;
  /** Сколько пар в решении идут не кратчайшей дорогой: именно они обманывают. */
  detours: number;
  longest: number;
  bends: number;
  score: number;
}

const far = (size: number, a: number, b: number) =>
  Math.abs((a % size) - (b % size)) + Math.abs(Math.floor(a / size) - Math.floor(b / size));

function attempt(size: number, pairs: number, n: number): Found | null {
  const made = generate(createRandom(`signal-1/${size}/${pairs}/${n}`), { size, pairs, shortest: 3, steps: 160 });
  if (!made) return null;
  const { solved, forced, trials, chain } = measure(made.puzzle);
  // Нужен хотя бы один настоящий выбор, но угадывать не придётся никогда.
  if (!solved || trials < 1) return null;
  const detours = made.paths.filter((p) => p.length - 1 > far(size, p[0]!, p[p.length - 1]!)).length;
  if (detours < 1) return null;
  const bends = made.paths.reduce((sum, p) => sum + p.filter((c, i) => i > 0 && i < p.length - 1 && p[i + 1]! - c !== c - p[i - 1]!).length, 0);
  const order = made.puzzle.pairs.map((_, i) => i).sort((a, b) => Math.min(...made.puzzle.pairs[a]!) - Math.min(...made.puzzle.pairs[b]!));
  const puzzle: Puzzle = recolour(made.puzzle, order);
  return {
    text: encode(puzzle), key: canonical(puzzle), size, pairs, forced, trials, chain, detours, bends,
    longest: Math.max(...made.paths.map((p) => p.length)),
    // Проверки важнее всего; длинная цепочка и обманчивые пути добавляют.
    score: trials * Math.log2(2 + chain) + detours * 1.5 + (1 - forced) * 6,
  };
}

if (!isMainThread) {
  const { part, parts } = workerData as { part: number; parts: number };
  const found: [number, Found][] = [];
  let n = 0;
  for (const [size, pairs, tries] of TRIES) {
    for (let i = 0; i < tries; i++, n++) {
      if (n % parts !== part) continue;
      const one = attempt(size, pairs, i);
      if (one) found.push([n, one]);
    }
  }
  parentPort!.postMessage(found);
} else {
  const parts = availableParallelism();
  const lists = await Promise.all(Array.from({ length: parts }, (_, part) => new Promise<[number, Found][]>((done, fail) => {
    new Worker(fileURLToPath(import.meta.url), { workerData: { part, parts } }).on('message', done).on('error', fail);
  })));
  const used = new Set<string>();
  const all: Found[] = [];
  for (const [, one] of lists.flat().sort((a, b) => a[0] - b[0])) {
    if (used.has(one.key)) continue;
    used.add(one.key);
    all.push(one);
  }
  const free = new Set(all);
  const kinds = new Map<string, number>();
  for (const one of all) kinds.set(`${one.size}/${one.pairs}`, (kinds.get(`${one.size}/${one.pairs}`) ?? 0) + 1);
  console.log('Найдено без повторов:', all.length, JSON.stringify(Object.fromEntries(kinds)));

  /** Берёт count полей указанного вида, равномерно от from до to по трудности (доли 0..1). */
  const take = (count: number, size: number, pairs: readonly number[], from: number, to: number): Found[] => {
    const list = [...free].filter((one) => one.size === size && pairs.includes(one.pairs)).sort((a, b) => a.score - b.score);
    const low = Math.floor(list.length * from);
    const high = Math.max(low, Math.ceil(list.length * to) - 1);
    if (high - low + 1 < count) throw new Error(`Мало полей ${size}×${size}: ${high - low + 1} из ${count}`);
    const picked = Array.from({ length: count }, (_, i) => list[Math.round(low + ((high - low) * (i + 0.5)) / count - 0.5)]!);
    if (new Set(picked).size !== count) throw new Error('Повтор при выборе');
    picked.forEach((one) => free.delete(one));
    return picked;
  };
  const rising = (...groups: Found[][]): Found[] => groups.flat().sort((a, b) => a.score - b.score);

  // Главы. Каждая начинается легче, чем закончилась прошлая.
  const chapters = [
    [...rising(take(1, 5, [3], 0.1, 0.4), take(2, 5, [4], 0.1, 0.4)), ...rising(take(5, 5, [4], 0.35, 1), take(4, 5, [5], 0.2, 1))],
    rising(take(4, 6, [4], 0, 0.7), take(5, 6, [5], 0.1, 0.9), take(4, 6, [6], 0.3, 1)),
    rising(take(5, 6, [5, 6, 7], 0.4, 1), take(8, 7, [5, 6, 7], 0, 0.6)),
    rising(take(8, 7, [5, 6, 7, 8], 0.2, 0.9), take(4, 8, [6, 7, 8], 0, 0.4)),
    rising(take(3, 7, [6, 7, 8], 0.5, 1), take(9, 8, [6, 7, 8], 0.05, 0.7)),
    rising(take(6, 8, [6, 7, 8], 0.3, 0.9), take(7, 9, [7, 8, 9], 0, 0.45)),
    rising(take(3, 8, [6, 7, 8], 0.5, 1), take(10, 9, [7, 8, 9], 0.05, 0.75)),
    rising(take(12, 9, [7, 8, 9], 0.2, 1)),
  ];
  const levels = chapters.flat();
  if (levels.length !== 100) throw new Error(`Уровней ${levels.length}`);

  // Задачи дня: понедельник самый лёгкий, воскресенье самое трудное.
  const WEEK = [[6, [5, 6], 0, 1], [6, [5, 6, 7], 0.2, 1], [7, [5, 6, 7], 0, 0.8], [7, [6, 7, 8], 0.2, 1], [8, [6, 7, 8], 0, 0.7], [8, [6, 7, 8], 0.2, 1], [9, [7, 8, 9], 0, 1]] as const;
  const week = WEEK.map(([size, pairs, from, to]) => take(52, size, pairs, from, to));
  // Внутри года поля одного дня недели перемешаны.
  const mix = createRandom('signal-1/daily');
  for (const list of week) for (let i = list.length - 1; i > 0; i--) {
    const j = mix() % (i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  const daily = Array.from({ length: 364 }, (_, i) => week[i % 7]![Math.floor(i / 7)]!);

  const pools = {
    easy: rising(take(60, 5, [4, 5], 0, 1), take(60, 6, [5, 6], 0, 0.6)),
    medium: rising(take(120, 7, [5, 6, 7, 8], 0, 1)),
    hard: rising(take(120, 8, [6, 7, 8], 0, 1)),
    master: rising(take(110, 9, [7, 8, 9], 0, 1)),
  };
  for (const list of Object.values(pools)) for (let i = list.length - 1; i > 0; i--) {
    const j = mix() % (i + 1);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }

  const lines = (list: Found[]) => `[\n${list.map((one) => `  '${one.text}',`).join('\n')}\n]`;
  writeFileSync('src/levels/data.ts', `// Собрано tools/make-levels.ts и проверено двумя решателями. Руками не менять: игроки уже могли пройти эти поля.

/** Сто уровней по порядку. */
export const LEVELS: readonly string[] = ${lines(levels)};

/** Запас свободной игры. */
export const POOLS = {
${Object.entries(pools).map(([name, list]) => `${name}: ${lines(list)},`).join('\n')}
} as const;

/** Задачи дня, 52 недели подряд с понедельника. */
export const DAILY: readonly string[] = ${lines(daily)};
`);
  mkdirSync('docs', { recursive: true });
  const row = (name: string | number, m: Found) => [name, `${m.size}x${m.size}`, m.pairs, m.forced.toFixed(2), m.trials, m.chain.toFixed(1), m.detours, m.longest, m.bends, m.score.toFixed(1), m.text].join('\t');
  const head = 'поле\tразмер\tпары\tвидно сразу\tпроверок\tдлина цепочки\tобманчивых пар\tсамая длинная линия\tповоротов\tтрудность\tзапись';
  writeFileSync('docs/level-metrics.tsv', [head, ...levels.map((m, i) => row(i + 1, m)),
    ...Object.entries(pools).flatMap(([name, list]) => list.map((m, i) => row(`${name}-${i + 1}`, m))),
    ...daily.map((m, i) => row(`daily-${i + 1}`, m))].join('\n') + '\n');
  const mean = (list: Found[], f: (m: Found) => number) => (list.reduce((s, m) => s + f(m), 0) / list.length).toFixed(1);
  for (const [name, list] of [...chapters.map((c, i) => [`глава ${i + 1}`, c] as const), ...Object.entries(pools), ['дни', daily] as const]) {
    console.log(`${name}: ${list.length} полей, трудность ${list[0]!.score.toFixed(1)}…${list[list.length - 1]!.score.toFixed(1)}, в среднем ${mean(list, (m) => m.score)}, проверок ${mean(list, (m) => m.trials)}, обманчивых пар ${mean(list, (m) => m.detours)}`);
  }
}
