import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { heartsLeft, HEARTS, isPossible, mustChoose } from '../../src/canon/rules';
import { solve } from '../../src/engine/count';
import { findSlip } from '../../src/engine/hint';
import { emptyLines, isJoined, isValid, tapLine, type Lines } from '../../src/engine/lines';
import { neighbours } from '../../src/engine/puzzle';
import { dictionaries } from '../../src/i18n';
import { CHAPTER_STARTS, freePuzzle, LEVEL_COUNT, levelPuzzle, PICTURE_COUNT, type Mode } from '../../src/levels';
import { isUnlocked, nextLevel, parseProgress, recordLevel, type Progress } from '../../src/state/progress';
import { parseGame, serializeGame } from '../../src/state/save';
import { IDLE_MS, Session } from '../../src/state/session';
import { NO_GAMES, parseFree, parseStats, recordResult, resetStats, winPercent, EMPTY_STATS } from '../../src/state/stats';

const LEVEL: Mode = { kind: 'level', index: 0 };
/** Уровень 3: связать всё можно и в обход одной клетки. */
const GAPPED = { level: 2, paths: [[0, 5, 10, 15, 20, 21, 22, 23, 18, 13, 14], [12, 7, 8], [17, 16, 11, 6, 1, 2, 3, 4, 9]] };
const solved = (index: number): Lines => solve(levelPuzzle(index))!.map((path) => [path, [path.at(-1)!]] as [number[], number[]]);
function party(mode: Mode = LEVEL) {
  const time = { now: 0 };
  const session = Session.start(mode, 'party', () => time.now);
  session.resume();
  return { session, time };
}

