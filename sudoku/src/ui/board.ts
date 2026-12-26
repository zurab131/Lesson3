import { adjacentMines, isFinished, type Game } from '../engine/game';
import type { Strings } from '../i18n';
import { clear, h } from './dom';
import { attachGestures, type GestureHandlers } from './gestures';
import { digit, icon } from './icons';

type Look = 'hidden' | 'flag' | 'mine' | 'exploded' | 'wrong' | `open-${number}`;

function lookOf(game: Game, cell: number): Look {
  if (cell === game.explodedCell) return 'exploded';
  if (game.revealed.has(cell)) return `open-${adjacentMines(game, cell)}`;
  const flagged = game.flagged.has(cell);
  if (isFinished(game)) {
    const mine = game.mines!.has(cell);
    if (mine) return flagged || game.status === 'won' ? 'flag' : 'mine';
    if (flagged) return 'wrong';
  }
  return flagged ? 'flag' : 'hidden';
}

export class BoardView {
  readonly element: HTMLElement;
  /** Прерывает начатое касание, например при уходе в паузу. */
  readonly cancelGesture: () => void;
  private readonly cells: HTMLElement[] = [];
  private readonly looks: Look[] = [];

  constructor(
    private readonly width: number,
    height: number,
    private readonly text: Strings,
    handlers: GestureHandlers,
    private readonly slowWave = false,
  ) {
    this.element = h('div', { class: 'board', role: 'group', 'aria-label': text.board });
    this.element.style.setProperty('--columns', String(width));
    for (let cell = 0; cell < width * height; cell++) {
      const element = h('button', { type: 'button', class: 'cell', 'data-cell': cell });
      this.cells.push(element);
      this.element.append(element);
    }
    this.cancelGesture = attachGestures(this.element, handlers);
  }

  /** Перерисовывает только изменившиеся клетки. origin задаёт центр волны. */
  render(game: Game, origin: number | null = null): void {
    this.cells.forEach((element, cell) => {
      const look = lookOf(game, cell);
      if (look === this.looks[cell]) return;
      this.looks[cell] = look;
      const count = look.startsWith('open-') ? Number(look.slice(5)) : null;
      element.className = `cell ${count === null ? look : 'open'}`;
      if (origin !== null) {
        element.classList.add('fresh');
        element.style.setProperty('--delay', `${this.delay(origin, cell)}ms`);
      }
      clear(element);
      if (count) element.append(digit(count));
      if (look === 'flag') element.append(icon('flag'));
      if (look === 'mine' || look === 'exploded') element.append(icon('mine'));
      if (look === 'wrong') element.append(icon('flag'), icon('cross'));
      element.setAttribute('aria-label', this.label(cell, look, count));
    });
  }

  /** Когда волна от origin дойдёт до клетки. Со спецэффектами она идёт медленнее, чтобы её было видно. */
  delay(origin: number, cell: number): number {
    const distance = this.distance(origin, cell);
    return this.slowWave ? Math.min(560, distance * 55) : Math.min(140, distance * 20);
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

  /** Клетки вокруг взрыва мягко отодвигаются и возвращаются. */
  push(origin: number): void {
    this.cells.forEach((element, cell) => {
      const dx = (cell % this.width) - (origin % this.width);
      const dy = Math.floor(cell / this.width) - Math.floor(origin / this.width);
      const far = Math.hypot(dx, dy);
      if (far === 0 || far > 4.5) return;
      const shift = (4.8 - far) * 2.6;
      element.animate(
        [
          { transform: 'none' },
          { transform: `translate(${(dx / far) * shift}px, ${(dy / far) * shift}px) scale(0.94)`, offset: 0.28 },
          { transform: 'none' },
        ],
        { duration: 1000, delay: far * 45, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
      );
    });
  }

  /** Подсказка: цифры, на которые смотреть, и клетки, о которых сделан вывод. */
  highlight(sources: readonly number[], targets: readonly number[] = []): void {
    this.cells.forEach((element, cell) => {
      element.classList.toggle('look', sources.includes(cell));
      element.classList.toggle('target', targets.includes(cell));
    });
    this.element.classList.toggle('hinting', sources.length + targets.length > 0);
  }

  private distance(a: number, b: number): number {
    const dx = (a % this.width) - (b % this.width);
    const dy = Math.floor(a / this.width) - Math.floor(b / this.width);
    return Math.max(Math.abs(dx), Math.abs(dy));
  }

  private label(cell: number, look: Look, count: number | null): string {
    const t = this.text;
    const names: Record<string, string> = {
      hidden: t.cellHidden,
      flag: t.cellFlag,
      mine: t.cellMine,
      exploded: t.cellExploded,
      wrong: t.cellWrong,
    };
    const state = count === null ? names[look] : count === 0 ? t.cellEmpty : String(count);
    const row = Math.floor(cell / this.width) + 1;
    return `${state}, ${t.row} ${row}, ${t.column} ${(cell % this.width) + 1}`;
  }
}
