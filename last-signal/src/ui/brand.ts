import { GAME, MARK, WORD } from '../art/brand';
import { h } from './dom';

function drawing(className: string, box: string, body: string): Element {
  const holder = document.createElement('div');
  holder.innerHTML = `<svg class="${className}" viewBox="${box}" aria-hidden="true">${body}</svg>`;
  return holder.firstElementChild!;
}

export const mark = (): Element => drawing('mark', '0 0 512 512', MARK);
export const word = (): Element => {
  const svg = drawing('word', '0 0 400 84', WORD);
  svg.setAttribute('aria-label', 'GRIDMORO');
  svg.setAttribute('role', 'img');
  svg.removeAttribute('aria-hidden');
  return svg;
};
/** Иконка игры. Углы скругляем сами: в исходнике она квадратная, как просит магазин. */
export const gameIcon = (): Element =>
  drawing('game-icon', '0 0 512 512', `<clipPath id="corner"><rect width="512" height="512" rx="112"/></clipPath><g clip-path="url(#corner)">${GAME}</g>`);

/** Цвет «тёплая бумага»: на нём стоит заставка. */
export const PAPER = '#f7f1e5';
/** Две секунды — решение владельца 27.12.2026. Знак до 180 мс, игра до 550 мс, дальше покой. */
const INTRO_MS = 2000;

/** Фирменный занавес поверх игры: заставка при входе. */
export class Curtain {
  private readonly element = h('div', { class: 'curtain splash wait' });
  private readonly brand = h('div', { class: 'brand' });
  private timer = 0;
  private done: (() => void) | null = null;
  /** Коснулись, пока игра ещё загружалась: заставка уйдёт, как только меню готово. */
  private hurried = false;

  constructor() {
    const name = word();
    name.setAttribute('aria-hidden', 'true');
    this.brand.append(mark(), name, h('span', { class: 'sr' }, 'GRIDMORO'));
    this.element.append(this.brand);
    this.element.addEventListener('click', () => this.close());
    document.body.append(this.element);
  }

  /** Показывает короткую заставку. Меню под ней уже готово; касание убирает её сразу. */
  intro(title: string, still: boolean, done: () => void): void {
    this.done = done;
    if (this.hurried) {
      this.close();
      return;
    }
    this.fill(title);
    this.element.className = `curtain splash ${still ? 'still' : 'moving'}`;
    this.timer = window.setTimeout(() => this.close(), INTRO_MS);
  }

  close(): void {
    if (!this.done) {
      this.hurried = true;
      return;
    }
    window.clearTimeout(this.timer);
    this.element.remove();
    const { done } = this;
    this.done = null;
    done();
  }

  private fill(title: string): void {
    this.element.prepend(h('div', { class: 'subject' }, gameIcon(), h('strong', {}, title)));
  }
}
