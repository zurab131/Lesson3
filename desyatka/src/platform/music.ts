import { createRandom, randomBelow, type Random } from '../engine/prng';

/** Своя фоновая музыка: ноты пишет код, звуковых файлов в игре нет. */
export const TRACKS = ['pencil', 'snowfall', 'homeward'] as const;
export type Track = (typeof TRACKS)[number];

/** pulse — голос старой приставки, bell и pad мягче, tick — штрих карандаша, thud — мягкий шаг. */
type Voice = 'pulse' | 'bell' | 'pad' | 'bass' | 'tick' | 'thud';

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

/** Долей в такте: «Дорога домой» — вальс. */
export const BEATS: Readonly<Record<Track, number>> = { pencil: 4, snowfall: 4, homeward: 3 };
/** Доля в секундах. */
export const BEAT: Readonly<Record<Track, number>> = { pencil: 60 / 63, snowfall: 60 / 54, homeward: 60 / 72 };

/** Выравнивает мелодии по громкости: все тихо, на заднем плане. */
const LEVEL: Readonly<Record<Track, number>> = { pencil: 1.48, snowfall: 1.26, homeward: 1.82 };

interface Chord {
  bass: number;
  notes: readonly number[];
  /** Нота, которая трётся о соседнюю: от неё тревога. Есть не в каждом такте. */
  uneasy?: number;
}

const chord = (bass: number, notes: readonly number[], uneasy?: number): Chord => ({ bass, notes, uneasy });

const HARMONY: Readonly<Record<Track, readonly Chord[]>> = {
  // Соль мажор, который всё время сворачивает в ми минор: задача решается не сразу.
  pencil: [
    chord(43, [59, 62, 67, 71]), chord(47, [59, 62, 66, 71], 73),
    chord(52, [59, 64, 67, 71]), chord(48, [60, 64, 67, 72], 71),
    chord(45, [60, 64, 69, 72]), chord(50, [60, 62, 66, 69]),
    chord(43, [59, 62, 67, 74]), chord(47, [59, 63, 66, 71], 72),
    chord(52, [59, 64, 67, 76]), chord(49, [58, 64, 67, 70], 73),
    chord(48, [60, 64, 67, 72]), chord(50, [57, 62, 66, 72]),
  ],
  // Ля минор с шестой ступенью: снег за окном класса.
  snowfall: [
    chord(45, [57, 60, 64, 71]), chord(45, [57, 60, 66, 71], 77),
    chord(50, [57, 62, 65, 69]), chord(52, [56, 62, 64, 71]),
    chord(53, [57, 60, 64, 69]), chord(47, [57, 62, 65, 69], 76),
    chord(48, [55, 60, 64, 71]), chord(44, [56, 62, 65, 71], 74),
  ],
  // Фа мажор на три четверти: дорога домой, фонари уже горят.
  homeward: [
    chord(53, [57, 60, 65, 69]), chord(50, [57, 62, 65, 69]),
    chord(46, [58, 62, 65, 70]), chord(48, [58, 60, 64, 67], 73),
    chord(45, [57, 60, 64, 69]), chord(50, [57, 62, 65, 74]),
    chord(43, [58, 62, 67, 70], 69), chord(48, [58, 60, 64, 70]),
    chord(49, [56, 61, 65, 68]), chord(46, [58, 61, 65, 70], 72),
    chord(53, [57, 60, 65, 69]), chord(48, [58, 60, 64, 67]),
  ],
};

export const barCount = (track: Track): number => HARMONY[track].length;

const chance = (random: Random, percent: number) => randomBelow(random, 100) < percent;

