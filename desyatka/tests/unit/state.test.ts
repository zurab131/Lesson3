import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { hasPair, pairsOf } from '../../src/engine/game';
import { LEVEL_COUNT, TIER_COUNT, type Mode } from '../../src/levels';
import { askReward, type RewardEvents } from '../../src/platform/rewards';
import { QueuedWriter } from '../../src/platform/storage';
import { parseFree, recordLoss, recordWin, skipFree } from '../../src/state/free';
import { isUnlocked, nextLevel, parseProgress, recordLevel, starCount } from '../../src/state/progress';
import { parseGame, serializeGame } from '../../src/state/save';
import { Session } from '../../src/state/session';
import { DEFAULT_SETTINGS, parseSettings } from '../../src/state/settings';
import { levelSolution, losingMoves } from '../helpers';

const fakeClock = () => {
  let now = 0;
  return { clock: () => now, pass: (ms: number) => (now += ms) };
};
const round = (session: Session) => parseGame(serializeGame(session.snapshot()));
const level = (index: number): Mode => ({ kind: 'level', index });
const MEGA: Mode = { kind: 'free', tier: 4, index: 0 };
const reward = (session: Session, prize: 'add' | 'hint') => session.redeem(session.ask(prize)!);

/** Любой ход: первая или pick-я пара, а если пар нет — добавление. */
const step = (session: Session, pick = 0): boolean => {
  const pairs = pairsOf(session.game.board);
  if (!pairs.length) return session.dispatch({ type: 'add' });
  const [a, b] = pairs[pick % pairs.length]!;
  return session.dispatch({ type: 'pair', a, b });
};
const follow = (session: Session, moves: ReturnType<typeof levelSolution>) => {
  for (const move of moves) expect(session.dispatch(move === 'add' ? { type: 'add' } : { type: 'pair', a: move[0], b: move[1] })).toBe(true);
};
const LOSING = losingMoves(MEGA);
const stuck = (id = 'id', clock = () => 0) => {
  const session = Session.start(MEGA, id, clock);
  session.resume();
  follow(session, LOSING);
  return session;
};

const anyMode: fc.Arbitrary<Mode> = fc.oneof(
  fc.integer({ min: 0, max: LEVEL_COUNT - 1 }).map(level),
  fc.record({ kind: fc.constant('free' as const), tier: fc.nat(TIER_COUNT - 1), index: fc.nat(350) }),
);

describe('сохранение', () => {
  it('читается после любых ходов и возвращает ту же партию вместе с выбором', () => {
    fc.assert(
      fc.property(anyMode, fc.array(fc.nat(99), { maxLength: 60 }), fc.option(fc.nat(60)), (mode, picks, chosen) => {
        const session = Session.start(mode, 'id', () => 0);
        for (const pick of picks) {
          if (pick < 12) session.dispatch({ type: 'undo' });
          else if (pick < 16) session.useHint();
          else if (session.status === 'stuck') reward(session, 'add');
          else if (session.hintsLeft <= 0 && pick < 40) reward(session, 'hint');
          else step(session, pick);
        }
        session.select(chosen);
        expect(round(session)).toEqual(session.snapshot());
      }),
      { numRuns: 300 },
    );
  });

  it('законченные партии тоже читаются', () => {
    const won = Session.start(level(25), 'id', () => 0);
    follow(won, levelSolution(25));
    expect(won.status).toBe('won');
    expect(round(won)).toEqual(won.snapshot());
  });

  it('партия с десятью добавлениями за рекламу читается', () => {
    const session = stuck();
    for (let i = 0; i < 10 && session.status !== 'won'; i++) {
      expect(session.status).toBe('stuck');
      expect(round(session)).toEqual(session.snapshot());
      expect(reward(session, 'add')).toBe(true);
      expect(round(session)).toEqual(session.snapshot());
      while (session.status === 'playing') step(session, i);
    }
    expect(session.game.extra).toBeGreaterThan(0);
  });

  it('порченые данные отвергаются, а не ломают игру', () => {
    const session = Session.start(level(25), 'id', () => 0);
    step(session);
    const good = JSON.parse(serializeGame(session.snapshot())) as Record<string, unknown>;
    expect(parseGame(JSON.stringify(good))).not.toBeNull();
    const [a, b] = (good.moves as [number, number][])[0]!;
    const start = good.start as string;
    const bad: Record<string, unknown>[] = [
      { v: 99 }, { v: undefined }, { id: 5 }, { mode: null }, { mode: level(LEVEL_COUNT) }, { mode: level(24) },
      { mode: { kind: 'free', index: 0 } }, { mode: { kind: 'free', tier: TIER_COUNT, index: 0 } }, { mode: { kind: 'free', tier: 0, index: -1 } }, { mode: { kind: 'x', index: 25 } },
      { start: `${start}5` }, { start: '' }, { start: undefined }, { start: 5 },
      { moves: 'x' }, { moves: undefined }, { moves: [[b, a]] }, { moves: [[a, b], [a, b]] }, { moves: ['add'] }, { moves: [[a, 999]] }, { moves: [[a]] }, { moves: [null] },
      { extra: -1 }, { extra: undefined }, { hints: -1 }, { hints: 4 }, { hintExtra: -1 }, { hintAt: 5 },
      { selected: a }, { selected: 999 }, { selected: 'x' }, { selected: undefined },
      { elapsedMs: -5 }, { elapsedMs: null }, { idleMs: null }, { idleMs: undefined }, { idleMs: -1 }, { idleMs: 120_001 },
    ];
    for (const change of bad) expect(parseGame(JSON.stringify({ ...good, ...change })), JSON.stringify(change)).toBeNull();
    for (const junk of ['', '{', 'null', '[]', '5', '"x"']) expect(parseGame(junk)).toBeNull();
  });
});

