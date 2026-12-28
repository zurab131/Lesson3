import { describe, expect, it } from 'vitest';
import { pairsOf } from '../../src/engine/game';
import { LEVEL_COUNT } from '../../src/levels';
import {
  addPlay, currentDays, EMPTY_AWARDS, GOALS, medalCount, MEDALS, MEDAL_TOTAL, medalProgress, nearestMedal,
  parseAwards, recordOutcome, settle, tierOf, type Awards,
} from '../../src/state/awards';
import { parseDaily, recordDaily } from '../../src/state/daily';
import { daysBetween, isDay, localDay, monthDays, shiftMonth } from '../../src/levels/days';
import { isPictureDone, pictureParts, recordLevel, type Progress } from '../../src/state/progress';
import { parseFree, recordLoss, recordWin, resetFree, winPercent } from '../../src/state/free';
import { parseGame, serializeGame } from '../../src/state/save';
import { Session } from '../../src/state/session';

const NONE = { stars: 0, daily: 0 };
let n = 0;
const play = (a: Awards, change: object = {}) =>
  recordOutcome(a, { resultId: `r${n++}`, won: true, board: null, elapsedMs: 60_000, day: '2026-12-26', ...change });

describe('медали', () => {
  it('победы и серия: ступени выдаются по одной и не отнимаются', () => {
    let a: Awards = EMPTY_AWARDS;
    const got: string[] = [];
    for (let i = 0; i < 50; i++) {
      const { awards, fresh } = settle(play(a), NONE);
      a = awards;
      for (const id of fresh) got.push(`${i + 1}:${id}${tierOf(a, id)}`);
    }
    expect(got).toEqual(['3:streak1', '7:streak2', '10:wins1', '15:streak3', '50:wins2']);
    a = settle(play(a, { won: false }), NONE).awards;
    expect([a.streak, tierOf(a, 'streak'), a.wins]).toEqual([0, 3, 50]);
  });

  it('один итог засчитывается один раз', () => {
    const a = play(EMPTY_AWARDS, { resultId: 'x' });
    expect(play(a, { resultId: 'x' })).toBe(a);
  });

  it('скорость: сразу все заслуженные ступени, только при победе', () => {
    let a = play(EMPTY_AWARDS, { board: 'tier0', elapsedMs: 10, won: false });
    expect(settle(a, NONE).fresh).toEqual([]);
    a = settle(play(a, { board: 'tier0', elapsedMs: 110_000 }), NONE).awards;
    expect(tierOf(a, 'tier0')).toBe(2);
    a = play(a, { board: 'tier0', elapsedMs: 200_000 });
    expect(a.best.tier0).toBe(110_000);
    expect(medalProgress(a, 'tier0', NONE)).toBeCloseTo(75 / 110);
  });

  it('дни подряд: пропуск начинает серию заново, лучшая остаётся', () => {
    let a: Awards = EMPTY_AWARDS;
    for (const day of ['2026-12-30', '2026-12-31', '2026-12-31', '2027-01-01']) a = play(a, { day });
    expect([a.days, a.bestDays]).toEqual([3, 3]);
    expect([currentDays(a, '2027-01-02'), currentDays(a, '2027-01-03')]).toEqual([3, 0]);
    a = play(a, { day: '2027-01-03' });
    expect([a.days, a.bestDays]).toEqual([1, 3]);
    a = play(a, { day: '2026-12-01' });
    expect(a.days).toBe(1);
  });

  it('время в игре копится, игра без перерыва прерывается паузой дольше пяти минут', () => {
    const minute = 60_000;
    let a: Awards = EMPTY_AWARDS;
    let now = 1e12;
    for (let i = 0; i < 20; i++) a = addPlay(a, minute, (now += minute));
    a = addPlay(a, minute, (now += 4 * minute));
    expect(a.sittingMs).toBe(21 * minute);
    a = addPlay(a, minute, (now += 6 * minute));
    expect([a.sittingMs, a.bestSittingMs, a.playMs]).toEqual([minute, 21 * minute, 22 * minute]);
    expect(settle(a, NONE).fresh).toEqual(['sitting']);
    // Дольше часа без перерыва награждать не хотим.
    expect(Math.max(...GOALS.sitting)).toBe(60 * minute);
  });

  it('цели возможны, счёт сходится, ближайшая медаль — самая близкая', () => {
    expect(GOALS.stars[2]).toBe(LEVEL_COUNT);
    const all: Awards = { ...EMPTY_AWARDS, tiers: Object.fromEntries(MEDALS.map((id) => [id, 3])) };
    expect([medalCount(all), nearestMedal(all, NONE)]).toEqual([MEDAL_TOTAL, null]);
    expect(nearestMedal(EMPTY_AWARDS, NONE)).toBeNull();
    expect(nearestMedal({ ...EMPTY_AWARDS, wins: 5 }, { stars: 9, daily: 1 })).toBe('stars');
  });

  it('сохранение читается, мусор отбрасывается', () => {
    const a = settle(play(play(play(EMPTY_AWARDS, { board: 'tier3' }))), NONE).awards;
    expect(parseAwards(JSON.parse(JSON.stringify(a)))).toEqual(a);
    expect(parseAwards(null)).toBeNull();
    expect(parseAwards({ wins: -5, best: 'x', lastDay: '2026-99-01', tiers: { wins: 9, other: 1 } })).toEqual({
      ...EMPTY_AWARDS,
      tiers: { wins: 3 },
    });
  });
});

