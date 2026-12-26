import { createRandom, randomBelow, type Random } from '../engine/prng';

/** Своя фоновая музыка: ноты пишет код, звуковых файлов в игре нет. */
export const TRACKS = ['clock', 'mist', 'steps'] as const;
export type Track = (typeof TRACKS)[number];

/** pulse — голос старой приставки, bell и pad мягче, tick — щелчок часов, thud — глухой удар. */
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

export const BEATS = 4;
/** Доля в секундах. */
export const BEAT: Readonly<Record<Track, number>> = { clock: 60 / 66, mist: 60 / 52, steps: 60 / 78 };

/** Выравнивает мелодии по громкости: все намного тише взрыва. */
const LEVEL: Readonly<Record<Track, number>> = { clock: 1.42, mist: 1.12, steps: 1.8 };

interface Chord {
  bass: number;
  notes: readonly number[];
  /** Нота, которая трётся о соседнюю: от неё тревога. Есть не в каждом такте. */
  uneasy?: number;
}

const chord = (bass: number, notes: readonly number[], uneasy?: number): Chord => ({ bass, notes, uneasy });

const HARMONY: Readonly<Record<Track, readonly Chord[]>> = {
  // Ре минор. Предпоследние такты уходят в ми-бемоль, отсюда лёгкий холодок.
  clock: [
    chord(50, [62, 65, 69, 74]), chord(50, [62, 65, 69, 74], 73),
    chord(46, [62, 65, 70, 74]), chord(46, [62, 65, 70, 74], 76),
    chord(43, [62, 67, 70, 74]), chord(43, [62, 67, 70, 74]),
    chord(45, [61, 64, 69, 73]), chord(45, [61, 64, 69, 73], 70),
    chord(50, [62, 65, 69, 74]), chord(53, [60, 65, 69, 72]),
    chord(46, [62, 65, 70, 74]), chord(43, [62, 67, 70, 74], 69),
    chord(51, [63, 67, 70, 75]), chord(51, [63, 67, 70, 75], 69),
    chord(45, [61, 64, 69, 73]), chord(50, [62, 65, 69, 74], 73),
  ],
  // Ми фригийский: почти неподвижный.
  mist: [
    chord(52, [59, 64, 67, 71]), chord(52, [59, 64, 67, 71], 77),
    chord(53, [60, 65, 69, 72]), chord(52, [59, 64, 67, 71]),
    chord(48, [60, 64, 67, 72]), chord(45, [60, 64, 69, 72], 71),
    chord(53, [60, 65, 69, 76]), chord(47, [59, 65, 69, 74], 76),
  ],
  // До минор, крадущиеся шаги.
  steps: [
    chord(48, [60, 63, 67, 72]), chord(48, [60, 63, 67, 72]),
    chord(44, [60, 63, 68, 72]), chord(43, [59, 62, 67, 71], 68),
    chord(48, [60, 63, 67, 72]), chord(53, [60, 65, 68, 72]),
    chord(49, [61, 65, 68, 73]), chord(43, [59, 62, 67, 71], 73),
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

  if (track === 'clock') {
    notes.slice(0, 3).forEach((midi, i) => add('pad', 0, 4.4, midi, 0.016, (i - 1) * 0.5));
    add('bass', 0, 2.2, bass, 0.075);
    if (chance(random, 60)) add('bass', 2.5, 1.2, bass, 0.05);
    [0, 2, 1, 3, 2, 1, 3, 2].forEach((step, i) => {
      if (i === 0 || chance(random, 62)) add('pulse', i / 2, 1.1, notes[step]!, 0.036, i % 2 ? 0.35 : -0.35);
    });
    for (let beat = 0; beat < BEATS; beat++) add('tick', beat, 0.04, beat % 2 ? 91 : 96, 0.016, beat % 2 ? 0.2 : -0.2);
    if (uneasy) add('bell', 2, 3, uneasy, 0.03, 0.5);
  } else if (track === 'mist') {
    notes.forEach((midi, i) => add('pad', 0, 4.8, midi, 0.02, (i - 1.5) * 0.45));
    add('bass', 0, 3.6, bass, 0.06);
    for (let i = 0; i < 3; i++) {
      if (chance(random, 75)) {
        add('bell', i * 1.25 + randomBelow(random, 3) / 4, 2.6, notes[randomBelow(random, 4)]! + 12, 0.026, (i - 1) * 0.6);
      }
    }
    if (uneasy) add('pad', 1.5, 3, uneasy, 0.013, -0.6);
  } else {
    const walk = [bass, bass + 7, bass, bar % 4 === 3 ? bass + 1 : bass + 7];
    walk.forEach((midi, i) => add('bass', i, 0.55, midi, i % 2 ? 0.05 : 0.07));
    add('thud', 0, 0.3, 45, 0.055);
    add('thud', 0.4, 0.3, 45, 0.03);
    if (bar % 4 !== 3) {
      const first = randomBelow(random, 3);
      [0.5, 1.5, 2].forEach((at, i) => {
        if (i < 2 || chance(random, 55)) add('pulse', at, 0.8, notes[(first + i) % 4]!, 0.055, i % 2 ? 0.4 : -0.4);
      });
    }
    notes.slice(0, 2).forEach((midi, i) => add('pad', 0, 4.3, midi, 0.013, i ? 0.5 : -0.5));
    if (uneasy) add('bell', 2.5, 2.5, uneasy, 0.042, 0.5);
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
  private readonly bars: Record<Track, number> = { clock: 0, mist: 0, steps: 0 };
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
      this.nextBarAt += BEATS * BEAT[track];
    }
  }
}

/** Записывает отрывок сразу целиком: нужно инструменту, который делает файлы для прослушивания. */
export function writeMusic(context: BaseAudioContext, track: Track, bars: number): void {
  const playback = new Playback(context, track, 1.5);
  for (let bar = 0; bar < bars; bar++) {
    for (const note of scoreBar(track, bar)) playback.play(note, 0.1 + bar * BEATS * BEAT[track], BEAT[track]);
  }
}
