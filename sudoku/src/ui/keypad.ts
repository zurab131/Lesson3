import { digitsLeft, type Game } from '../engine/game';
import type { Strings } from '../i18n';
import { h } from './dom';
import { attachGestures } from './gestures';
import { digit, icon } from './icons';

export type Key = { type: 'digit'; digit: number } | { type: 'erase' | 'notes' | 'hint' };

const ERASE = 10;
const NOTES = 11;
const HINT = 12;

interface KeypadHandlers {
  press(key: Key): void;
  /** Долгое нажатие на цифру закрепляет её. */
  hold(digit: number): void;
  holdMs: number;
}

const keyOf = (index: number): Key =>
  index === ERASE ? { type: 'erase' } : index === NOTES ? { type: 'notes' } : index === HINT ? { type: 'hint' } : { type: 'digit', digit: index };

/** Два ряда крупных клавиш под большим пальцем: цифры, «Стереть», «Заметки», «Совет». */
export class Keypad {
  readonly element: HTMLElement;
  readonly cancelGesture: () => void;
  private readonly digits: { key: HTMLElement; count: HTMLElement; check: Element }[] = [];
  private readonly notes: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly hintCount = h('small', {});
  private readonly hintAd = icon('play');

  constructor(size: number, private readonly text: Strings, on: KeypadHandlers) {
    this.element = h('div', { class: `keypad keys-${size}`, role: 'group', 'aria-label': text.keypad });
    for (let n = 1; n <= size; n++) {
      const count = h('small', {});
      const check = icon('check');
      const key = h('button', { type: 'button', class: 'key number', 'data-key': n }, digit(n, true), count, check);
      this.digits.push({ key, count, check });
      this.element.append(key);
    }
    const tool = (index: number, name: 'erase' | 'pencil' | 'bulb', label: string, extra = '') =>
      h('button', { type: 'button', class: `key tool ${extra}`, 'data-key': index }, icon(name), h('span', {}, label));
    this.notes = tool(NOTES, 'pencil', text.notes);
    this.hint = tool(HINT, 'bulb', text.hint, 'hint-key');
    this.hint.append(this.hintCount, this.hintAd);
    this.element.append(tool(ERASE, 'erase', text.erase), this.notes, this.hint);
    this.cancelGesture = attachGestures(
      this.element,
      {
        tap: (index) => on.press(keyOf(index)),
        longPress: (index) => (index <= size ? on.hold(index) : on.press(keyOf(index))),
        holdMs: on.holdMs,
      },
      'key',
    );
  }

  render(game: Game, locked: number | null, notes: boolean, hints: number): void {
    const t = this.text;
    this.digits.forEach(({ key, count, check }, i) => {
      const n = i + 1;
      const left = digitsLeft(game, n);
      const isLocked = locked === n;
      key.classList.toggle('locked', isLocked);
      key.classList.toggle('done', left === 0);
      count.textContent = left ? String(left) : '';
      check.classList.toggle('shown', left === 0);
      key.setAttribute('aria-pressed', String(isLocked));
      key.setAttribute('aria-label', `${n}, ${left ? `${t.left} ${left}` : t.digitDone}${isLocked ? `, ${t.locked}` : ''}`);
    });
    this.element.classList.toggle('noting', notes);
    this.notes.setAttribute('aria-pressed', String(notes));
    this.hintCount.textContent = hints > 0 ? String(hints) : '';
    this.hintAd.classList.toggle('shown', hints <= 0);
    this.hint.setAttribute('aria-label', `${t.hint}, ${hints > 0 ? `${t.left} ${hints}` : t.forAd}`);
  }
}