describe('партия', () => {
  it('время стоит на паузе и после конца', () => {
    const { clock, pass } = fakeClock();
    const session = Session.start(level(3), 'id', clock);
    session.resume();
    const moves = levelSolution(3);
    follow(session, moves.slice(0, 1));
    pass(1000);
    session.pause();
    pass(5000);
    expect(session.elapsedMs).toBe(1000);
    expect(step(session)).toBe(false);
    session.resume();
    pass(500);
    follow(session, moves.slice(1));
    pass(9000);
    expect([session.elapsedMs, session.isFinished]).toEqual([1500, true]);
    expect(session.dispatch({ type: 'undo' }), 'законченная партия не меняется').toBe(false);
  });

  it('восстановленная стоит на паузе и продолжает счёт', () => {
    const { clock, pass } = fakeClock();
    const first = Session.start(level(20), 'id', clock);
    first.resume();
    step(first);
    pass(3000);
    const second = Session.restore(round(first)!, clock);
    pass(4000);
    expect([second.isPaused, second.elapsedMs]).toEqual([true, 3000]);
    second.resume();
    pass(100);
    expect(second.elapsedMs).toBe(3100);
  });

  it('звезду отнимают совет и добавление за рекламу, но не отмена и не обычное добавление', () => {
    const calm = Session.start(level(25), 'id', () => 0);
    step(calm);
    calm.dispatch({ type: 'undo' });
    follow(calm, levelSolution(25));
    expect(calm.game.added).toBeGreaterThan(0);
    expect(calm.isClean).toBe(true);
    const hinted = Session.start(level(20), 'id', () => 0);
    hinted.useHint();
    expect(hinted.isClean).toBe(false);
    const helped = stuck();
    reward(helped, 'add');
    expect(helped.isClean).toBe(false);
  });

  it('три совета бесплатны, дальше каждый за рекламу; повтор того же совета не тратится', () => {
    const session = Session.start(level(29), 'id', () => 0);
    for (let i = 0; i < 3; i++) {
      expect([session.useHint(), session.useHint(), session.hintsLeft]).toEqual([true, true, 2 - i]);
      step(session);
    }
    for (let i = 3; i < 7; i++) {
      expect(session.useHint()).toBe(false);
      expect(reward(session, 'hint')).toBe(true);
      expect(session.useHint()).toBe(true);
      step(session);
    }
    expect(round(session)).toEqual(session.snapshot());
  });

  it('в тупике время стоит, ход можно вернуть бесплатно, и время идёт дальше', () => {
    const { clock, pass } = fakeClock();
    const session = stuck('id', clock);
    pass(1000);
    expect([session.status, session.isInProgress, session.elapsedMs]).toEqual(['stuck', true, 0]);
    expect(session.dispatch({ type: 'undo' })).toBe(true);
    pass(1000);
    expect([session.status, session.elapsedMs, session.isClean]).toEqual(['playing', 1000, true]);
  });

  it('закончить можно только в тупике', () => {
    const session = Session.start(level(20), 'id', () => 0);
    session.giveUp();
    expect(session.isFinished).toBe(false);
    const end = stuck();
    end.giveUp();
    expect([end.status, end.isInProgress, end.canUndo]).toEqual(['lost', false, false]);
  });

  it('нетронутая партия начатой не считается, выбор числа её не начинает', () => {
    const session = Session.start(level(20), 'id', () => 0);
    session.select(0);
    expect([session.selected, session.isInProgress]).toEqual([0, false]);
    expect(round(session)).toEqual(session.snapshot());
    step(session);
    expect([session.selected, session.isInProgress]).toEqual([null, true]);
  });

  it('пустую клетку выбрать нельзя', () => {
    const session = Session.start(level(20), 'id', () => 0);
    const [a] = pairsOf(session.game.board)[0]!;
    step(session);
    session.select(a);
    expect(session.selected).toBeNull();
    session.select(999);
    expect(session.selected).toBeNull();
  });
});