describe('партия', () => {
  it('победа только при всех связях и полном поле; отмена и стирание возвращают прежнее', () => {
    const { session } = party();
    const answer = solved(0);
    const { puzzle } = session;
    let lines = emptyLines(puzzle);
    answer.forEach((strands, pair) => {
      expect(session.isFinished).toBe(false);
      lines = lines.map((old, i) => (i === pair ? strands : old));
      expect(session.commit(lines)).toBe(true);
    });
    expect([session.isFinished, session.filled, session.canUndo]).toEqual([true, puzzle.size ** 2, false]);

    const other = party().session;
    other.commit(emptyLines(puzzle).map((old, i) => (i === 0 ? answer[0]! : old)));
    expect(other.joined).toBe(1);
    other.erase(0);
    expect(other.joined).toBe(0);
    other.undo();
    expect(other.joined).toBe(1);
    other.undo();
    expect([other.joined, other.canUndo, other.undo()]).toEqual([0, false, false]);
  });

  it('все связаны, но есть пустые клетки: не победа и не поражение', () => {
    const { session } = party({ kind: 'level', index: GAPPED.level });
    const { puzzle } = session;
    const lines: Lines = GAPPED.paths.map((path) => [path, [path.at(-1)!]]);
    expect(isValid(puzzle, lines)).toBe(true);
    session.commit(lines);
    expect([session.isGapped, session.isFinished, session.joined]).toEqual([true, false, puzzle.pairs.length]);
  });

  it('три совета бесплатно, дальше только за награду, одна награда — один раз', () => {
    const { session } = party();
    expect([session.useHint(), session.useHint(), session.useHint(), session.useHint()]).toEqual([true, true, true, false]);
    for (let i = 0; i < 7; i++) {
      expect(session.grantHint(`r${i}`)).toBe(true);
      expect(session.grantHint(`r${i}`)).toBe(false);
      expect([session.useHint(), session.useHint()]).toEqual([true, false]);
    }
    expect([session.hints, session.isClean]).toEqual([10, false]);
    expect(parseGame(serializeGame(session.snapshot()))).toMatchObject({ hints: 10, bonus: 7 });
  });

  /** Неверные шаги от станций уровня: каждый — отдельная ошибка. */
  const wrongMoves = (session: Session): Lines[] => {
    const { puzzle, solution } = session;
    const stations = new Set(puzzle.pairs.flat());
    return puzzle.pairs.flatMap(([a, b], pair) => ([0, 1] as const).flatMap((side) => {
      const from = side === 0 ? a : b;
      const right = side === 0 ? solution![pair]![1]! : solution![pair]!.at(-2)!;
      return neighbours(puzzle.size, from).filter((to) => to !== right && !stations.has(to)).map((to) =>
        emptyLines(puzzle).map((old, i) => (i !== pair ? old : side === 0 ? [[a, to], [b]] : [[a], [b, to]])) as Lines);
    }));
  };

  it('две ошибки возвращаются бесплатно, третья и дальше — только за награду, потолка нет', () => {
    const { session, time } = party({ kind: 'level', index: 92 });
    const moves = wrongMoves(session);
    expect(moves.length).toBeGreaterThan(11);
    const empty = emptyLines(session.puzzle);
    for (const [i, left] of [[0, 2], [1, 1]] as const) {
      expect(session.commit(moves[i]!)).toBe(true);
      expect([session.hearts, session.slip?.fresh, session.isStuck]).toEqual([left, true, false]);
      expect([session.undo(), session.lines, session.slip]).toEqual([true, empty, null]);
      // Та же ошибка ещё раз сердечка не стоит.
      session.commit(moves[i]!);
      expect([session.hearts, session.slip?.fresh]).toEqual([left, false]);
      session.undo();
    }
    expect(session.isClean).toBe(true);
    for (let i = 2; i < 11; i++) {
      session.commit(moves[i]!);
      expect([session.hearts, session.isStuck, session.undo(), session.commit(empty)]).toEqual([0, true, false, false]);
      const stopped = session.elapsedMs;
      time.now += 5000;
      expect(session.elapsedMs).toBe(stopped);
      // Выбор переживает перезапуск вместе с ходом, который ждёт возврата.
      const back = Session.restore(parseGame(serializeGame(session.snapshot()))!, () => 0);
      expect([back.isStuck, back.lines]).toEqual([true, moves[i]]);
      expect([session.grantTry(`t${i}`), session.grantTry(`t${i}`)]).toEqual([true, false]);
      expect([session.hearts, session.isStuck, session.lines]).toEqual([1, false, empty]);
    }
    expect(session.isClean).toBe(false);
  });

  it('отказ заканчивает партию, это переживает перезапуск', () => {
    const { session } = party({ kind: 'level', index: 92 });
    expect(session.giveUp()).toBe(false);
    for (const move of wrongMoves(session).slice(0, 3)) session.commit(move);
    expect([session.giveUp(), session.isLost, session.isFinished, session.isWon, session.isInProgress, session.isStuck]).toEqual([true, true, true, false, false, false]);
    const back = Session.restore(parseGame(serializeGame(session.snapshot()))!, () => 0);
    expect([back.isLost, back.isInProgress, back.grantTry('late')]).toEqual([true, false, false]);
  });

  it('верные ходы сердечек не стоят, а оставленную неверную линию можно вести дальше', async () => {
    await fc.assert(fc.property(fc.nat(99), fc.array(fc.tuple(fc.nat(), fc.nat(), fc.boolean()), { maxLength: 12 }), (index, cuts) => {
      const { session } = party({ kind: 'level', index });
      for (const [p, l, back] of cuts) {
        const pair = p % session.puzzle.pairs.length;
        const path = session.solution![pair]!;
        const part = (back ? [...path].reverse() : path).slice(0, 1 + (l % (path.length - 1)));
        const [a, b] = session.puzzle.pairs[pair]!;
        session.commit(session.lines.map((old, i) => (i === pair ? (back ? [[a], part] : [part, [b]]) : old)) as Lines);
        if (session.slip || session.hearts !== 3) return false;
      }
      return true;
    }), { numRuns: 300 });
    const { session } = party({ kind: 'level', index: GAPPED.level });
    const { puzzle, solution } = session;
    const path = GAPPED.paths.find((way, i) => String(way) !== String(solution![i]))!;
    const pair = GAPPED.paths.indexOf(path);
    const grow = (length: number): Lines => emptyLines(puzzle).map((old, i) => (i === pair ? [path.slice(0, length), old[1]] : old));
    const turn = path.findIndex((cell, i) => cell !== solution![pair]![i]);
    session.commit(grow(turn + 1));
    expect(session.hearts).toBe(2);
    session.commit(grow(turn + 2));
    expect([session.hearts, session.slip]).toEqual([2, null]);
    expect(findSlip(solution!, grow(turn + 2), emptyLines(puzzle))).toBeNull();
  });

  it('пауза останавливает время и ходы, простой после двух минут не считается', () => {
    const { session, time } = party();
    time.now = 5000;
    session.pause();
    time.now = 90_000;
    expect([session.elapsedMs, session.commit(solved(0)), session.undo()]).toEqual([5000, false, false]);
    session.resume();
    time.now += IDLE_MS * 5;
    expect([session.elapsedMs, session.isRunning]).toEqual([5000 + IDLE_MS, false]);
  });
});

