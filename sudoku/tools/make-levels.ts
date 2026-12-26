// Подбирает уровни новой главы. Запуск: npm run levels -- <номер главы с нуля>
// Строки печатаются на экран, их дописывают в конец src/levels/data.ts.
// Уже выпущенные уровни не пересоздавать: на них опираются сохранённые партии.
import { randomMines } from '../src/engine/game';
import { solve } from '../src/engine/solver';
import { arrange } from '../src/levels';

interface Plan { first: number; sizes: [number, number][]; mines: number[]; pairs: number[]; total: number }
const ramp = (count: number, from: number, to: number) =>
  Array.from({ length: count }, (_, i) => Math.round(from + ((to - from) * i) / (count - 1)));
/** Поле растёт ступеньками: каждый размер держится несколько уровней подряд. */
const steps = (count: number, ...sizes: [number, number][]) =>
  Array.from({ length: count }, (_, i) => sizes[Math.floor((i * sizes.length) / count)]!);
// Каждая глава начинается чуть легче, чем кончилась прошлая: после подъёма можно отдохнуть.
// С пятой главы (уровень 46) поле больше экрана, его двигают пальцем.
const PLANS: Record<number, Plan> = {
  4: { first: 31, sizes: steps(15, [9, 11]), mines: ramp(15, 17, 21), pairs: ramp(15, 6, 10), total: 1 },
  5: { first: 46, sizes: steps(15, [10, 14], [11, 15], [12, 16]), mines: ramp(15, 25, 36), pairs: ramp(15, 8, 12), total: 1 },
  6: { first: 61, sizes: steps(20, [12, 17], [13, 18], [13, 19], [14, 20]), mines: ramp(20, 37, 54), pairs: ramp(20, 9, 14), total: 1 },
  7: { first: 81, sizes: steps(20, [14, 21], [15, 22], [15, 23], [16, 24]), mines: ramp(20, 55, 75), pairs: ramp(20, 10, 18), total: 1 },
};
/** Из скольких подходящих раскладов выбирать тот, что лучше всего переносит любой первый ход. */
const CHOICES = 4;

const { first, sizes, mines: counts, pairs, total } = PLANS[Number(process.argv[2])]!;
const from = Number(process.argv[3] ?? 0);
const step = Number(process.argv[4] ?? 1);
for (let i = from; i < counts.length; i += step) {
  const count = counts[i]!;
  const [width, height] = sizes[i]!;
  const config = { width, height, mines: count };
  const area = width * height;
  let best: { gap: number; row: string } | null = null;
  for (let attempt = 0, found = 0; found < CHOICES; attempt++) {
    const start = (attempt * 7919) % area;
    const seed = `level-${first + i}`;
    const mines = randomMines(config, `${seed}-${attempt}`, start);
    const { solved, steps, opening } = solve(config, mines, start);
    const share = opening / (area - count);
    if (!solved || steps.pair !== pairs[i] || steps.total > total || share < (area > 108 ? 0.05 : 0.1) || share > 0.3) continue;
    let gap = 0;
    let widest = 0;
    for (let cell = 0; cell < area; cell++) {
      const played = solve(config, arrange(config, seed, mines, start, cell), cell);
      gap += Math.abs(played.steps.pair - pairs[i]!);
      widest = Math.max(widest, played.opening / (area - count));
    }
    // Первый ход не должен открывать полполя, откуда бы ни начали.
    if (widest > 0.48) continue;
    found++;
    if (best && gap >= best.gap) continue;
    const list = [...mines].sort((a, b) => a - b).join(', ');
    best = { gap, row: `  { width: ${width}, height: ${height}, start: ${start}, mines: [${list}] },` };
  }
  console.log(`${first + i}|${(best!.gap / area).toFixed(1)}|${best!.row}`);
}
