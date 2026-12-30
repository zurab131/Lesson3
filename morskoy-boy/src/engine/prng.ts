/** Детерминированный PRNG: хэш строки (xmur3) + sfc32. Одинаков на всех устройствах. */
export type Random = () => number;

/**
 * Сложение по модулю 2^32 половинками. Обычное `(a + b) | 0` на миг выходит за 32 бита,
 * а эмуляторы Android без аппаратного ускорения такое число переводят обратно неверно:
 * генератор застревал на одном значении, и робот получал расстановку игрока.
 */
function add(a: number, b: number): number {
  const low = (a & 0xffff) + (b & 0xffff);
  return (((a >>> 16) + (b >>> 16) + (low >>> 16)) << 16) | (low & 0xffff);
}
/** Целое со знаком в 0..2^32-1, тоже без переполнения. */
const unsigned = (n: number): number => (n >>> 16) * 65536 + (n & 0xffff);

function hashSeed(text: string): () => number {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), -862048943);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), -2048144789);
    h = Math.imul(h ^ (h >>> 13), -1028477387);
    h ^= h >>> 16;
    return h;
  };
}

/** Возвращает генератор целых чисел 0..2^32-1. */
export function createRandom(seed: string): Random {
  const next = hashSeed(seed);
  let a = next();
  let b = next();
  let c = next();
  let d = next();
  const random = (): number => {
    const t = add(add(a, b), d);
    d = add(d, 1);
    a = b ^ (b >>> 9);
    b = add(c, c << 3);
    c = (c << 21) | (c >>> 11);
    c = add(c, t);
    return unsigned(t);
  };
  for (let i = 0; i < 12; i++) random();
  return random;
}

/** Целое 0..limit-1. */
export function randomBelow(random: Random, limit: number): number {
  return Math.floor((random() / 4294967296) * limit);
}
