import { TRACKS, type Track } from '../platform/score';

export type Language = 'auto' | 'ru' | 'en';

/**
 * light — пиксельный «Утренний верстак», contrast — без рисунков, с резкими границами.
 * Два мягких, с объёмом: dark — «Вечерняя мастерская», soft — «Мятный чай».
 */
export type Theme = 'light' | 'dark' | 'contrast' | 'soft';
export const THEMES: readonly Theme[] = ['dark', 'light', 'soft', 'contrast'];
export const isSoft = (theme: Theme): theme is 'dark' | 'soft' => theme === 'dark' || theme === 'soft';
/** Где есть блёстки: везде, кроме строгого «Контрастного». */
export type EffectTheme = Exclude<Theme, 'contrast'>;
export const hasEffects = (theme: Theme): theme is EffectTheme => theme !== 'contrast';
/** Сколько держать палец, чтобы закрепить цифру, мс. */
export type Hold = 'short' | 'normal' | 'long';
export const HOLD_MS: Readonly<Record<Hold, number>> = { short: 250, normal: 350, long: 650 };
export const HOLDS = Object.keys(HOLD_MS) as Hold[];

export interface Settings {
  sound: boolean;
  vibration: boolean;
  showTimer: boolean;
  reduceMotion: boolean;
  /** Подсвечивать ряд, столбец, блок и такие же цифры. */
  highlight: boolean;
  /** Отмечать ошибки в задаче дня. */
  showErrors: boolean;
  music: Track | 'off';
  language: Language;
  theme: Theme;
  hold: Hold;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  sound: true,
  vibration: true,
  showTimer: true,
  reduceMotion: false,
  highlight: true,
  showErrors: true,
  music: 'pendulum',
  language: 'auto',
  theme: 'dark',
  hold: 'normal',
};

/** Каждое поле проверяется отдельно: одно испорченное значение не сбрасывает остальные. */
export function parseSettings(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const bool = (key: 'sound' | 'vibration' | 'showTimer' | 'reduceMotion' | 'highlight' | 'showErrors') =>
    typeof s[key] === 'boolean' ? (s[key] as boolean) : DEFAULT_SETTINGS[key];
  const language = s.language;
  // До 0.2.0 музыки не было. Кто выключил звук, тому она сама не заиграет.
  const music = s.music === undefined && s.sound === false ? 'off' : DEFAULT_SETTINGS.music;
  return {
    sound: bool('sound'),
    vibration: bool('vibration'),
    showTimer: bool('showTimer'),
    reduceMotion: bool('reduceMotion'),
    highlight: bool('highlight'),
    showErrors: bool('showErrors'),
    music: s.music === 'off' ? 'off' : (TRACKS.find((v) => v === s.music) ?? music),
    language: language === 'ru' || language === 'en' ? language : 'auto',
    theme: THEMES.find((v) => v === s.theme) ?? DEFAULT_SETTINGS.theme,
    hold: HOLDS.find((v) => v === s.hold) ?? DEFAULT_SETTINGS.hold,
  };
}
