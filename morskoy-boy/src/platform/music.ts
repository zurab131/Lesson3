import { createRandom, randomBelow, type Random } from '../engine/prng';

/** Своя фоновая музыка: ноты пишет код, звуковых файлов в игре нет. */
export const TRACKS = ['harbour', 'radio', 'chart'] as const;
export type Track = (typeof TRACKS)[number];

/** tube — ламповый голос, bell и pad мягче, morse — далёкий сигнал, sea — вздох волны. */
type Voice = 'tube' | 'bell' | 'pad' | 'bass' | 'morse' | 'sea';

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
export const BEAT: Readonly<Record<Track, number>> = { harbour: 60 / 56, radio: 60 / 64, chart: 60 / 52 };

/** Выравнивает мелодии по громкости. */
const LEVEL: Readonly<Record<Track, number>> = { harbour: 1.3, radio: 1.3, chart: 1.3 };

interface Chord {
  bass: number;
  notes: readonly number[];
}
const chord = (bass: number, ...notes: number[]): Chord => ({ bass, notes });

const HARMONY: Readonly<Record<Track, readonly Chord[]>> = {
  // Ре мажор, медленная баркарола: лодки качаются у причала.
  harbour: [
    chord(38, 62, 66, 69, 74), chord(38, 61, 66, 69, 73), chord(43, 62, 67, 71, 74), chord(45, 61, 64, 69, 73),
    chord(47, 62, 66, 71, 74), chord(43, 62, 67, 71, 76), chord(40, 59, 64, 67, 71), chord(45, 62, 64, 69, 73),
  ],
  // Ми минор: приёмник ловит далёкую станцию.
  radio: [
    chord(40, 59, 64, 67, 71), chord(40, 59, 62, 67, 74), chord(48, 60, 64, 67, 71), chord(47, 59, 63, 66, 71),
    chord(45, 60, 64, 69, 72), chord(43, 59, 62, 67, 71), chord(42, 60, 64, 69, 72), chord(47, 57, 63, 66, 69),
  ],
  // Ля минор с дорийской шестой: старая карта и свеча.
  chart: [
    chord(45, 60, 64, 69, 76), chord(43, 59, 62, 67, 74), chord(50, 62, 66, 69, 74), chord(45, 60, 64, 69, 72),
    chord(41, 60, 65, 69, 72), chord(48, 60, 64, 67, 76), chord(50, 57, 62, 66, 69), chord(40, 59, 64, 68, 71),
  ],
};

export const barCount = (track: Track): number => HARMONY[track].length;

const chance = (random: Random, percent: number) => randomBelow(random, 100) < percent;

/** Ноты такта. Гармония ходит по кругу, а узор каждый раз чуть другой, чтобы не надоедал. */
export function scoreBar(track: Track, bar: number): Note[] {
  const harmony = HARMONY[track];
  const { bass, notes } = harmony[bar % harmony.length]!;
  const random = createRandom(`sea-${track}-${bar}`);
  const score: Note[] = [];
  const add = (voice: Voice, at: number, length: number, midi: number, gain: number, pan = 0) =>
    score.push({ voice, at, length, midi, gain, pan });

  notes.slice(0, 3).forEach((midi, i) => add('pad', 0, 4.6, midi, 0.018, (i - 1) * 0.5));
  add('bass', 0, 3.2, bass, 0.065);
  if (track === 'harbour') {
    // Волна на шесть восьмых: качнулась и отошла.
    [0, 2, 1, 3, 2, 1].forEach((step, i) => {
      if (i % 3 === 0 || chance(random, 62)) add('bell', (i * 4) / 6, 1.8, notes[step]! + 12, i % 3 ? 0.018 : 0.027, i < 3 ? -0.3 : 0.3);
    });
    if (bar % 2 === 0) add('sea', 0.4, 3.2, 60, 0.016, -0.3);
  } else if (track === 'radio') {
    if (chance(random, 60)) add('bass', 2.5, 1.2, bass + 12, 0.03);
    for (let i = 0; i < 3; i++) if (chance(random, 64)) add('tube', 0.5 + i * 1.5, 1.6, notes[randomBelow(random, 4)]! + 12, 0.024, (i - 1) * 0.45);
    // Позывной из тире и точек, раз в четыре такта.
    if (bar % 4 === 3) [[0.5, 0.34], [1, 0.1], [1.25, 0.34], [1.75, 0.1]].forEach(([at, length]) => add('morse', at!, length!, 79, 0.01, -0.6));
  } else {
    [0, 1, 2, 3].forEach((step, i) => {
      if (i === 0 || chance(random, 55)) add('tube', i, 2.2, notes[bar % 2 ? 3 - step : step]! + 12, 0.024, -0.45 + i * 0.3);
    });
    if (bar % 4 === 1) add('bell', 2.5, 3, notes[3]! + 24, 0.012, 0.5);
  }
  return score;
}

/** Один запуск музыки: свои фильтры, эхо и громкость, чтобы её можно было плавно увести. */
class Playback {
  private readonly output: GainNode;
  private readonly inputs: Record<'soft' | 'bright', BiquadFilterNode>;
  private readonly tube: PeriodicWave;
  private readonly noise: AudioBuffer;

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
    // Ламповый голос: немного чётных гармоник, верх убран.
    const real = new Float32Array([0, 1, 0.42, 0.18, 0.1, 0.04]);
    this.tube = context.createPeriodicWave(new Float32Array(real.length), real);
    this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = this.noise.getChannelData(0);
    const random = createRandom('sea');
    let last = 0;
    for (let i = 0; i < data.length; i++) data[i] = last = last * 0.96 + (random() / 2 ** 32 - 0.5) * 0.3;
  }

  play(note: Note, start: number, beat: number): void {
    const { context } = this;
    const from = start + note.at * beat;
    const end = from + note.length * beat;
    const envelope = context.createGain();
    const panner = context.createStereoPanner();
    let source: OscillatorNode | AudioBufferSourceNode;
    if (note.voice === 'sea') {
      source = context.createBufferSource();
      source.buffer = this.noise;
      source.loop = true;
    } else {
      source = context.createOscillator();
      source.frequency.setValueAtTime(440 * 2 ** ((note.midi - 69) / 12), from);
      if (note.voice === 'tube') source.setPeriodicWave(this.tube);
      else source.type = note.voice === 'morse' ? 'sine' : 'triangle';
    }
    envelope.gain.setValueAtTime(0, from);
    if (note.voice === 'pad' || note.voice === 'sea') {
      const swell = (end - from) * 0.35;
      envelope.gain.linearRampToValueAtTime(note.gain, from + swell);
      envelope.gain.setValueAtTime(note.gain, end - swell);
      envelope.gain.linearRampToValueAtTime(0, end);
    } else {
      envelope.gain.linearRampToValueAtTime(note.gain, from + 0.02);
      if (note.voice === 'morse') envelope.gain.setValueAtTime(note.gain, end - 0.03);
      envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    }
    panner.pan.value = note.pan;
    const bright = note.voice === 'tube' || note.voice === 'bell' || note.voice === 'morse';
    source.connect(envelope).connect(panner).connect(this.inputs[bright ? 'bright' : 'soft']);
    source.start(from);
    source.stop(end + 0.05);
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
  private readonly bars: Record<Track, number> = { harbour: 0, radio: 0, chart: 0 };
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
