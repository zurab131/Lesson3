// Собирает 100 уровней и запас задач дня: npm run levels. Зёрна постоянные, поэтому результат всегда один и тот же.
// Выпущенные уровни не меняются: новый запуск нужен только для новой версии набора.
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { generate, type Recipe } from '../src/engine/generate';
import { createRandom } from '../src/engine/prng';
import { canonical, encodePuzzle } from '../src/levels/codec';

interface Chapter extends Recipe {
  name: string;
  tries: number;
  take: number;
  /** Границы трудности: самый трудный приём и сколько думать. */
  hardest: readonly [number, number];
  score: readonly [number, number];
}

const S7 = [3, 2, 2, 1, 1, 1];
const S8 = [4, 3, 2, 2, 1, 1, 1];
const S9 = [4, 3, 3, 2, 2, 1, 1, 1];
const S10 = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];

const CHAPTERS: readonly Chapter[] = [
  { name: '1', size: 7, fleet: S7, hidden: 0, rounds: 0, tries: 1200, take: 10, hardest: [2, 4], score: [6, 24] },
  { name: '2', size: 8, fleet: S8, hidden: 0, rounds: 0, tries: 1200, take: 12, hardest: [2, 4], score: [9, 40] },
  { name: '3', size: 8, fleet: S8, hidden: 0, rounds: 1, tries: 800, take: 14, hardest: [4, 5], score: [20, 80] },
  { name: '4', size: 8, fleet: S8, hidden: 5, rounds: 2, tries: 500, take: 14, hardest: [4, 6], score: [35, 110] },
  { name: '5', size: 9, fleet: S9, hidden: 0, rounds: 1, tries: 600, take: 14, hardest: [4, 5], score: [45, 130] },
  { name: '6', size: 9, fleet: S9, hidden: 5, rounds: 2, tries: 500, take: 14, hardest: [5, 6], score: [60, 150] },
  { name: '7', size: 10, fleet: S10, hidden: 0, rounds: 2, tries: 700, take: 12, hardest: [4, 6], score: [70, 170] },
  { name: '8', size: 10, fleet: S10, hidden: 4, rounds: 3, tries: 500, take: 10, hardest: [5, 7], score: [90, 220] },
  { name: 'daily', size: 9, fleet: S9, hidden: 3, rounds: 1, tries: 1600, take: 100, hardest: [3, 5], score: [20, 110] },
];

interface Found {
  chapter: number;
  text: string;
  key: string;
  score: number;
  hardest: number;
}
const jobs = CHAPTERS.flatMap(({ tries }, chapter) => Array.from({ length: tries }, (_, n) => [chapter, n] as const));

if (!isMainThread) {
  const { part, parts } = workerData as { part: number; parts: number };
  const found: Found[] = [];
  jobs.forEach(([chapter, n], i) => {
    if (i % parts !== part) return;
    const recipe = CHAPTERS[chapter]!;
    const made = generate(createRandom(`sea-1/${recipe.name}/${n}`), recipe);
    if (!made) return;
    const { score, hardest } = made.grade;
    if (score < recipe.score[0] || score > recipe.score[1] || hardest < recipe.hardest[0] || hardest > recipe.hardest[1]) return;
    found.push({ chapter, text: encodePuzzle(made.puzzle), key: canonical(made.puzzle), score, hardest });
  });
  parentPort!.postMessage(found);
} else {
  const parts = Math.max(1, Math.min(4, availableParallelism()));
  const lists = await Promise.all(
    Array.from({ length: parts }, (_, part) =>
      new Promise<Found[]>((done, fail) => {
        const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { part, parts } });
        worker.once('message', done);
        worker.once('error', fail);
      }),
    ),
  );
  const all = lists.flat().sort((a, b) => a.score - b.score || (a.key < b.key ? -1 : 1));
  const used = new Set<string>();
  const texts = CHAPTERS.map(({ name, take }, chapter) => {
    const pool = all.filter((f) => f.chapter === chapter && !used.has(f.key) && used.add(f.key));
    if (pool.length < take) throw new Error(`Глава ${name}: подошло ${pool.length} из ${take}`);
    // Равномерно от лёгких к трудным.
    const picked = Array.from({ length: take }, (_, i) => pool[Math.round((i * (pool.length - 1)) / (take - 1))]!);
    console.log(name, `из ${pool.length}`, picked.map((f) => `${f.score}/${f.hardest}`).join(' ').slice(0, 160));
    return picked.map((f) => f.text);
  });
  const daily = texts.pop()!;
  const list = (rows: readonly string[]) => rows.map((row) => `  '${row}',\n`).join('');
  writeFileSync(
    process.argv[2]!,
    `// Собрано tools/make-levels.ts, руками не править. Выпущенные уровни не меняются.\n` +
      `export const LEVEL_DATA: readonly string[] = [\n${list(texts.flat())}];\n` +
      `/** Запас задач дня. Каждая годится в восьми поворотах. */\nexport const DAILY_DATA: readonly string[] = [\n${list(daily)}];\n`,
  );
}
