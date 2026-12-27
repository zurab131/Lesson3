/** Детерминированный PRNG: хэш строки (xmur3) + sfc32. Одинаков на всех устройствах. */
export type Random = () => number;

function hashSeed(text: string): () => number {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

/** Возвращает генератор целых чисел 0..2^32-1. */
export function createRandom(seed: string): Random {
  const next = hashSeed(seed);
  let a = next() | 0;
  let b = next() | 0;
  let c = next() | 0;
  let d = next() | 0;
  const random = (): number => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  for (let i = 0; i < 12; i++) random();
  return random;
}

/** Целое 0..limit-1. */
export function randomBelow(random: Random, limit: number): number {
  return Math.floor((random() / 4294967296) * limit);
}
