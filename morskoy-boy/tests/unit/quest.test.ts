import { expect, test } from 'vitest';
import { cellsIn, isShipCell } from '../../src/engine/puzzle';
import { Mark } from '../../src/engine/match';
import { cellsOf } from '../../src/engine/fleet';
import { addPlay, currentDays, EMPTY_AWARDS, parseAwards, recordOutcome, settle, tierOf } from '../../src/state/awards';
import { parseDaily, recordDaily } from '../../src/state/daily';
import { isDay, localDay, utcDay } from '../../src/state/days';
import { isUnlocked, parseProgress, pictureCount, recordLevel, type Progress } from '../../src/state/progress';
import { parseQuest, Quest, serializeQuest } from '../../src/state/quest';
import { parseSettings } from '../../src/state/settings';

const clock = () => 0;
const level = () => Quest.start({ kind: 'level', index: 0 }, 'g', clock);
const waterOf = (quest: Quest) => cellsIn(quest.puzzle.size).filter((c) => quest.marks[c] === Mark.UNKNOWN && !isShipCell(quest.puzzle, c));
const reload = (quest: Quest) => {
  const saved = parseQuest(JSON.parse(serializeQuest(quest.snapshot())));
  return saved && Quest.restore(saved, clock);
};

test('сердечки: промах забирает одно, повтор — нет, после третьего и каждого следующего ждут выбора', () => {
  const quest = level();
  quest.resume();
  for (let n = 0; n < 11; n++) {
    const cell = waterOf(quest)[0]!;
    expect(quest.fire(cell)).toBe('miss');
    expect(quest.fire(cell)).toBeNull();
    expect(quest.mistakes).toBe(n + 1);
    expect(quest.mustChoose).toBe(n >= 2);
    if (n < 2) continue;
    expect(quest.fire(waterOf(quest)[0]!)).toBeNull();
    expect(reload(quest)!.mustChoose).toBe(true);
    expect(quest.grantTry(`t${n}`)).toBe(true);
    expect(quest.grantTry(`t${n}`)).toBe(false);
    expect(quest.hearts).toBe(1);
  }
  expect(quest.isClean).toBe(false);
});

test('попытку нельзя получить заранее, пока сердечки есть', () => {
  expect(level().grantTry('early')).toBe(false);
});

test('задача дня без сердечек: промахи только считаются', () => {
  const quest = Quest.start({ kind: 'daily', day: '2026-12-30' }, 'd', clock);
  for (let n = 0; n < 5; n++) quest.fire(waterOf(quest)[0]!);
  expect([quest.mistakes, quest.mustChoose]).toEqual([5, false]);
  expect(reload(quest)!.mistakes).toBe(5);
});

test('победа без промахов и советов чистая, с советом — нет', () => {
  for (const hint of [false, true]) {
    const quest = level();
    if (hint) expect(quest.useHint()).toBe(true);
    for (const cell of quest.puzzle.ships.flatMap(cellsOf)) quest.fire(cell);
    expect([quest.isSolved, quest.isFinished, quest.isClean]).toEqual([true, true, !hint]);
  }
});

test('советы: три бесплатных, дальше каждый по награде, награда не повторяется', () => {
  const quest = level();
  for (let i = 0; i < 3; i++) expect(quest.useHint()).toBe(true);
  expect(quest.useHint()).toBe(false);
  expect([quest.grantHint('a'), quest.grantHint('a')]).toEqual([true, false]);
  expect([quest.useHint(), quest.useHint()]).toEqual([true, false]);
  expect(reload(quest)!.hintsLeft).toBe(0);
});

test('совет сначала указывает на неверную отметку, верным верит', () => {
  const quest = level();
  const ship = quest.puzzle.ships.flatMap(cellsOf).find((c) => quest.marks[c] === Mark.UNKNOWN)!;
  quest.note(ship);
  expect(quest.findHint()).toEqual({ kind: 'wrong', cells: [ship] });
  quest.note(ship);
  quest.note(waterOf(quest)[0]!);
  expect(quest.findHint()!.kind).toBe('step');
  expect(quest.mistakes).toBe(0);
});

