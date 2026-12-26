import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { statusOf } from '../../src/engine/game';
import { LEVEL_COUNT, levelGame, TIER_COUNT, type Mode } from '../../src/levels';
import { QueuedWriter } from '../../src/platform/storage';
import { parseFree, recordFree, skipFree } from '../../src/state/free';
import { isUnlocked, nextLevel, parseProgress, recordLevel, starCount } from '../../src/state/progress';
import { parseGame, serializeGame } from '../../src/state/save';
import { Session, type Action } from '../../src/state/session';
import { DEFAULT_SETTINGS, parseSettings } from '../../src/state/settings';

const fakeClock = () => {
  let now = 0;
  return { clock: () => now, pass: (ms: number) => (now += ms) };
};
const round = (session: Session) => parseGame(serializeGame(session.snapshot()));
const level = (index: number): Mode => ({ kind: 'level', index });
const blank = (level: number, skip = 0) => levelGame(level).givens.flatMap((v, c) => (v ? [] : [c]))[skip]!;

const action = fc.oneof(
  fc.record({ type: fc.constantFrom('place' as const, 'note' as const), cell: fc.nat(80), digit: fc.integer({ min: 1, max: 9 }) }),
  fc.record({ type: fc.constant('erase' as const), cell: fc.nat(80) }),
  fc.record({ type: fc.constantFrom('undo' as const, 'fill' as const) }),
);
const suited = (a: Action, size: number): Action => {
  if (!('cell' in a)) return a;
  const cell = a.cell % (size * size);
  return 'digit' in a ? { ...a, cell, digit: ((a.digit - 1) % size) + 1 } : { ...a, cell };
};

const anyMode: fc.Arbitrary<Mode> = fc.oneof(
  fc.integer({ min: 0, max: LEVEL_COUNT - 1 }).map(level),
  fc.record({ kind: fc.constant('free' as const), tier: fc.nat(TIER_COUNT - 1), index: fc.nat(350) }),
);

describe('сохранение', () => {
  it('партия первой версии игры открывается', () => {
    const session = Session.start(level(25), 'id', () => 0);
    session.dispatch({ type: 'note', cell: blank(25), digit: 4 });
    const old = { ...(JSON.parse(serializeGame(session.snapshot())) as object), v: 1 };
    expect(parseGame(JSON.stringify(old))).toEqual(session.snapshot());
  });

  it('читается после любых ходов и возвращает ту же партию', () => {
    fc.assert(
      fc.property(anyMode, fc.array(action, { maxLength: 60 }), (mode, actions) => {
        const session = Session.start(mode, 'id', () => 0);
        for (const a of actions) session.dispatch(suited(a, session.game.shape.size));
        expect(round(session)).toEqual(session.snapshot());
      }),
      { numRuns: 300 },
    );
  });

  it('решения в файле нет', () => {
    const session = Session.start(level(25), 'id', () => 0);
    expect(serializeGame(session.snapshot())).not.toContain(session.game.solution.join(''));
  });

  it('законченные партии тоже читаются', () => {
    const won = Session.start(level(3), 'id', () => 0);
    won.game.solution.forEach((digit, cell) => won.dispatch({ type: 'place', cell, digit }));
    expect(won.status).toBe('won');
    expect(round(won)).toEqual(won.snapshot());
    const lost = Session.start(level(25), 'id', () => 0);
    for (let i = 0; i < 6; i++) {
      const cell = blank(25, i);
      lost.dispatch({ type: 'place', cell, digit: (lost.game.solution[cell]! % 9) + 1 });
      expect(round(lost)).toEqual(lost.snapshot());
      lost.forgive();
    }
    expect(lost.status).toBe('lost');
    expect(round(lost)).toEqual(lost.snapshot());
  });

  it('порченые данные отвергаются, а не ломают игру', () => {
    const session = Session.start(level(25), 'id', () => 0);
    const cell = blank(25);
    const given = session.game.givens.findIndex(Boolean);
    session.dispatch({ type: 'note', cell, digit: 4 });
    const good = JSON.parse(serializeGame(session.snapshot())) as Record<string, unknown>;
    expect(parseGame(JSON.stringify(good))).not.toBeNull();
    const text = good.values as string;
    const put = (at: number, c: string) => text.slice(0, at) + c + text.slice(at + 1);
    const wrong = String((session.game.solution[cell]! % 9) + 1);
    const bad: Record<string, unknown>[] = [
      { v: 99 }, { v: undefined }, { id: 5 }, { mode: null }, { mode: { kind: 'level', index: 30 } },
      { mode: { kind: 'level', index: 24 } }, { mode: { kind: 'free', index: 0 } },
      { mode: { kind: 'free', tier: TIER_COUNT, index: 0 } }, { mode: { kind: 'free', tier: 0, index: -1 } }, { mode: { kind: 'x', index: 25 } }, { size: 6 }, { givens: text.replace('.', '1') }, { values: '123' },
      { values: put(given, '.') }, { values: put(blank(25, 1), 'x') }, { values: put(blank(25, 1), wrong) },
      { values: put(cell, wrong) }, { notes: [] }, { notes: (good.notes as number[]).map(() => 1) },
      { history: [[[given, 0, 0]]] }, { history: [[]] }, { history: [[[cell, 10, 0]]] }, { history: 'x' },
      { mistakes: [[cell, session.game.solution[cell]]] }, { mistakes: [[cell, Number(wrong)], [cell, Number(wrong)]] },
      { hints: -1 }, { hints: 4 }, { hintExtra: -1 }, { hintAt: 5 }, { extra: 1 }, { extra: undefined }, { filled: 1 }, { elapsedMs: -5 }, { elapsedMs: null },
    ];
    for (const change of bad) expect(parseGame(JSON.stringify({ ...good, ...change })), JSON.stringify(change)).toBeNull();
    for (const junk of ['', '{', 'null', '[]', '5', '"x"']) expect(parseGame(junk)).toBeNull();
  });
});

