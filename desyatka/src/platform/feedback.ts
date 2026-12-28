import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Music, type Track } from './music';

export type Cue = 'select' | 'pair' | 'add' | 'row' | 'win' | 'over' | 'medal' | 'picture';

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
const NOTES: Record<Cue, Note[]> = {
  // Касание карандаша.
  select: [{ at: 0, from: 900, to: 760, length: 0.03, gain: 0.045, wave: 'triangle' }],
  // Короткий росчерк: пара зачёркнута.
  pair: [
    { at: 0, from: 520, to: 700, length: 0.07, gain: 0.07, wave: 'triangle' },
    { at: 0.07, from: 780, to: 880, length: 0.09, gain: 0.06, wave: 'triangle' },
  ],
  // Числа дописываются одно за другим.
  add: [
    { at: 0, from: 440, length: 0.05, gain: 0.06, wave: 'triangle' },
    { at: 0.09, from: 494, length: 0.05, gain: 0.06, wave: 'triangle' },
    { at: 0.18, from: 587, length: 0.09, gain: 0.06, wave: 'triangle' },
  ],
  row: [
    { at: 0.03, from: 587, length: 0.16, gain: 0.07, wave: 'triangle' },
    { at: 0.13, from: 740, length: 0.3, gain: 0.07, wave: 'triangle' },
  ],
  // Последний росчерк на странице.
  win: [
    { at: 0, from: 440, length: 0.3, gain: 0.08, wave: 'triangle' },
    { at: 0.16, from: 554, length: 0.3, gain: 0.08, wave: 'triangle' },
    { at: 0.32, from: 659, length: 0.35, gain: 0.08, wave: 'triangle' },
    { at: 0.52, from: 880, length: 0.9, gain: 0.07, wave: 'sine' },
  ],
  // Ждёт, пока отзвучит победа.
  medal: [
    { at: 1.5, from: 587, length: 0.14, gain: 0.07, wave: 'triangle' },
    { at: 1.63, from: 740, length: 0.14, gain: 0.07, wave: 'triangle' },
    { at: 1.76, from: 880, length: 0.16, gain: 0.07, wave: 'triangle' },
    { at: 1.94, from: 1175, length: 0.6, gain: 0.06, wave: 'sine' },
  ],
  // Перевёрнутая страница и картина.
  picture: [
    { at: 0, from: 330, to: 440, length: 0.2, gain: 0.05, wave: 'sine' },
    { at: 0.18, from: 554, length: 0.2, gain: 0.06, wave: 'triangle' },
    { at: 0.36, from: 659, length: 0.2, gain: 0.06, wave: 'triangle' },
    { at: 0.54, from: 831, length: 0.7, gain: 0.06, wave: 'sine' },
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
      const context = track ? this.wake() : this.context!;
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
      cue === 'select' || cue === 'pair'
        ? Haptics.impact({ style: ImpactStyle.Light })
        : cue === 'add' || cue === 'row'
          ? Haptics.impact({ style: ImpactStyle.Medium })
          : cue === 'win' || cue === 'medal' || cue === 'picture'
            ? Haptics.notification({ type: NotificationType.Success })
            : null;
    effect?.catch(() => undefined);
  }
}
