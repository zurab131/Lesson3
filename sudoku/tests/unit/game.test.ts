import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  completedUnits,
  digitsLeft,
  erase,
  fillNotes,
  forgive,
  heartsLeft,
  isWrong,
  place,
  statusOf,
  toggleNote,
  undo,
  type Game,
} from '../../src/engine/game';
import { bit } from '../../src/engine/grid';
import { LEVEL_COUNT, levelGame } from '../../src/levels';

const blanks = (game: Game) => game.values.flatMap((v, cell) => (v ? [] : [cell]));
const wrongFor = (game: Game, cell: number, skip = 0) =>
  Array.from({ length: game.shape.size }, (_, i) => i + 1).filter((d) => d !== game.solution[cell])[skip]!;

describe('ход', () => {
  it('верная цифра встаёт и больше не меняется', () => {
    const start = levelGame(20);
    const cell = blanks(start)[0]!;
    const next = place(start, cell, start.solution[cell]!);
    expect(next.values[cell]).toBe(start.solution[cell]);
    expect(place(next, cell, wrongFor(start, cell))).toBe(next);
    expect(next.mistakes).toEqual([]);
  });

  it('данные цифры нельзя ни заменить, ни стереть, ни пометить', () => {
    const game = levelGame(20);
    const given = game.givens.findIndex(Boolean);
    for (const act of [place(game, given, 5), erase(game, given), toggleNote(game, given, 5)]) expect(act).toBe(game);
  });

  it('последняя верная цифра приносит победу, после неё ходов нет', () => {
    for (const level of [0, 9, 29]) {
      let game = levelGame(level);
      for (const cell of blanks(game)) {
        expect(statusOf(game)).toBe('playing');
        game = place(game, cell, game.solution[cell]!);
      }
      expect(statusOf(game)).toBe('won');
      expect(undo(game)).toBe(game);
      expect(erase(game, blanks(levelGame(level))[0]!)).toBe(game);
    }
  });

  it('счётчик цифр не считает ошибочные', () => {
    const game = levelGame(20);
    const cell = blanks(game)[0]!;
    const digit = wrongFor(game, cell);
    expect(digitsLeft(place(game, cell, digit), digit)).toBe(digitsLeft(game, digit));
    const right = game.solution[cell]!;
    expect(digitsLeft(place(game, cell, right), right)).toBe(digitsLeft(game, right) - 1);
  });

  it('готовые ряд, столбец и блок замечены только последней цифрой', () => {
    let game = levelGame(20);
    const row = game.shape.rows[4]!;
    const empty = row.filter((c) => !game.values[c]);
    empty.forEach((cell, i) => {
      game = place(game, cell, game.solution[cell]!);
      const done = completedUnits(game, cell).some((unit) => unit === row);
      expect(done).toBe(i === empty.length - 1);
    });
  });
});

describe('сердечки', () => {
  it('ошибка забирает сердечко один раз, отмена его не возвращает', () => {
    const start = levelGame(20);
    const cell = blanks(start)[0]!;
    const digit = wrongFor(start, cell);
    let game = place(start, cell, digit);
    expect(isWrong(game, cell)).toBe(true);
    expect(heartsLeft(game)).toBe(2);
    game = undo(game);
    expect(game.values[cell]).toBe(0);
    expect(heartsLeft(game)).toBe(2);
    game = place(game, cell, digit);
    expect(heartsLeft(game)).toBe(2);
    game = place(game, cell, wrongFor(start, cell, 1));
    expect(heartsLeft(game)).toBe(1);
  });

  it('две ошибки проходят, третью, четвёртую и пятую надо простить, шестая заканчивает игру', () => {
    let game = levelGame(20);
    const seen = blanks(game).slice(0, 6).map((cell, i) => {
      expect(forgive(game)).toBe(game);
      game = place(game, cell, wrongFor(game, cell));
      expect(heartsLeft(game)).toBe(Math.max(0, 2 - i));
      const status = statusOf(game);
      if (status === 'stuck') {
        // Пока игрок решает, поле не меняется.
        expect(undo(erase(place(game, cell, game.solution[cell]!), cell))).toBe(game);
        game = forgive(game);
        expect(statusOf(game)).toBe('playing');
      }
      return status;
    });
    expect(seen).toEqual(['playing', 'playing', 'stuck', 'stuck', 'stuck', 'lost']);
    expect(forgive(game)).toBe(game);
  });

  it('заметки ошибкой не считаются', () => {
    let game = levelGame(20);
    for (const cell of blanks(game)) game = toggleNote(game, cell, wrongFor(game, cell));
    expect(game.mistakes).toEqual([]);
    expect(statusOf(game)).toBe('playing');
  });
});

describe('заметки', () => {
  it('верная цифра убирает такие же заметки у соседей, отмена возвращает', () => {
    const start = fillNotes(levelGame(25));
    const cell = blanks(start)[3]!;
    const digit = start.solution[cell]!;
    const next = place(start, cell, digit);
    for (const peer of start.shape.peers[cell]!) expect(next.notes[peer]! & bit(digit)).toBe(0);
    const far = blanks(start).filter((c) => c !== cell && !start.shape.peers[cell]!.includes(c));
    for (const other of far) expect(next.notes[other]).toBe(start.notes[other]);
    expect(undo(next).notes).toEqual(start.notes);
  });

  it('ошибочная цифра чужих заметок не трогает', () => {
    const start = fillNotes(levelGame(25));
    const cell = blanks(start)[3]!;
    const next = place(start, cell, wrongFor(start, cell));
    expect(next.notes.filter((_, c) => c !== cell)).toEqual(start.notes.filter((_, c) => c !== cell));
  });

  it('готовые заметки всегда содержат верную цифру, даже если на поле ошибка', () => {
    for (let level = 0; level < LEVEL_COUNT; level++) {
      const start = levelGame(level);
      const cell = blanks(start)[0]!;
      const game = fillNotes(place(start, cell, wrongFor(start, cell)));
      for (const c of blanks(game)) expect(game.notes[c]! & bit(game.solution[c]!)).toBeTruthy();
    }
  });

  it('стирание убирает и цифру, и заметки', () => {
    const start = levelGame(25);
    const cell = blanks(start)[0]!;
    expect(erase(toggleNote(start, cell, 3), cell).notes[cell]).toBe(0);
    expect(erase(place(start, cell, wrongFor(start, cell)), cell).values[cell]).toBe(0);
    expect(erase(start, cell)).toBe(start);
  });
});

it('любая цепочка ходов отменяется до начального поля', () => {
  const move = fc.tuple(fc.constantFrom('place', 'note', 'erase', 'fill'), fc.nat(80), fc.integer({ min: 1, max: 9 }));
  fc.assert(
    fc.property(fc.integer({ min: 0, max: LEVEL_COUNT - 1 }), fc.array(move, { maxLength: 40 }), (level, moves) => {
      const start = levelGame(level);
      let game = start;
      for (const [kind, at, n] of moves) {
        if (game.mistakes.length > 2 && kind === 'place') continue;
        const cell = at % start.values.length;
        const digit = ((n - 1) % start.shape.size) + 1;
        if (kind === 'place') game = place(game, cell, digit);
        else if (kind === 'note') game = toggleNote(game, cell, digit);
        else if (kind === 'erase') game = erase(game, cell);
        else game = fillNotes(game);
      }
      if (statusOf(game) !== 'playing') return;
      while (game.history.length > 0) game = undo(game);
      expect(game.values).toEqual(start.values);
      expect(game.notes).toEqual(start.notes);
    }),
    { numRuns: 200 },
  );
});
