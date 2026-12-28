import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { around, cellsOf, CELLS, FLEET, fits, haloOf, parseFleet, randomFleet, turned, type Fleet, type Ship } from '../../src/engine/fleet';
import { fire, Mark, marksOf, newMatch, PASS, pass, replay, sizesLeft, viewOf, type Match, type Side } from '../../src/engine/match';
import { createRandom, randomBelow } from '../../src/engine/prng';
import { choose, LEVELS, remaining, type Level } from '../../src/engine/robot';

const fleetOf = (seed: string) => randomFleet(createRandom(seed));
const ship = (cell: number, size: number, vertical = false): Ship => ({ cell, size, vertical });
/** Партия двух роботов: заодно проверяет, что робот всегда ходит по правилам. */
function selfPlay(seed: string, levels: readonly [Level, Level]): Match {
  let match = newMatch([fleetOf(`${seed}a`), fleetOf(`${seed}b`)], 0);
  const random = createRandom(seed);
  while (match.winner === null) {
    const { turn } = match;
    const marks = marksOf(match.fleets[turn === 0 ? 1 : 0], match.shots[turn]);
    const next = fire(match, turn, choose(marks, levels[turn], random));
    if (!next) throw new Error('робот сходил не по правилам');
    match = next;
  }
  return match;
}

describe('флот', () => {
  it('случайная расстановка всегда правильная: 2000 полей', () => {
    for (let i = 0; i < 2000; i++) {
      const fleet = fleetOf(`f${i}`);
      expect(parseFleet(fleet)).toEqual(fleet);
      const cells = fleet.flatMap(cellsOf);
      expect(new Set(cells).size).toBe(20);
      // Независимая проверка касаний: рядом с клеткой корабля только он сам.
      for (const one of fleet)
        for (const cell of cellsOf(one)) for (const near of around(cell)) if (cells.includes(near)) expect(cellsOf(one)).toContain(near);
    }
  });

  it('касание углом, стороной и выход за край запрещены', () => {
    expect(fits([ship(0, 2)], ship(11, 1))).toBe(false);
    expect(fits([ship(0, 2)], ship(12, 1))).toBe(false);
    expect(fits([ship(0, 2)], ship(2, 1))).toBe(false);
    expect(fits([ship(0, 2)], ship(3, 1))).toBe(true);
    expect(fits([], ship(7, 4))).toBe(false);
    expect(fits([], ship(70, 4, true))).toBe(false);
    expect(fits([], ship(6, 4))).toBe(true);
    // Конец одного ряда и начало следующего не соседи.
    expect(fits([ship(8, 2)], ship(20, 1))).toBe(true);
    expect(around(0)).toEqual([1, 10, 11]);
  });

  it('чужие данные: любой неправильный флот отвергается', () => {
    const good = fleetOf('good');
    for (const bad of [null, {}, [], good.slice(1), [...good, ship(0, 1)], good.map((s) => ({ ...s, size: 1 })), good.map((s) => ({ ...s, cell: 5.5 })), good.map(() => null)])
      expect(parseFleet(bad)).toBeNull();
    expect(parseFleet(good.map((s) => ({ ...s, extra: 'x' })))).toEqual(good);
    fc.assert(fc.property(fc.anything(), (raw) => parseFleet(raw) === null));
  });

  it('поворот не ломает расстановку', () => {
    for (let i = 0; i < 200; i++) {
      const fleet = fleetOf(`t${i}`);
      fleet.forEach((one, n) => {
        const others = fleet.filter((_, k) => k !== n);
        const next = turned(others, one);
        if (next) expect(fits(others, next) && next.vertical !== one.vertical).toBe(true);
      });
    }
  });
});

