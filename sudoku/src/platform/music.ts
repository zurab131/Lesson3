import { BEAT, BEATS, scoreBar, type Note, type Track } from './score';

/** Выравнивает мелодии по громкости: около −33 LUFS. */
const LEVEL: Readonly<Record<Track, number>> = { pendulum: 1.63, rain: 1.25, lamp: 1.64 };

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
    else oscillator.type = note.voice === 'tick' ? 'square' : note.voice === 'drop' ? 'sine' : 'triangle';
    // Капля чуть подпрыгивает вверх.
    if (note.voice === 'drop') oscillator.frequency.exponentialRampToValueAtTime(pitch * 1.12, from + 0.07);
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
    const bright = note.voice !== 'bass' && note.voice !== 'pad';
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
  private readonly bars: Record<Track, number> = { pendulum: 0, rain: 0, lamp: 0 };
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
