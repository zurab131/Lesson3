import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  add, addsLeft, canPair, CLEAR_POINTS, COLUMNS, columnOf, emptiedRows, grant, linkOf, newGame, pair, pairsOf, PAIR_POINTS,
  replay, ROW_POINTS, rowOf, SPARE_POINTS, statusOf, suits, undo, withCopy, type Board,
} from '../../src/engine/game';
import { field } from '../helpers';

const boards = fc.array(fc.nat(9), { minLength: 1, maxLength: 60 });

describe('какие числа подходят', () => {
  it('равные и дающие десять, и только они', () => {
    for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) expect(suits(a, b)).toBe(a === b || a + b === 10);
    expect(suits(5, 5)).toBe(true);
    expect([suits(0, 0), suits(0, 5), suits(3, 0)]).toEqual([false, false, false]);
  });
});

describe('какие клетки видят друг друга', () => {
  it('соседи по ряду, столбцу и двум диагоналям', () => {
    const board = field('121212121', '343434343', '121212121');
    for (const [a, b, way] of [[0, 1, 'row'], [0, 9, 'column'], [0, 10, 'diagonal'], [1, 9, 'diagonal']] as const) {
      expect(linkOf(board, a, b)).toEqual({ way, between: [] });
      expect(linkOf(board, b, a)).toEqual({ way, between: [] });
    }
    for (const [a, b] of [[0, 0], [0, 2], [0, 18], [0, 20], [0, 11], [0, 12]] as const) expect(linkOf(board, a, b)).toBeNull();
  });

  it('через пустые клетки по прямой', () => {
    const board = field('7...3....', '.........', '4.2......', '.........', '7...7....');
    expect(linkOf(board, 0, 4)).toEqual({ way: 'row', between: [1, 2, 3] });
    expect(linkOf(board, 0, 18)).toEqual({ way: 'column', between: [9] });
    expect(linkOf(board, 0, 40)).toBeNull();
    expect(linkOf(board, 0, 36)).toBeNull();
    const open = field('7........', '.........', '.........', '.........', '....3....');
    expect(linkOf(open, 0, 40)).toEqual({ way: 'diagonal', between: [10, 20, 30] });
  });

  it('конец ряда и начало следующего, даже через пустые ряды', () => {
    const board = field('1.....6..', '..4......');
    expect(linkOf(board, 6, 11)).toEqual({ way: 'wrap', between: [7, 8, 9, 10] });
    expect(canPair(board, 6, 11)).toBe(true);
    const far = field('........5', '.........', '5........');
    expect(linkOf(far, 8, 18)?.way).toBe('wrap');
    const closed = field('1.....6.2', '..4......');
    expect(linkOf(closed, 6, 11)).toBeNull();
  });

  it('диагонали не перескакивают через край листа', () => {
    // Номера клеток отличаются на 10 или 8, как у диагонали, но это разные края листа.
    expect(linkOf(field('........3', '.1.......', '7........'), 8, 18)).toBeNull();
    expect(linkOf(field('4..1....4'), 0, 8)).toBeNull();
    expect(linkOf(field('.........', '4..1.....', '.......4.', '4........'), 9, 25)).toBeNull();
  });

  it('клетка сама себе не пара, пустая и чужая тоже', () => {
    const board = field('55.......');
    expect([canPair(board, 0, 0), canPair(board, 0, 2), canPair(board, 0, 99), canPair(board, -1, 0)]).toEqual([false, false, false, false]);
    expect(canPair(board, 0, 1)).toBe(true);
  });

  it('список пар совпадает с проверкой каждой двойки клеток', () => {
    fc.assert(
      fc.property(boards, (board) => {
        const slow: string[] = [];
        for (let a = 0; a < board.length; a++) for (let b = a + 1; b < board.length; b++) if (canPair(board, a, b)) slow.push(`${a}-${b}`);
        expect(pairsOf(board).map((p) => p.join('-')).sort()).toEqual(slow.sort());
      }),
      { numRuns: 400 },
    );
  });

  it('между связанными числами всегда пусто, а связь описана отдельным простым правилом', () => {
    const sees = (board: Board, a: number, b: number): boolean => {
      if (!board.slice(a + 1, b).some(Boolean)) return true;
      const [dy, dx] = [rowOf(b) - rowOf(a), columnOf(b) - columnOf(a)];
      if (dy === 0 || (dx !== 0 && Math.abs(dx) !== dy)) return false;
      for (let i = 1; i < dy; i++) if (board[(rowOf(a) + i) * COLUMNS + columnOf(a) + Math.sign(dx) * i]) return false;
      return true;
    };
    fc.assert(
      fc.property(boards, fc.nat(59), fc.nat(59), (board, x, y) => {
        const [a, b] = [Math.min(x, y), Math.max(x, y)];
        if (a === b || !board[a] || !board[b]) return;
        const link = linkOf(board, a, b);
        expect(link !== null).toBe(sees(board, a, b));
        for (const cell of link?.between ?? []) expect(board[cell]).toBe(0);
      }),
      { numRuns: 2000 },
    );
  });
});

