import type { Strings } from '../i18n';
import { ALPHABET, KEY_ROWS, type Lang } from '../words';
import { h } from './dom';
import { attachGestures } from './gestures';

/** Буквы по алфавиту: искать легче, а клавиши шире, чем на обычной клавиатуре. */
export class Keyboard {
  readonly element: HTMLElement;
  readonly cancelGesture: () => void;
  private readonly keys: HTMLButtonElement[];

  constructor(private readonly text: Strings, lang: Lang, tap: (letter: string) => void) {
    const letters = [...ALPHABET[lang]];
    this.keys = letters.map((letter, i) => h('button', { class: 'key', 'data-cell': i }, h('span', {}, letter)));
    let from = 0;
    const rows = KEY_ROWS[lang].map((size) => {
      const row = h('div', { class: 'keys' }, ...this.keys.slice(from, from + size));
      from += size;
      return row;
    });
    this.element = h('div', { class: `keyboard keys-${lang}`, role: 'group', 'aria-label': text.keyboard }, ...rows);
    this.cancelGesture = attachGestures(this.element, (cell) => tap(letters[cell]!));
  }

  render(found: readonly string[], missed: readonly string[]): void {
    const { text: t } = this;
    for (const key of this.keys) {
      const letter = key.textContent!;
      const [hit, miss] = [found.includes(letter), missed.includes(letter)];
      key.classList.toggle('hit', hit);
      key.classList.toggle('miss', miss);
      key.setAttribute('aria-disabled', String(hit || miss));
      key.setAttribute('aria-label', hit ? `${letter}, ${t.inWord}` : miss ? `${letter}, ${t.notInWord}` : letter);
    }
  }
}
