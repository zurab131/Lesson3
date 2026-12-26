import { describe, expect, it } from 'vitest';
import { newGame, randomMines, reveal, toggleFlag, type Game } from '../../src/engine/game';
import { dailyGame, FREE_PLAY, LEVEL_COUNT, levelGame, type Mode } from '../../src/levels';
import { dictionaries, formatTime, resolveLanguage } from '../../src/i18n';
import { QueuedWriter } from '../../src/platform/storage';
import { parseGame, serializeGame } from '../../src/state/save';
import { isUnlocked, nextLevel, parseProgress, recordLevel } from '../../src/state/progress';
import { Session } from '../../src/state/session';
import { parseSettings } from '../../src/state/settings';
import { EMPTY_STATS, parseStats, recordResult, resetStats, winPercent } from '../../src/state/stats';

const MEDIUM = FREE_PLAY.medium;
const free: Mode = { kind: 'free', difficulty: 'medium' };
const pack = (game: Game, mode: Mode = free) => ({ game, mode, id: 'id-1', hints: 1, undos: 2, elapsedMs: 1234 });
const ready = toggleFlag(newGame(MEDIUM, 'save', 2), 3);
const playing = reveal(newGame(MEDIUM, 'save', 2), 35);
const lost = reveal(playing, [...playing.mines!][0]!);
const win = (game: Game): Game => {
  let g = game;
  for (let cell = 0; cell < 80; cell++) if (!g.mines!.has(cell)) g = reveal(g, cell);
  return g;
};
const won = win(playing);

