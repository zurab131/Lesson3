import { addsLeft, leftOn, pairsOf, replay, withCopy, type Board, type Game, type Move } from './game';

interface Step {
  board: Board;
  move: Move | null;
  from: Step | null;
  /** Чем больше, тем живее поле. */
  worth: number;
}

function trail(step: Step): Move[] {
  const moves: Move[] = [];
  for (let at: Step | null = step; at?.move; at = at.from) moves.push(at.move);
  return moves.reverse();
}

export interface Verdict {
  moves: Move[] | null;
  /** Перебрано всё: если ходов нет, поле отсюда не очистить. */
  sure: boolean;
}

/**
 * Ищет, как очистить поле не более чем за adds добавлений. Поиск неполный: он держит width лучших полей
 * на каждом шаге. Найденные ходы верны всегда, а «не нашёл» значит «решения нет», только если sure.
 */
export function search(board: Board, adds: number, width: number): Verdict {
  let sure = true;
  const keep = (steps: Step[]): Step[] => {
    if (steps.length <= width) return steps;
    sure = false;
    return steps.sort((a, b) => b.worth - a.worth).slice(0, width);
  };
  let starts: Step[] = [{ board, move: null, from: null, worth: 0 }];
  for (let added = 0; added <= adds; added++) {
    const dead: Step[] = [];
    let layer = starts;
    while (layer.length > 0) {
      const next = new Map<string, Step>();
      for (const step of layer) {
        const pairs = pairsOf(step.board);
        if (pairs.length === 0) {
          const left = leftOn(step.board);
          if (left === 0) return { moves: trail(step), sure: true };
          dead.push({ ...step, worth: -left });
        }
        for (const [a, b] of pairs) {
          const after = step.board.slice();
          after[a] = after[b] = 0;
          const key = after.join('');
          if (!next.has(key)) next.set(key, { board: after, move: [a, b], from: step, worth: pairsOf(after).length });
        }
      }
      layer = keep([...next.values()]);
    }
    starts = keep(dead).map((step) => ({ board: withCopy(step.board), move: 'add', from: step, worth: 0 }));
  }
  return { moves: null, sure };
}

export const solve = (board: Board, adds: number, width: number): Move[] | null => search(board, adds, width).moves;

/** Ширина поиска для совета: на телефоне это доли секунды. */
export const HINT_WIDTH = 30;

export interface Way {
  /** Сколько первых ходов партии оставить, чтобы победить. */
  keep: number;
  /** Точно известно, что с нынешнего поля победить нельзя. */
  dead: boolean;
  /** Вся партия от начала до пустого поля. */
  plan: readonly Move[] | null;
}

const same = (a: Move | undefined, b: Move | undefined) => String(a) === String(b);
/** Сколько первых ходов партии совпадает с планом. */
export function common(moves: readonly Move[], plan: readonly Move[]): number {
  let n = 0;
  while (n < moves.length && n < plan.length && same(moves[n], plan[n])) n++;
  return n;
}

/**
 * Путь к победе с нынешнего поля, а если его не видно — с самого позднего из прежних, где он нашёлся.
 * Раз можно победить с какого-то поля, можно и со всех до него, поэтому хватает деления пополам.
 * route — записанное решение для полей, которые быстрому поиску не даются.
 */
export function findWay(game: Game, route: readonly Move[] | null): Way {
  const { moves, start, limit, extra } = game;
  const look = (count: number) => {
    const past = replay(start, limit, extra, moves.slice(0, count))!;
    return search(past.board, addsLeft(past), HINT_WIDTH);
  };
  const now = look(moves.length);
  if (now.moves) return { keep: moves.length, dead: false, plan: [...moves, ...now.moves] };
  const shared = route ? common(moves, route) : 0;
  let best: Way = { keep: shared, dead: now.sure, plan: route };
  let low = shared + 1;
  let high = moves.length - 1;
  if (!route) low = 0;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const found = look(middle).moves;
    if (found) {
      best = { keep: middle, dead: now.sure, plan: [...moves.slice(0, middle), ...found] };
      low = middle + 1;
    } else high = middle - 1;
  }
  return best;
}