describe('партия', () => {
  it('время стоит на паузе и после конца', () => {
    const { clock, pass } = fakeClock();
    const session = Session.start(level(0), 'id', clock);
    session.resume();
    pass(1000);
    session.pause();
    pass(5000);
    expect(session.elapsedMs).toBe(1000);
    expect(session.dispatch({ type: 'fill' })).toBe(false);
    session.resume();
    pass(500);
    session.game.solution.forEach((digit, cell) => session.dispatch({ type: 'place', cell, digit }));
    pass(9000);
    expect(session.elapsedMs).toBe(1500);
    expect(session.isFinished).toBe(true);
  });

  it('восстановленная стоит на паузе и продолжает счёт', () => {
    const { clock, pass } = fakeClock();
    const first = Session.start(level(20), 'id', clock);
    first.resume();
    pass(3000);
    first.dispatch({ type: 'note', cell: blank(20), digit: 1 });
    const second = Session.restore(round(first)!, clock);
    pass(4000);
    expect(second.isPaused).toBe(true);
    expect(second.elapsedMs).toBe(3000);
    second.resume();
    pass(100);
    expect(second.elapsedMs).toBe(3100);
  });

  it('звезду отнимают совет, ошибка и готовые заметки, но не отмена и не свои заметки', () => {
    const start = () => Session.start(level(20), 'id', () => 0);
    const cell = blank(20);
    const calm = start();
    calm.dispatch({ type: 'note', cell, digit: 1 });
    calm.dispatch({ type: 'undo' });
    expect(calm.isClean).toBe(true);
    const hinted = start();
    hinted.useHint();
    expect(hinted.isClean).toBe(false);
    const filled = start();
    filled.dispatch({ type: 'fill' });
    filled.dispatch({ type: 'undo' });
    expect(filled.isClean).toBe(false);
    expect(round(filled)?.filled).toBe(true);
    const erred = start();
    erred.dispatch({ type: 'place', cell, digit: (erred.game.solution[cell]! % 9) + 1 });
    erred.dispatch({ type: 'undo' });
    expect(erred.isClean).toBe(false);
  });

  it('три совета бесплатны, дальше каждый за рекламу; повтор того же совета не тратится', () => {
    const session = Session.start(level(20), 'id', () => 0);
    const step = (i: number) => session.dispatch({ type: 'place', cell: blank(20, i), digit: session.game.solution[blank(20, i)]! });
    for (let i = 0; i < 3; i++) {
      expect(session.useHint()).toBe(true);
      expect(session.useHint()).toBe(true);
      expect(session.hintsLeft).toBe(2 - i);
      step(i);
    }
    for (let i = 3; i < 7; i++) {
      expect(session.useHint()).toBe(false);
      session.addHint();
      expect(round(session)).toEqual(session.snapshot());
      expect(session.useHint()).toBe(true);
      step(i);
    }
    expect(round(session)).toEqual(session.snapshot());
  });

  it('пока игрок решает о третьей ошибке, время стоит', () => {
    const { clock, pass } = fakeClock();
    const session = Session.start(level(20), 'id', clock);
    session.resume();
    for (let i = 0; i < 3; i++) session.dispatch({ type: 'place', cell: blank(20, i), digit: (session.game.solution[blank(20, i)]! % 9) + 1 });
    pass(1000);
    expect([session.status, session.isInProgress, session.elapsedMs]).toEqual(['stuck', true, 0]);
    session.forgive();
    pass(1000);
    expect([session.status, session.elapsedMs]).toEqual(['playing', 1000]);
  });

  it('отказ от рекламы заканчивает игру, до третьей ошибки отказаться нельзя', () => {
    const session = Session.start(level(20), 'id', () => 0);
    for (let i = 0; i < 3; i++) {
      session.giveUp();
      expect(session.isFinished).toBe(false);
      session.dispatch({ type: 'place', cell: blank(20, i), digit: (session.game.solution[blank(20, i)]! % 9) + 1 });
    }
    session.giveUp();
    expect([session.status, session.isInProgress]).toEqual(['lost', false]);
  });

  it('прежняя партия с ошибками не просит рекламу второй раз', () => {
    // Раньше: три ошибки бесплатно, на четвёртой и пятой выбор.
    for (const [mistakes, extra, status] of [[2, 0, 'playing'], [3, 0, 'playing'], [4, 0, 'stuck'], [4, 1, 'playing'], [5, 1, 'stuck'], [5, 2, 'playing']] as const) {
      const session = Session.start(level(25), 'id', () => 0);
      for (let i = 0; i < mistakes; i++) {
        const cell = blank(25, i);
        session.dispatch({ type: 'place', cell, digit: (session.game.solution[cell]! % 9) + 1 });
        session.forgive();
      }
      for (const v of [1, 2]) {
        const old = parseGame(JSON.stringify({ ...(JSON.parse(serializeGame(session.snapshot())) as object), v, extra }));
        expect(statusOf(old!.game), `${mistakes} и ${extra}`).toBe(status);
      }
    }
  });

  it('нетронутая партия начатой не считается', () => {
    const session = Session.start(level(20), 'id', () => 0);
    expect(session.isInProgress).toBe(false);
    session.dispatch({ type: 'note', cell: blank(20), digit: 1 });
    expect(session.isInProgress).toBe(true);
  });
});

