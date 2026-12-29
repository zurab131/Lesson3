import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PICTURE_TOTAL } from '../../src/art/pictures';
import { findSolutions } from '../../src/engine/solver';
import { canonical } from '../../src/engine/twins';
import { dictionaries, formatDay, modeName } from '../../src/i18n';
import { dailyGame, FIRST_DAILY, PICTURE_COUNT } from '../../src/levels';
import { dayToDate, daysBetween, isDay, localDay, monthDays, shiftMonth, utcDay } from '../../src/levels/days';
import { barCount, BEATS, scoreBar, TRACKS } from '../../src/platform/score';
import {
  addPlay, currentDays, EMPTY_AWARDS, GOALS, medalCount, medalProgress, MEDALS, nearestMedal, parseAwards, recordOutcome, settle, tierOf, type Awards, type Outcome,
} from '../../src/state/awards';
import { parseDaily, recordDaily } from '../../src/state/daily';
import { forgetTimes, parseFree, recordFree } from '../../src/state/free';
import { isPictureDone, pictureCount, pictureParts, recordLevel, type Progress } from '../../src/state/progress';
import { firstStats, parseStats, recordResult, resetStats, winPercent } from '../../src/state/stats';

const plus = (day: string, by: number) => utcDay(new Date(dayToDate(day).getTime() + by * 86_400_000));

describe('дни', () => {
  it('задача меняется в полночь по UTC, где бы ни был игрок', () => {
    expect([utcDay(new Date('2026-12-29T23:59:59Z')), utcDay(new Date('2026-12-30T00:00:00Z'))]).toEqual(['2026-12-29', '2026-12-30']);
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('календарь: високосный февраль, начало недели, смена года', () => {
    expect(monthDays('2028-02').days).toHaveLength(29);
    expect(monthDays('2027-02')).toMatchObject({ offset: 0, days: { length: 28 } });
    expect(monthDays('2026-12').offset).toBe(1);
    expect([shiftMonth('2026-12', 1), shiftMonth('2027-01', -1)]).toEqual(['2027-01', '2026-12']);
    expect(['2026-02-29', '2026-13-01', '2026-1-1', null].map(isDay)).toEqual([false, false, false, false]);
  });
});

describe('задача дня', () => {
  it('у всех одна и та же, без сердечек, решение одно; четыреста дней подряд вид не повторяется', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const day = plus(FIRST_DAILY, i);
      const game = dailyGame(day);
      seen.add(game.givens.join(''));
      expect([game.shape.size, game.hearts]).toEqual([9, false]);
      if (i % 20 === 0) {
        expect(findSolutions(game.givens)).toHaveLength(1);
        expect(dailyGame(day)).toEqual(game);
      }
    }
    expect(seen.size).toBe(400);
    // Сто дней подряд даже основа поля другая.
    expect(new Set(Array.from({ length: 100 }, (_, i) => canonical(dailyGame(plus(FIRST_DAILY, i)).givens))).size).toBe(100);
  });

  it('успех не ухудшается, порча не ломает', () => {
    let log = recordDaily({}, '2026-12-29', 5000, true);
    log = recordDaily(log, '2026-12-29', 100, false);
    log = recordDaily(log, '2026-12-29', 4000, true);
    expect(log).toEqual({ '2026-12-29': { bestMs: 4000, clean: true } });
    expect(parseDaily({ ...log, завтра: { bestMs: 1 }, '2026-12-30': { bestMs: -1 }, '2026-12-31': null })).toEqual(log);
    for (const junk of [null, 5, 'x']) expect(parseDaily(junk)).toEqual({});
  });

  it('названа датой на обоих языках', () => {
    const mode = { kind: 'daily', day: '2026-12-29' } as const;
    expect(modeName(dictionaries.ru, mode, 'ru')).toBe('Задача дня, 29 декабря');
    expect(modeName(dictionaries.en, mode, 'en')).toContain(formatDay(mode.day, 'en'));
  });
});

