import { leftOn, pairsOf, withCopy, type Board, type Move } from './game';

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
