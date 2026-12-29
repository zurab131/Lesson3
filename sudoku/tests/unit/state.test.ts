import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { statusOf } from '../../src/engine/game';
import { FIRST_DAILY, LEVEL_COUNT, levelGame, TIER_COUNT, type Mode } from '../../src/levels';
import { QueuedWriter } from '../../src/platform/storage';
import { parseFree, recordFree, skipFree } from '../../src/state/free';
import { isUnlocked, nextLevel, parseProgress, recordLevel, starCount } from '../../src/state/progress';
import { isOldLoss, parseGame, serializeGame } from '../../src/state/save';
import { Session, type Action } from '../../src/state/session';
import { DEFAULT_SETTINGS, parseSettings } from '../../src/state/settings';

const fakeClock = () => {
  let now = 0;
  return { clock: () => now, pass: (ms: number) => (now += ms) };
};
const round = (session: Session) => parseGame(serializeGame(session.snapshot()));
const level = (index: number): Mode => ({ kind: 'level', index });
const blank = (level: number, skip = 0) => levelGame(level).givens.flatMap((v, c) => (v ? [] : [c]))[skip]!;

const miss = (session: Session, skip = 0) => {
  const { givens, solution, shape } = session.game;
  const cell = givens.flatMap((v, c) => (v ? [] : [c]))[skip]!;
  return session.dispatch({ type: 'place', cell, digit: (solution[cell]! % shape.size) + 1 });
};
const reward = (session: Session, prize: 'attempt' | 'hint') => session.redeem(session.ask(prize)!);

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
  fc.constantFrom('2026-12-01', '2026-12-31', '2028-02-29').map((day) => ({ kind: 'daily' as const, day })),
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
      fc.property(anyMode, fc.array(action, { maxLength: 60 }), fc.boolean(), fc.boolean(), (mode, actions, before, after) => {
        const session = Session.start(mode, 'id', () => 0);
        session.setBlind(before);
        for (const a of actions) session.dispatch(suited(a, session.game.shape.size));
        session.setBlind(after);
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
  });

  it('партия с двадцатью ошибками, продолжениями и советами читается', () => {
    const session = Session.start(level(25), 'id', () => 0);
    for (let i = 0; i < 20; i++) {
      miss(session, i);
      expect(session.status).toBe(i < 2 ? 'playing' : 'stuck');
      expect(round(session)).toEqual(session.snapshot());
      if (i >= 2) expect(reward(session, 'attempt')).toBe(true);
      if (session.hintsLeft <= 0) expect(reward(session, 'hint')).toBe(true);
      expect(session.useHint()).toBe(true);
      expect(round(session)).toEqual(session.snapshot());
    }
    expect([session.game.extra, session.snapshot().hints, session.snapshot().hintExtra]).toEqual([18, 20, 17]);
  });

  it('законченная по старым правилам партия не оживает, но и порчей не считается', () => {
    const session = Session.start(level(25), 'id', () => 0);
    for (let i = 0; i < 6; i++) {
      miss(session, i);
      if (i >= 2 && i < 5) reward(session, 'attempt');
    }
    const now = JSON.parse(serializeGame(session.snapshot())) as Record<string, unknown>;
    expect(parseGame(JSON.stringify(now))).toEqual(session.snapshot());
    expect(isOldLoss(now)).toBe(false);
    for (const [v, extra] of [[1, 2], [2, 2], [3, 3]]) {
      const old = { ...now, v, extra };
      expect(parseGame(JSON.stringify(old))).toBeNull();
      expect(isOldLoss(old)).toBe(true);
    }
  });

  it('партия 0.1.2 с пятью ошибками сохраняет поле, заметки, время и прощённые ошибки', () => {
    const session = Session.start(level(25), 'id', () => 0);
    session.dispatch({ type: 'note', cell: blank(25, 9), digit: 4 });
    for (let i = 0; i < 5; i++) {
      miss(session, i);
      if (i >= 2) reward(session, 'attempt');
    }
    const old: Record<string, unknown> = { ...(JSON.parse(serializeGame(session.snapshot())) as object), v: 3, elapsedMs: 77_000 };
    delete old.idleMs;
    const saved = parseGame(JSON.stringify(old))!;
    expect(saved).toEqual({ ...session.snapshot(), elapsedMs: 77_000 });
    const next = Session.restore(saved, () => 0);
    next.resume();
    miss(next, 5);
    expect([next.status, next.game.mistakes.length]).toEqual(['stuck', 6]);
    expect(reward(next, 'attempt')).toBe(true);
    expect(next.status).toBe('playing');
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
      { v: 99 }, { v: undefined }, { id: 5 }, { mode: null }, { mode: { kind: 'level', index: LEVEL_COUNT } }, { mode: { kind: 'daily', day: FIRST_DAILY } }, { blind: true },
      { mode: { kind: 'level', index: 24 } }, { mode: { kind: 'free', index: 0 } },
      { mode: { kind: 'free', tier: TIER_COUNT, index: 0 } }, { mode: { kind: 'free', tier: 0, index: -1 } }, { mode: { kind: 'x', index: 25 } }, { size: 6 }, { givens: text.replace('.', '1') }, { values: '123' },
      { values: put(given, '.') }, { values: put(blank(25, 1), 'x') }, { values: put(blank(25, 1), wrong) },
      { values: put(cell, wrong) }, { notes: [] }, { notes: (good.notes as number[]).map(() => 1) },
      { history: [[[given, 0, 0]]] }, { history: [[]] }, { history: [[[cell, 10, 0]]] }, { history: 'x' },
      { mistakes: [[cell, session.game.solution[cell]]] }, { mistakes: [[cell, Number(wrong)], [cell, Number(wrong)]] },
      { hints: -1 }, { hints: 4 }, { hintExtra: -1 }, { hintAt: 5 }, { extra: 1 }, { extra: undefined }, { filled: 1 }, { elapsedMs: -5 }, { elapsedMs: null },
      { idleMs: null }, { idleMs: undefined }, { idleMs: -1 }, { idleMs: 120_001 },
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
    session.dispatch({ type: 'fill' });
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
    first.dispatch({ type: 'note', cell: blank(20), digit: 1 });
    pass(3000);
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
      expect(reward(session, 'hint')).toBe(true);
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
    expect(reward(session, 'attempt')).toBe(true);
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
        if (session.status === 'stuck') reward(session, 'attempt');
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

describe('время по ходам (QA-01)', () => {
  const start = () => {
    const time = fakeClock();
    const session = Session.start(level(20), 'id', time.clock);
    session.resume();
    return { session, ...time };
  };
  const note = (session: Session, digit = 1) => session.dispatch({ type: 'note', cell: blank(20), digit });

  it('до первого хода стоит на нуле, сколько ни думай, и после паузы тоже', () => {
    const { session, pass } = start();
    pass(500_000);
    session.pause();
    session.resume();
    pass(5000);
    expect([session.elapsedMs, session.isStarted]).toEqual([0, false]);
    session.dispatch({ type: 'erase', cell: blank(20) });
    pass(5000);
    expect(session.elapsedMs, 'пустое стирание — не ход').toBe(0);
    note(session);
    expect(session.elapsedMs).toBe(0);
    pass(1000);
    expect(session.elapsedMs).toBe(1000);
  });

  it.each([[119_000, 119_000], [120_000, 120_000], [121_000, 120_000], [9_000_000, 120_000]])('через %i мс без ходов показывает %i', (wait, shown) => {
    const { session, pass } = start();
    note(session);
    pass(wait);
    expect(session.elapsedMs).toBe(shown);
    expect(session.elapsedMs).toBe(shown);
    note(session, 2);
    expect(session.elapsedMs, 'ход не приписывает пропущенное').toBe(shown);
    pass(3000);
    expect(session.elapsedMs, 'после хода время идёт снова').toBe(shown + 3000);
  });

  it('каждый ход, отмена и совет отсчитывают две минуты заново', () => {
    const { session, pass } = start();
    note(session);
    for (const move of [() => note(session, 2), () => session.dispatch({ type: 'undo' }), () => session.useHint()]) {
      pass(119_000);
      expect(move()).toBe(true);
    }
    pass(500_000);
    expect(session.elapsedMs).toBe(3 * 119_000 + 120_000);
  });

  it('пауза и фон времени не дают и две минуты не обнуляют', () => {
    const { session, pass } = start();
    note(session);
    pass(100_000);
    session.pause();
    pass(700_000);
    expect(session.elapsedMs).toBe(100_000);
    session.resume();
    pass(700_000);
    expect(session.elapsedMs).toBe(120_000);
    session.pause();
    session.resume();
    pass(5000);
    expect(session.elapsedMs, 'замершее время пауза не запускает').toBe(120_000);
    note(session, 2);
    pass(10);
    expect(session.elapsedMs).toBe(120_010);
  });

  it('сохранение помнит и время, и простой', () => {
    const { session, pass, clock } = start();
    note(session);
    pass(110_000);
    const saved = round(session)!;
    expect(saved).toMatchObject({ elapsedMs: 110_000, idleMs: 110_000 });
    pass(60_000);
    const next = Session.restore(saved, clock);
    next.resume();
    pass(60_000);
    expect(next.elapsedMs).toBe(120_000);
    expect(round(next)).toMatchObject({ elapsedMs: 120_000, idleMs: 120_000 });
  });

  it('итог не растёт после последнего хода и не включает простой', () => {
    const { session, pass } = start();
    note(session);
    pass(300_000);
    session.game.solution.forEach((digit, cell) => session.dispatch({ type: 'place', cell, digit }));
    pass(50_000);
    expect([session.status, session.elapsedMs]).toEqual(['won', 120_000]);
  });
});

describe('пятая версия сохранения', () => {
  const old = (session: Session) => {
    const saved = JSON.parse(serializeGame(session.snapshot())) as Record<string, unknown>;
    for (const key of ['blind', 'asked', 'pending']) delete saved[key];
    return { ...saved, v: 4 };
  };

  it('партии версии 0.1.5 открываются без потерь: уровень, трудность, ошибки, советы, время', () => {
    for (const mode of [level(0), level(29), { kind: 'free', tier: 4, index: 120 } as const]) {
      const session = Session.start(mode, 'id', () => 0);
      session.dispatch({ type: 'fill' });
      session.useHint();
      for (let i = 0; i < 2; i++) miss(session, i);
      expect(parseGame(JSON.stringify(old(session)))).toEqual(session.snapshot());
    }
  });

  it('начатый показ рекламы записан, после перезапуска награды не даёт и новый запрос другой', () => {
    const session = Session.start(level(20), 'id', () => 0);
    for (let i = 0; i < 3; i++) miss(session, i);
    const ticket = session.ask('attempt')!;
    const text = serializeGame(session.snapshot());
    expect((JSON.parse(text) as { pending: unknown }).pending).toEqual(ticket);
    const saved = parseGame(text)!;
    expect([saved.pending, saved.asked, saved.game.extra]).toEqual([null, 1, 0]);
    const next = Session.restore(saved, () => 0);
    expect(next.redeem(ticket), 'запоздалая награда из прошлого запуска').toBe(false);
    const again = next.ask('attempt')!;
    expect(again.operation).not.toBe(ticket.operation);
    expect(next.redeem(again)).toBe(true);
  });

  it('несуществующий и слишком ранний день не открываются', () => {
    const good = JSON.parse(serializeGame(Session.start({ kind: 'daily', day: '2026-12-29' }, 'id', () => 0).snapshot())) as object;
    expect(parseGame(JSON.stringify(good))).not.toBeNull();
    for (const day of ['2026-12-30', '2026-11-30', '2027-02-30', 'завтра', 5]) {
      expect(parseGame(JSON.stringify({ ...good, mode: { kind: 'daily', day } })), String(day)).toBeNull();
    }
    expect(parseGame(JSON.stringify({ ...good, extra: 1 }))).toBeNull();
  });
});

describe('задача дня', () => {
  const start = () => Session.start({ kind: 'daily', day: '2026-12-29' }, 'id', () => 0);

  it('двадцать ошибок её не останавливают, звезды нет', () => {
    const session = start();
    for (let i = 0; i < 20; i++) {
      miss(session, i);
      expect([session.status, session.ask('attempt')]).toEqual(['playing', null]);
    }
    session.game.solution.forEach((digit, cell) => session.dispatch({ type: 'place', cell, digit }));
    expect([session.status, session.isClean]).toEqual(['won', false]);
  });

  it('со спрятанными ошибками игра не выдаёт верную цифру, а показанная ошибка лишает рекорда', () => {
    const session = start();
    expect(session.setBlind(true)).toBe(true);
    const empty = (skip: number) => session.game.givens.flatMap((v, c) => (v ? [] : [c]))[skip]!;
    const right = { type: 'place' as const, cell: empty(0), digit: session.game.solution[empty(0)]! };
    session.dispatch(right);
    expect(session.dispatch({ ...right, digit: (right.digit % 9) + 1 }), 'верную тоже можно сменить').toBe(true);
    expect([session.game.mistakes.length, session.isClean]).toEqual([0, true]);
    expect(round(session)).toEqual(session.snapshot());
    session.setBlind(false);
    expect([session.game.mistakes.length, session.isClean]).toEqual([1, false]);
    session.setBlind(true);
    expect(session.isClean).toBe(false);
  });

  it('в других партиях ошибки спрятать нельзя', () => {
    const session = Session.start(level(20), 'id', () => 0);
    expect([session.setBlind(true), session.game.blind]).toEqual([false, false]);
  });
});

describe('награда за рекламу', () => {
  const stuck = (id = 'id') => {
    const session = Session.start(level(20), id, () => 0);
    for (let i = 0; i < 3; i++) miss(session, i);
    return session;
  };

  it('одно продолжение — одна попытка, и так без конца', () => {
    const session = stuck();
    for (let i = 3; i < 30; i++) {
      expect([session.status, session.isFinished, session.isInProgress]).toEqual(['stuck', false, true]);
      expect(miss(session, i), 'пока выбор не сделан, хода нет').toBe(false);
      expect(session.dispatch({ type: 'undo' })).toBe(false);
      expect(reward(session, 'attempt')).toBe(true);
      expect([session.status, session.hearts]).toEqual(['playing', 1]);
      miss(session, i);
    }
    session.giveUp();
    expect([session.status, session.isClean]).toEqual(['lost', false]);
  });

  it('та же ошибка, отмена, стирание и заметка попытку не тратят', () => {
    const session = stuck();
    reward(session, 'attempt');
    const cell = blank(20, 2);
    const digit = session.game.values[cell]!;
    for (const step of [
      { type: 'undo' }, { type: 'place', cell, digit }, { type: 'erase', cell }, { type: 'note', cell, digit }, { type: 'place', cell, digit },
    ] as const) {
      expect(session.dispatch(step)).toBe(true);
      expect([session.status, session.game.mistakes.length, session.hearts]).toEqual(['playing', 3, 1]);
    }
    miss(session, 3);
    expect(session.status).toBe('stuck');
  });

  it('запрос действует один раз и только в своей партии', () => {
    const session = stuck();
    const ticket = session.ask('attempt')!;
    const other = stuck('other');
    expect(other.redeem(ticket)).toBe(false);
    expect([other.status, other.game.extra]).toEqual(['stuck', 0]);
    expect([session.redeem(ticket), session.redeem(ticket), session.game.extra]).toEqual([true, false, 1]);
    miss(session, 3);
    expect(session.redeem(ticket), 'старая награда не прощает новую ошибку').toBe(false);
    const late = session.ask('attempt')!;
    session.giveUp();
    expect(session.redeem(late), 'законченная игра не оживает').toBe(false);
    expect(session.status).toBe('lost');
  });

  it('просить не о чем — запроса нет; награды не смешиваются', () => {
    const session = Session.start(level(20), 'id', () => 0);
    expect([session.ask('attempt'), session.ask('hint')]).toEqual([null, null]);
    expect(stuck().ask('hint')).toBeNull();
    for (let i = 0; i < 3; i++) {
      session.useHint();
      session.dispatch({ type: 'place', cell: blank(20, i), digit: session.game.solution[blank(20, i)]! });
    }
    const ticket = session.ask('hint')!;
    expect([session.redeem(ticket), session.redeem(ticket), session.hintsLeft, session.game.extra]).toEqual([true, false, 1, 0]);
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
    expect(parseProgress({ 0: { bestMs: 1, clean: true }, 1: { bestMs: -1 }, 100: { bestMs: 1 } })).toEqual({ 0: { bestMs: 1, clean: true } });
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
    ...DEFAULT_SETTINGS, sound: false, music: 'off', language: 'en',
  });
  expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  // Обновление с 0.1.5: всё выбранное игроком остаётся, выключенный звук музыкой не нарушается.
  const old = { sound: false, vibration: false, showTimer: false, reduceMotion: true, highlight: false, language: 'en', theme: 'soft', hold: 'long' };
  expect(parseSettings(old)).toEqual({ ...old, showErrors: true, music: 'off' });
  expect(parseSettings({ ...old, music: 'rain' }).music).toBe('rain');
  expect(parseSettings({ music: 'jazz' }).music).toBe('pendulum');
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
