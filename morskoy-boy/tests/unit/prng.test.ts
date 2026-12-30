import { expect, test } from 'vitest';
import { randomFleet } from '../../src/engine/fleet';
import { createRandom } from '../../src/engine/prng';

test('последовательность та же, что в прежних версиях: от неё зависят ходы робота в сохранённых партиях', () => {
  const four = (seed: string) => { const next = createRandom(seed); return [next(), next(), next(), next()]; };
  expect(four('a')).toEqual([1287174622, 920481421, 1363762893, 2992191260]);
  expect(four('fleet-16rwjo0')).toEqual([1153050228, 3832129884, 471500724, 899502370]);
});

test('ни одно промежуточное число не выходит за 32 бита: в эмуляторе без ускорения оно портится', () => {
  const real = Math.imul;
  const large: number[] = [];
  Math.imul = (a, b) => (([a, b].forEach((n) => (n > 2147483647 || n < -2147483648) && large.push(n))), real(a, b));
  try {
    createRandom('проверка')();
  } finally {
    Math.imul = real;
  }
  expect(large).toEqual([]);
});

test('расстановки игрока и робота не повторяют друг друга', () => {
  const all = new Set(Array.from({ length: 200 }, (_, n) => [`p${n}`, `fleet-p${n}`]).flat().map((s) => JSON.stringify(randomFleet(createRandom(s)))));
  expect(all.size).toBe(400);
});
