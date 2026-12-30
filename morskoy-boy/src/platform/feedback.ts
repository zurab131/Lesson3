import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Music, type Track } from './music';

export type Cue = 'select' | 'miss' | 'hit' | 'sunk' | 'win' | 'over' | 'call' | 'medal';

export interface Feedback {
  play(cue: Cue, options: { sound: boolean; vibration: boolean }): void;
  /** Фоновая музыка. `null` — тишина. */
  music(track: Track | null): void;
  /** Освобождает звук, когда приложение уходит в фон. */
  suspend(): void;
}

interface Note {
  at: number;
  from: number;
  to?: number;
  length: number;
  gain: number;
  wave: OscillatorType;
}

/** Оригинальные сигналы: синтезируются на лету, звуковых файлов в игре нет. */
const NOTES: Record<Cue, Note[]> = {
  // Щелчок ручки радиоприёмника.
  select: [{ at: 0, from: 900, to: 760, length: 0.03, gain: 0.045, wave: 'triangle' }],
  // Капля.
  miss: [{ at: 0, from: 420, to: 210, length: 0.13, gain: 0.06, wave: 'sine' }],
  // Две точки радиосигнала.
  hit: [
    { at: 0, from: 660, length: 0.07, gain: 0.07, wave: 'triangle' },
    { at: 0.11, from: 660, length: 0.09, gain: 0.07, wave: 'triangle' },
  ],
  sunk: [
    { at: 0, from: 587, length: 0.14, gain: 0.07, wave: 'triangle' },
    { at: 0.13, from: 494, length: 0.14, gain: 0.07, wave: 'triangle' },
    { at: 0.26, from: 392, length: 0.36, gain: 0.07, wave: 'triangle' },
  ],
  // Друг вошёл или бой начался.
  call: [
    { at: 0, from: 523, length: 0.12, gain: 0.07, wave: 'triangle' },
    { at: 0.14, from: 784, length: 0.24, gain: 0.07, wave: 'triangle' },
  ],
  win: [
    { at: 0, from: 440, length: 0.3, gain: 0.08, wave: 'triangle' },
    { at: 0.16, from: 554, length: 0.3, gain: 0.08, wave: 'triangle' },
    { at: 0.32, from: 659, length: 0.35, gain: 0.08, wave: 'triangle' },
    { at: 0.52, from: 880, length: 0.9, gain: 0.07, wave: 'sine' },
  ],
  // Медаль ждёт, пока прозвучит победа.
  medal: [
    { at: 1.3, from: 494, length: 0.16, gain: 0.07, wave: 'triangle' },
    { at: 1.44, from: 659, length: 0.16, gain: 0.07, wave: 'triangle' },
    { at: 1.58, from: 988, length: 0.7, gain: 0.07, wave: 'triangle' },
  ],
  over: [
    { at: 0.1, from: 440, length: 0.26, gain: 0.07, wave: 'triangle' },
    { at: 0.36, from: 392, length: 0.6, gain: 0.07, wave: 'triangle' },
  ],
};

export class DeviceFeedback implements Feedback {
  private context: AudioContext | null = null;
  private player: Music | null = null;

  play(cue: Cue, options: { sound: boolean; vibration: boolean }): void {
    if (options.sound) this.sound(cue);
    if (options.vibration) this.vibrate(cue);
  }

  music(track: Track | null): void {
    // Пока музыка не нужна, звук телефона не занимаем.
    if (!track && !this.player) return;
    try {
      (this.player ??= new Music(this.wake())).play(track);
    } catch (error) {
      console.warn('Music is unavailable', error);
    }
  }

  suspend(): void {
    this.context?.suspend().catch(() => undefined);
  }

  private wake(): AudioContext {
    let { context } = this;
    if (!context) {
      context = this.context = new AudioContext();
    }
    if (context.state === 'suspended') context.resume().catch(() => undefined);
    return context;
  }

  private sound(cue: Cue): void {
    try {
      const context = this.wake();
      const start = context.currentTime + 0.005;
      for (const note of NOTES[cue]) {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        const from = start + note.at;
        const end = from + note.length;
        oscillator.type = note.wave;
        oscillator.frequency.setValueAtTime(note.from, from);
        if (note.to) oscillator.frequency.exponentialRampToValueAtTime(note.to, end);
        envelope.gain.setValueAtTime(0.0001, from);
        envelope.gain.exponentialRampToValueAtTime(note.gain, from + 0.008);
        envelope.gain.exponentialRampToValueAtTime(0.0001, end);
        oscillator.connect(envelope).connect(context.destination);
        oscillator.start(from);
        oscillator.stop(end + 0.02);
      }
    } catch (error) {
      console.warn('Sound is unavailable', error);
    }
  }

  private vibrate(cue: Cue): void {
    if (!Capacitor.isNativePlatform()) return;
    const effect =
      cue === 'select' || cue === 'miss'
        ? Haptics.impact({ style: ImpactStyle.Light })
        : cue === 'hit' || cue === 'sunk'
          ? Haptics.impact({ style: ImpactStyle.Medium })
          : cue === 'win' || cue === 'medal'
            ? Haptics.notification({ type: NotificationType.Success })
            : null;
    effect?.catch(() => undefined);
  }
}
