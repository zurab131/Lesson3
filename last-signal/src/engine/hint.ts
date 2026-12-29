import { solve } from './count';
import { isJoined, type Lines } from './lines';
import { Links, type Trouble } from './logic';
import { neighbours, type Puzzle } from './puzzle';

/**
 * Совет. Сначала смотрит, нет ли ошибки: решение у поля одно, поэтому о неверной линии можно говорить точно.
 * Если всё верно — ищет самый короткий довод, почему линия пойдёт именно туда.
 */
export type Hint =
  /** Линия пары отсюда идёт не туда: keep — сколько клеток от станции верны. */
  | { kind: 'wrong'; pair: number; side: 0 | 1; cell: number; keep: number }
  /** Из head путь ведёт по cells. bad — куда нельзя и почему; пусто, если выход один. */
  | { kind: 'step'; pair: number; side: 0 | 1; head: number; cells: number[]; bad: { cell: number; trouble: Trouble }[] }
  /** Коротко не объяснить: показываем верный ход из решения и честно говорим об этом. */
  | { kind: 'plain'; pair: number; side: 0 | 1; head: number; cells: number[] };

export function findHint(puzzle: Puzzle, lines: Lines, solution = solve(puzzle)): Hint | null {
  if (!solution) return null;

  // Ошибка раньше всего: дальше от неё советовать бесполезно.
  for (let pair = 0; pair < lines.length; pair++) {
    for (const side of [0, 1] as const) {
      const strand = lines[pair]![side];
      const right = side === 0 ? solution[pair]! : [...solution[pair]!].reverse();
      const at = strand.findIndex((cell, i) => cell !== right[i]);
      if (at > 0) return { kind: 'wrong', pair, side, cell: strand[at - 1]!, keep: at };
    }
  }

  const links = new Links(puzzle);
  for (const strands of lines) for (const strand of strands) {
    for (let i = 1; i < strand.length; i++) links.set(links.link(strand[i - 1]!, strand[i]!), 1);
  }
  links.spread();

  const heads = lines.flatMap((strands, pair) =>
    isJoined(puzzle, lines, pair) ? [] : ([0, 1] as const).map((side) => ({ pair, side, strand: strands[side] })));
  const along = (known: Links, strand: readonly number[]): number[] => {
    const cells: number[] = [];
    let previous = strand[strand.length - 2] ?? -1;
    let at = strand[strand.length - 1]!;
    for (;;) {
      const next = known.next(at, previous);
      if (next === null) return cells;
      cells.push(next);
      [previous, at] = [at, next];
    }
  };

  // Прямой вывод: самая длинная дорожка, которая уже предрешена.
  let best: { hint: Hint; cost: number } | null = null;
  const offer = (hint: Hint, cost: number) => { if (!best || cost < best.cost) best = { hint, cost }; };
  for (const { pair, side, strand } of heads) {
    const head = strand[strand.length - 1]!;
    const cells = along(links, strand);
    if (cells.length > 0) {
      const closed = neighbours(puzzle.size, head).filter((c) => c !== cells[0] && c !== strand[strand.length - 2]);
      offer({ kind: 'step', pair, side, head, cells, bad: [] }, closed.length * 0.1 - Math.min(cells.length, 9) * 0.01);
    }
  }
  if (best) return (best as { hint: Hint }).hint;

  // «А если сюда?»: все выходы, кроме одного, приводят к тупику.
  for (const { pair, side, strand } of heads) {
    const head = strand[strand.length - 1]!;
    const previous = strand[strand.length - 2];
    const open = neighbours(puzzle.size, head).filter((c) => c !== previous && !links.isOff(head, c));
    const bad: { cell: number; trouble: Trouble }[] = [];
    let cost = 0;
    for (const cell of open) {
      const proof = links.refute(links.link(head, cell), 1);
      if (!proof) continue;
      bad.push({ cell, trouble: proof.trouble });
      cost += proof.steps;
    }
    if (bad.length !== open.length - 1) continue;
    const after = links.clone();
    const way = open.find((c) => !bad.some((b) => b.cell === c))!;
    after.set(after.link(head, way), 1);
    after.spread();
    offer({ kind: 'step', pair, side, head, cells: along(after, strand), bad }, 10 + cost);
  }
  if (best) return (best as { hint: Hint }).hint;

  // Довод длиннее одного шага: берём пару с самым коротким остатком и показываем начало её пути.
  let plain: Hint | null = null;
  let shortest = Infinity;
  for (const { pair, side, strand } of heads) {
    const right = side === 0 ? solution[pair]! : [...solution[pair]!].reverse();
    const left = right.length - strand.length - lines[pair]![side === 0 ? 1 : 0].length;
    if (left >= shortest) continue;
    shortest = left;
    plain = { kind: 'plain', pair, side, head: strand[strand.length - 1]!, cells: right.slice(strand.length, strand.length + 2) };
  }
  return plain;
}

/** Линии после совета. */
export function applyHint(lines: Lines, hint: Hint, puzzle: Puzzle): Lines {
  return lines.map((strands, pair) => {
    if (pair !== hint.pair) return strands;
    if (hint.kind === 'wrong') {
      if (isJoined(puzzle, lines, pair)) {
        // Соединённая линия режется: верная часть от станции остаётся.
        return [strands[0].slice(0, hint.keep), [puzzle.pairs[pair]![1]]];
      }
      return hint.side === 0 ? [strands[0].slice(0, hint.keep), strands[1]] : [strands[0], strands[1].slice(0, hint.keep)];
    }
    const other = strands[hint.side === 0 ? 1 : 0];
    const mine = [...strands[hint.side]];
    for (const cell of hint.cells) {
      const meet = other.indexOf(cell);
      if (meet >= 0) {
        const path = [...mine, ...other.slice(0, meet + 1).reverse()];
        return [hint.side === 0 ? path : path.reverse(), [puzzle.pairs[pair]![1]]];
      }
      mine.push(cell);
    }
    return hint.side === 0 ? [mine, other] : [other, mine];
  });
}