test('сохранение: испорченное и невозможное не открывается', () => {
  const quest = level();
  for (let i = 0; i < 2; i++) quest.fire(waterOf(quest)[0]!);
  const good = JSON.parse(serializeQuest(quest.snapshot())) as Record<string, unknown>;
  expect(parseQuest(good)).not.toBeNull();
  const bad: Record<string, unknown>[] = [
    { v: 2 }, { mode: { kind: 'level', index: 100 } }, { mode: { kind: 'daily', day: '2026-02-31' } }, { shots: [99] }, { shots: [1, 1] },
    { notes: 'x' }, { hints: 4 }, { tries: ['a'] }, { rewards: [1] }, { elapsedMs: -1 }, { id: 5 }, { shots: waterOf(level()).slice(0, 6) },
  ];
  for (const part of bad) expect(parseQuest({ ...good, ...part }), JSON.stringify(part)).toBeNull();
  for (const raw of [null, 'damaged', 5, []]) expect(parseQuest(raw)).toBeNull();
});

test('путешествие: открыты три уровня вперёд, лучший результат не портится, пять уровней — картина', () => {
  let progress: Progress = {};
  expect([0, 2, 3].map((i) => isUnlocked(progress, i))).toEqual([true, true, false]);
  progress = recordLevel(progress, 0, 9000, true);
  expect(recordLevel(progress, 0, 100, false)[0]).toEqual({ bestMs: 9000, clean: true });
  for (let i = 1; i < 5; i++) progress = recordLevel(progress, i, 1, false);
  expect(pictureCount(progress)).toBe(1);
  expect(parseProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress);
  expect(parseProgress({ 0: { bestMs: 'x' }, 500: { bestMs: 1 } })).toEqual({});
});

test('задачи дня и дни: звезда не теряется, дни считаются по часам телефона, задача — по UTC', () => {
  const log = recordDaily({}, '2026-12-30', 5, true);
  expect(recordDaily(log, '2026-12-30', 1, false)).toEqual(log);
  expect(parseDaily({ '2026-13-01': { bestMs: 1 }, ...log })).toEqual(log);
  expect([isDay('2026-02-30'), utcDay(new Date(0)), localDay(new Date(2026, 0, 5))]).toEqual([false, '1970-01-01', '2026-01-05']);
});

test('медали: бронза за десять побед, итог не считается дважды, полученное не отнимается', () => {
  const none = { stars: 0, daily: 0, aims: [null, null, null] };
  let awards = EMPTY_AWARDS;
  for (let i = 0; i < 10; i++) awards = recordOutcome(recordOutcome(awards, { resultId: `r${i}`, won: true, day: '2026-12-30' }), { resultId: `r${i}`, won: true, day: '2026-12-30' });
  expect(awards.wins).toBe(10);
  const won = settle(awards, { ...none, aims: [44, null, 60] });
  expect(won.fresh.sort()).toEqual(['beginner', 'streak', 'wins']);
  expect([tierOf(won.awards, 'wins'), tierOf(won.awards, 'beginner'), tierOf(won.awards, 'expert')]).toEqual([1, 3, 0]);
  const lost = recordOutcome(won.awards, { resultId: 'x', won: false, day: '2026-12-31' });
  expect([lost.streak, lost.days, tierOf(settle(lost, none).awards, 'beginner'), currentDays(lost, '2027-01-02')]).toEqual([0, 2, 3, 0]);
  expect(parseAwards(JSON.parse(JSON.stringify(lost)))).toEqual(lost);
  const hour = addPlay(addPlay(EMPTY_AWARDS, 1000, 10_000), 1000, 10_000 + 6 * 60_000);
  expect([hour.playMs, hour.sittingMs]).toEqual([2000, 1000]);
});

test('настройки прежней версии сохраняются, музыка появляется сама и выключается', () => {
  const old = { sound: false, vibration: true, showTimer: true, reduceMotion: true, aim: true, language: 'en', theme: 'soft' };
  expect(parseSettings(old)).toEqual({ ...old, music: 'harbour' });
  expect(parseSettings({ ...old, music: 'off' }).music).toBe('off');
  expect(parseSettings({ ...old, music: 'nope' }).music).toBe('harbour');
});