describe('партия', () => {
  const mine: Fleet = fleetOf('mine');
  const theirs: Fleet = [ship(0, 4), ship(20, 3), ship(24, 3), ship(40, 2), ship(43, 2), ship(46, 2), ship(60, 1), ship(62, 1), ship(64, 1), ship(99, 1)];
  const start = newMatch([mine, theirs], 0);

  it('после попадания ходит тот же, после промаха другой', () => {
    const hit = fire(start, 0, 0)!;
    expect(hit.turn).toBe(0);
    const miss = fire(hit, 0, 90)!;
    expect(miss.turn).toBe(1);
    expect(fire(miss, 0, 1)).toBeNull();
  });

  it('повтор, вода у потопленного и клетка вне поля не засчитываются', () => {
    const sunk = fire(start, 0, 99)!;
    expect(marksOf(theirs, sunk.shots[0])[99]).toBe(Mark.SUNK);
    expect(marksOf(theirs, sunk.shots[0])[88]).toBe(Mark.CLEAR);
    for (const cell of [99, 88, 89, 98, -1, 100, 1.5, NaN]) expect(fire(sunk, 0, cell)).toBeNull();
  });

  it('победа — когда открыт весь флот, дальше ходов нет', () => {
    let match: Match = start;
    for (const cell of theirs.flatMap(cellsOf)) match = fire(match, 0, cell)!;
    expect(match.winner).toBe(0);
    expect(match.shots[0]).toHaveLength(20);
    expect(fire(match, 0, 95)).toBeNull();
    expect(pass(match)).toBe(match);
    expect(viewOf(match, 1)).toMatchObject({ winner: 'foe', turn: null });
  });

  it('повтор ходов даёт ту же партию, порча не проходит', () => {
    for (let i = 0; i < 100; i++) {
      const match = selfPlay(`r${i}`, [2, 1]);
      expect(replay(match.fleets, match.first, match.moves)).toEqual(match);
    }
    const skipped = pass(fire(start, 0, 0)!);
    expect(skipped.turn).toBe(1);
    expect(replay(skipped.fleets, 0, skipped.moves)).toEqual(skipped);
    for (const moves of [[0, 0], [100], ['1'], [null], [-2]]) expect(replay([mine, theirs], 0, moves)).toBeNull();
    expect(replay([mine, theirs], 0, [PASS, PASS])!.turn).toBe(0);
  });

  it('вид игрока не выдаёт скрытые корабли соперника', () => {
    let match: Match = start;
    for (const cell of [0, 1, 99, 90]) match = fire(match, 0, cell)!;
    const view = viewOf(match, 0);
    expect(view.foeRest).toEqual([]);
    expect(view.foeSunk).toEqual([ship(99, 1)]);
    expect(view.last).toEqual({ by: 'me', cell: 90, result: 'miss' });
    expect(sizesLeft(view.foeSunk)).toEqual([4, 3, 3, 2, 2, 2, 1, 1, 1]);
    // Другая расстановка с теми же ответами на выстрелы выглядит точно так же.
    const twin = theirs.map((s) => (s.cell === 60 ? ship(80, 1) : s));
    expect(parseFleet(twin)).not.toBeNull();
    const same = replay([mine, twin], 0, match.moves)!;
    expect(viewOf(same, 0)).toEqual(view);
  });
});

describe('робот', () => {
  const shotsOf = (level: Level, games: number) => {
    let total = 0;
    for (let i = 0; i < games; i++) {
      const fleet = fleetOf(`s${i}`);
      const random = createRandom(`x${i}`);
      const shots: number[] = [];
      while (!fleet.flatMap(cellsOf).every((cell) => shots.includes(cell))) {
        const cell = choose(marksOf(fleet, shots), level, random);
        expect(marksOf(fleet, shots)[cell]).toBe(Mark.UNKNOWN);
        shots.push(cell);
      }
      total += shots.length;
    }
    return total / games;
  };

  it('каждый следующий заметно сильнее', () => {
    const [easy, middle, strong] = LEVELS.map((level) => shotsOf(level, 150)) as [number, number, number];
    console.log(`выстрелов до победы: ${[easy, middle, strong].map((n) => n.toFixed(1)).join(' / ')}`);
    expect(easy).toBeGreaterThan(middle + 4);
    expect(middle).toBeGreaterThan(strong + 3);
  }, 30_000);

  it('ступени ровные: каждая следующая сила обыгрывает прежнюю чаще, но не всегда', () => {
    const wins = (a: Level, b: Level) => Array.from({ length: 150 }, (_, i) => selfPlay(`d${i}`, i % 2 ? [a, b] : [b, a]).winner === (i % 2 ? 1 : 0)).filter(Boolean).length / 150;
    for (const [a, b] of [[0, 1], [1, 2]] as [Level, Level][]) {
      const share = wins(a, b);
      expect(share, `${b} против ${a}`).toBeGreaterThan(0.55);
      expect(share, `${b} против ${a}`).toBeLessThan(0.9);
    }
  }, 30_000);

  it('считает оставшиеся корабли только по отметкам', () => {
    for (let i = 0; i < 200; i++) {
      const fleet = fleetOf(`m${i}`);
      const random = createRandom(`m${i}`);
      const shots = Array.from({ length: CELLS }, (_, c) => c).filter(() => randomBelow(random, 3) > 0);
      const sunk = fleet.filter((s) => cellsOf(s).every((c) => shots.includes(c)));
      expect(remaining(marksOf(fleet, shots))).toEqual(sizesLeft(sunk));
    }
  });

  it('доводит до конца любую партию', () => {
    for (const a of LEVELS) for (const b of LEVELS) expect(selfPlay(`p${a}${b}`, [a, b]).winner).not.toBeNull();
  });
});

it('состав флота классический', () => {
  expect(FLEET.reduce((sum, size) => sum + size, 0)).toBe(20);
  expect(haloOf(ship(44, 1))).toHaveLength(8);
  const side: Side = 0;
  expect(newMatch([fleetOf('a'), fleetOf('b')], side).turn).toBe(0);
});
