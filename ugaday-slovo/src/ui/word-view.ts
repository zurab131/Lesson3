import type { Strings } from '../i18n';
import { clear, h } from './dom';

/** Шире клетка уже не удобнее, а уже этой буква становится мелкой. */
const [MAX_SLOT, MIN_SLOT, GAP] = [50, 20, 4];

/** Клетки слова. Для программы чтения с экрана это одна фраза: какие буквы известны. */
export class WordView {
  readonly element = h('div', { class: 'word', role: 'img' });
  private known = new Set<string>();
  private started = false;

  constructor(private readonly text: Strings, private readonly word: string) {}

  /** revealed — партия окончена, буквы показаны все. */
  render(found: readonly string[], revealed: boolean, calm: boolean): void {
    clear(this.element);
    const { text: t, word } = this;
    for (const letter of word) {
      const open = found.includes(letter);
      const fresh = this.started && open && !this.known.has(letter) && !calm;
      const kind = open ? 'open' : revealed ? 'late' : 'hidden';
      this.element.append(h('span', { class: `slot ${kind}${fresh ? ' fresh' : ''}` }, h('b', {}, open || revealed ? letter : '')));
    }
    const spoken = [...word].map((letter) => (found.includes(letter) || revealed ? letter : t.hiddenLetter)).join(', ');
    this.element.setAttribute('aria-label', `${t.word}: ${spoken}`);
    this.known = new Set(found);
    this.started = true;
  }

  layout(width: number): void {
    const { length } = this.word;
    const slot = Math.max(MIN_SLOT, Math.min(MAX_SLOT, Math.floor((width - GAP * (length - 1)) / length)));
    this.element.style.setProperty('--slot', `${slot}px`);
  }

  /** Середины клеток с этой буквой в координатах экрана игры. */
  centers(letter: string, host: HTMLElement): { x: number; y: number }[] {
    const base = host.getBoundingClientRect();
    return [...this.element.children].flatMap((slot, i) => {
      if (this.word[i] !== letter) return [];
      const box = slot.getBoundingClientRect();
      return [{ x: box.left - base.left + box.width / 2, y: box.top - base.top + box.height / 2 }];
    });
  }
}
