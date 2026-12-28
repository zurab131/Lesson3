import { createRandom, randomBelow, type Random } from '../engine/prng';

/** Своя фоновая музыка: ноты пишет код, звуковых файлов в игре нет. */
export const TRACKS = ['swing', 'crickets', 'radiola'] as const;
export type Track = (typeof TRACKS)[number];

/** pulse — голос старой приставки, bell и pad мягче, tick — сверчок, thud — мягкий шаг. */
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

/** Долей в такте: «Качели» — вальс. */
export const BEATS: Readonly<Record<Track, number>> = { swing: 3, crickets: 4, radiola: 4 };
/** Доля в секундах. */
export const BEAT: Readonly<Record<Track, number>> = { swing: 60 / 84, crickets: 60 / 56, radiola: 60 / 76 };

/** Выравнивает мелодии по громкости: все тихо, на заднем плане. */
const LEVEL: Readonly<Record<Track, number>> = { swing: 1.8, crickets: 1.3, radiola: 2.05 };

interface Chord {
  bass: number;
  notes: readonly number[];
  /** Верхняя нота, которая отвечает напеву. Есть не в каждом такте. */
  answer?: number;
}

const chord = (bass: number, notes: readonly number[], answer?: number): Chord => ({ bass, notes, answer });

const HARMONY: Readonly<Record<Track, readonly Chord[]>> = {
  // Ре мажор на три четверти: качели вверх и вниз.
  swing: [
    chord(50, [57, 62, 66, 69]), chord(47, [59, 62, 66, 74], 78),
    chord(43, [59, 62, 67, 71]), chord(45, [57, 61, 64, 73]),
    chord(50, [57, 62, 66, 74], 81), chord(42, [57, 61, 66, 69]),
    chord(43, [55, 59, 62, 71]), chord(45, [55, 61, 64, 67], 76),
    chord(47, [59, 62, 66, 71]), chord(52, [55, 59, 64, 71], 79),
    chord(45, [57, 61, 64, 67]), chord(50, [57, 62, 66, 69]),
  ],
  // Ми-бемоль мажор почти без движения: двор уснул, поют сверчки.
  crickets: [
    chord(51, [58, 63, 67, 70]), chord(48, [58, 63, 67, 72], 79),
    chord(44, [56, 60, 63, 72]), chord(46, [58, 62, 65, 70]),
    chord(43, [58, 62, 67, 70], 77), chord(48, [55, 60, 63, 67]),
    chord(41, [56, 60, 63, 68]), chord(46, [56, 62, 65, 68], 74),
  ],
  // До мажор с мягкими септимами: из открытого окна играет старая пластинка.
  radiola: [
    chord(48, [55, 59, 64, 67]), chord(45, [55, 60, 64, 69], 76),
    chord(50, [57, 60, 65, 69]), chord(43, [55, 59, 65, 71]),
    chord(52, [55, 59, 62, 67], 74), chord(45, [57, 61, 64, 67]),
    chord(50, [57, 60, 65, 72]), chord(43, [53, 59, 62, 67], 77),
    chord(41, [57, 60, 64, 69]), chord(42, [57, 60, 63, 69], 75),
    chord(43, [55, 60, 64, 67]), chord(43, [53, 59, 62, 65]),
  ],
};

export const barCount = (track: Track): number => HARMONY[track].length;

const chance = (random: Random, percent: number) => randomBelow(random, 100) < percent;

/** Ноты такта. Гармония ходит по кругу, а узор каждый раз чуть другой, чтобы не надоедал. */
export function scoreBar(track: Track, bar: number): Note[] {
  const harmony = HARMONY[track];
  const { bass, notes, answer } = harmony[bar % harmony.length]!;
  const random = createRandom(`music-${track}-${bar}`);
  const score: Note[] = [];
  const add = (voice: Voice, at: number, length: number, midi: number, gain: number, pan = 0) =>
    score.push({ voice, at, length, midi, gain, pan });

  if (track === 'swing') {
    // Бас качается, напев взлетает и возвращается.
    add('bass', 0, 1.6, bass, 0.066);
    for (const at of [1, 2]) for (const step of [0, 1]) add('pad', at, 0.95, notes[step]!, 0.017, step ? 0.4 : -0.4);
    const up = bar % 2 === 0;
    const tune = up ? [notes[1]!, notes[2]!, notes[3]!, notes[3]! + 2] : [notes[3]!, notes[2]!, notes[1]!, notes[2]!];
    [0, 0.5, 1, 2].forEach((at, i) => {
      if (i === 0 || chance(random, 62)) add('bell', at, 1.7, tune[i]!, 0.03, up ? i * 0.2 - 0.3 : 0.3 - i * 0.2);
    });
    if (answer) add('bell', 1.5, 2, answer, 0.018, 0.5);
  } else if (track === 'crickets') {
    // Долгий аккорд, редкие капли и сверчок то слева, то справа.
    notes.slice(0, 3).forEach((midi, i) => add('pad', 0, 4.7, midi, 0.021, (i - 1) * 0.6));
    if (bar % 2 === 0) add('bass', 0, 3.8, bass, 0.054);
    [0, 1.5, 2.5].forEach((at, i) => {
      if (chance(random, 60)) add('bell', at, 2.4, notes[3 - i]! + 12, 0.021, (i - 1) * 0.5);
    });
    const side = chance(random, 50) ? 0.7 : -0.7;
    if (chance(random, 72)) for (const at of [1, 1.09, 1.18, 2, 2.09, 2.18]) add('tick', at, 0.05, 96, 0.0055, side);
    if (answer) add('bell', 3, 2.6, answer, 0.016, 0.6);
  } else {
    // Неторопливый фокстрот: шаг, отзвук и короткая мелодия «трубы».
    add('bass', 0, 1.3, bass, 0.066);
    add('bass', 2, 1.3, bass + 7, 0.046);
    for (const at of [0, 2]) add('thud', at, 0.25, 45, 0.024);
    for (const at of [1, 3]) for (const step of [0, 1, 2]) add('pad', at, 0.7, notes[step]!, 0.015, (step - 1) * 0.4);
    const tune = [notes[3]!, notes[2]!, notes[3]! + (chance(random, 40) ? 3 : 0), notes[1]!];
    [0, 1.5, 2, 3.5].forEach((at, i) => {
      if (i === 0 || chance(random, 60)) add('pulse', at, 1.4, tune[i]!, 0.028, i % 2 ? 0.3 : -0.2);
    });
    if (answer) add('bell', 2.5, 2.2, answer, 0.02, 0.5);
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
  private readonly bars: Record<Track, number> = { swing: 0, crickets: 0, radiola: 0 };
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