describe('альбом', () => {
  it('двадцать картин, каждая подписана, пять уровней на картину', () => {
    expect([PICTURE_TOTAL, PICTURE_COUNT]).toEqual([20, 20]);
    for (const t of Object.values(dictionaries)) {
      expect(t.pictures).toHaveLength(20);
      expect(new Set(t.pictures.map(String)).size).toBe(20);
    }
    let progress: Progress = {};
    for (const level of [5, 6, 7, 8]) progress = recordLevel(progress, level, 1000, false);
    expect([pictureParts(progress, 1), isPictureDone(progress, 1), pictureCount(progress)]).toEqual([[true, true, true, true, false], false, 0]);
    progress = recordLevel(progress, 9, 1000, false);
    expect([isPictureDone(progress, 1), pictureCount(progress)]).toEqual([true, 1]);
  });
});

describe('медали', () => {
  const outcome = (part: Partial<Outcome>): Outcome => ({ resultId: 'r', won: true, board: null, elapsedMs: 60_000, day: '2026-12-29', ...part });
  const none = { stars: 0, daily: 0 };

  it('цели идут по порядку: скорость всё быстрее, остальное всё больше', () => {
    for (const id of MEDALS) {
      const [bronze, silver, gold] = GOALS[id];
      const sign = ['beginner', 'learner', 'standard', 'master', 'mega'].includes(id) ? -1 : 1;
      expect((silver - bronze) * sign).toBeGreaterThan(0);
      expect((gold - silver) * sign).toBeGreaterThan(0);
    }
  });

  it('итог засчитывается один раз, проигрыш рвёт серию побед, но не лучший результат', () => {
    let a: Awards = EMPTY_AWARDS;
    for (let i = 0; i < 4; i++) a = recordOutcome(a, outcome({ resultId: `w${i}` }));
    expect(recordOutcome(a, outcome({ resultId: 'w3' }))).toBe(a);
    a = recordOutcome(a, outcome({ resultId: 'l', won: false, board: 'mega', elapsedMs: 5 }));
    expect([a.wins, a.streak, a.bestStreak, a.best]).toEqual([4, 0, 4, {}]);
  });

  it('полученная медаль не отнимается никогда', () => {
    fc.assert(
      fc.property(fc.array(fc.record({ won: fc.boolean(), elapsedMs: fc.integer({ min: 1000, max: 3e6 }), skip: fc.nat(3) }), { maxLength: 60 }), (games) => {
        let a: Awards = EMPTY_AWARDS;
        let day = '2026-12-01';
        games.forEach((game, i) => {
          day = plus(day, game.skip);
          const before = a;
          a = settle(recordOutcome(a, outcome({ ...game, resultId: String(i), board: 'standard', day })), none).awards;
          for (const id of MEDALS) expect(tierOf(a, id)).toBeGreaterThanOrEqual(tierOf(before, id));
        });
        expect(settle(a, none).fresh).toEqual([]);
        expect(parseAwards(JSON.parse(JSON.stringify(a)))).toEqual(a);
      }),
    );
  });

  it('дни подряд: сегодня и вчера считаются, пропуск начинает заново, перевод часов назад не ломает', () => {
    let a = recordOutcome(EMPTY_AWARDS, outcome({ resultId: '1', day: '2026-12-30' }));
    a = recordOutcome(a, outcome({ resultId: '2', day: '2026-12-31' }));
    a = recordOutcome(a, outcome({ resultId: '3', day: '2027-01-01' }));
    expect(['2027-01-01', '2027-01-02', '2027-01-03'].map((day) => currentDays(a, day))).toEqual([3, 3, 0]);
    a = recordOutcome(a, outcome({ resultId: '4', day: '2026-12-20' }));
    expect([a.days, a.bestDays]).toEqual([1, 3]);
  });

  it('игра без перерыва: пять минут паузы начинают счёт снова, общее время растёт', () => {
    let a = addPlay(EMPTY_AWARDS, 1000, 1_000_000);
    a = addPlay(a, 1000, 1_000_000 + 299_000);
    expect(a.sittingMs).toBe(2000);
    a = addPlay(a, 1000, 1_000_000 + 299_000 + 301_000);
    expect([a.sittingMs, a.bestSittingMs, a.playMs]).toEqual([1000, 2000, 3000]);
  });

  it('ближайшая медаль не торопит и видна как доля', () => {
    const a = recordOutcome(EMPTY_AWARDS, outcome({ board: 'mega', elapsedMs: 36 * 60_000 }));
    expect(nearestMedal(a, { stars: 9, daily: 0 })).toBe('stars');
    expect(medalProgress(a, 'stars', { stars: 9, daily: 0 })).toBeCloseTo(0.9);
    expect(nearestMedal(EMPTY_AWARDS, none)).toBeNull();
    expect(settle(EMPTY_AWARDS, { stars: 100, daily: 60 }).awards.tiers).toEqual({ stars: 3, daily: 3 });
    expect(medalCount(settle(EMPTY_AWARDS, { stars: 40, daily: 5 }).awards)).toBe(3);
  });

  it('порченая запись не роняет игру', () => {
    expect(parseAwards('x')).toBeNull();
    expect(parseAwards({ wins: 'a', tiers: { wins: 99, x: 1 }, best: { mega: -1 }, lastDay: '2026-02-30' })).toEqual({ ...EMPTY_AWARDS, tiers: { wins: 3 } });
  });
});