/** Ноты такта. Гармония ходит по кругу, а узор каждый раз чуть другой, чтобы не надоедал. */
export function scoreBar(track: Track, bar: number): Note[] {
  const harmony = HARMONY[track];
  const { bass, notes, uneasy } = harmony[bar % harmony.length]!;
  const random = createRandom(`music-${track}-${bar}`);
  const score: Note[] = [];
  const add = (voice: Voice, at: number, length: number, midi: number, gain: number, pan = 0) =>
    score.push({ voice, at, length, midi, gain, pan });

  if (track === 'pencil') {
    // Арфа вверх и обратно, на слабую долю — штрих карандаша.
    notes.slice(0, 3).forEach((midi, i) => add('pad', 0, 4.3, midi, 0.015, (i - 1) * 0.5));
    add('bass', 0, 3, bass, 0.07);
    [0, 1, 2, 3, 2, 1].forEach((step, i) => {
      if (i < 2 || chance(random, 66)) add('pulse', i * 0.5 + (i > 3 ? 0.5 : 0), 1.3, notes[step]! + (i === 3 && chance(random, 40) ? 12 : 0), 0.034, i % 2 ? 0.4 : -0.3);
    });
    if (chance(random, 70)) for (const at of [1.5, 1.75, 3.5]) add('tick', at, 0.03, 93, 0.008, 0.3);
    if (uneasy) add('bell', 2.5, 2.8, uneasy, 0.024, -0.5);
  } else if (track === 'snowfall') {
    // Снежинки падают сверху вниз, под ними неподвижный аккорд.
    notes.slice(0, 3).forEach((midi, i) => add('pad', 0, 4.9, midi, 0.021, (i - 1) * 0.6));
    if (bar % 2 === 0) add('bass', 0, 3.8, bass, 0.058);
    const first = randomBelow(random, 2);
    for (let i = 0; i < 4; i++) {
      if (chance(random, 64)) add('bell', i * 0.75 + first * 0.5, 2.4, notes[3 - i]! + 12, 0.024, (i - 1.5) * 0.4);
    }
    if (uneasy) add('bell', 3, 2.6, uneasy, 0.018, 0.6);
  } else {
    // Вальс: шаг и два лёгких отзвука, сверху короткий напев.
    add('bass', 0, 1.2, bass, 0.07);
    add('thud', 0, 0.3, 45, 0.03);
    for (const at of [1, 2]) for (const step of [0, 1]) add('pad', at, 0.9, notes[step]!, 0.018, step ? 0.35 : -0.35);
    const tune = [notes[3]!, notes[2]!, notes[3]! + (chance(random, 50) ? 2 : 0), notes[2]!];
    [0, 1, 1.5, 2].forEach((at, i) => {
      if (i === 0 || chance(random, 58)) add('pulse', at, 1.1, tune[i]!, 0.036, i % 2 ? 0.3 : -0.3);
    });
    if (uneasy) add('bell', 1.5, 2, uneasy, 0.024, 0.5);
  }
  return score;
}

/** Один запуск музыки: свои фильтры, эхо и громкость, чтобы её можно было плавно увести. */
class Playback {
  private readonly output: GainNode;
  private readonly inputs: Record<'soft' | 'bright', BiquadFilterNode>;
  private readonly pulse: PeriodicWave;

