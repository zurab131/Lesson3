import { describe, expect, it } from 'vitest';
import { cellsOf, randomFleet } from '../../src/engine/fleet';
import { findHint } from '../../src/engine/hint';
import { Mark, marksOf } from '../../src/engine/match';
import { createRandom, randomBelow } from '../../src/engine/prng';
import { Duel } from '../../src/state/duel';
import { parseDuel, serializeDuel } from '../../src/state/save';

describe('совет', () => {
  it('«точно» всегда правда, клетка всегда неизвестная, игра по советам доходит до конца', { timeout: 60_000 }, () => {
    let sure = 0;
    let total = 0;
    for (let n = 0; n < 60; n++) {
      const random = createRandom(`hint-${n}`);
      const fleet = randomFleet(random);
      const ships = new Set(fleet.flatMap(cellsOf));
      const shots: number[] = [];
      while (![...ships].every((c) => shots.includes(c))) {
        const marks = marksOf(fleet, shots);
        const hint = findHint(marks)!;
        expect(marks[hint.cell]).toBe(Mark.UNKNOWN);
        if (hint.reason === 'sure') sure++, expect(ships.has(hint.cell)).toBe(true);
        if (hint.reason === 'likely') expect(hint.zone).toContain(hint.cell);
        else expect(hint.zone.every((c) => marks[c] === Mark.HIT)).toBe(true);
        // Каждый третий выстрел мимо совета: так появляются два раненых корабля сразу.
        const free = marks.flatMap((m, c) => (m === Mark.UNKNOWN ? [c] : []));
        shots.push(randomBelow(random, 3) === 0 ? free[randomBelow(random, free.length)]! : hint.cell);
        total++;
      }
    }
    expect(sure).toBeGreaterThan(50);
    // Обстрел подряд занимает больше девяноста выстрелов.
    expect(total / 60).toBeLessThan(65);
  });

  it('зависит только от видимых отметок: две разные расстановки с одинаковым полем дают один совет', () => {
    const [a, b] = [randomFleet(createRandom('a')), randomFleet(createRandom('b'))];
    const busy = new Set([...a, ...b].flatMap(cellsOf));
    const shots = Array.from({ length: 100 }, (_, c) => c).filter((c) => !busy.has(c)).slice(0, 20);
    expect(findHint(marksOf(a, shots))).toEqual(findHint(marksOf(b, shots)));
  });

  it('три бесплатно, дальше по награде, номер награды срабатывает один раз и переживает запись', () => {
    const start = () => Duel.start(randomFleet(createRandom('x')), 0, 'x', () => 0, () => 900, () => undefined);
    const duel = start();
    expect([duel.useHint(), duel.useHint(), duel.useHint(), duel.useHint()]).toEqual([true, true, true, false]);
    expect([duel.grantHint('r1'), duel.grantHint('r1'), duel.hintsLeft]).toEqual([true, false, 1]);
    const copy = Duel.restore(parseDuel(JSON.parse(serializeDuel(duel.snapshot())))!, () => 0, () => 900, () => undefined);
    expect([copy.hintsLeft, copy.grantHint('r1'), copy.isClean]).toEqual([1, false, false]);
  });

  it('партия из версии 0.1.3 открывается, приписанные советы — нет', () => {
    const duel = Duel.start(randomFleet(createRandom('y')), 2, 'y', () => 0, () => 900, () => undefined);
    const { hints, rewards, ...old } = JSON.parse(serializeDuel(duel.snapshot()));
    expect([hints, rewards]).toEqual([0, []]);
    expect(parseDuel(old)).toEqual(duel.snapshot());
    for (const bad of [{ hints: 4 }, { hints: -1 }, { hints: 1.5 }, { rewards: 'r' }, { rewards: [1] }, { rewards: ['a', 'a'] }]) expect(parseDuel({ ...old, ...bad })).toBeNull();
  });
});