describe('сохранение', () => {
  it('восстанавливает каждый статус без изменений', () => {
    for (const game of [ready, playing, toggleFlag(playing, [...playing.mines!][1]!), lost, won]) {
      expect(parseGame(serializeGame(pack(game)))).toEqual(pack(game));
    }
    const level = pack(toggleFlag(levelGame(4), 4), { kind: 'level', index: 4 });
    expect(parseGame(serializeGame(level))).toEqual(level);
    const daily = pack(dailyGame('2026-12-26'), { kind: 'daily', day: '2026-12-26' });
    expect(parseGame(serializeGame(daily))).toEqual(daily);
    expect([ready, playing, lost, won].map((g) => g.status)).toEqual(['ready', 'playing', 'lost', 'won']);
  });

  it('открывает партию, сохранённую версией 0.1', () => {
    const old =
      '{"v":1,"config":{"width":9,"height":9,"mines":10},"seed":"old","generatorVersion":1,' +
      '"firstCell":40,"mines":MINES,"revealed":[40],"flagged":[],"explodedCell":null,' +
      '"status":"playing","elapsedMs":500}';
    const mines = [...randomMines({ width: 9, height: 9, mines: 10 }, 'old', 40)];
    const saved = parseGame(old.replace('MINES', JSON.stringify(mines)));
    expect(saved).toMatchObject({ mode: { kind: 'classic' }, hints: 0, elapsedMs: 500 });
    expect(saved!.game.status).toBe('playing');
  });

  it('открывает партию, сохранённую версией 0.2', () => {
    const { id: _, undos: __, ...old } = JSON.parse(serializeGame(pack(playing)));
    const saved = parseGame(JSON.stringify({ ...old, v: 2 }));
    expect(saved).toEqual({ ...pack(playing), id: 'save', undos: 0 });
  });

  it('отвергает повреждённые и противоречивые данные', () => {
    const good = JSON.parse(serializeGame(pack(playing)));
    const mine = good.mines[0];
    const free = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((c) => !good.mines.includes(c));
    const changes: object[] = [
      { v: 99 },
      { seed: 7 },
      { seed: 'другой' },
      { config: null },
      { config: { width: 9, height: 9, mines: 90 } },
      { config: { width: 10, height: 9, mines: 12 } },
      { mode: null },
      { mode: { kind: 'free', difficulty: 'hard' } },
      { mode: { kind: 'free', difficulty: 'x' } },
      { mode: { kind: 'level', index: 0 } },
      { mode: { kind: 'level', index: 0 }, generator: 0 },
      { mode: { kind: 'level', index: 99 }, generator: 0 },
      { mode: { kind: 'classic' } },
      { generator: 1 },
      { hints: -1 },
      { hints: 'x' },
      { undos: -1 },
      { id: null },
      { mode: { kind: 'daily', day: '2026-12-26' }, generator: 0 },
      { mode: { kind: 'daily', day: '2026-02-31' }, generator: 0 },
      { mines: null },
      { mines: good.mines.slice(1) },
      { mines: [...good.mines.slice(1), free] },
      { revealed: 'все' },
      { revealed: [...good.revealed, good.revealed[0]] },
      { revealed: [...good.revealed, 80] },
      { revealed: [...good.revealed, mine] },
      { flagged: [good.revealed[0]] },
      { flagged: [-1] },
      { firstCell: null },
      { firstCell: 1.5 },
      { status: 'won' },
      { status: 'lost' },
      { status: 'ready' },
      { status: 'other' },
      { explodedCell: mine },
      { elapsedMs: -1 },
      { elapsedMs: null },
    ];
    expect(parseGame(JSON.stringify(good))).not.toBeNull();
    for (const change of changes) {
      expect(parseGame(JSON.stringify({ ...good, ...change })), JSON.stringify(change)).toBeNull();
    }
    for (const text of ['', 'null', '[]', '{', '42', '"x"']) expect(parseGame(text)).toBeNull();
  });

  it('пишет по очереди и оставляет последнее значение', async () => {
    const log: string[] = [];
    let release: (() => void)[] = [];
    const writer = new QueuedWriter({
      get: async () => null,
      set: (key, value) =>
        new Promise((resolve) => {
          log.push(`${key}=${value}`);
          release.push(resolve);
        }),
    });
    writer.write('game', '1');
    writer.write('game', '2');
    writer.write('stats', 'a');
    writer.write('game', '3');
    expect(log).toEqual(['game=1']);
    const done = writer.flush();
    for (let i = 0; i < 10; i++) {
      release.splice(0).forEach((r) => r());
      await Promise.resolve();
      await Promise.resolve();
    }
    await done;
    expect(log[0]).toBe('game=1');
    expect(log.slice(1).sort()).toEqual(['game=3', 'stats=a']);
    writer.write('game', '4');
    expect(log.at(-1)).toBe('game=4');
  });

  it('ошибка записи не останавливает следующие', async () => {
    const saved: string[] = [];
    const writer = new QueuedWriter({
      get: async () => null,
      set: async (_, value) => {
        if (value === 'bad') throw new Error('disk');
        saved.push(value);
      },
    });
    writer.write('a', 'bad');
    writer.write('b', 'good');
    await writer.flush();
    expect(saved).toEqual(['good']);
  });
});

