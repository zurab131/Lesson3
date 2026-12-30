import * as fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { hiddenLetters, triesLeft } from '../../src/engine/game';
import { LEVEL_COUNT, TIER_COUNT, type Mode } from '../../src/levels';
import type { Placement } from '../../src/canon/ads';
import { QueuedWriter } from '../../src/platform/storage';
import { parseFree, recordWin, skipFree } from '../../src/state/free';
import { isUnlocked, nextLevel, parseProgress, recordLevel, starCount } from '../../src/state/progress';
import { parseGame, serializeGame } from '../../src/state/save';
import { Session } from '../../src/state/session';
import { DEFAULT_SETTINGS, parseSettings } from '../../src/state/settings';
import { ALPHABET, type Lang } from '../../src/words';

const fakeClock = () => {
  let now = 0;
  return { clock: () => now, pass: (ms: number) => (now += ms) };
};
const round = (session: Session) => parseGame(serializeGame(session.snapshot()));
const level = (index: number): Mode => ({ kind: 'level', index });
const start = (mode: Mode = level(50), clock = () => 0, lang: Lang = 'ru', id = 'id') => {
  const session = Session.start(lang, mode, id, clock);
  session.resume();
  return session;
};
const hit = (session: Session) => session.guess(hiddenLetters(session.game)[0]!);
const miss = (session: Session) =>
  session.guess([...ALPHABET[session.lang]].find((l) => !session.game.puzzle.word.includes(l) && !session.game.missed.includes(l))!);
const win = (session: Session) => {
  while (session.status === 'playing') hit(session);
};
const stuck = (id = 'id', clock = () => 0) => {
  const session = start(level(50), clock, 'ru', id);
  while (session.status === 'playing') miss(session);
  return session;
};
const reward = (session: Session, prize: Placement) => session.redeem(session.ask(prize, 'op')!);

const anyMode: fc.Arbitrary<Mode> = fc.oneof(
  fc.integer({ min: 0, max: LEVEL_COUNT - 1 }).map(level),
  fc.record({ kind: fc.constant('free' as const), tier: fc.nat(TIER_COUNT - 1), index: fc.nat(350) }),
);

describe('сохранение', () => {
  it('читается после любых ходов и возвращает ту же партию', () => {
    fc.assert(
      fc.property(fc.constantFrom<Lang>('ru', 'en'), anyMode, fc.array(fc.nat(99), { maxLength: 40 }), (lang, mode, picks) => {
        const session = start(mode, () => 0, lang);
        for (const pick of picks) {
          if (session.status === 'stuck') reward(session, 'continue_game');
          else if (session.isFinished) break;
          else if (pick < 12) expect(session.useHint() !== null || reward(session, 'extra_hint')).toBe(true);
          else if (pick < 80) session.guess(ALPHABET[lang][pick % ALPHABET[lang].length]!);
          else miss(session);
        }
        expect(round(session)).toEqual(session.snapshot());
      }),
      { numRuns: 400 },
    );
  });

  it('порченые данные отвергаются, а не ломают игру', () => {
    const session = start();
    hit(session);
    miss(session);
    const good = JSON.parse(serializeGame(session.snapshot())) as Record<string, unknown>;
    expect(parseGame(JSON.stringify(good))).not.toBeNull();
    const moves = good.moves as string[];
    const bad: Record<string, unknown>[] = [
      { v: 99 }, { v: undefined }, { id: 5 }, { lang: 'de' }, { lang: 'en' }, { mode: null }, { mode: level(LEVEL_COUNT) }, { mode: level(49) },
      { mode: { kind: 'free', index: 0 } }, { mode: { kind: 'free', tier: TIER_COUNT, index: 0 } }, { mode: { kind: 'free', tier: 0, index: -1 } }, { mode: { kind: 'x', index: 50 } },
      { word: '' }, { word: 5 }, { word: 'ЧУЖОЕ' }, { moves: 'x' }, { moves: undefined }, { moves: [...moves, moves[0]] }, { moves: ['АБ'] }, { moves: [null] }, { moves: ['?', '?', '?'] },
      { extra: -1 }, { extra: undefined }, { extra: 1 }, { hintExtra: -1 }, { hintExtra: 'x' },
      { elapsedMs: -5 }, { elapsedMs: null }, { idleMs: null }, { idleMs: undefined }, { idleMs: -1 }, { idleMs: 120_001 },
    ];
    for (const change of bad) expect(parseGame(JSON.stringify({ ...good, ...change })), JSON.stringify(change)).toBeNull();
    for (const junk of ['', '{', 'null', '[]', '5', '"x"']) expect(parseGame(junk)).toBeNull();
  });
});