describe('сохранение', () => {
  const modes: Mode[] = [LEVEL, { kind: 'level', index: 99 }, { kind: 'daily', day: '2026-12-29' }, { kind: 'free', difficulty: 'hard', number: 321 }];
  it('партия возвращается точно той же, с отменами и советами', () => {
    for (const mode of modes) {
      const { session, time } = party(mode);
      let moves = 0;
      const path = solve(session.puzzle)![2]!;
      for (const length of [2, 3, path.length]) {
        const part = path.slice(0, length);
        const start = session.puzzle.pairs[2]!;
        const done = length === path.length;
        const side = part[0] === start[0] ? 0 : 1;
        const strands: [number[], number[]] = done ? [side === 0 ? path : [...path].reverse(), [start[1]]] : side === 0 ? [part, [start[1]]] : [[start[0]], part];
        if (session.commit(session.lines.map((old, i) => (i === 2 ? strands : old)))) moves++;
      }
      session.useHint();
      time.now = 1234;
      const back = Session.restore(parseGame(serializeGame(session.snapshot()))!, () => 0);
      expect([back.lines, back.hints, back.elapsedMs, back.isPaused, back.mode]).toEqual([session.lines, 1, 1234, true, mode]);
      back.resume();
      for (let i = 0; i < moves; i++) expect(back.undo()).toBe(true);
      expect(back.canUndo).toBe(false);
      expect(back.lines).toEqual(emptyLines(back.puzzle));
    }
  });

  it('решения в записи нет, а мусор и чужие поля не проходят', async () => {
    const text = serializeGame(party().session.snapshot());
    expect(text).not.toContain('solution');
    const change = (patch: object) => JSON.stringify({ ...JSON.parse(text), ...patch });
    expect(parseGame(text)).not.toBeNull();
    for (const bad of ['', '{', 'null', '[]', change({ v: 99 }), change({ mode: { kind: 'level', index: LEVEL_COUNT } }), change({ mode: { kind: 'level', index: 1 } }), change({ puzzle: 'x' }), change({ lines: '!!!' }), change({ hints: 4 }), change({ mistakes: 3 }), change({ mistakes: [[0, 7]] }), change({ mistakes: [[1, 0]] }), change({ mistakes: [[0, 1], [0, 1]] }), change({ extra: 1 }), change({ over: true }), change({ over: 1 }), change({ mistakes: [[0, 1], [1, 2], [2, 3], [3, 4]] }), change({ hints: -1 }), change({ elapsedMs: 'x' }), change({ id: 5 }), change({ past: 3 })]) {
      expect(parseGame(bad), bad.slice(0, 80)).toBeNull();
    }
    // Партия из 0.9.5 и раньше: сердечек там не было, все три на месте.
    const old = JSON.parse(text);
    for (const key of ['mistakes', 'extra', 'over']) delete old[key];
    expect(parseGame(JSON.stringify(old))).toMatchObject({ mistakes: [], extra: 0, over: false });
    // Испорченная отмена не губит саму партию.
    expect(parseGame(change({ past: ['мусор', 5] }))!.past).toEqual([]);
    await fc.assert(fc.property(fc.string(), fc.jsonValue(), (a, b) => {
      parseGame(a);
      parseGame(change({ lines: a, mode: b }));
    }), { numRuns: 300 });
  });
});

describe('ход касаниями', () => {
  it('станция, потом клетка по прямой; готовая связь отпускает линию; дальние касания не портят поле', () => {
    const puzzle = levelPuzzle(0); // «треугольник» идёт 21…24, затем вверх до 4
    let step = tapLine(puzzle, emptyLines(puzzle), null, 21);
    expect(step.cursor).toBe(21);
    step = tapLine(puzzle, step.lines, step.cursor, 24);
    expect(step.cursor).toBe(24);
    // Не по прямой: линия остаётся как была.
    expect(tapLine(puzzle, step.lines, step.cursor, 17).lines).toEqual(step.lines);
    step = tapLine(puzzle, step.lines, step.cursor, 4);
    const pair = puzzle.pairs.findIndex((p) => p.includes(21));
    expect([isJoined(puzzle, step.lines, pair), step.cursor]).toEqual([true, null]);
  });

  it('любые касания оставляют поле правильным', async () => {
    await fc.assert(fc.property(fc.nat(99), fc.array(fc.nat(80), { maxLength: 60 }), (index, taps) => {
      const puzzle = levelPuzzle(index);
      let state: ReturnType<typeof tapLine> = { lines: emptyLines(puzzle), cursor: null };
      for (const t of taps) state = tapLine(puzzle, state.lines, state.cursor, t % puzzle.size ** 2);
      expect(isValid(puzzle, state.lines)).toBe(true);
    }), { numRuns: 200 });
  });
});

