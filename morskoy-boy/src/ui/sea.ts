import { CELLS, SIZE, type Ship } from '../engine/fleet';
import { Mark } from '../engine/match';
import { cellName, type Strings } from '../i18n';
import { h } from './dom';

const SVG = 'http://www.w3.org/2000/svg';
type ShipStyle = '' | 'found' | 'rest' | 'picked' | 'bad' | 'carried bad' | 'carried';

/** Деревянный кораблик сверху: нос слева, на каждой клетке по надстройке. */
function hull(size: number): string {
  const end = size - 0.12;
  const round = (x: number, r: number) => `M${x - r} 0.5a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const body = `M0.1 0.5Q0.24 0.17 0.62 0.15H${end - 0.16}Q${end} 0.15 ${end} 0.31V0.69Q${end} 0.85 ${end - 0.16} 0.85H0.62Q0.24 0.83 0.1 0.5Z`;
  let deck = round(0.55, 0.13);
  for (let i = 1; i < size; i++) deck += i === size - 1 ? `M${i + 0.28} 0.34h0.36v0.32h-0.36z` : round(i + 0.5, 0.17);
  return `<path class="hull" d="${body}"/><path class="deck" d="${deck}"/>`;
}

export function shipShape({ cell, size, vertical }: Ship, style: ShipStyle = ''): SVGGElement {
  const group = document.createElementNS(SVG, 'g');
  const [x, y] = [cell % SIZE, Math.floor(cell / SIZE)];
  group.setAttribute('class', `ship ${style}`);
  group.setAttribute('transform', vertical ? `translate(${x + 1} ${y}) rotate(90)` : `translate(${x} ${y})`);
  // Строка собрана нашим кодом из чисел, чужого текста в ней нет.
  group.innerHTML = hull(size);
  return group;
}

/** Отдельный кораблик для списка и правил. */
export function shipPicture(size: number, gone = false): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0.08 ${size} 0.84`);
  svg.setAttribute('class', `roster-ship${gone ? ' gone' : ''}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = hull(size);
  return svg;
}

const SHAPES: Record<Mark, string> = {
  [Mark.UNKNOWN]: '',
  [Mark.MISS]: '<circle class="ring" cx="12" cy="12" r="7"/><circle class="drop" cx="12" cy="12" r="3.2"/>',
  [Mark.HIT]: '<circle class="burst" cx="12" cy="12" r="9.4"/><path class="cross" d="M8.4 8.4L15.6 15.6M15.6 8.4L8.4 15.6"/>',
  [Mark.SUNK]: '<path class="cross" d="M7.4 7.4L16.6 16.6M16.6 7.4L7.4 16.6"/>',
  [Mark.CLEAR]: '<circle class="drop" cx="12" cy="12" r="1.8"/>',
};
const NAMES: Record<Mark, string> = { 0: '', 1: 'miss', 2: 'hit', 3: 'sunk', 4: 'clear' };

function markShape(mark: Mark): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = SHAPES[mark];
  return svg;
}
export const markPicture = (mark: Mark): HTMLElement => h('span', { class: `cell ${NAMES[mark]}` }, markShape(mark));

export interface SeaLook {
  marks: readonly Mark[];
  ships: readonly { ship: Ship; style?: ShipStyle }[];
  latest?: number | null;
  aimed?: number | null;
  sent?: number | null;
  /** Куда смотреть по совету. */
  zone?: readonly number[];
}

/** Одно поле 10×10. По `touch` понятно, нажимают ли его клетки. */
export class Sea {
  readonly element: HTMLElement;
  readonly waters: HTMLElement;
  private readonly fleet = document.createElementNS(SVG, 'svg');
  private readonly cells: HTMLElement[] = [];
  private readonly drawn: Mark[] = new Array<Mark>(CELLS).fill(Mark.UNKNOWN);

  constructor(private readonly text: Strings, name: string, touch: boolean, scale: boolean) {
    this.fleet.setAttribute('viewBox', '0 0 10 10');
    this.fleet.setAttribute('class', 'fleet');
    this.fleet.setAttribute('aria-hidden', 'true');
    this.waters = h('div', { class: 'waters', role: touch ? 'group' : 'img', 'aria-label': name });
    this.waters.append(this.fleet);
    for (let cell = 0; cell < CELLS; cell++) {
      const element = touch ? h('button', { type: 'button', 'data-cell': cell, class: 'cell' }) : h('i', { 'data-cell': cell, class: 'cell' });
      // С клавиатуры на поле попадают один раз, дальше ходят стрелками.
      if (touch) element.tabIndex = cell === 0 ? 0 : -1;
      this.cells.push(element);
      this.waters.append(element);
    }
    if (touch) this.waters.addEventListener('keydown', (event) => this.walk(event));
    const labels = (names: readonly string[], className: string) =>
      h('div', { class: `sea-scale ${className}`, 'aria-hidden': 'true' }, ...names.map((n) => h('span', {}, n)));
    this.element = h(
      'div',
      { class: 'sea' },
      scale ? labels([...text.letters], 'sea-letters') : null,
      scale ? labels(Array.from({ length: SIZE }, (_, i) => String(i + 1)), 'sea-numbers') : null,
      this.waters,
    );
  }

  render({ marks, ships, latest = null, aimed = null, sent = null, zone = [] }: SeaLook, fresh: boolean): void {
    this.fleet.textContent = '';
    for (const { ship, style } of ships) this.fleet.append(shipShape(ship, style));
    this.cells.forEach((element, cell) => {
      const mark = marks[cell]!;
      const isNew = this.drawn[cell] !== mark;
      if (isNew) {
        this.drawn[cell] = mark;
        element.textContent = '';
        if (mark !== Mark.UNKNOWN) element.append(markShape(mark));
      }
      element.className = [
        'cell',
        NAMES[mark],
        cell === latest ? 'latest' : '',
        cell === aimed ? 'aimed' : '',
        cell === sent ? 'sent' : '',
        zone.includes(cell) ? 'zone' : '',
        isNew && fresh && mark !== Mark.UNKNOWN ? 'fresh' : '',
      ].filter(Boolean).join(' ');
    });
  }

  /** Подписи клеток для чтения с экрана. */
  describe(words: (cell: number) => string): void {
    this.cells.forEach((element, cell) => {
      const label = `${cellName(this.text, cell)}: ${words(cell)}`;
      if (element.getAttribute('aria-label') !== label) element.setAttribute('aria-label', label);
    });
  }

  setSize(cell: number, label: number): void {
    this.element.style.setProperty('--cell', `${cell}px`);
    this.element.style.setProperty('--label', `${label}px`);
  }

  get cellSize(): number {
    return this.cells[0]!.offsetWidth;
  }

  /** Клетка под точкой экрана. Может оказаться за краем поля. */
  at(x: number, y: number): { row: number; column: number } {
    const box = this.waters.getBoundingClientRect();
    return { row: Math.floor(((y - box.top) / box.height) * SIZE), column: Math.floor(((x - box.left) / box.width) * SIZE) };
  }

  /** Середина клетки относительно указанного предка. */
  center(cell: number, host: HTMLElement): { x: number; y: number } {
    const box = this.cells[cell]!.getBoundingClientRect();
    const base = host.getBoundingClientRect();
    return { x: box.left - base.left + box.width / 2, y: box.top - base.top + box.height / 2 };
  }

  private walk(event: KeyboardEvent): void {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -SIZE, ArrowDown: SIZE }[event.key];
    const from = this.cells.indexOf(event.target as HTMLElement);
    if (!step || from < 0) return;
    event.preventDefault();
    const to = from + step;
    if (to < 0 || to >= CELLS || (Math.abs(step) === 1 && Math.floor(to / SIZE) !== Math.floor(from / SIZE))) return;
    this.cells[from]!.tabIndex = -1;
    this.cells[to]!.tabIndex = 0;
    this.cells[to]!.focus({ preventScroll: true });
  }
}

/** Целое число точек экрана, чтобы линии были ровными. */
export const snap = (size: number): number => {
  const dots = window.devicePixelRatio || 1;
  return Math.floor(size * dots) / dots;
};
