import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Music, type Track } from './music';

/** step — клетка, join — связь, cut — линия стёрта, mistake — неверный ход, gap — связь есть, но поле не заполнено. */
export type Cue = 'step' | 'join' | 'cut' | 'mistake' | 'gap' | 'win' | 'medal' | 'revive';

export interface Feedback {
  play(cue: Cue, options: { sound: boolean; vibration: boolean }, pitch?: number): void;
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
  step: [{ at: 0, from: 330, length: 0.035, gain: 0.035, wave: 'triangle' }],
  join: [
    { at: 0, from: 392, length: 0.12, gain: 0.08, wave: 'triangle' },
    { at: 0.09, from: 587, length: 0.3, gain: 0.08, wave: 'triangle' },
    { at: 0.09, from: 1174, length: 0.22, gain: 0.02, wave: 'sine' },
  ],
  cut: [{ at: 0, from: 330, to: 247, length: 0.12, gain: 0.06, wave: 'triangle' }],
  mistake: [{ at: 0, from: 262, to: 196, length: 0.24, gain: 0.09, wave: 'sine' }],
  gap: [
    { at: 0.25, from: 440, length: 0.16, gain: 0.06, wave: 'triangle' },
    { at: 0.45, from: 440, length: 0.24, gain: 0.05, wave: 'triangle' },
  ],
  win: [
    { at: 0.1, from: 392, length: 0.3, gain: 0.08, wave: 'triangle' },
    { at: 0.24, from: 494, length: 0.3, gain: 0.08, wave: 'triangle' },
    { at: 0.38, from: 587, length: 0.3, gain: 0.08, wave: 'triangle' },
    { at: 0.52, from: 784, length: 0.8, gain: 0.08, wave: 'triangle' },
    { at: 0.52, from: 1175, length: 0.6, gain: 0.03, wave: 'sine' },
  ],
  medal: [
    { at: 0.1, from: 494, length: 0.16, gain: 0.08, wave: 'triangle' },
    { at: 0.24, from: 587, length: 0.16, gain: 0.08, wave: 'triangle' },
    { at: 0.38, from: 740, length: 0.16, gain: 0.08, wave: 'triangle' },
    { at: 0.52, from: 988, length: 0.7, gain: 0.08, wave: 'triangle' },
  ],
  // Прибор прогревается, потом чистый ответный сигнал.
  revive: [
    { at: 0, from: 98, to: 196, length: 1.1, gain: 0.08, wave: 'triangle' },
    { at: 0.9, from: 587, length: 0.12, gain: 0.05, wave: 'sine' },
    { at: 1.1, from: 587, length: 0.12, gain: 0.05, wave: 'sine' },
    { at: 1.3, from: 587, length: 0.4, gain: 0.05, wave: 'sine' },
    { at: 1.75, from: 784, length: 1.2, gain: 0.07, wave: 'triangle' },
    { at: 1.75, from: 988, length: 1.2, gain: 0.04, wave: 'triangle' },
  ],
};

export class DeviceFeedback implements Feedback {
  private context: AudioContext | null = null;
  private player: Music | null = null;

  play(cue: Cue, options: { sound: boolean; vibration: boolean }, pitch = 0): void {
    if (options.sound) this.sound(cue, 2 ** (pitch / 12));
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
      context = this.context = new AudioContext();
    }
    if (context.state === 'suspended') context.resume().catch(() => undefined);
    return context;
  }

  private sound(cue: Cue, shift: number): void {
    try {
      const context = this.wake();
      const start = context.currentTime + 0.005;
      for (const note of NOTES[cue]) {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        const from = start + note.at;
        const end = from + note.length;
        oscillator.type = note.wave;
        oscillator.frequency.setValueAtTime(note.from * shift, from);
        if (note.to) oscillator.frequency.exponentialRampToValueAtTime(note.to * shift, end);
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
      cue === 'join'
        ? Haptics.impact({ style: ImpactStyle.Light })
        : cue === 'win' || cue === 'medal' || cue === 'revive'
          ? Haptics.notification({ type: NotificationType.Success })
          : null;
    effect?.catch(() => undefined);
  }
}