describe('журнал задач дня', () => {
  it('результат только улучшается, журнал проверяется при чтении', () => {
    let log = recordDaily({}, '2026-12-26', 9000, false);
    log = recordDaily(log, '2026-12-26', 12_000, true);
    log = recordDaily(log, '2026-12-26', 100, false);
    expect(log).toEqual({ '2026-12-26': { bestMs: 12_000, clean: true } });
    expect(parseDaily({ ...log, 'не день': { bestMs: 1 }, '2026-12-25': null, '2026-12-24': { bestMs: 'x' } })).toEqual(log);
  });

  it('календарь', () => {
    expect([isDay('2028-02-29'), isDay('2026-02-29'), isDay(5)]).toEqual([true, false, false]);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(monthDays('2026-12')).toMatchObject({ offset: 1, days: { length: 31, 0: '2026-12-01' } });
    expect([shiftMonth('2026-12', 1), shiftMonth('2026-01', -1)]).toEqual(['2027-01', '2025-12']);
  });
});

it('картина собирается из своих пяти уровней', () => {
  let p: Progress = {};
  for (const i of [0, 1, 2, 4, 5]) p = recordLevel(p, i, 1000, true);
  expect(pictureParts(p, 0)).toEqual([true, true, true, false, true]);
  expect(isPictureDone(p, 0)).toBe(false);
  p = recordLevel(p, 3, 1000, false);
  expect(isPictureDone(p, 0)).toBe(true);
});

it('статистика: серия растёт от побед, рвётся от проигрыша, сброс оставляет место в очереди полей', () => {
  let free = parseFree(null);
  for (let i = 0; i < 3; i++) free = recordWin(free, 1, i, 5000, true, 100);
  expect([free.tiers[1]!.streak, winPercent(free.tiers[1]!)]).toEqual([3, 100]);
  free = recordLoss(free, 1, 40);
  expect([free.tiers[1]!.streak, winPercent(free.tiers[1]!)]).toEqual([0, 75]);
  expect(resetFree(free).tiers[1]).toEqual({ next: 3, solved: 0, lost: 0, streak: 0, bestMs: null, bestScore: null });
  expect(parseFree(JSON.parse(JSON.stringify(resetFree(free))))).toEqual(resetFree(free));
  // Запись версии 0.1.2: серии в ней ещё не было.
  const old = { last: 1, tiers: Array.from({ length: 5 }, () => ({ next: 4, solved: 3, lost: 1, bestMs: 9000, bestScore: 80 })) };
  expect(parseFree(old).tiers[1]).toEqual({ next: 4, solved: 3, lost: 1, streak: 0, bestMs: 9000, bestScore: 80 });
});

it('задача дня сохраняется посреди партии, выдуманный день отвергается', () => {
  const session = Session.start({ kind: 'daily', day: '2026-12-28' }, 'id', () => 0);
  const [a, b] = pairsOf(session.game.board)[0]!;
  session.dispatch({ type: 'pair', a, b });
  const text = serializeGame(session.snapshot());
  expect(parseGame(text)).toMatchObject({ mode: { kind: 'daily', day: '2026-12-28' }, id: 'id' });
  for (const day of ['2026-11-30', '2026-13-01', '2026-12-29', '']) expect(parseGame(text.replace('2026-12-28', day))).toBeNull();
});