describe('время по ходам (QA-01)', () => {
  const start = () => {
    const time = fakeClock();
    const session = Session.start(level(29), 'id', time.clock);
    session.resume();
    return { session, ...time };
  };

  it('до первого хода стоит на нуле, сколько ни думай; выбор и неудачное добавление — не ход', () => {
    const { session, pass } = start();
    pass(500_000);
    session.pause();
    session.resume();
    session.select(0);
    expect(hasPair(session.game.board) && session.dispatch({ type: 'add' })).toBe(false);
    pass(5000);
    expect([session.elapsedMs, session.isStarted]).toEqual([0, false]);
    step(session);
    expect(session.elapsedMs).toBe(0);
    pass(1000);
    expect(session.elapsedMs).toBe(1000);
  });

  it.each([[119_000, 119_000], [120_000, 120_000], [121_000, 120_000], [9_000_000, 120_000]])('через %i мс без ходов показывает %i', (wait, shown) => {
    const { session, pass } = start();
    step(session);
    pass(wait);
    expect(session.elapsedMs).toBe(shown);
    session.select(session.game.board.findIndex(Boolean));
    pass(1);
    expect(session.elapsedMs, 'выбор числа простой не прерывает').toBe(Math.min(120_000, shown + 1));
    const before = session.elapsedMs;
    step(session);
    expect(session.elapsedMs, 'ход не приписывает пропущенное').toBe(before);
    pass(3000);
    expect(session.elapsedMs, 'после хода время идёт снова').toBe(before + 3000);
  });

  it('каждый ход, отмена и совет отсчитывают две минуты заново', () => {
    const { session, pass } = start();
    step(session);
    for (const move of [() => step(session), () => session.dispatch({ type: 'undo' }), () => session.useHint()]) {
      pass(119_000);
      expect(move()).toBe(true);
    }
    pass(500_000);
    expect(session.elapsedMs).toBe(3 * 119_000 + 120_000);
  });

  it('пауза, фон и перезапуск времени не дают и две минуты не обнуляют', () => {
    const { session, clock, pass } = start();
    step(session);
    pass(100_000);
    session.pause();
    pass(700_000);
    expect(session.elapsedMs).toBe(100_000);
    const next = Session.restore(round(session)!, clock);
    next.resume();
    pass(700_000);
    expect(next.elapsedMs).toBe(120_000);
    expect(round(next)).toMatchObject({ elapsedMs: 120_000, idleMs: 120_000 });
  });
});

