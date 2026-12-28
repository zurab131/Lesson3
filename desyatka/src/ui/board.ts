import { drawing } from '../art/drawings';
import { COLUMNS, columnOf, linkOf, rowOf, suits, type Board } from '../engine/game';
import type { Strings } from '../i18n';
import { h } from './dom';
import { attachGestures } from './gestures';
import { digit } from './icons';

export interface Focus {
  selected: number | null;
  /** Отмечать ли числа, которые подходят к выбранному. */
  mates: boolean;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Меньше рядов лист не бывает: рисунку под числами нужно место, а поле не прыгает. */
const MIN_ROWS = 6;
/** Во сколько раз клетка выше своей ширины. */
export const ROW_RATIO = 1.2;

export class BoardView {
  readonly element: HTMLElement;
  /** Прерывает начатое касание, например при уходе в паузу. */
  readonly cancelGesture: () => void;
  private readonly cells: HTMLElement[] = [];
  private readonly drawn: number[] = [];

  constructor(private readonly text: Strings, picture: number, tap: (cell: number) => void) {
    this.element = h('div', { class: 'board', role: 'group', 'aria-label': text.board }, h('div', { class: 'page-art' }));
    this.element.firstElementChild!.append(drawing(picture));
    this.cancelGesture = attachGestures(this.element, tap);
  }

  /** Перерисовывает только изменившиеся клетки. Новые числа добавляются в конец, прежние стоят на местах. */
  render(board: Board, { selected, mates }: Focus): void {
    while (this.cells.length > board.length) {
      this.cells.pop()!.remove();
      this.drawn.pop();
    }
    const chosen = selected === null ? 0 : board[selected]!;
    board.forEach((value, cell) => {
      let element = this.cells[cell];
      if (!element) {
        element = h('button', { type: 'button', 'data-cell': cell });
        this.cells.push(element);
        this.element.append(element);
      }
      const mate = mates && cell !== selected && suits(value, chosen);
      element.className = `cell${value ? '' : ' gone'}${cell === selected ? ' selected' : ''}${mate ? ' mate' : ''}`;
      element.setAttribute('aria-pressed', String(cell === selected));
      if (this.drawn[cell] === value) return;
      this.drawn[cell] = value;
      element.textContent = '';
      if (value) element.append(digit(value));
      element.tabIndex = value ? 0 : -1;
      element.setAttribute('aria-disabled', String(!value));
      const { row, column, cellEmpty } = this.text;
      element.setAttribute('aria-label', `${row} ${rowOf(cell) + 1}, ${column} ${columnOf(cell) + 1}: ${value || cellEmpty}`);
    });
    this.element.style.setProperty('--rows', String(Math.max(MIN_ROWS, Math.ceil(board.length / COLUMNS))));
  }

  /** Карандаш соединяет пару, числа бледнеют. Зовётся до перерисовки, следующему ходу не мешает. */
  strike(board: Board, a: number, b: number): void {
    const [from, to] = [Math.min(a, b), Math.max(a, b)];
    const link = linkOf(board, from, to);
    if (!link) return;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'strike');
    svg.setAttribute('viewBox', `0 0 ${COLUMNS} ${Math.max(MIN_ROWS, Math.ceil(board.length / COLUMNS)) * ROW_RATIO}`);
    svg.setAttribute('aria-hidden', 'true');
    const at = (cell: number) => [columnOf(cell) + 0.5, (rowOf(cell) + 0.5) * ROW_RATIO] as const;
    const [[x1, y1], [x2, y2]] = [at(from), at(to)];
    // На новый ряд линия переходит через край листа.
    const lines = link.way === 'wrap' ? [[x1, y1, COLUMNS, y1], [0, y2, x2, y2]] : [[x1, y1, x2, y2]];
    for (const [ax, ay, bx, by] of lines) {
      const line = document.createElementNS(SVG, 'path');
      line.setAttribute('d', `M${ax} ${ay}L${bx} ${by}`);
      line.setAttribute('pathLength', '1');
      svg.append(line);
    }
    const ghosts = [from, to].map((cell) => {
      const ghost = h('i', { class: 'ghost', style: `left:${columnOf(cell) * (100 / COLUMNS)}%;top:calc(${rowOf(cell)} * var(--row))` }, digit(board[cell]!));
      return ghost;
    });
    this.element.append(svg, ...ghosts);
    window.setTimeout(() => [svg, ...ghosts].forEach((e) => e.remove()), 620);
  }

  /** Подсказка, что пара не подошла: число чуть качнётся. */
  shake(cell: number): void {
    this.cells[cell]?.firstElementChild?.animate(
      [{ transform: 'none' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'none' }],
      { duration: 180 },
    );
  }

  /** Новые числа по очереди проступают на листе. */
  arrive(from: number): void {
    this.cells.slice(from).forEach((cell, i) =>
      cell.firstElementChild?.animate([{ opacity: 0, transform: 'scale(1.3)' }, { opacity: 1, transform: 'none' }], {
        duration: 160,
        delay: Math.min(500, i * 22),
        fill: 'backwards',
        easing: 'ease-out',
      }),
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

  /** Большое поле прокручивается так, чтобы клетки были видны. */
  reveal(cells: readonly number[], calm: boolean): void {
    const host = this.element.parentElement;
    if (!host || cells.length === 0) return;
    const boxes = cells.map((cell) => this.cells[cell]!);
    const top = Math.min(...boxes.map((e) => e.offsetTop));
    const bottom = Math.max(...boxes.map((e) => e.offsetTop + e.offsetHeight));
    const base = this.element.offsetTop - host.offsetTop;
    const [from, to] = [host.scrollTop, host.scrollTop + host.clientHeight];
    if (top + base >= from && bottom + base <= to) return;
    const goal = top + base < from ? top + base - 12 : bottom + base - host.clientHeight + 12;
    host.scrollTo({ top: goal, behavior: calm ? 'auto' : 'smooth' });
  }

  /** Совет: где смотреть, сама пара и пустые клетки между ними. */
  highlight(area: readonly number[], pair: readonly number[] = [], between: readonly number[] = []): void {
    this.cells.forEach((element, cell) => {
      element.classList.toggle('area', area.includes(cell));
      element.classList.toggle('target', pair.includes(cell));
      element.classList.toggle('between', between.includes(cell));
    });
    this.element.classList.toggle('hinting', area.length + pair.length > 0);
  }
}