describe('статистика и прогресс', () => {
  it('брошенное поле — сыграно, но не решено; один итог считается один раз; рекорд только без советов', () => {
    const win = { gameId: 'a', difficulty: 'easy', won: true, elapsedMs: 5000, clean: true } as const;
    let s = recordResult(EMPTY_STATS, win);
    expect(recordResult(s, win)).toBe(s);
    s = recordResult(s, { ...win, gameId: 'b', elapsedMs: 100, clean: false });
    s = recordResult(s, { ...win, gameId: 'c', won: false });
    expect(s.by.easy).toEqual({ played: 3, won: 2, streak: 0, bestMs: 5000 });
    expect([winPercent(s.by.easy!), winPercent(NO_GAMES)]).toEqual([67, 0]);
    expect(parseStats(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(parseStats({ by: { easy: { played: 1, won: 2, streak: 0 }, x: 1 } }).by).toEqual({});
    expect(resetStats(s)).toEqual({ by: {}, lastGameId: 'c' });
    expect(parseFree({ easy: 3, hard: -1, x: 2 })).toEqual({ easy: 3 });
  });

  it('открыты три уровня вперёд, результат не ухудшается, конец пути — null', () => {
    let p: Progress = {};
    expect([0, 1, 2, 3].map((i) => isUnlocked(p, i))).toEqual([true, true, true, false]);
    for (let i = 0; i < LEVEL_COUNT; i++) {
      expect(nextLevel(p)).toBe(i);
      p = recordLevel(p, i, 1000, true);
    }
    expect(nextLevel(p)).toBeNull();
    expect(recordLevel(p, 5, 10, false)[5]).toEqual({ bestMs: 1000, clean: true });
    expect(parseProgress({ 5: { bestMs: 1, clean: true }, 100: { bestMs: 1, clean: true }, x: 1 })).toEqual({ 5: { bestMs: 1, clean: true } });
  });

  it('свободная игра не кончается: и через сотни тысяч полей есть честное поле', () => {
    for (const d of ['easy', 'medium', 'hard', 'master'] as const) for (const n of [0, 499, 5000, 123_456]) expect(solve(freePuzzle(d, n))).not.toBeNull();
  });
});

it('правило сердечек серии: предела продолжений нет', () => {
  for (const mistakes of [3, 4, 5, 6, 10, 50]) {
    const extra = mistakes - HEARTS;
    expect([mustChoose(mistakes, extra), heartsLeft(mistakes, extra + 1), isPossible(mistakes, extra + 1)]).toEqual([true, 1, true]);
  }
  expect([isPossible(1, 1), isPossible(5, 1), isPossible(3, 2)]).toEqual([false, false, false]);
});

describe('тексты', () => {
  it('обе версии полные, пустых строк нет, подстановки на местах', () => {
    const { ru, en } = dictionaries;
    const walk = (a: unknown, b: unknown, path: string): void => {
      expect(typeof a, path).toBe(typeof b);
      if (typeof a === 'string') {
        if (!path.endsWith('tiers.0')) expect(a.trim().length, path).toBeGreaterThan(0);
        expect([a.split('#').length, a.split('%').length], path).toEqual([(b as string).split('#').length, (b as string).split('%').length]);
      } else if (a && typeof a === 'object') {
        expect(Object.keys(a), path).toEqual(Object.keys(b as object));
        for (const key of Object.keys(a)) walk((a as never)[key], (b as never)[key], `${path}.${key}`);
      }
    };
    walk(ru, en, 'ru');
    for (const t of [ru, en]) {
      expect([t.chapters.length, t.revivals.length, t.pictures.length, t.signs.length]).toEqual([CHAPTER_STARTS.length, 8, PICTURE_COUNT, 9]);
      expect(new Set(t.pictures.map(([name]) => name)).size).toBe(PICTURE_COUNT);
      // Радиограммы и подписи короткие: видно целиком на экране.
      for (const [, line] of [...t.revivals, ...t.pictures]) expect(line.length).toBeLessThan(150);
    }
  });
});
