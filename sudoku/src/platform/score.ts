import { createRandom, randomBelow, type Random } from '../engine/prng';

/** Своя фоновая музыка мастерской: ноты пишет код, звуковых файлов в игре нет. */
export const TRACKS = ['pendulum', 'rain', 'lamp'] as const;
export type Track = (typeof TRACKS)[number];

/** pulse — голос старой приставки, bell и pad мягче, tick — ход часов, drop — капля. */
export type Voice = 'pulse' | 'bell' | 'pad' | 'bass' | 'tick' | 'drop';

export interface Note {
  /** Начало и длина в долях такта. */
  at: number;
  length: number;
  midi: number;
  voice: Voice;
  gain: number;
  /** Лево −1, право 1. */
  pan: number;
}

export const BEATS = 4;
/** Доля в секундах. «Маятник» качается ровно раз в секунду. */
export const BEAT: Readonly<Record<Track, number>> = { pendulum: 1, rain: 60 / 48, lamp: 60 / 70 };

interface Chord {
  bass: number;
  notes: readonly [number, number, number, number];
  /** Нота, которая трётся о соседнюю: от неё лёгкая тревога. Есть не в каждом такте. */
  uneasy?: number;
}
const chord = (bass: number, notes: Chord['notes'], uneasy?: number): Chord => ({ bass, notes, uneasy });

const HARMONY: Readonly<Record<Track, readonly Chord[]>> = {
  // Ля минор с си-бемолем в конце круга.
  pendulum: [
    chord(45, [57, 60, 64, 69]), chord(45, [57, 60, 64, 71]),
    chord(41, [57, 60, 65, 69]), chord(41, [57, 60, 65, 69], 76),
    chord(50, [57, 62, 65, 69]), chord(43, [59, 62, 67, 71]),
    chord(48, [60, 64, 67, 72]), chord(52, [56, 59, 64, 71], 65),
    chord(45, [57, 60, 64, 69]), chord(53, [57, 60, 65, 72]),
    chord(46, [58, 62, 65, 70], 76), chord(52, [56, 62, 64, 68]),
  ],
  // Соль дорийский: аккорды почти не движутся.
  rain: [
    chord(43, [58, 62, 65, 69]), chord(43, [58, 62, 67, 70]),
    chord(48, [58, 60, 64, 67]), chord(43, [58, 62, 65, 69], 76),
    chord(51, [58, 63, 67, 70]), chord(50, [57, 60, 65, 69]),
    chord(48, [55, 60, 64, 70]), chord(50, [57, 62, 66, 69], 75),
  ],
  // Фа мажор, где вместо покоя всё время ре минор.
  lamp: [
    chord(41, [57, 60, 65, 72]), chord(50, [57, 62, 65, 69]),
    chord(46, [58, 62, 65, 74]), chord(48, [58, 60, 64, 70]),
    chord(45, [57, 60, 64, 72]), chord(50, [57, 62, 65, 74]),
    chord(43, [58, 62, 67, 70], 68), chord(48, [58, 60, 64, 67], 73),
  ],
};

export const barCount = (track: Track): number => HARMONY[track].length;

const chance = (random: Random, percent: number) => randomBelow(random, 100) < percent;

/** Ноты такта. Гармония ходит по кругу, а узор каждый раз чуть другой, чтобы не надоедал. */
export function scoreBar(track: Track, bar: number): Note[] {
  const harmony = HARMONY[track];
  const { bass, notes, uneasy } = harmony[bar % harmony.length]!;
  const random = createRandom(`workshop-${track}-${bar}`);
  const score: Note[] = [];
  const add = (voice: Voice, at: number, length: number, midi: number, gain: number, pan = 0) =>
    score.push({ voice, at, length, midi, gain, pan });

  if (track === 'pendulum') {
    // Тик слева, так справа, над ними редкий бой.
    for (let beat = 0; beat < BEATS; beat++) add('tick', beat, 0.035, beat % 2 ? 88 : 93, 0.014, beat % 2 ? 0.45 : -0.45);
    add('bass', 0, 2.8, bass, 0.07);
    notes.slice(0, 3).forEach((midi, i) => add('pad', 0, 4.3, midi, 0.014, (i - 1) * 0.5));
    [0, 1, 2, 3].forEach((step) => {
      if (step === 0 || chance(random, 70)) add('bell', step + 0.5, 1.8, notes[(step + bar) % 4]! + 12, 0.024, step % 2 ? 0.3 : -0.3);
    });
    if (chance(random, 35)) add('pulse', 3.5, 0.9, notes[3], 0.022, 0.2);
    if (uneasy) add('bell', 2, 2.8, uneasy, 0.026, 0.5);
  } else if (track === 'rain') {
    notes.forEach((midi, i) => add('pad', 0, 4.8, midi, 0.018, (i - 1.5) * 0.45));
    add('bass', 0, 3.6, bass, 0.055);
    // Капли падают неровно, но всегда в ноты аккорда.
    for (let i = 0; i < 8; i++) {
      if (chance(random, 58)) {
        add('drop', i / 2 + randomBelow(random, 4) / 12, 0.5, notes[randomBelow(random, 4)]! + 12 * (1 + randomBelow(random, 2)), 0.017, (randomBelow(random, 9) - 4) / 5);
      }
    }
    if (uneasy) add('pad', 1.5, 3, uneasy, 0.012, -0.6);
  } else {
    // Неторопливый напев: ноты аккорда вверх и обратно.
    notes.slice(0, 3).forEach((midi, i) => add('pad', 0, 4.3, midi, 0.014, (i - 1) * 0.5));
    add('bass', 0, 1.6, bass, 0.065);
    add('bass', 2, 1.6, bass + 7, 0.045);
    const tune = bar % 2 ? [3, 2, 1, 2] : [1, 2, 3, 2];
    tune.forEach((step, i) => {
      if (i === 0 || chance(random, 66)) add('pulse', i, 1.2, notes[step as 1 | 2 | 3], 0.032, i % 2 ? 0.3 : -0.3);
    });
    if (chance(random, 45)) add('bell', 2.5, 2, notes[3] + 12, 0.02, 0.4);
    if (uneasy) add('bell', 1.5, 2.5, uneasy, 0.026, -0.4);
  }
  return score;
}