describe('партия и таймер', () => {
  const setup = () => {
    const time = { now: 1000 };
    return { time, session: Session.free('medium', 'save', 'id', () => time.now) };
  };

  it('идёт с первого открытия, стоит на паузе и после конца', () => {
    const { time, session } = setup();
    time.now += 5000;
    session.dispatch({ type: 'flag', cell: 0 });
    time.now += 5000;
    expect(session.elapsedMs).toBe(0);
    session.dispatch({ type: 'flag', cell: 0 });
    session.dispatch({ type: 'reveal', cell: 35 });
    time.now += 3000;
    expect(session.elapsedMs).toBe(3000);
    session.pause();
    session.pause();
    time.now += 60_000;
    expect(session.elapsedMs).toBe(3000);
    expect(session.dispatch({ type: 'reveal', cell: 0 })).toBe(false);
    session.resume();
    time.now += 500;
    session.dispatch({ type: 'reveal', cell: [...session.game.mines!][0]! });
    time.now += 9000;
    session.resume();
    time.now += 9000;
    expect(session.isFinished).toBe(true);
    expect(session.elapsedMs).toBe(3500);
  });

  it('на уровне всё закрыто, время идёт с первого хода', () => {
    const time = { now: 0 };
    const session = Session.level(3, 'id', () => time.now);
    expect([session.game.status, session.game.revealed.size]).toEqual(['ready', 0]);
    time.now += 5000;
    expect([session.elapsedMs, session.isInProgress]).toEqual([0, false]);
    session.dispatch({ type: 'flag', cell: 0 });
    session.dispatch({ type: 'reveal', cell: 0 });
    expect(session.game.status).toBe('ready');
    session.dispatch({ type: 'reveal', cell: 30 });
    expect(session.game.status).toBe('playing');
    expect(session.game.flagged.has(0)).toBe(true);
    time.now += 1000;
    expect([session.elapsedMs, session.isInProgress]).toEqual([1000, true]);
  });

  it('уровень и задача дня сохраняются до и после первого хода в любом месте', () => {
    for (const session of [Session.level(8, 'id', () => 0), Session.daily('2026-12-26', 'id', () => 0)]) {
      expect(parseGame(serializeGame(session.snapshot()))).toEqual(session.snapshot());
      for (const cell of [0, 44, 79]) {
        const { mode } = session;
        const other = mode.kind === 'level' ? Session.level(8, 'id', () => 0) : Session.daily('2026-12-26', 'id', () => 0);
        other.dispatch({ type: 'reveal', cell });
        expect(other.game.status).toBe('playing');
        expect(parseGame(serializeGame(other.snapshot()))).toEqual(other.snapshot());
      }
    }
  });

  it('нетронутый уровень из версии 0.6 с открытым стартом начинается заново', () => {
    const old = { ...pack(levelGame(0), { kind: 'level', index: 0 }), elapsedMs: 0 };
    const saved = parseGame(serializeGame(old));
    expect(saved).toEqual(old);
    expect(Session.restore(saved!, () => 0).isInProgress).toBe(false);
  });

  it('отменить можно только роковой ход на уровне', () => {
    const session = Session.level(3, 'id', () => 0);
    session.dispatch({ type: 'reveal', cell: 30 });
    const { mines, revealed } = session.game;
    const mine = [...mines!][0]!;
    expect(session.undo()).toBe(false);
    session.dispatch({ type: 'reveal', cell: mine });
    expect([session.game.status, session.canUndo]).toEqual(['lost', true]);
    expect(session.undo()).toBe(true);
    expect([session.game.status, session.undos, session.isClean, session.canUndo]).toEqual(['playing', 1, false, false]);
    expect(session.game.revealed).toEqual(revealed);
    const daily = Session.daily('2026-12-26', 'id', () => 0);
    daily.dispatch({ type: 'reveal', cell: 30 });
    daily.dispatch({ type: 'reveal', cell: [...daily.game.mines!][0]! });
    expect(daily.canUndo).toBe(false);
  });

  it('на уровне три отмены, четвёртый взрыв заканчивает партию', () => {
    let session = Session.level(3, 'id', () => 0);
    session.dispatch({ type: 'reveal', cell: 30 });
    const mine = [...session.game.mines!][0]!;
    for (const left of [3, 2, 1]) {
      expect(session.undosLeft).toBe(left);
      session.dispatch({ type: 'reveal', cell: mine });
      expect(session.undo()).toBe(true);
      // Перезапуск игры счёт отмен не обнуляет.
      session = Session.restore(parseGame(serializeGame(session.snapshot()))!, () => 0);
      session.resume();
    }
    session.dispatch({ type: 'reveal', cell: mine });
    expect([session.undosLeft, session.canUndo, session.undo(), session.game.status]).toEqual([0, false, false, 'lost']);
    expect(Session.free('easy', 'x', 'id', () => 0).undosLeft).toBe(0);
  });

  it('восстанавливается на паузе с тем же временем', () => {
    const time = { now: 50 };
    const session = Session.restore({ ...pack(playing), elapsedMs: 7000 }, () => time.now);
    time.now += 1000;
    expect(session.isPaused).toBe(true);
    expect(session.elapsedMs).toBe(7000);
    session.resume();
    time.now += 1000;
    expect(session.elapsedMs).toBe(8000);
  });

  it('есть что продолжать только в начатой партии', () => {
    const at = (game: Game) => Session.restore({ ...pack(game), elapsedMs: 0 }, () => 0).isInProgress;
    expect([newGame(MEDIUM, 'x', 2), ready, playing, won, lost].map(at)).toEqual([
      false,
      true,
      true,
      false,
      false,
    ]);
  });
});

