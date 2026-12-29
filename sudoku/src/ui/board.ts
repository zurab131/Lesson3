import { isGiven, showsWrong, type Game } from '../engine/game';
import { boxOf, columnOf, rowOf, type Shape } from '../engine/grid';
import type { Strings } from '../i18n';
import { clear, h } from './dom';
import { attachGestures, type GestureHandlers } from './gestures';
import { digit, notes } from './icons';

export interface Focus {
  selected: number | null;
  /** Такие цифры подсвечиваются на всём поле. */
  digit: number;
  /** Подсвечивать ли ряд, столбец, блок и такие же цифры. */
  around: boolean;
}

export class BoardView {
  readonly element: HTMLElement;
  /** Прерывает начатое касание, например при уходе в паузу. */
  readonly cancelGesture: () => void;
  private readonly cells: HTMLElement[] = [];
  private readonly drawn: string[] = [];

  constructor(private readonly shape: Shape, private readonly text: Strings, handlers: GestureHandlers) {
    this.element = h('div', { class: `board size-${shape.size}`, role: 'group', 'aria-label': text.board });
    this.element.style.setProperty('--columns', String(shape.size));
    for (let cell = 0; cell < shape.size ** 2; cell++) {
      const element = h('button', { type: 'button', class: 'cell', 'data-cell': cell });
      this.cells.push(element);
      this.element.append(element);
    }
    this.cancelGesture = attachGestures(this.element, handlers);
  }

  /** Перерисовывает только изменившиеся клетки. */
  render(game: Game, focus: Focus): void {
    this.cells.forEach((element, cell) => {
      const value = game.values[cell]!;
      const mask = game.notes[cell]!;
      const given = isGiven(game, cell);
      const wrong = showsWrong(game, cell);
      const look = `${value}.${mask}.${given}.${wrong}`;
      element.className = `cell${this.edges(cell)}${given ? ' given' : value ? ' own' : ''}${wrong ? ' wrong' : ''}${this.light(cell, value, focus)}`;
      element.setAttribute('aria-pressed', String(cell === focus.selected));
      if (look === this.drawn[cell]) return;
      this.drawn[cell] = look;
      clear(element);
      if (value) element.append(digit(value, given));
      else if (mask) element.append(notes(mask, this.shape.size));
      if (wrong) element.append(h('i', { class: 'wavy' }));
      element.setAttribute('aria-label', this.label(cell, value, mask, given, wrong));
    });
  }

  private edges(cell: number): string {
    const { size, boxWidth, boxHeight } = this.shape;
    const [x, y] = [columnOf(this.shape, cell) + 1, rowOf(this.shape, cell) + 1];
    return (x < size && x % boxWidth === 0 ? ' right' : '') + (y < size && y % boxHeight === 0 ? ' bottom' : '');
  }

  private light(cell: number, value: number, { selected, digit: same, around }: Focus): string {
    if (cell === selected) return ' selected';
    if (!around) return '';
    if (value && value === same) return ' same';
    if (selected === null) return '';
    const { shape } = this;
    const near =
      rowOf(shape, cell) === rowOf(shape, selected) ||
      columnOf(shape, cell) === columnOf(shape, selected) ||
      boxOf(shape, cell) === boxOf(shape, selected);
    return near ? ' near' : '';
  }

  /** Когда волна от origin дойдёт до клетки, мс. */
  delay(origin: number, cell: number): number {
    const { shape } = this;
    const far = Math.hypot(columnOf(shape, cell) - columnOf(shape, origin), rowOf(shape, cell) - rowOf(shape, origin));
    return Math.round(Math.min(480, far * 60));
  }

  /** Клетки по очереди чуть приподнимаются и светлеют. */
  wave(cells: readonly number[], origin: number, light: number): void {
    for (const cell of cells) {
      this.cells[cell]!.animate(
        [
          { transform: 'none', filter: 'none' },
          { transform: 'scale(1.09)', filter: `brightness(${light})`, offset: 0.4 },
          { transform: 'none', filter: 'none' },
        ],
        { duration: 460, delay: this.delay(origin, cell), easing: 'ease-in-out' },
      );
    }
  }

  /** Поставленная цифра мягко встаёт на место. */
  settle(cell: number): void {
    this.cells[cell]!.firstElementChild?.animate(
      [{ transform: 'scale(1.35)', opacity: 0.4 }, { transform: 'none', opacity: 1 }],
      { duration: 110, easing: 'ease-out' },
    );
  }

  /** Середина клетки относительно указанного предка. */
  center(cell: number, host: HTMLElement): { x: number; y: number } {
    const box = this.cells[cell]!.getBoundingClientRect();
    const base = host.getBoundingClientRect();
    return { x: box.left - base.left + box.width / 2, y: box.top - base.top + box.height / 2 };
  }

  get cellSize(): number {
    return this.cells[0]!.offsetWidth;
  }

  /** Совет: область, на которую смотреть, причины, клетка, о которой вывод, и клетки, откуда цифры исключены. */
  highlight(area: readonly number[], reasons: readonly number[] = [], target: number | null = null, cut: readonly number[] = []): void {
    this.cells.forEach((element, cell) => {
      element.classList.toggle('area', area.includes(cell));
      element.classList.toggle('look', reasons.includes(cell));
      element.classList.toggle('target', cell === target);
      element.classList.toggle('cut', cut.includes(cell));
    });
    this.element.classList.toggle('hinting', area.length + reasons.length > 0 || target !== null);
  }

  private label(cell: number, value: number, mask: number, given: boolean, wrong: boolean): string {
    const t = this.text;
    const marks = Array.from({ length: this.shape.size }, (_, i) => i + 1).filter((n) => mask & (1 << n));
    const content = value
      ? `${value}, ${wrong ? t.cellWrong : given ? t.cellGiven : t.cellOwn}`
      : marks.length > 0
        ? `${t.cellNotes} ${marks.join(', ')}`
        : t.cellEmpty;
    return `${t.row} ${rowOf(this.shape, cell) + 1}, ${t.column} ${columnOf(this.shape, cell) + 1}: ${content}`;
  }
}
