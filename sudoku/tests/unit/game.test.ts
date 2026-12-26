import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  adjacentMines,
  randomMines,
  isFinished,
  minesLeft,
  neighbours,
  newGame,
  reveal,
  toggleFlag,
  type Config,
  type Game,
} from '../../src/engine/game';

const CLASSIC: Config = { width: 9, height: 9, mines: 10 };
const cells = (c: Config) => Array.from({ length: c.width * c.height }, (_, i) => i);

/** Поле с заданными минами: '*' мина, '.' безопасно. */
function fixed(rows: string[], firstCell: number): Game {
  const text = rows.join('');
  const mines = new Set([...text].flatMap((s, i) => (s === '*' ? [i] : [])));
  const config = { width: rows[0]!.length, height: rows.length, mines: mines.size };
  return { ...newGame(config, 'fixed'), firstCell, mines, status: 'playing' };
}

/** Независимая от движка проверка соседства, через координаты. */
function naiveCount(c: Config, mines: ReadonlySet<number>, cell: number): number {
  let n = 0;
  for (const m of mines) {
    const dx = Math.abs((m % c.width) - (cell % c.width));
    const dy = Math.abs(Math.floor(m / c.width) - Math.floor(cell / c.width));
    if (Math.max(dx, dy) === 1) n++;
  }
  return n;
}

/**
 * Независимое раскрытие: повторяем проход по всему полю, пока что-то меняется.
 * Волна идёт только от нового хода: старые нули рядом со снятым флагом её не продолжают.
 */
function naiveOpen(game: Game, cell: number): Set<number> {
  const open = new Set([cell]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const target of cells(game.config)) {
      if (open.has(target) || game.revealed.has(target) || game.flagged.has(target)) continue;
      const touches = [...open].some(
        (o) =>
          naiveCount(game.config, game.mines!, o) === 0 &&
          naiveCount(game.config, new Set([o]), target) === 1,
      );
      if (touches) {
        open.add(target);
        changed = true;
      }
    }
  }
  return new Set([...game.revealed, ...open]);
}

const configs = fc
  .record({ width: fc.integer({ min: 1, max: 16 }), height: fc.integer({ min: 1, max: 16 }) })
  .filter((c) => c.width * c.height > 1)
  .chain((c) =>
    fc.integer({ min: 1, max: c.width * c.height - 1 }).map((mines): Config => ({ ...c, mines })),
  );

describe('соседи и числа', () => {
  it('углы, края и центр', () => {
    expect(neighbours(CLASSIC, 0)).toEqual([1, 9, 10]);
    expect(neighbours(CLASSIC, 8)).toEqual([7, 16, 17]);
    expect(neighbours(CLASSIC, 72)).toEqual([63, 64, 73]);
    expect(neighbours(CLASSIC, 80)).toEqual([70, 71, 79]);
    expect(neighbours(CLASSIC, 4)).toHaveLength(5);
    expect(neighbours(CLASSIC, 36)).toEqual([27, 28, 37, 45, 46]);
    expect(neighbours(CLASSIC, 40)).toHaveLength(8);
    expect(neighbours({ width: 1, height: 1, mines: 0 }, 0)).toEqual([]);
  });

  it('все числа от 0 до 8', () => {
    // Последний ряд с миной не касается центра и нужен, чтобы поле из 0 мин было допустимым.
    const around = [0, 1, 2, 3, 5, 6, 7, 8];
    for (let n = 0; n <= 8; n++) {
      const mines = new Set(around.slice(0, n));
      const marks = Array.from({ length: 9 }, (_, i) => (mines.has(i) ? '*' : '.')).join('');
      const rows = [marks.slice(0, 3), marks.slice(3, 6), marks.slice(6), '*..'];
      expect(adjacentMines(fixed(rows, 4), 4)).toBe(n);
    }
  });
});

describe('генерация', () => {
  it('первый ход свободен вместе с соседями для каждой из 81 клетки', () => {
    for (const first of cells(CLASSIC)) {
      for (let i = 0; i < 20; i++) {
        const mines = randomMines(CLASSIC, `s${i}`, first);
        expect(mines.size).toBe(10);
        for (const cell of [first, ...neighbours(CLASSIC, first)]) expect(mines.has(cell)).toBe(false);
        const game = reveal(newGame(CLASSIC, `s${i}`), first);
        expect(game.status).not.toBe('lost');
        expect(game.revealed.size).toBeGreaterThan(1);
      }
    }
  });

  it('10 000 полей любых размеров: точное число мин и безопасная первая клетка', () => {
    fc.assert(
      fc.property(configs, fc.string(), fc.nat(), (config, seed, n) => {
        const area = config.width * config.height;
        const first = n % area;
        const mines = randomMines(config, seed, first);
        expect(mines.size).toBe(config.mines);
        expect(mines.has(first)).toBe(false);
        for (const m of mines) expect(m >= 0 && m < area).toBe(true);
        const zone = neighbours(config, first);
        if (area - zone.length - 1 >= config.mines) {
          for (const cell of zone) expect(mines.has(cell)).toBe(false);
        }
      }),
      { numRuns: 10_000 },
    );
  });

  it('эталонные расклады не меняются', () => {
    const layout = (seed: string, first: number) =>
      [...randomMines(CLASSIC, seed, first)].sort((a, b) => a - b);
    expect(layout('g001', 40)).toMatchInlineSnapshot(`
      [
        9,
        13,
        15,
        16,
        42,
        54,
        61,
        71,
        72,
        79,
      ]
    `);
    expect(layout('капсула', 0)).toMatchInlineSnapshot(`
      [
        5,
        14,
        20,
        23,
        25,
        31,
        41,
        46,
        57,
        79,
      ]
    `);
    expect(layout('', 80)).toMatchInlineSnapshot(`
      [
        18,
        22,
        33,
        35,
        42,
        46,
        50,
        58,
        72,
        77,
      ]
    `);
    expect(layout('g001', 40)).toEqual(layout('g001', 40));
    expect(layout('g001', 40)).not.toEqual(layout('g001', 41));
  });

  it('мины распределены равномерно', () => {
    const hits = cells(CLASSIC).map(() => 0);
    const runs = 20_000;
    for (let i = 0; i < runs; i++) for (const m of randomMines(CLASSIC, `u${i}`, 0)) hits[m]!++;
    const expected = (runs * 10) / 77;
    cells(CLASSIC).forEach((cell) => {
      if ([0, 1, 9, 10].includes(cell)) expect(hits[cell]).toBe(0);
      else expect(Math.abs(hits[cell]! - expected) / expected).toBeLessThan(0.1);
    });
  });

  it('некорректные поля отклоняются', () => {
    for (const bad of [
      { width: 0, height: 9, mines: 1 },
      { width: 9, height: 9, mines: 81 },
      { width: 9, height: 9, mines: 0 },
      { width: 2.5, height: 9, mines: 1 },
      { width: 9, height: 9, mines: NaN },
    ]) {
      expect(() => newGame(bad, 's')).toThrow(RangeError);
    }
    expect(() => reveal(newGame(CLASSIC, 's'), 81)).toThrow(RangeError);
  });
});

