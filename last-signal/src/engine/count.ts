import { stationMap, type Puzzle } from './puzzle';

/**
 * Точный счёт решений. Идём по клеткам слева направо и сверху вниз и помним только границу
 * между пройденным и непройденным: какие линии её пересекают и чьи они. Одинаковые границы
 * складываются, поэтому считаются все варианты сразу, без перебора по одному.
 *
 * Правила те же, что в игре: все пары соединены, каждая клетка занята ровно одной линией,
 * линии не пересекаются и не ветвятся, лишних колец нет.
 *
 * Граница — числа по 4 бита: 0 пусто, 1..9 линия пары, 10..14 кусок, оба конца которого ещё на границе.
 */
const LOOSE = 10;

export interface Count {
  /** Сколько всего решений. Больше 2^53 не точно, но нам важны 0, 1 и «много». */
  solutions: number;
  /** Одно из решений: пути по парам, от первой станции ко второй. null, если решений нет. */
  paths: number[][] | null;
}

export function countSolutions(puzzle: Puzzle, wantPaths = false): Count {
  const { size: n } = puzzle;
  const station = stationMap(puzzle);
  const slots = n + 1;
  const weight = Array.from({ length: slots }, (_, i) => 16 ** i);
  let layer = new Map<number, number>([[0, 1]]);
  const trail: Map<number, number>[] = [];
  const f = new Array<number>(slots).fill(0);
  const g = new Array<number>(slots).fill(0);
  const names = new Array<number>(16).fill(0);

  for (let cell = 0; cell < n * n; cell++) {
    const x = cell % n;
    const canRight = x < n - 1;
    const canDown = cell < n * (n - 1);
    const colour = station[cell]! + 1;
    const next = new Map<number, number>();
    const from = new Map<number, number>();

    for (const [key, ways] of layer) {
      let rest = key;
      for (let i = 0; i < slots; i++) {
        f[i] = rest % 16;
        rest = Math.floor(rest / 16);
      }
      // Слот x — линия сверху, слот n — линия слева.
      const up = f[x]!;
      const left = f[n]!;

      const emit = (right: number, down: number, rename = 0, to = 0) => {
        let fresh = LOOSE;
        names.fill(0);
        let code = 0;
        for (let i = 0; i < slots; i++) {
          let v = i === x ? down : i === n ? right : f[i]!;
          if (rename && v === rename) v = to;
          if (v >= LOOSE) v = names[v] ||= fresh++;
          g[i] = v;
          code += v * weight[i]!;
        }
        const old = next.get(code);
        next.set(code, (old ?? 0) + ways);
        if (wantPaths && old === undefined) from.set(code, key * 4 + (right ? 1 : 0) + (down ? 2 : 0));
      };

      if (colour) {
        if (up && left) continue;
        const plug = up || left;
        if (!plug) {
          if (canRight) emit(colour, 0);
          if (canDown) emit(0, colour);
        } else if (plug === colour) emit(0, 0);
        else if (plug >= LOOSE) emit(0, 0, plug, colour);
      } else if (!up && !left) {
        if (canRight && canDown) emit(15, 15);
      } else if (!up || !left) {
        const plug = up || left;
        if (canRight) emit(plug, 0);
        if (canDown) emit(0, plug);
      } else if (up === left) {
        // Два конца одной пары сошлись. Два конца одного куска — кольцо, так нельзя.
        if (up < LOOSE) emit(0, 0);
      } else if (up >= LOOSE) emit(0, 0, up, left);
      else if (left >= LOOSE) emit(0, 0, left, up);
    }
    if (wantPaths) trail.push(from);
    layer = next;
    if (layer.size === 0) return { solutions: 0, paths: null };
  }

  const solutions = layer.get(0) ?? 0;
  return { solutions, paths: wantPaths && solutions > 0 ? restore(puzzle, trail) : null };
}

/** Проходит назад по сохранённым границам и собирает линии. */
function restore({ size: n, pairs }: Puzzle, trail: readonly Map<number, number>[]): number[][] {
  const links: number[][] = Array.from({ length: n * n }, () => []);
  let key = 0;
  for (let cell = n * n - 1; cell >= 0; cell--) {
    const step = trail[cell]!.get(key)!;
    if (step % 4 & 1) { links[cell]!.push(cell + 1); links[cell + 1]!.push(cell); }
    if (step % 4 & 2) { links[cell]!.push(cell + n); links[cell + n]!.push(cell); }
    key = Math.floor(step / 4);
  }
  return pairs.map(([a, b]) => {
    const path = [a];
    let previous = -1;
    for (let at = a; at !== b;) {
      const next = links[at]!.find((c) => c !== previous)!;
      previous = at;
      at = next;
      path.push(at);
    }
    return path;
  });
}

/** Решение поля, у которого оно одно. null, если решений нет или их больше одного. */
export function solve(puzzle: Puzzle): number[][] | null {
  const { solutions, paths } = countSolutions(puzzle, true);
  return solutions === 1 ? paths : null;
}
