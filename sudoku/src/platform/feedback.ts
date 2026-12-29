import { Capacitor } from '@capacitor/core';
import { Music } from './music';
import type { Track } from './score';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

export type Cue = 'digit' | 'note' | 'lock' | 'unit' | 'mistake' | 'win' | 'over' | 'medal';

export interface Feedback {
  play(cue: Cue, options: { sound: boolean; vibration: boolean }): void;
  /** Фоновая мелодия; null — тишина. */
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
  // Щелчок часового механизма.
  digit: [
    { at: 0, from: 1250, to: 820, length: 0.028, gain: 0.07, wave: 'triangle' },
    { at: 0.045, from: 620, to: 480, length: 0.04, gain: 0.08, wave: 'triangle' },
  ],
  note: [{ at: 0, from: 980, to: 860, length: 0.03, gain: 0.045, wave: 'triangle' }],
  lock: [
    { at: 0, from: 520, length: 0.04, gain: 0.07, wave: 'triangle' },
    { at: 0.06, from: 780, length: 0.06, gain: 0.07, wave: 'triangle' },
  ],
  unit: [
    { at: 0.03, from: 659, length: 0.16, gain: 0.07, wave: 'triangle' },
    { at: 0.13, from: 880, length: 0.3, gain: 0.07, wave: 'triangle' },
  ],
  mistake: [{ at: 0, from: 262, to: 220, length: 0.2, gain: 0.09, wave: 'sine' }],
  // Бой маленьких часов.
  win: [
    { at: 0, from: 659, length: 0.5, gain: 0.08, wave: 'triangle' },
    { at: 0.24, from: 523, length: 0.5, gain: 0.08, wave: 'triangle' },
    { at: 0.48, from: 587, length: 0.5, gain: 0.08, wave: 'triangle' },
    { at: 0.72, from: 392, length: 0.8, gain: 0.08, wave: 'triangle' },
    { at: 1.15, from: 784, length: 1.1, gain: 0.07, wave: 'sine' },
  ],
  // Медаль: два светлых удара после боя часов.
  medal: [
    { at: 1.5, from: 1047, length: 0.5, gain: 0.05, wave: 'sine' },
    { at: 1.7, from: 1319, length: 0.9, gain: 0.05, wave: 'sine' },
  ],
  over: [
    { at: 0.1, from: 392, length: 0.26, gain: 0.07, wave: 'triangle' },
    { at: 0.36, from: 349, length: 0.26, gain: 0.07, wave: 'triangle' },
    { at: 0.62, from: 294, length: 0.6, gain: 0.07, wave: 'triangle' },
  ],
};

export class DeviceFeedback implements Feedback {
  private context: AudioContext | null = null;

  private player: Music | null = null;

  play(cue: Cue, options: { sound: boolean; vibration: boolean }): void {
    if (options.sound) this.sound(cue);
    if (options.vibration) this.vibrate(cue);
  }

  suspend(): void {
    this.context?.suspend().catch(() => undefined);
  }

  music(track: Track | null): void {
    // Пока музыка не нужна, звук телефона не занимаем.
    if (!track && !this.player) return;
    try {
      const context = track ? this.wake() : this.context!;
      (this.player ??= new Music(context)).play(track);
    } catch (error) {
      console.warn('Music is unavailable', error);
    }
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
      cue === 'digit' || cue === 'note'
        ? Haptics.impact({ style: ImpactStyle.Light })
        : cue === 'lock'
          ? Haptics.impact({ style: ImpactStyle.Medium })
          : cue === 'win'
            ? Haptics.notification({ type: NotificationType.Success })
            : cue === 'mistake'
              ? Haptics.notification({ type: NotificationType.Warning })
              : null;
    effect?.catch(() => undefined);
  }
}