describe('награда за рекламу', () => {
  it('один ролик — одно добавление, и так без конца', () => {
    const session = stuck();
    for (let i = 1; i <= 8 && session.status === 'stuck'; i++) {
      expect(session.dispatch({ type: 'add' }), 'без награды добавления нет').toBe(false);
      expect(reward(session, 'add')).toBe(true);
      expect([session.status, session.game.extra]).toEqual(['playing', i]);
      while (session.status !== 'stuck' && !session.isFinished) step(session);
    }
  });

  it('запрос действует один раз и только в своей партии', () => {
    const session = stuck();
    const ticket = session.ask('add')!;
    const other = stuck('other');
    expect(other.redeem(ticket)).toBe(false);
    expect([other.status, other.game.extra]).toEqual(['stuck', 0]);
    expect([session.redeem(ticket), session.redeem(ticket), session.game.extra]).toEqual([true, false, 1]);
    const end = stuck();
    const late = end.ask('add')!;
    end.giveUp();
    expect([end.redeem(late), end.status], 'законченная игра не оживает').toEqual([false, 'lost']);
  });

  it('просить не о чем — запроса нет; награды не смешиваются', () => {
    const session = Session.start(level(29), 'id', () => 0);
    expect([session.ask('add'), session.ask('hint')]).toEqual([null, null]);
    expect(stuck().ask('hint')).toBeNull();
    for (let i = 0; i < 3; i++) {
      session.useHint();
      step(session);
    }
    const ticket = session.ask('hint')!;
    expect([session.redeem(ticket), session.redeem(ticket), session.hintsLeft, session.game.extra]).toEqual([true, false, 1, 0]);
  });

  it('ответ один, сколько бы событий ни прислал ролик', async () => {
    const run = (play: (on: RewardEvents) => void) => askReward({ show: (_, on) => play(on) }, 'add');
    expect(await run((on) => { on.earned(); on.earned(); on.closed(); on.closed(); on.unavailable(); })).toBe('earned');
    expect(await run((on) => { on.closed(); on.earned(); on.closed(); })).toBe('closed');
    expect(await run((on) => { on.unavailable(); on.earned(); on.closed(); })).toBe('unavailable');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await run(() => { throw new Error('нет сети'); })).toBe('unavailable');
  });

  it('пока ролик не закрыт, ответа нет', async () => {
    let on!: RewardEvents;
    let answer = '';
    const wait = askReward({ show: (_, events) => (on = events) }, 'hint').then((result) => (answer = result));
    on.earned();
    await Promise.resolve();
    expect(answer).toBe('');
    on.closed();
    await wait;
    expect(answer).toBe('earned');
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

it('успехи по трудностям: повтор не считается дважды, рекорды честные, порча не ломает', () => {
  let free = parseFree(null);
  free = recordWin(free, 2, 0, 9000, false, 500);
  expect(free.tiers[2]).toEqual({ next: 1, solved: 1, lost: 0, streak: 1, bestMs: null, bestScore: 500 });
  expect(recordWin(free, 2, 0, 5, true, 400)).toEqual(free);
  expect(recordWin(free, 2, 0, 5, true, 600).tiers[2]).toMatchObject({ solved: 1, bestMs: null, bestScore: 600 });
  free = recordWin(recordWin(free, 2, 1, 7000, true, 300), 2, 2, 8000, true, 300);
  expect(free.tiers[2]).toEqual({ next: 3, solved: 3, lost: 0, streak: 3, bestMs: 7000, bestScore: 500 });
  free = skipFree(free, 2, 3);
  expect(free.tiers[2]).toMatchObject({ next: 4, solved: 3 });
  expect(skipFree(free, 2, 1)).toEqual(free);
  expect(free.tiers[1], 'другие трудности не задеты').toEqual(parseFree(null).tiers[1]);
  expect(parseFree(JSON.parse(JSON.stringify(free)))).toEqual(free);
  for (const junk of [5, [], { last: 9, tiers: 'x' }, { tiers: [{ next: -1, solved: 0 }, { next: 1, solved: 2 }, null] }]) {
    expect(parseFree(junk)).toEqual(parseFree(null));
  }
});

it('партия с нулём очков законченной считается, рекордом нет', () => {
  const free = recordLoss(parseFree(null), 0, 0);
  expect(free.tiers[0]).toEqual({ next: 0, solved: 0, lost: 1, streak: 0, bestMs: null, bestScore: null });
  expect(recordLoss(free, 0, 70).tiers[0]).toMatchObject({ next: 0, lost: 2, bestScore: 70 });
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
