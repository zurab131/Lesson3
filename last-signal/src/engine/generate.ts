import { countSolutions } from './count';
import { randomBelow, type Random } from './prng';
import { isAdjacent, neighbours, type Puzzle } from './puzzle';

/**
 * Строит поле от решения: сначала линии, закрывающие все клетки, потом у них остаются видны только концы.
 * Дальше линии понемногу меняются, пока точный счёт не покажет ровно одно решение.
 * Число шагов ограничено, поэтому одно и то же зерно всегда даёт одно и то же поле.
 */
export interface Recipe {
  size: number;
  pairs: number;
  /** Короче линий не бывает: пара через клетку — не загадка. */
  shortest: number;
  /** Сколько шагов дать на одну попытку. */
  steps: number;
}

export const toPuzzle = (size: number, paths: readonly (readonly number[])[]): Puzzle => ({
  size,
  pairs: paths.map((path) => [path[0]!, path[path.length - 1]!] as const),
});

/** Случайный путь через все клетки: начинаем со змейки и много раз перекидываем её концы. */
function wander(random: Random, size: number): number[] {
  const area = size * size;
  let path = Array.from({ length: area }, (_, i) => {
    const y = Math.floor(i / size);
    return y * size + (y % 2 ? size - 1 - (i % size) : i % size);
  });
  for (let i = 0; i < area * 12; i++) {
    if (randomBelow(random, 2)) path.reverse();
    const end = path[area - 1]!;
    const around = neighbours(size, end).filter((c) => c !== path[area - 2]);
    const to = path.indexOf(around[randomBelow(random, around.length)]!);
    path = [...path.slice(0, to + 1), ...path.slice(to + 1).reverse()];
  }
  return path;
}

function cut(random: Random, path: readonly number[], pieces: number, shortest: number): number[][] {
  const lengths = new Array<number>(pieces).fill(shortest);
  for (let left = path.length - pieces * shortest; left > 0; left--) lengths[randomBelow(random, pieces)]!++;
  let at = 0;
  return lengths.map((length) => path.slice(at, (at += length)));
}

/** Линия, которая касается сама себя, могла бы срезать путь: такое поле почти всегда с лишними решениями. */
function touches(size: number, path: readonly number[]): number {
  let count = 0;
  for (let i = 0; i < path.length; i++) for (let j = i + 2; j < path.length; j++) if (isAdjacent(size, path[i]!, path[j]!)) count++;
  return count;
}

/** Небольшая перемена: конец одной линии переходит к соседней или линия перекидывает свой хвост. */
function change(random: Random, size: number, paths: readonly number[][], shortest: number): number[][] | null {
  const from = randomBelow(random, paths.length);
  const source = randomBelow(random, 2) ? [...paths[from]!].reverse() : [...paths[from]!];
  const end = source[source.length - 1]!;
  const around = neighbours(size, end).filter((c) => c !== source[source.length - 2]);
  const cell = around[randomBelow(random, around.length)]!;
  const inside = source.indexOf(cell);
  const next = paths.map((path) => path as number[]);
  if (inside >= 0) {
    next[from] = [...source.slice(0, inside + 1), ...source.slice(inside + 1).reverse()];
    return next;
  }
  const to = paths.findIndex((path) => path.includes(cell));
  const target = paths[to]!;
  const at = target.indexOf(cell);
  if (at === 0 || at === target.length - 1) {
    if (source.length <= shortest) return null;
    source.pop();
    next[from] = source;
    next[to] = at === 0 ? [end, ...target] : [...target, end];
    return next;
  }
  // Конец упёрся в середину чужой линии: забирает её хвост, а остаток живёт дальше сам.
  const [head, tail] = randomBelow(random, 2) ? [target.slice(0, at), target.slice(at)] : [target.slice(at + 1).reverse(), target.slice(0, at + 1).reverse()];
  if (head.length < shortest) return null;
  next[from] = [...source, ...tail];
  next[to] = head;
  return next;
}

/** Чем меньше, тем ближе к полю с одним решением. */
function badness(size: number, paths: readonly number[][]): number {
  const { solutions } = countSolutions(toPuzzle(size, paths));
  return Math.log2(solutions);
}

/** Поле с единственным решением или null, если за отведённые шаги не вышло. */
export function generate(random: Random, { size, pairs, shortest, steps }: Recipe): { puzzle: Puzzle; paths: number[][] } | null {
  let paths = cut(random, wander(random, size), pairs, shortest);
  // Сначала дёшево убираем касания: считать решения имеет смысл потом.
  const mess = (list: readonly number[][]) => list.reduce((sum, path) => sum + touches(size, path), 0);
  let messy = mess(paths);
  for (let i = 0; i < size * size * 40 && messy > 0; i++) {
    const next = change(random, size, paths, shortest);
    if (!next) continue;
    const m = mess(next);
    if (m <= messy || randomBelow(random, 100) < 3) [paths, messy] = [next, m];
  }
  let bad = badness(size, paths);
  for (let i = 0; i < steps && bad > 0; i++) {
    const next = change(random, size, paths, shortest);
    if (!next || mess(next) > messy + 1) continue;
    const b = badness(size, next);
    if (b <= bad || randomBelow(random, 1000) < 1000 * Math.exp((bad - b) * 3)) {
      [paths, bad] = [next, b];
      messy = mess(paths);
    }
  }
  return bad === 0 ? { puzzle: toPuzzle(size, paths), paths } : null;
}
