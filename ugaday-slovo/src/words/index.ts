import { EN } from './en';
import { RU } from './ru';

/** Язык слов. Русская и английская части составлены отдельно, это не перевод. */
export type Lang = 'ru' | 'en';
export const THEMES_OF_WORDS = ['animals', 'food', 'home', 'jobs', 'nature', 'city', 'fun', 'travel'] as const;
export type WordTheme = (typeof THEMES_OF_WORDS)[number];

export interface Entry {
  word: string;
  theme: WordTheme;
  /** Туманная подсказка: видна сразу. */
  foggy: string;
  /** Точная подсказка: её открывает «Совет», а после партии видят все. */
  exact: string;
}

const read = (book: Readonly<Record<string, string>>): ReadonlyMap<string, Entry> =>
  new Map(
    THEMES_OF_WORDS.flatMap((theme) =>
      book[theme]!.trim().split('\n').map((line): [string, Entry] => {
        const [word, foggy, exact] = line.split('|') as [string, string, string];
        return [word, { word, theme, foggy, exact }];
      }),
    ),
  );

export const WORDS: Readonly<Record<Lang, ReadonlyMap<string, Entry>>> = { ru: read(RU), en: read(EN) };
export const entryOf = (lang: Lang, word: string): Entry => WORDS[lang].get(word)!;

/** Буквы на клавишах, по алфавиту. Ё и Е — одна буква. */
export const ALPHABET: Readonly<Record<Lang, string>> = {
  ru: 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',
  en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
};
/** Сколько клавиш в каждом ряду: так они шире, чем на обычной клавиатуре. */
export const KEY_ROWS: Readonly<Record<Lang, readonly number[]>> = { ru: [8, 8, 8, 8], en: [7, 7, 6, 6] };
