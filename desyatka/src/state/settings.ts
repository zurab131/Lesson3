import { TRACKS, type Track } from '../platform/music';

export type Language = 'auto' | 'ru' | 'en';

/**
 * light — пиксельная «Школьная тетрадь», contrast — без рисунков, с резкими границами.
 * Два мягких, с объёмом: dark — «Вечер за столом», soft — «Розовый ластик».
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
  /** Отмечать числа, которые подходят к выбранному. */
  highlight: boolean;
  language: Language;
  theme: Theme;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  sound: true,
  music: 'pencil',
  vibration: true,
  showTimer: true,
  reduceMotion: false,
  highlight: true,
  language: 'auto',
  theme: 'dark',
};

/** Каждое поле проверяется отдельно: одно испорченное значение не сбрасывает остальные. */
export function parseSettings(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const bool = (key: 'sound' | 'vibration' | 'showTimer' | 'reduceMotion' | 'highlight') =>
    typeof s[key] === 'boolean' ? (s[key] as boolean) : DEFAULT_SETTINGS[key];
  const language = s.language;
  return {
    sound: bool('sound'),
    music: s.music === 'off' ? 'off' : (TRACKS.find((v) => v === s.music) ?? 'pencil'),
    vibration: bool('vibration'),
    showTimer: bool('showTimer'),
    reduceMotion: bool('reduceMotion'),
    highlight: bool('highlight'),
    language: language === 'ru' || language === 'en' ? language : 'auto',
    theme: THEMES.find((v) => v === s.theme) ?? DEFAULT_SETTINGS.theme,
  };
}
