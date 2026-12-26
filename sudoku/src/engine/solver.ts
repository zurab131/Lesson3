import { neighbours, type Config, type Game } from './grid';

/**
 * single — одна цифра всё говорит о своих соседях;
 * pair   — сравнение двух соседних цифр;
 * total  — общее число оставшихся мин.
 */
export type Rule = 'single' | 'pair' | 'total';

export interface Deduction {
  rule: Rule;
  /** Цифры, на которые нужно смотреть. У total пусто. */
  sources: number[];
  /** Клетки, о которых сделан вывод. */
  cells: number[];
  mine: boolean;
}

const UNKNOWN = 0;
const SAFE = 1;
const MINE = 2;

/** То, что видит игрок: открытые цифры. Расположение мин сюда не попадает. */
export interface Visible {
  config: Config;
  open: ReadonlySet<number>;
  numberAt(cell: number): number;
}

interface Constraint {
  cell: number;
  unknown: number[];
  mines: number;
}

/** Копит выводы. Использует только открытые цифры и общее число мин. */
class Knowledge {
  readonly known: Uint8Array;
  private minesFound = 0;
  private readonly around: number[][];
  /** Цифры, вокруг которых всё уже известно: проверять их больше незачем. */
  private readonly settled: Uint8Array;

  constructor(private readonly view: Visible) {
    const area = view.config.width * view.config.height;
    this.known = new Uint8Array(area);
    this.settled = new Uint8Array(area);
    this.around = Array.from({ length: area }, (_, cell) => neighbours(view.config, cell));
    for (const cell of view.open) this.known[cell] = SAFE;
  }

  markOpen(cell: number): void {
    this.known[cell] = SAFE;
  }

  learn({ cells, mine }: Deduction): void {
    for (const cell of cells) this.known[cell] = mine ? MINE : SAFE;
    if (mine) this.minesFound += cells.length;
  }

  next(): Deduction | null {
    const constraints: Constraint[] = [];
    for (const cell of this.view.open) {
      if (this.settled[cell]) continue;
      const unknown: number[] = [];
      let mines = this.view.numberAt(cell);
      for (const n of this.around[cell]!) {
        if (this.known[n] === UNKNOWN) unknown.push(n);
        else if (this.known[n] === MINE) mines--;
      }
      if (unknown.length === 0) {
        this.settled[cell] = 1;
        continue;
      }
      if (mines === 0 || mines === unknown.length) {
        return { rule: 'single', sources: [cell], cells: unknown, mine: mines > 0 };
      }
      constraints.push({ cell, unknown, mines });
    }
    return this.comparePairs(constraints) ?? this.countTotal();
  }

  /**
   * Если у B мин больше, чем у A, ровно на число клеток, которых нет у A,
   * то все эти клетки — мины, а клетки, которые есть только у A, безопасны.
   */
  private comparePairs(constraints: Constraint[]): Deduction | null {
    const { width } = this.view.config;
    for (const a of constraints) {
      for (const b of constraints) {
        if (a === b) continue;
        const dx = Math.abs((a.cell % width) - (b.cell % width));
        const dy = Math.abs(Math.floor(a.cell / width) - Math.floor(b.cell / width));
        if (dx > 2 || dy > 2) continue;
        const onlyB = b.unknown.filter((cell) => !a.unknown.includes(cell));
        if (b.mines - a.mines !== onlyB.length || onlyB.length === b.unknown.length) continue;
        const sources = [a.cell, b.cell];
        const onlyA = a.unknown.filter((cell) => !b.unknown.includes(cell));
        if (onlyA.length > 0) return { rule: 'pair', sources, cells: onlyA, mine: false };
        if (onlyB.length > 0) return { rule: 'pair', sources, cells: onlyB, mine: true };
      }
    }
    return null;
  }

  private countTotal(): Deduction | null {
    const cells: number[] = [];
    this.known.forEach((state, cell) => state === UNKNOWN && cells.push(cell));
    const left = this.view.config.mines - this.minesFound;
    if (cells.length === 0 || (left !== 0 && left !== cells.length)) return null;
    return { rule: 'total', sources: [], cells, mine: left > 0 };
  }
}

export interface Solution {
  solved: boolean;
  /** Сколько раз понадобился каждый приём, когда более простые закончились. */
  steps: Record<Rule, number>;
  /** Сколько клеток открылось первым ходом. */
  opening: number;
}

/** Проходит поле от первой клетки до конца только логикой. */
export function solve(config: Config, mines: ReadonlySet<number>, firstCell: number): Solution {
  const numbers = Array.from({ length: config.width * config.height }, (_, cell) =>
    neighbours(config, cell).reduce((sum, n) => sum + (mines.has(n) ? 1 : 0), 0),
  );
  const open = new Set<number>();
  const view: Visible = { config, open, numberAt: (cell) => numbers[cell]! };
  const knowledge = new Knowledge(view);
  const flood = (start: number) => {
    const queue = [start];
    while (queue.length > 0) {
      const cell = queue.pop()!;
      if (open.has(cell)) continue;
      open.add(cell);
      knowledge.markOpen(cell);
      if (numbers[cell] === 0) queue.push(...neighbours(config, cell));
    }
  };
  flood(firstCell);
  const opening = open.size;
  const steps = { single: 0, pair: 0, total: 0 };
  const target = config.width * config.height - config.mines;
  while (open.size < target) {
    const deduction = knowledge.next();
    if (!deduction) return { solved: false, steps, opening };
    steps[deduction.rule]++;
    knowledge.learn(deduction);
    if (!deduction.mine) deduction.cells.forEach(flood);
  }
  return { solved: true, steps, opening };
}

/**
 * Следующий вывод, который игрок ещё не использовал. Флаги игрока не принимаются на веру:
 * всё выводится из открытых цифр. null — логики не хватает.
 */
export function findHint(game: Game, numberAt: (cell: number) => number): Deduction | null {
  const knowledge = new Knowledge({ config: game.config, open: game.revealed, numberAt });
  for (;;) {
    const deduction = knowledge.next();
    if (!deduction) return null;
    knowledge.learn(deduction);
    if (!deduction.mine) return deduction;
    const cells = deduction.cells.filter((cell) => !game.flagged.has(cell));
    if (cells.length > 0) return { ...deduction, cells };
  }
}