describe('статистика и настройки', () => {
  const result = (gameId: string, won: boolean, elapsedMs: number, hints = 0) =>
    ({ gameId, board: 'easy', won, elapsedMs, clean: hints === 0 }) as const;

  it('одна партия засчитывается один раз, рекорд только без подсказок', () => {
    let s = recordResult(EMPTY_STATS, result('a', true, 9000));
    expect(recordResult(s, result('a', true, 9000))).toBe(s);
    s = recordResult(s, result('b', true, 100, 1));
    expect(s).toMatchObject({ played: 2, won: 2, streak: 2, best: { easy: 9000 } });
    s = recordResult(s, { ...result('h', true, 50), board: 'hard' });
    s = recordResult(s, result('c', false, 10));
    expect(s).toMatchObject({ played: 4, won: 3, streak: 0, best: { easy: 9000, hard: 50 } });
    expect(winPercent(s)).toBe(75);
    const cleared = resetStats(s);
    expect(cleared.played).toBe(0);
    expect(recordResult(cleared, result('c', false, 10))).toBe(cleared);
    expect(parseStats(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it('статистика версии 0.1 сохраняется', () => {
    const old = { played: 5, won: 2, streak: 1, bestMs: 61_000, lastGameId: 'z' };
    expect(parseStats(old)).toEqual({
      played: 5, won: 2, streak: 1, best: { classic: 61_000 }, lastGameId: 'z',
    });
  });

  it('прогресс: открыты три уровня вперёд, результат только улучшается', () => {
    let p = parseProgress(null);
    expect([0, 2, 3].map((i) => isUnlocked(p, i))).toEqual([true, true, false]);
    p = recordLevel(p, 0, 5000, false);
    expect([3, 4].map((i) => isUnlocked(p, i))).toEqual([true, false]);
    p = recordLevel(p, 0, 9000, true);
    expect(p[0]).toEqual({ bestMs: 9000, clean: true });
    p = recordLevel(p, 0, 100, false);
    p = recordLevel(p, 0, 8000, true);
    expect(p[0]).toEqual({ bestMs: 8000, clean: true });
    expect(nextLevel(p)).toBe(1);
    expect(parseProgress(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(parseProgress({ 0: { bestMs: 'x' }, 1: null, 177: { bestMs: 1 }, 2: { bestMs: 3 } })).toEqual({
      2: { bestMs: 3, clean: false },
    });
    let all = p;
    for (let i = 0; i < LEVEL_COUNT; i++) all = recordLevel(all, i, 1, true);
    expect(nextLevel(all)).toBeNull();
  });

  it('повреждённые данные заменяются безопасными', () => {
    expect(parseStats('x')).toEqual(EMPTY_STATS);
    expect(parseStats({ played: 1, won: 5, streak: 0 })).toEqual(EMPTY_STATS);
    expect(parseStats({ played: 5, won: 1, streak: 1, bestMs: 'x' }).best).toEqual({});
    expect(parseSettings({ sound: false, vibration: 'да', language: 'xx' })).toEqual({
      theme: 'dark',
      hold: 'normal',
      sound: false,
      music: 'clock',
      vibration: true,
      showTimer: true,
      reduceMotion: false,
      language: 'auto',
    });
  });

  it('язык и время', () => {
    expect(resolveLanguage('auto', ['ru-RU'])).toBe('ru');
    expect(resolveLanguage('auto', ['de-DE', 'ru'])).toBe('en');
    expect(resolveLanguage('auto', [])).toBe('en');
    expect(resolveLanguage('en', ['ru'])).toBe('en');
    expect(Object.keys(dictionaries.en).sort()).toEqual(Object.keys(dictionaries.ru).sort());
    expect([0, 59_999, 60_000, 3_725_000].map(formatTime)).toEqual(['0:00', '0:59', '1:00', '62:05']);
  });
});
