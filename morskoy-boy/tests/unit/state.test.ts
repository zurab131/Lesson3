import { describe, expect, it, vi } from 'vitest';
import { cellsOf, CELLS, randomFleet } from '../../src/engine/fleet';
import { Mark } from '../../src/engine/match';
import { createRandom } from '../../src/engine/prng';
import { Duel, PLAYER, ROBOT } from '../../src/state/duel';
import { parseDuel, parseTicket, serializeDuel } from '../../src/state/save';
import { parseStats, recordFriend, recordRobot } from '../../src/state/stats';
import { IDLE_LIMIT_MS, Stopwatch } from '../../src/state/stopwatch';

const fleet = randomFleet(createRandom('state'));

/** Партия на поддельных часах. */
function table(id = 'a') {
  vi.useFakeTimers();
  const clock = () => Date.now();
  const changed = vi.fn();
  const duel = Duel.start(fleet, 1, id, clock, () => 900, changed);
  return { duel, clock, changed };
}
const nextShot = (duel: Duel) => duel.view.foeMarks.findIndex((mark) => mark === Mark.UNKNOWN);
/** Ждёт, пока робот закончит. */
function robotDone(duel: Duel) {
  for (let i = 0; i < CELLS && duel.view.turn === 'foe'; i++) vi.advanceTimersByTime(900);
}

describe('партия с роботом', () => {
  it('идёт по очереди до победителя, робот ходит сам', () => {
    const { duel, changed } = table();
    duel.resume();
    let mine = 0;
    while (!duel.isFinished) {
      if (duel.view.turn === 'me') expect(duel.fire(nextShot(duel))).toBe(true), mine++;
      else robotDone(duel);
    }
    expect(duel.view.shots).toBe(mine);
    expect(changed).toHaveBeenCalledTimes(duel.match.moves.length);
    expect(duel.fire(0)).toBe(false);
  });

  it('на паузе не ходит никто и время стоит', () => {
    const { duel } = table();
    duel.resume();
    robotDone(duel);
    duel.fire(nextShot(duel));
    vi.advanceTimersByTime(100);
    duel.pause();
    const [moves, ms] = [duel.match.moves.length, duel.elapsedMs];
    vi.advanceTimersByTime(60_000);
    expect(duel.fire(nextShot(duel))).toBe(false);
    expect([duel.match.moves.length, duel.elapsedMs]).toEqual([moves, ms]);
  });

  it('сохраняется и продолжается с того же места, робот решает так же', () => {
    const { duel, clock } = table('b');
    duel.resume();
    for (let i = 0; i < 12; i++) {
      robotDone(duel);
      duel.fire(nextShot(duel));
    }
    duel.pause();
    const saved = parseDuel(JSON.parse(serializeDuel(duel.snapshot())))!;
    expect(saved).toEqual(duel.snapshot());
    const copy = Duel.restore(saved, clock, () => 900, () => undefined);
    for (const game of [duel, copy]) {
      game.resume();
      robotDone(game);
      game.pause();
    }
    expect(copy.match).toEqual(duel.match);
  });

  it('вид игрока не выдаёт чужих кораблей, пока партия идёт', () => {
    const { duel } = table('c');
    duel.resume();
    robotDone(duel);
    const { view, match } = duel;
    expect(view.foeSunk).toEqual([]);
    expect(view.foeRest).toEqual([]);
    expect(JSON.stringify(view)).not.toContain(JSON.stringify(match.fleets[ROBOT][0]));
    expect(view.fleet).toEqual(match.fleets[PLAYER]);
  });
});

describe('сохранение', () => {
  const good = () => {
    const { duel } = table('d');
    return JSON.parse(serializeDuel(duel.snapshot())) as Record<string, unknown>;
  };
  it('испорченная запись не открывается', () => {
    expect(parseDuel(good())).not.toBeNull();
    const [mine] = good().fleets as [typeof fleet];
    for (const part of [
      { v: 2 }, { fleets: [mine] }, { fleets: [mine, mine.slice(1)] }, { fleets: [mine, mine.map((s) => ({ ...s, cell: 0 }))] },
      { first: 2 }, { moves: [100] }, { moves: ['0'] }, { moves: null }, { level: 3 }, { id: 5 }, { elapsedMs: -1 }, { elapsedMs: 10 }, { idleMs: 'x' },
    ]) expect(parseDuel({ ...good(), ...part }), JSON.stringify(part)).toBeNull();
    for (const raw of [null, 'damaged', 5, [], {}]) expect(parseDuel(raw)).toBeNull();
  });
  it('место в комнате: только настоящий код и ключ', () => {
    expect(parseTicket({ code: '123456', token: 'a', more: 1 })).toEqual({ code: '123456', token: 'a' });
    for (const raw of [null, {}, { code: '12345', token: 'a' }, { code: '123456', token: '' }, { code: 123456, token: 'a' }]) expect(parseTicket(raw)).toBeNull();
  });
});

it('время начинается с хода, стоит на паузе и замирает без ходов', () => {
  let now = 0;
  const watch = new Stopwatch(() => now);
  watch.set(true);
  now += 5000;
  expect(watch.elapsedMs).toBe(0);
  watch.moved();
  now += 3000;
  watch.set(false);
  now += 9000;
  watch.set(true);
  now += 1000;
  expect(watch.elapsedMs).toBe(4000);
  now += IDLE_LIMIT_MS * 3;
  expect(watch.elapsedMs).toBe(IDLE_LIMIT_MS);
  watch.moved();
  now += 10;
  expect(watch.elapsedMs).toBe(IDLE_LIMIT_MS + 10);
});

it('победы считаются по силе робота, рекорд ставит только бой до конца', () => {
  let stats = parseStats(null);
  stats = recordRobot(stats, 2, true, 50);
  stats = recordRobot(stats, 2, true, 60);
  stats = recordRobot(stats, 2, false, 20);
  stats = recordFriend(stats, true, null);
  expect(stats.robot[2]).toEqual({ games: 3, wins: 2, streak: 0, best: 50 });
  expect(stats.friend).toEqual({ games: 1, wins: 1, streak: 1, best: null });
  expect(stats.robot[0].games).toBe(0);
  expect(parseStats(JSON.parse(JSON.stringify(stats)))).toEqual(stats);
  const broken = parseStats({ robot: [{ games: 1, wins: 5, streak: 0 }, null, stats.robot[2]], last: 9 });
  expect([broken.robot[0].games, broken.robot[2], broken.last]).toEqual([0, stats.robot[2], null]);
});

it('в исходниках расстановка — это десять кораблей на двадцати клетках', () => {
  expect(fleet.flatMap(cellsOf)).toHaveLength(20);
});