describe('прогресс', () => {
  it('открыты три уровня вперёд, чистый результат не ухудшается', () => {
    expect([0, 1, 2, 3].map((i) => isUnlocked({}, i))).toEqual([true, true, true, false]);
    let progress = recordLevel({}, 0, 5000, true);
    progress = recordLevel(progress, 0, 100, false);
    expect(progress[0]).toEqual({ bestMs: 5000, clean: true });
    progress = recordLevel(progress, 0, 4000, true);
    expect(progress[0]).toEqual({ bestMs: 4000, clean: true });
    expect(nextLevel(progress)).toBe(1);
    expect(starCount(progress)).toBe(1);
    expect(parseProgress({ 0: { bestMs: 1, clean: true }, 1: { bestMs: -1 }, 99: { bestMs: 1 } })).toEqual({ 0: { bestMs: 1, clean: true } });
  });
});

it('успехи по трудностям: повтор не считается дважды, рекорд только чистый, порча не ломает', () => {
  let free = parseFree(null);
  free = recordFree(free, 2, 0, 9000, false);
  expect(free.tiers[2]).toEqual({ next: 1, solved: 1, bestMs: null });
  expect(recordFree(free, 2, 0, 5, true)).toBe(free);
  free = recordFree(recordFree(free, 2, 1, 7000, true), 2, 2, 8000, true);
  expect(free.tiers[2]).toEqual({ next: 3, solved: 3, bestMs: 7000 });
  free = skipFree(free, 2, 3);
  expect(free.tiers[2]).toEqual({ next: 4, solved: 3, bestMs: 7000 });
  expect(skipFree(free, 2, 1)).toEqual(free);
  expect(parseFree(JSON.parse(JSON.stringify(free)))).toEqual(free);
  for (const junk of [5, [], { last: 9, tiers: 'x' }, { tiers: [{ next: -1, solved: 0 }, { next: 1, solved: 2 }, null] }]) {
    expect(parseFree(junk)).toEqual(parseFree(null));
  }
});

it('испорченная настройка не сбрасывает остальные', () => {
  expect(parseSettings({ sound: false, theme: 'neon', language: 'en', highlight: 'x' })).toEqual({
    ...DEFAULT_SETTINGS, sound: false, language: 'en',
  });
  expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
});

it('запись идёт по очереди, остаётся последнее значение', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const log: string[] = [];
  let fail = true;
  const writer = new QueuedWriter({
    get: async () => null,
    set: async (_, value) => {
      await Promise.resolve();
      if (fail) {
        fail = false;
        throw new Error('нет места');
      }
      log.push(value);
    },
  });
  for (const value of ['1', '2', '3']) writer.write('game', value);
  await writer.flush();
  writer.write('game', '4');
  await writer.flush();
  expect(log).toEqual(['3', '4']);
});
