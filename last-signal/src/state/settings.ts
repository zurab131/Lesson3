import { TRACKS, type Track } from '../platform/music';

export type Language = 'auto' | 'ru' | 'en';

/**
 * dark — «Ночной эфир», soft — «Северный рассвет», light — пиксельный «Вахтенный журнал»,
 * contrast — без рисунков и сияния, с резкими границами и знаками на линиях.
 */
export type Theme = 'dark' | 'light' | 'soft' | 'contrast';
export const THEMES: readonly Theme[] = ['dark', 'light', 'soft', 'contrast'];
export type SceneTheme = Exclude<Theme, 'contrast'>;
export const hasScenes = (theme: Theme): theme is SceneTheme => theme !== 'contrast';

export interface Settings {
  sound: boolean;
  music: Track | 'off';
  vibration: boolean;
  showTimer: boolean;
  reduceMotion: boolean;
  /** Знаки не только на станциях, но и на линиях. */
  signs: boolean;
  language: Language;
  theme: Theme;
}
const SWITCHES = ['sound', 'vibration', 'showTimer', 'reduceMotion', 'signs'] as const;
export type Switch = (typeof SWITCHES)[number];

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  sound: true,
  music: 'lighthouse',
  vibration: true,
  showTimer: true,
  reduceMotion: false,
  signs: false,
  language: 'auto',
  theme: 'dark',
};

/** Каждое поле проверяется отдельно: одно испорченное значение не сбрасывает остальные. */
export function parseSettings(raw: unknown): Settings {
  const s = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const result: Settings = { ...DEFAULT_SETTINGS };
  for (const key of SWITCHES) if (typeof s[key] === 'boolean') result[key] = s[key];
  result.music = s.music === 'off' ? 'off' : (TRACKS.find((v) => v === s.music) ?? DEFAULT_SETTINGS.music);
  result.language = s.language === 'ru' || s.language === 'en' ? s.language : 'auto';
  result.theme = THEMES.find((v) => v === s.theme) ?? DEFAULT_SETTINGS.theme;
  return result;
}
