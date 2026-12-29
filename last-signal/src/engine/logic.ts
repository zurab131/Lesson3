import { neighbours, stationMap, type Puzzle } from './puzzle';

/**
 * Рассуждения человека. Между соседними клетками — «связь»: линия через неё идёт, не идёт или пока не ясно.
 * Каждой станции нужна одна связь, каждой другой клетке две. Из этого и из запрета колец и чужих цветов
 * следуют все ходы. Если прямого вывода нет, пробуем связь и смотрим, не приведёт ли она к тупику.
 *
 * Полный перебор с возвратом по тем же правилам — второй, независимый решатель: он не знает о `count.ts`.
 */
const UNKNOWN = 0;
const ON = 1;
const OFF = 2;

/** Почему так: у клетки ровно столько выходов, сколько нужно; линия замкнулась бы в кольцо; встретились чужие. */
export type Trouble =
  | { kind: 'exits'; cell: number }
  | { kind: 'crowd'; cell: number }
  | { kind: 'loop'; cell: number }
  | { kind: 'foreign'; cell: number }
  | { kind: 'cut'; pair: number };

export class Links {
  readonly size: number;
  /** Связи каждой клетки: номера в общем списке. */
  private readonly at: readonly (readonly number[])[];
  private readonly ends: readonly (readonly [number, number])[];
  private readonly need: Int8Array;
  readonly state: Uint8Array;
  /** Кусок, в который входит клетка: у концов куска записан другой конец. */
  private readonly mate: Int16Array;
  /** Цвет куска, записан на его концах. −1, если станции в нём нет. */
  private readonly colour: Int8Array;
  private readonly on: Int8Array;
  private readonly off: Int8Array;
  private queue: number[] = [];
  trouble: Trouble | null = null;
  /** Сколько выводов сделано: по этому числу сравниваем длину объяснений. */
  steps = 0;

  constructor(private readonly puzzle: Puzzle, copy?: Links) {
    this.size = puzzle.size;
    const area = this.size ** 2;
    if (copy) {
      this.at = copy.at;
      this.ends = copy.ends;
      this.need = copy.need;
      this.state = copy.state.slice();
      this.mate = copy.mate.slice();
      this.colour = copy.colour.slice();
      this.on = copy.on.slice();
      this.off = copy.off.slice();
      return;
    }
    const at: number[][] = Array.from({ length: area }, () => []);
    const ends: [number, number][] = [];
    for (let cell = 0; cell < area; cell++) {
      for (const other of neighbours(this.size, cell)) {
        if (other < cell) continue;
        at[cell]!.push(ends.length);
        at[other]!.push(ends.length);
        ends.push([cell, other]);
      }
    }
    this.at = at;
    this.ends = ends;
    this.state = new Uint8Array(ends.length);
    this.colour = stationMap(puzzle);
    this.need = Int8Array.from(this.colour, (c) => (c < 0 ? 2 : 1));
    this.mate = Int16Array.from({ length: area }, (_, i) => i);
    this.on = new Int8Array(area);
    this.off = new Int8Array(area);
    this.queue = Array.from({ length: area }, (_, i) => i);
  }

  clone(): Links {
    return new Links(this.puzzle, this);
  }

  link(a: number, b: number): number {
    return this.at[a]!.find((id) => this.ends[id]!.includes(b)) ?? -1;
  }

  pair(id: number): readonly [number, number] {
    return this.ends[id]!;
  }

  get unknown(): number {
    let left = 0;
    for (const s of this.state) if (s === UNKNOWN) left++;
    return left;
  }

  isOn = (a: number, b: number): boolean => this.state[this.link(a, b)] === ON;
  isOff = (a: number, b: number): boolean => this.state[this.link(a, b)] === OFF;

  private fail(trouble: Trouble): false {
    this.trouble ??= trouble;
    return false;
  }

  set(id: number, value: 1 | 2): boolean {
    if (this.state[id] !== UNKNOWN) {
      return this.state[id] === value || this.fail({ kind: value === ON ? 'crowd' : 'exits', cell: this.ends[id]![0] });
    }
    const [a, b] = this.ends[id]!;
    this.state[id] = value;
    this.steps++;
    this.queue.push(a, b);
    if (value === OFF) {
      this.off[a]!++;
      this.off[b]!++;
      return true;
    }
    if (this.on[a]! >= this.need[a]!) return this.fail({ kind: 'crowd', cell: a });
    if (this.on[b]! >= this.need[b]!) return this.fail({ kind: 'crowd', cell: b });
    this.on[a]!++;
    this.on[b]!++;
    const [farA, farB] = [this.mate[a]!, this.mate[b]!];
    if (farA === b) return this.fail({ kind: 'loop', cell: a });
    const [ca, cb] = [this.colour[a]!, this.colour[b]!];
    if (ca >= 0 && cb >= 0 && ca !== cb) return this.fail({ kind: 'foreign', cell: a });
    this.mate[farA] = farB;
    this.mate[farB] = farA;
    this.colour[farA] = this.colour[farB] = Math.max(ca, cb);
    this.queue.push(farA, farB);
    return true;
  }

  /** Клетка — свободный конец куска: из неё линия ещё должна выйти. */
  private isOpen(cell: number): boolean {
    return this.on[cell]! < this.need[cell]!;
  }