describe('статистика', () => {
  it('считает игры, победы и серию; один итог — один раз; прежние победы не теряются', () => {
    const free = recordFree(parseFree(null), 2, 0, 9000, true);
    let stats = firstStats(free);
    expect(stats.tiers[2]).toEqual({ played: 1, won: 1, streak: 0 });
    stats = recordResult(stats, 'a', 2, true);
    expect(recordResult(stats, 'a', 2, true)).toBe(stats);
    stats = recordResult(recordResult(stats, 'b', 2, false), 'c', 2, true);
    expect(stats.tiers[2]).toEqual({ played: 4, won: 3, streak: 1 });
    expect(winPercent(stats.tiers[2]!)).toBe(75);
    expect(parseStats(JSON.parse(JSON.stringify(stats)))).toEqual(stats);
    const empty = resetStats(stats);
    expect(empty.tiers.every((t) => t.played === 0)).toBe(true);
    expect(recordResult(empty, 'c', 2, true), 'та же партия после сброса не вернётся').toBe(empty);
    // Очередь полей сброс не трогает: решённые не повторяются.
    expect(forgetTimes(free).tiers[2]).toEqual({ next: 1, solved: 0, bestMs: null });
    expect([parseStats(null), parseStats({ tiers: [{ played: 1, won: 5, streak: 0 }] })!.tiers[0]]).toEqual([null, { played: 0, won: 0, streak: 0 }]);
  });
});

it('ноты каждой мелодии звучат внутри такта, в слышимых пределах и одинаково при каждом запуске', () => {
  for (const track of TRACKS) {
    let count = 0;
    for (let bar = 0; bar < barCount(track) * 2; bar++) {
      const notes = scoreBar(track, bar);
      expect(scoreBar(track, bar)).toEqual(notes);
      count += notes.length;
      for (const { at, length, midi, gain, pan } of notes) {
        expect(at).toBeGreaterThanOrEqual(0);
        expect(at).toBeLessThan(BEATS);
        expect(length).toBeGreaterThan(0);
        expect(midi).toBeGreaterThan(20);
        expect(midi).toBeLessThan(110);
        expect(gain).toBeGreaterThan(0);
        expect(gain).toBeLessThanOrEqual(1);
        expect(Math.abs(pan)).toBeLessThanOrEqual(1);
      }
    }
    expect(count).toBeGreaterThan(20);
  }
  expect(daysBetween('2026-12-01', '2027-01-01')).toBe(31);
});
