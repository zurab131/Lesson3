import { TRACKS, type Track } from '../platform/music';

export type Language = 'auto' | 'ru' | 'en';

/**
 * light — пиксельные «Раскопки», contrast — без рисунков, с резкими границами.
 * Два мягких, с объёмом: dark — «Звёздная ночь», soft — «Зефир».
 */
export type Theme = 'light' | 'dark' | 'contrast' | 'soft';
export const THEMES: readonly Theme[] = ['light', 'dark', 'contrast', 'soft'];
export const isSoft = (theme: Theme): theme is 'dark' | 'soft' => theme === 'dark' || theme === 'soft';
/** Где есть блёстки и облачный взрыв: везде, кроме строгого «Контрастного». */
export type EffectTheme = Exclude<Theme, 'contrast'>;
export const hasEffects = (theme: Theme): theme is EffectTheme => theme !== 'contrast';
/** Сколько держать палец, чтобы поставить флаг, мс. */
export type Hold = 'short' | 'normal' | 'long';
export const HOLD_MS: Readonly<Record<Hold, number>> = { short: 250, normal: 350, long: 650 };
export const HOLDS = Object.keys(HOLD_MS) as Hold[];

export interface Settings {
  sound: boolean;
  music: Track | 'off';
  vibration: boolean;
  showTimer: boolean;
  reduceMotion: boolean;
  language: Language;
  theme: Theme;
  hold: Hold;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  sound: true,
  music: 'clock',
  vibration: true,
  showTimer: true,
  reduceMotion: false,
  language: 'auto',
  theme: 'dark',
  hold: 'normal',
};

/** Каждое поле проверяется отдельно: одно испорченное значение не сбрасывает остальные. */
export function parseSettings(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const bool = (key: 'sound' | 'vibration' | 'showTimer' | 'reduceMotion') =>
    typeof s[key] === 'boolean' ? (s[key] as boolean) : DEFAULT_SETTINGS[key];
  const language = s.language;
  return {
    sound: bool('sound'),
    music: s.music === 'off' ? 'off' : (TRACKS.find((v) => v === s.music) ?? DEFAULT_SETTINGS.music),
    vibration: bool('vibration'),
    showTimer: bool('showTimer'),
    reduceMotion: bool('reduceMotion'),
    language: language === 'ru' || language === 'en' ? language : 'auto',
    theme: THEMES.find((v) => v === s.theme) ?? DEFAULT_SETTINGS.theme,
    hold: HOLDS.find((v) => v === s.hold) ?? DEFAULT_SETTINGS.hold,
  };
}
