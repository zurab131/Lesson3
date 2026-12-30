import type { Difficulty } from '../levels';
import type { Track } from '../platform/music';
import type { MedalId } from '../state/awards';
import type { Language, Theme } from '../state/settings';
import { en } from './en';
import { ru } from './ru';

/** Две строки: имя и рассказ. */
export type Pair = readonly [string, string];

export interface Strings {
  title: string;
  tagline: string;
  continue: string;
  journey: string;
  daily: string;
  play: string;
  library: string;
  album: string;
  medals: string;
  settings: string;
  help: string;
  stats: string;
  about: string;
  home: string;
  back: string;
  next: string;
  close: string;
  cancel: string;
  start: string;
  daysNow: string;
  damaged: string;
  of: string;

  level: string;
  chapter: string;
  levelDone: string;
  levelClean: string;
  levelLocked: string;
  parts: string;
  difficulties: Record<Difficulty, string>;
  freeHint: string;
  board: string;

  links: string;
  time: string;
  pause: string;
  pausedHint: string;
  restart: string;
  clearAsk: string;
  newGame: string;
  newAsk: string;
  newAskHint: string;
  newYes: string;
  undo: string;
  erase: string;
  hint: string;
  gap: string;

  cell: (row: number, column: number) => string;
  cellEmpty: string;
  cellStation: string;
  cellLine: string;
  cellJoined: string;
  signs: readonly string[];

  won: string;
  levelWon: string;
  dailyWon: string;
  journeyDone: string;
  best: string;
  record: string;
  showField: string;
  showResult: string;
  medalNew: string;
  medalNext: string;

  dailyHint: string;
  dailyPlay: string;
  dailyReplay: string;
  dailyDone: string;
  dailyClean: string;
  today: string;
  monthPrevious: string;
  monthNext: string;
  weekdays: readonly string[];

  albumHint: string;
  pictureHidden: string;
  pictureOpen: string;
  toAlbum: string;

  medalsHint: string;
  medalNames: Record<MedalId, string>;
  tiers: readonly string[];
  medalAll: string;
  speedGoal: string;
  yourBest: string;
  minutes: string;
  hours: string;

  noStats: string;
  statsHint: string;
  played: string;
  wins: string;
  percent: string;
  streak: string;
  reset: string;
  resetAsk: string;
  resetHint: string;
  resetYes: string;

  theme: string;
  themes: Record<Theme, string>;
  language: string;
  languageAuto: string;
  music: string;
  tracks: Record<Track | 'off', string>;
  sound: string;
  vibration: string;
  showTimer: string;
  reduceMotion: string;
  signsOnLines: string;

  helpLines: readonly string[];

  hintLook: string;
  hintWhy: string;
  hintDo: string;
  hintLookWrong: string;
  hintWrong: string;
  hintFix: string;
  hintOne: string;
  hintElse: string;
  hintPlain: string;
  hintNothing: string;
  trouble: { exits: string; crowd: string; loop: string; foreign: string; cut: string };

  chapters: readonly Pair[];
  revivals: readonly Pair[];
  pictures: readonly Pair[];
  radiogram: string;
  finale: readonly Pair[];
  finaleAgain: string;
  toNetwork: string;

  slogan: Pair;
  version: string;
  facts: readonly string[];
  licences: string;
  privacy: string;
  privacyText: readonly string[];
  privacyChange: string;
  adLoading: string;
  adCancel: string;
  /** Метка в итоге: на поле брали совет. */
  withHint: string;
  wrongMove: string;
  wrongAgain: string;
  keep: string;
  takeBack: string;
  /** Дополняет общие слова серии: поле остаётся, но последний ход уходит. */
  wrongBack: string;
  withAd: string;
}

export const dictionaries: Record<'ru' | 'en', Strings> = { ru, en };

export function resolveLanguage(setting: Language, system: readonly string[]): 'ru' | 'en' {
  if (setting !== 'auto') return setting;
  return (system[0] ?? '').toLowerCase().startsWith('ru') ? 'ru' : 'en';
}

/** Дата прописью, например «26 декабря». */
export const formatDay = (date: Date, language: string): string =>
  date.toLocaleDateString(language, { day: 'numeric', month: 'long', timeZone: 'UTC' });
export function formatMonth(date: Date, language: string): string {
  const month = date.toLocaleDateString(language, { month: 'long', timeZone: 'UTC' });
  return `${month[0]!.toUpperCase()}${month.slice(1)} ${date.getUTCFullYear()}`;
}

export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
