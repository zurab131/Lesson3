import { TRACKS, type Track } from '../platform/music';

export type Language = 'auto' | 'ru' | 'en';

/**
 * light — пиксельная «Морская карта», contrast — без рисунков, с резкими границами.
 * Два мягких, с объёмом: dark — «Вечерняя каюта», soft — «Утренний бриз».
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
  showTimer: boolean;
  reduceMotion: boolean;
  /** Первое касание только прицеливается, второе стреляет. */
  aim: boolean;
  music: Track | 'off';
  language: Language;
  theme: Theme;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  sound: true,
  vibration: true,
  showTimer: true,
  reduceMotion: false,
  aim: false,
  music: 'harbour',
  language: 'auto',
  theme: 'dark',
};

/** Каждое поле проверяется отдельно: одно испорченное значение не сбрасывает остальные. */
export function parseSettings(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const bool = (key: 'sound' | 'vibration' | 'showTimer' | 'reduceMotion' | 'aim') =>
    typeof s[key] === 'boolean' ? (s[key] as boolean) : DEFAULT_SETTINGS[key];
  const language = s.language;
  return {
    sound: bool('sound'),
    vibration: bool('vibration'),
    showTimer: bool('showTimer'),
    reduceMotion: bool('reduceMotion'),
    aim: bool('aim'),
    music: s.music === 'off' ? 'off' : (TRACKS.find((v) => v === s.music) ?? DEFAULT_SETTINGS.music),
    language: language === 'ru' || language === 'en' ? language : 'auto',
    theme: THEMES.find((v) => v === s.theme) ?? DEFAULT_SETTINGS.theme,
  };
}