describe('ходы', () => {
  it('ноль открывает область и её границу', () => {
    const game = reveal(fixed(['.....', '.....', '...*.', '.....'], 0), 0);
    expect(game.revealed.has(13)).toBe(false);
    expect(game.revealed.has(12)).toBe(true);
    expect(game.status).toBe('playing');
    expect([14, 18, 19].some((cell) => game.revealed.has(cell))).toBe(false);
    expect([14, 18, 19].reduce(reveal, game).status).toBe('won');
  });

  it('число открывает только себя', () => {
    expect([...reveal(fixed(['*....'], 1), 1).revealed]).toEqual([1]);
  });

  it('флаг защищает клетку и не снимается раскрытием области', () => {
    const flagged = toggleFlag(fixed(['....*'], 0), 1);
    expect(reveal(flagged, 1)).toBe(flagged);
    const opened = reveal(flagged, 0);
    expect([...opened.revealed]).toEqual([0]);
    expect(opened.flagged.has(1)).toBe(true);
    expect(toggleFlag(opened, 0)).toBe(opened);
    expect(toggleFlag(opened, 1).flagged.size).toBe(0);
  });

  it('флаги до первого хода и отрицательный счётчик', () => {
    let game = newGame(CLASSIC, 's');
    for (let cell = 0; cell < 11; cell++) game = toggleFlag(game, cell);
    expect(minesLeft(game)).toBe(-1);
    expect(game.status).toBe('ready');
    const started = reveal(game, 40);
    expect(started.flagged.size).toBe(11);
    expect(started.status).toBe('playing');
  });

  it('победа не зависит от флагов, после конца ходов нет', () => {
    const won = reveal(fixed(['.*'], 0), 0);
    expect(won.status).toBe('won');
    const lost = reveal(fixed(['.*.'], 0), 1);
    expect(lost.status).toBe('lost');
    expect(lost.explodedCell).toBe(1);
    for (const game of [won, lost]) {
      expect(reveal(game, 0)).toBe(game);
      expect(toggleFlag(game, 0)).toBe(game);
    }
  });

  it('большая пустая область открывается без переполнения стека', () => {
    const game = reveal(newGame({ width: 100, height: 100, mines: 1 }, 'big'), 0);
    expect(game.revealed.size).toBeGreaterThan(9000);
  });

  it('1 000 случайных партий: правила совпадают с независимой моделью', () => {
    fc.assert(
      fc.property(
        fc
          .record({ width: fc.integer({ min: 2, max: 8 }), height: fc.integer({ min: 2, max: 8 }) })
          .chain((c) =>
            fc.integer({ min: 1, max: Math.max(1, (c.width * c.height) >> 2) }).map((mines) => ({ ...c, mines })),
          ),
        fc.string(),
        fc.array(fc.record({ flag: fc.boolean(), cell: fc.nat() }), { maxLength: 40 }),
        (config, seed, moves) => {
          let game: Game = newGame(config, seed);
          const area = config.width * config.height;
          for (const move of moves) {
            const cell = move.cell % area;
            const before = game;
            game = move.flag ? toggleFlag(game, cell) : reveal(game, cell);
            if (isFinished(before)) expect(game).toBe(before);
            if (before.mines) expect(game.mines).toBe(before.mines);
            for (const f of game.flagged) expect(game.revealed.has(f)).toBe(false);
            if (game === before || move.flag || !game.mines) continue;
            if (game.mines.has(cell)) {
              expect(game.status).toBe('lost');
              expect(before.status).toBe('playing');
            } else {
              const model = naiveOpen({ ...before, mines: game.mines }, cell);
              expect([...game.revealed].sort()).toEqual([...model].sort());
              expect(game.status).toBe(model.size === area - config.mines ? 'won' : 'playing');
            }
            for (const c of game.revealed) {
              expect(adjacentMines(game, c)).toBe(naiveCount(config, game.mines, c));
            }
          }
        },
      ),
      { numRuns: 1_000 },
    );
  });
});