  constructor(private readonly context: BaseAudioContext, track: Track, fadeIn: number) {
    this.output = context.createGain();
    this.output.gain.setValueAtTime(0, context.currentTime);
    this.output.gain.linearRampToValueAtTime(LEVEL[track], context.currentTime + fadeIn);
    this.output.connect(context.destination);
    const filter = (frequency: number) => {
      const node = context.createBiquadFilter();
      node.type = 'lowpass';
      node.frequency.value = frequency;
      node.Q.value = 0.4;
      node.connect(this.output);
      return node;
    };
    this.inputs = { soft: filter(1100), bright: filter(2600) };
    const echo = context.createDelay(1);
    const feedback = context.createGain();
    const wet = context.createGain();
    echo.delayTime.value = 0.41;
    feedback.gain.value = 0.34;
    wet.gain.value = 0.3;
    this.inputs.bright.connect(echo);
    echo.connect(feedback).connect(echo);
    echo.connect(wet).connect(this.output);
    // Прямоугольная волна с узким импульсом. Верхние гармоники убраны, чтобы не резало слух.
    const harmonics = 12;
    const real = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n++) real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.25);
    this.pulse = context.createPeriodicWave(real, new Float32Array(harmonics));
  }

  play(note: Note, start: number, beat: number): void {
    const { context } = this;
    const from = start + note.at * beat;
    const end = from + note.length * beat;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const panner = context.createStereoPanner();
    const pitch = 440 * 2 ** ((note.midi - 69) / 12);
    oscillator.frequency.setValueAtTime(pitch, from);
    if (note.voice === 'pulse') oscillator.setPeriodicWave(this.pulse);
    else oscillator.type = note.voice === 'tick' ? 'square' : note.voice === 'thud' ? 'sine' : 'triangle';
    if (note.voice === 'thud') oscillator.frequency.exponentialRampToValueAtTime(pitch / 2, end);
    envelope.gain.setValueAtTime(0, from);
    if (note.voice === 'pad') {
      const swell = (end - from) * 0.35;
      envelope.gain.linearRampToValueAtTime(note.gain, from + swell);
      envelope.gain.setValueAtTime(note.gain, end - swell);
      envelope.gain.linearRampToValueAtTime(0, end);
    } else {
      envelope.gain.linearRampToValueAtTime(note.gain, from + (note.voice === 'tick' ? 0.002 : 0.014));
      envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    }
    panner.pan.value = note.pan;
    const bright = note.voice === 'pulse' || note.voice === 'bell' || note.voice === 'tick';
    oscillator.connect(envelope).connect(panner).connect(this.inputs[bright ? 'bright' : 'soft']);
    oscillator.start(from);
    oscillator.stop(end + 0.05);
  }

  fadeOut(seconds: number): void {
    const { gain } = this.output;
    const now = this.context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(0, now, seconds / 4);
    window.setTimeout(() => this.output.disconnect(), seconds * 1000 + 500);
  }
}

const AHEAD_S = 1.2;
const CHECK_MS = 300;

/** Играет, пока идёт партия. После паузы продолжает с того же места. */
export class Music {
  private playback: Playback | null = null;
  private track: Track | null = null;
  private readonly bars: Record<Track, number> = { pencil: 0, snowfall: 0, homeward: 0 };
  private nextBarAt = 0;
  private timer = 0;

  constructor(private readonly context: BaseAudioContext) {}

  play(track: Track | null): void {
    if (track === this.track) return;
    this.playback?.fadeOut(0.5);
    window.clearInterval(this.timer);
    this.playback = null;
    this.track = track;
    if (!track) return;
    this.playback = new Playback(this.context, track, 1.5);
    this.nextBarAt = this.context.currentTime + 0.15;
    this.schedule();
    this.timer = window.setInterval(() => this.schedule(), CHECK_MS);
  }

  private schedule(): void {
    const { track, playback, context } = this;
    if (!track || !playback) return;
    // Телефон мог надолго задержать таймер: пропущенное не догоняем.
    this.nextBarAt = Math.max(this.nextBarAt, context.currentTime + 0.05);
    while (this.nextBarAt < context.currentTime + AHEAD_S) {
      for (const note of scoreBar(track, this.bars[track])) playback.play(note, this.nextBarAt, BEAT[track]);
      this.bars[track]++;
      this.nextBarAt += BEATS[track] * BEAT[track];
    }
  }
}

/** Записывает отрывок сразу целиком: нужно инструменту, который делает файлы для прослушивания. */
export function writeMusic(context: BaseAudioContext, track: Track, bars: number): void {
  const playback = new Playback(context, track, 1.5);
  for (let bar = 0; bar < bars; bar++) {
    for (const note of scoreBar(track, bar)) playback.play(note, 0.1 + bar * BEATS[track] * BEAT[track], BEAT[track]);
  }
}