describe('добавление', () => {
  it('копия идёт строго по порядку сразу за последней клеткой, прежние числа на местах', () => {
    const board = field('1.2.3', '');
    expect(withCopy(board)).toEqual(field('1.2.3123'));
    fc.assert(
      fc.property(boards, (b) => {
        const next = withCopy(b);
        expect(next.slice(0, b.length)).toEqual(b);
        expect(next.slice(b.length)).toEqual(b.filter(Boolean));
      }),
    );
  });

  it('разрешено, только когда пар нет и добавления остались', () => {
    const quiet = newGame(field('123'), 1);
    expect(pairsOf(quiet.board)).toEqual([]);
    const once = add(quiet);
    expect(once.board).toEqual(field('123123'));
    expect(addsLeft(once)).toBe(0);
    expect(add(once)).toBe(once);
    const live = newGame(field('1155'), 5);
    expect(add(live)).toBe(live);
    expect(add(newGame(field('12'), 0)).added).toBe(0);
  });
});

describe('партия', () => {
  it('победа — пустое поле, тупик — нет ни пар, ни добавлений', () => {
    const won = pair(newGame(field('55'), 0), 0, 1);
    expect(statusOf(won)).toBe('won');
    expect(statusOf(newGame(field('12'), 0))).toBe('stuck');
    expect(statusOf(newGame(field('12'), 1))).toBe('playing');
    expect(statusOf(newGame(field('19'), 0))).toBe('playing');
  });

  it('добавление сверх условия — только в тупике и по одному', () => {
    const live = newGame(field('19'), 0);
    expect(grant(live)).toBe(live);
    const more = grant(newGame(field('12'), 0));
    expect([addsLeft(more), statusOf(more)]).toEqual([1, 'playing']);
    expect(grant(more)).toBe(more);
  });

  it('ход не по правилам ничего не меняет', () => {
    const game = newGame(field('1234'), 0);
    for (const [a, b] of [[0, 1], [0, 0], [0, 9], [2, 3]] as const) expect(pair(game, a, b)).toBe(game);
  });

  it('очки: пары, опустевший ряд, поле и сбережённые добавления', () => {
    const game = newGame(field('11.......', '55'), 2);
    const one = pair(game, 0, 1);
    expect(one.score).toBe(PAIR_POINTS + ROW_POINTS);
    const two = pair(one, 9, 10);
    // Неполный ряд премии не даёт.
    expect(two.score).toBe(2 * PAIR_POINTS + ROW_POINTS + CLEAR_POINTS + 2 * SPARE_POINTS);
    expect(emptiedRows(field('1........'), field('.........'), [0])).toEqual([0]);
  });

  it('ряды не исчезают: остаток поля никогда не переставляется', () => {
    const game = pair(newGame(field('1........', '1..2.....', '...3'), 0), 0, 9);
    expect(game.board).toEqual(field('.........', '...2.....', '...3'));
  });

  it('отмена возвращает поле, очки и добавление, сколько угодно раз', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 2, maxLength: 30 }), fc.array(fc.nat(50), { maxLength: 40 }), (start, picks) => {
        const trail = [newGame(start, 3)];
        for (const pick of picks) {
          const now = trail[trail.length - 1]!;
          const pairs = pairsOf(now.board);
          const next = pairs.length ? pair(now, ...pairs[pick % pairs.length]!) : add(now);
          if (next !== now) trail.push(next);
        }
        let game = trail[trail.length - 1]!;
        expect(replay(start, 3, 0, game.moves)).toEqual(game);
        for (let i = trail.length - 2; i >= 0; i--) {
          game = undo(game);
          expect(game).toEqual(trail[i]);
        }
        expect(undo(game)).toBe(game);
      }),
      { numRuns: 200 },
    );
  });

  it('повтор с неверным ходом отвергается', () => {
    expect(replay(field('1234'), 0, 0, [[0, 1]])).toBeNull();
    expect(replay(field('55'), 1, 0, ['add'])).toBeNull();
  });
});