  /** Делает все прямые выводы. false — тупик, причина в trouble. */
  spread(): boolean {
    while (this.queue.length > 0) {
      const cell = this.queue.pop()!;
      const links = this.at[cell]!;
      const need = this.need[cell]!;
      if (links.length - this.off[cell]! < need) return this.fail({ kind: 'exits', cell });
      if (this.on[cell]! > need) return this.fail({ kind: 'crowd', cell });
      if (this.on[cell]! === need) {
        for (const id of links) if (this.state[id] === UNKNOWN && !this.set(id, OFF)) return false;
        continue;
      }
      if (links.length - this.off[cell]! === need) {
        for (const id of links) if (this.state[id] === UNKNOWN && !this.set(id, ON)) return false;
        continue;
      }
      // Связь, которая замкнёт кольцо или соединит чужие станции, невозможна.
      for (const id of links) {
        if (this.state[id] !== UNKNOWN) continue;
        const [a, b] = this.ends[id]!;
        const other = a === cell ? b : a;
        const [mine, theirs] = [this.colour[cell]!, this.colour[other]!];
        const foreign = mine >= 0 && theirs >= 0 && mine !== theirs && this.isOpen(other);
        if ((this.mate[cell] === other && this.on[cell]! > 0) || foreign) if (!this.set(id, OFF)) return false;
      }
    }
    return this.reaches();
  }

  /** Каждая пара ещё может соединиться через свободные места. */
  private reaches(): boolean {
    const { pairs, size } = this.puzzle;
    const seen = new Int8Array(size * size).fill(-1);
    for (let p = 0; p < pairs.length; p++) {
      const [from, to] = [this.mate[pairs[p]![0]]!, this.mate[pairs[p]![1]]!];
      if (from === pairs[p]![1]) continue;
      const stack = [from];
      seen[from] = p;
      let found = false;
      while (stack.length > 0 && !found) {
        const cell = stack.pop()!;
        for (const id of this.at[cell]!) {
          if (this.state[id] === OFF) continue;
          const [a, b] = this.ends[id]!;
          const next = a === cell ? b : a;
          if (seen[next] === p) continue;
          if (this.need[next] === 1 && next !== pairs[p]![0] && next !== pairs[p]![1]) continue;
          seen[next] = p;
          if (next === to) { found = true; break; }
          stack.push(next);
        }
      }
      if (!found) return this.fail({ kind: 'cut', pair: p });
    }
    return true;
  }

  /** Пробует одну связь. null — к тупику она не привела. */
  refute(id: number, value: 1 | 2): { trouble: Trouble; steps: number } | null {
    const trial = this.clone();
    trial.steps = 0;
    if (trial.set(id, value) && trial.spread()) return null;
    return { trouble: trial.trouble!, steps: trial.steps };
  }

  unknowns(): number[] {
    const list: number[] = [];
    this.state.forEach((s, id) => { if (s === UNKNOWN) list.push(id); });
    return list;
  }

  /** Куда линия идёт из клетки, если это уже ясно. */
  next(cell: number, previous: number): number | null {
    for (const id of this.at[cell]!) {
      if (this.state[id] !== ON) continue;
      const [a, b] = this.ends[id]!;
      const other = a === cell ? b : a;
      if (other !== previous) return other;
    }
    return null;
  }
}

export interface Effort {
  /** Решено без угадывания: прямые выводы и проверки «а если сюда?» глубиной в один шаг. */
  solved: boolean;
  /** Сколько связей видно сразу, до первой проверки. Доля от всех. */
  forced: number;
  /** Сколько проверок понадобилось. */
  trials: number;
  /** Средняя длина цепочки в проверке. */
  chain: number;
}

/** Решает так, как решал бы внимательный человек, и измеряет, насколько это трудно. */
export function measure(puzzle: Puzzle): Effort {
  const links = new Links(puzzle);
  const total = links.state.length;
  if (!links.spread()) return { solved: false, forced: 0, trials: 0, chain: 0 };
  const forced = 1 - links.unknown / total;
  let trials = 0;
  let chains = 0;
  while (links.unknown > 0) {
    // Человек начинает с самого короткого рассуждения.
    let best: { id: number; value: 1 | 2; steps: number } | null = null;
    for (const id of links.unknowns()) {
      for (const value of [ON, OFF] as const) {
        const proof = links.refute(id, value);
        if (proof && (!best || proof.steps < best.steps)) best = { id, value: value === ON ? OFF : ON, steps: proof.steps };
      }
    }
    if (!best || !links.set(best.id, best.value) || !links.spread()) return { solved: false, forced, trials, chain: 0 };
    trials++;
    chains += best.steps;
  }
  return { solved: true, forced, trials, chain: trials ? chains / trials : 0 };
}

/** Перебор с возвратом: считает решения до limit. Нужен, чтобы проверить точный счёт другим способом. */
export function searchSolutions(puzzle: Puzzle, limit = 2, budget = Infinity): { solutions: number; nodes: number } {
  let solutions = 0;
  let nodes = 0;
  const visit = (links: Links): void => {
    if (nodes++ > budget) return;
    if (!links.spread()) return;
    // Ветвимся там, где вариантов меньше всего: у конца начатой линии.
    const options = links.unknowns();
    if (options.length === 0) {
      solutions++;
      return;
    }
    let pick = options[0]!;
    let fewest = Infinity;
    for (const id of options) {
      let left = 0;
      for (const value of [ON, OFF] as const) {
        const trial = links.clone();
        if (trial.set(id, value) && trial.spread()) left += trial.unknown;
        else left -= 1000;
      }
      if (left < fewest) [fewest, pick] = [left, id];
      if (left < 0) break;
    }
    for (const value of [ON, OFF] as const) {
      if (solutions >= limit) return;
      const trial = links.clone();
      if (trial.set(pick, value)) visit(trial);
    }
  };
  visit(new Links(puzzle));
  return { solutions: nodes > budget ? NaN : solutions, nodes };
}
