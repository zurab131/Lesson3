import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { playBoom, prepareBoom } from './boom';
import { Music, type Track } from './music';

export type Cue = 'open' | 'flag' | 'area' | 'win' | 'over' | 'medal' | 'capsule' | 'boom';

export interface Feedback {
  play(cue: Cue, options: { sound: boolean; vibration: boolean }): void;
  /** Фоновая музыка. null — тишина. */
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
const NOTES: Record<Exclude<Cue, 'boom'>, Note[]> = {
  open: [{ at: 0, from: 520, to: 430, length: 0.05, gain: 0.1, wave: 'triangle' }],
  flag: [
    { at: 0, from: 660, length: 0.05, gain: 0.08, wave: 'triangle' },
    { at: 0.055, from: 880, length: 0.07, gain: 0.08, wave: 'triangle' },
  ],
  area: [
    { at: 0, from: 392, length: 0.07, gain: 0.08, wave: 'triangle' },
    { at: 0.045, from: 494, length: 0.07, gain: 0.08, wave: 'triangle' },
    { at: 0.09, from: 587, length: 0.1, gain: 0.08, wave: 'triangle' },
  ],
  win: [
    { at: 0, from: 440, length: 0.13, gain: 0.1, wave: 'triangle' },
    { at: 0.11, from: 554, length: 0.13, gain: 0.1, wave: 'triangle' },
    { at: 0.22, from: 740, length: 0.13, gain: 0.1, wave: 'triangle' },
    { at: 0.33, from: 988, length: 0.35, gain: 0.1, wave: 'triangle' },
  ],
  medal: [
    { at: 0, from: 523, length: 0.12, gain: 0.1, wave: 'triangle' },
    { at: 0.1, from: 659, length: 0.12, gain: 0.1, wave: 'triangle' },
    { at: 0.2, from: 784, length: 0.12, gain: 0.1, wave: 'triangle' },
    { at: 0.32, from: 1047, length: 0.16, gain: 0.1, wave: 'triangle' },
    { at: 0.46, from: 1319, length: 0.4, gain: 0.08, wave: 'triangle' },
  ],
  capsule: [
    { at: 0, from: 196, to: 262, length: 0.3, gain: 0.1, wave: 'sine' },
    { at: 0.28, from: 523, length: 0.16, gain: 0.08, wave: 'triangle' },
    { at: 0.42, from: 698, length: 0.16, gain: 0.08, wave: 'triangle' },
    { at: 0.56, from: 880, length: 0.5, gain: 0.08, wave: 'triangle' },
  ],
  // Ждёт, пока стихнет взрыв.
  over: [
    { at: 0.6, from: 440, length: 0.26, gain: 0.08, wave: 'triangle' },
    { at: 0.84, from: 349, length: 0.26, gain: 0.08, wave: 'triangle' },
    { at: 1.08, from: 294, length: 0.3, gain: 0.08, wave: 'triangle' },
    { at: 1.36, from: 277, to: 220, length: 0.9, gain: 0.09, wave: 'triangle' },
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
      const context = this.wake();
      (this.player ??= new Music(context)).play(track);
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
      const created = new AudioContext();
      context = this.context = created;
      window.setTimeout(() => prepareBoom(created), 400);
    }
    if (context.state === 'suspended') context.resume().catch(() => undefined);
    return context;
  }

  private sound(cue: Cue): void {
    try {
      const context = this.wake();
      if (cue === 'boom') {
        playBoom(context);
        return;
      }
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
      cue === 'flag'
        ? Haptics.impact({ style: ImpactStyle.Medium })
        : cue === 'win' || cue === 'medal' || cue === 'capsule'
          ? Haptics.notification({ type: NotificationType.Success })
          : cue === 'boom'
            ? Haptics.notification({ type: NotificationType.Error })
            : null;
    effect?.catch(() => undefined);
  }
}