describe('партия', () => {
  it('время стоит на нуле до первого хода, на паузе и после конца', () => {
    const { clock, pass } = fakeClock();
    const session = start(level(50), clock);
    pass(500_000);
    expect([session.elapsedMs, session.isStarted, session.isInProgress]).toEqual([0, false, false]);
    hit(session);
    pass(1000);
    session.pause();
    pass(5000);
    expect(session.elapsedMs).toBe(1000);
    expect(miss(session), 'на паузе ходов нет').toBe(false);
    session.resume();
    pass(500);
    win(session);
    pass(9000);
    expect([session.elapsedMs, session.status]).toEqual([1500, 'won']);
    expect(miss(session), 'законченная партия не меняется').toBe(false);
  });

  it('две минуты без хода — и время замирает до следующего', () => {
    const { clock, pass } = fakeClock();
    const session = start(level(50), clock);
    hit(session);
    pass(9_000_000);
    expect(session.elapsedMs).toBe(120_000);
    miss(session);
    pass(3000);
    expect(session.elapsedMs).toBe(123_000);
  });

  it('восстановленная стоит на паузе и продолжает счёт', () => {
    const { clock, pass } = fakeClock();
    const first = start(level(20), clock);
    hit(first);
    pass(3000);
    const second = Session.restore(round(first)!, clock);
    pass(4000);
    expect([second.isPaused, second.elapsedMs]).toEqual([true, 3000]);
    second.resume();
    pass(100);
    expect(second.elapsedMs).toBe(3100);
  });

  it('ошибки звезду не отнимают, а совет и стёртая палочка отнимают', () => {
    const calm = start();
    for (let i = 0; i < 8; i++) miss(calm);
    win(calm);
    expect([calm.status, calm.isClean]).toEqual(['won', true]);
    const hinted = start();
    hinted.useHint();
    expect(hinted.isClean).toBe(false);
    const helped = stuck();
    reward(helped, 'continue_game');
    win(helped);
    expect([helped.status, helped.isClean]).toEqual(['won', false]);
  });

  it('три совета бесплатны, дальше каждый за рекламу', () => {
    const session = start({ kind: 'free', tier: 3, index: 0 });
    expect([session.useHint(), session.useHint()]).toEqual(['?', '?']);
    expect(session.ask('extra_hint', 'op'), 'пока советы есть, просить нечего').toBeNull();
    expect(session.useHint()).toMatch(/^!/);
    expect([session.hintsLeft, session.useHint()]).toEqual([0, null]);
    const ticket = session.ask('extra_hint', 'op')!;
    expect([session.redeem(ticket), session.redeem(ticket), session.hintsLeft]).toEqual([true, false, 1]);
    expect(session.useHint()).toMatch(/^!/);
  });

  it('продолжать можно без предела, каждая реклама — одна попытка', () => {
    const session = stuck();
    let more = 0;
    while ([...ALPHABET.ru].some((l) => !session.game.puzzle.word.includes(l) && !session.game.missed.includes(l))) {
      expect(session.status).toBe('stuck');
      expect(reward(session, 'continue_game')).toBe(true);
      expect(triesLeft(session.game)).toBe(1);
      miss(session);
      more++;
      expect(round(session), 'партия читается после любого числа продолжений').toEqual(session.snapshot());
    }
    expect(more).toBeGreaterThan(10);
    expect([session.status, session.isFinished]).toEqual(['stuck', false]);
  });

  it('поздняя и повторная награда ничего не дают, метка ролика переживает запись, награда — нет', () => {
    const session = stuck();
    const old = session.ask('continue_game', 'первый')!;
    const fresh = session.ask('continue_game', 'второй')!;
    expect(session.redeem(old)).toBe(false);
    const saved = round(session)!;
    expect(saved.pending).toEqual(fresh);
    const again = Session.restore(saved, () => 0);
    expect([again.redeem(fresh), again.status, again.game.extra]).toEqual([false, 'stuck', 0]);
    session.forget();
    expect(session.redeem(fresh)).toBe(false);
    const good = session.ask('continue_game', 'третий')!;
    expect([session.redeem(good), session.redeem(good), session.game.extra]).toEqual([true, false, 1]);
  });

  it('партия прошлой версии 0.1.x открывается без потерь', () => {
    const session = start();
    hit(session);
    miss(session);
    session.useHint();
    const { pending: _, ...old } = JSON.parse(serializeGame(session.snapshot())) as Record<string, unknown>;
    expect(parseGame(JSON.stringify({ ...old, v: 1 }))).toEqual(session.snapshot());
    expect(parseGame(JSON.stringify({ ...old, pending: { id: 5 } }))!.pending).toBeNull();
  });

  it('закончить можно только когда рисунок готов; запрос чужой партии не действует', () => {
    const session = start();
    session.giveUp();
    expect(session.isFinished).toBe(false);
    const [end, other] = [stuck(), stuck('other')];
    const late = end.ask('continue_game', 'op')!;
    expect(other.redeem(late)).toBe(false);
    end.giveUp();
    expect([end.redeem(late), end.status]).toEqual([false, 'lost']);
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
  free = recordWin(free, 2, 0, 9000, false);
  expect(free.tiers[2]).toEqual({ next: 1, solved: 1, lost: 0, streak: 1, bestMs: null });
  expect(recordWin(free, 2, 0, 5, true)).toBe(free);
  free = recordWin(recordWin(free, 2, 1, 7000, true), 2, 2, 8000, true);
  expect(free.tiers[2]).toEqual({ next: 3, solved: 3, lost: 0, streak: 3, bestMs: 7000 });
  free = skipFree(free, 2, 3);
  expect(free.tiers[2]).toMatchObject({ next: 4, solved: 3 });
  expect(skipFree(free, 2, 1)).toEqual(free);
  expect(free.tiers[1], 'другие трудности не задеты').toEqual(parseFree(null).tiers[1]);
  expect(parseFree(JSON.parse(JSON.stringify(free)))).toEqual(free);
  for (const junk of [5, [], { last: 9, tiers: 'x' }, { tiers: [{ next: -1, solved: 0 }, { next: 1, solved: 2 }, null] }]) {
    expect(parseFree(junk)).toEqual(parseFree(null));
  }
});

it('испорченная настройка не сбрасывает остальные', () => {
  expect(parseSettings({ sound: false, theme: 'neon', language: 'en', music: 'рок' })).toEqual({ ...DEFAULT_SETTINGS, sound: false, language: 'en' });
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
