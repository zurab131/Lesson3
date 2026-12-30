import { expect, it } from 'vitest';
import { createRandom } from '../../src/engine/prng';

const MASK = 0xffffffffn;
const mul = (a: bigint, b: bigint) => (a * b) & MASK;
const turn = (n: bigint, by: bigint) => ((n << by) | (n >> (32n - by))) & MASK;

/** Те же xmur3 и sfc32 на BigInt: здесь переполнения не бывает. */
function reference(seed: string): () => number {
  let h = 1779033703n ^ BigInt(seed.length);
  for (let i = 0; i < seed.length; i++) h = turn(mul(h ^ BigInt(seed.charCodeAt(i)), 3432918353n), 13n);
  const next = () => {
    h = mul(h ^ (h >> 16n), 2246822507n);
    h = mul(h ^ (h >> 13n), 3266489909n);
    return (h ^= h >> 16n);
  };
  let [a, b, c, d] = [next(), next(), next(), next()];
  const random = () => {
    const t = (a + b + d) & MASK;
    d = (d + 1n) & MASK;
    a = b ^ (b >> 9n);
    b = (c + (c << 3n)) & MASK;
    c = (turn(c, 21n) + t) & MASK;
    return Number(t);
  };
  for (let i = 0; i < 12; i++) random();
  return random;
}

it('случайные числа совпадают с эталоном без переполнений', () => {
  for (let s = 0; s < 300; s++) {
    const [mine, exact] = [createRandom(`free-1/${s}/поле`), reference(`free-1/${s}/поле`)];
    for (let i = 0; i < 200; i++) expect(mine()).toBe(exact());
  }
});
