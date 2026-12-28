import { TRACKS, type Track } from '../platform/music';

export type Language = 'auto' | 'ru' | 'en';

/**
 * light — пиксельный «Двор днём», contrast — без рисунков, с резкими границами.
 * Два мягких, с объёмом: dark — «Летний вечер», soft — «Сирень у крыльца».
 */
export type Theme = 'light' | 'dark' | 'contrast' | 'soft';
export const THEMES: readonly Theme[] = ['dark', 'light', 'soft', 'contrast'];
export const isSoft = (theme: Theme): theme is 'dark' | 'soft' => theme === 'dark' || theme === 'soft';
/** Где есть блёстки: везде, кроме строгого «Контрастного». */
export type EffectTheme = Exclude<Theme, 'contrast'>;
export const hasEffects = (theme: Theme): theme is EffectTheme => theme !== 'contrast';

export interface Settings {
  sound: boolean;
  vibration: boolean;
  music: Track | 'off';
  showTimer: boolean;
  reduceMotion: boolean;
  language: Language;
  theme: Theme;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  sound: true,
  music: 'swing',
  vibration: true,
  showTimer: true,
  reduceMotion: false,
  language: 'auto',
  theme: 'dark',
};

/** Каждое поле проверяется отдельно: одно испорченное значение не сбрасывает остальные. */
export function parseSettings(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const bool = (key: 'sound' | 'vibration' | 'showTimer' | 'reduceMotion') =>
    typeof s[key] === 'boolean' ? (s[key] as boolean) : DEFAULT_SETTINGS[key];
  const language = s.language;
  return {
    sound: bool('sound'),
    music: s.music === 'off' ? 'off' : (TRACKS.find((v) => v === s.music) ?? 'swing'),
    vibration: bool('vibration'),
    showTimer: bool('showTimer'),
    reduceMotion: bool('reduceMotion'),
    language: language === 'ru' || language === 'en' ? language : 'auto',
    theme: THEMES.find((v) => v === s.theme) ?? DEFAULT_SETTINGS.theme,
  };
}
