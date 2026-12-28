import { wall } from '../art/cabin';
import { cellsOf, CELLS, fits, randomFleet, SIZE, turned, type Fleet, type Ship } from '../engine/fleet';
import { Mark } from '../engine/match';
import type { Random } from '../engine/prng';
import { fill, type Strings } from '../i18n';
import type { Cue } from '../platform/feedback';
import { hasEffects, type Settings } from '../state/settings';
import { h } from './dom';
import { MOVE_TOLERANCE_PX } from './gestures';
import { icon } from './icons';
import { Sea, snap } from './sea';

export interface SetupHandlers {
  back(): void;
  menu: (() => void) | null;
  cue(cue: Cue): void;
  done(fleet: Fleet): void;
}

const LABEL = 18;
const MAX_CELL = 50;
const MESSAGE_MS = 2600;
const EMPTY: readonly Mark[] = new Array<Mark>(CELLS).fill(Mark.UNKNOWN);

interface Drag {
  pointerId: number;
  index: number;
  /** За какую клетку корабля держат. */
  grip: number;
  x: number;
  y: number;
  moved: boolean;
  ship: Ship;
}

/** Расстановка. На поле всегда стоит правильный флот: неудачное движение просто возвращает корабль. */
export class SetupScreen {
  readonly element: HTMLElement;
  private readonly sea: Sea;
  private readonly stage = h('div', { class: 'stage' });
  private readonly caption = h('span', { role: 'status' });
  private readonly status = h('div', { class: 'status' }, this.caption);
  private readonly turner: HTMLButtonElement;
  private readonly tools: HTMLElement;
  private readonly dock = h('div', { class: 'dock' });
  private picked: number | null = null;
  private drag: Drag | null = null;
  private lastPointerAt = -Infinity;
  private messageTimer = 0;
  private backdrop: HTMLElement | null = null;
  private waiting = false;
  /** Постоянная подпись: подсказка или состояние соперника. */
  private note: string;

  constructor(
    private fleet: Fleet,
    private readonly random: Random,
    private readonly text: Strings,
    private readonly settings: Settings,
    go: string,
    private readonly on: SetupHandlers,
  ) {
    const t = text;
    this.note = t.setupHint;
    this.sea = new Sea(t, t.setup, true, true);
    this.stage.append(this.sea.element);
    this.turner = h('button', { class: 'tool turn', onclick: () => this.turn() }, icon('turn'), h('span', { class: 'label' }, t.turn));
    this.tools = h(
      'div',
      { class: 'tools' },
      h('button', { class: 'tool shuffle', onclick: () => this.shuffle() }, icon('shuffle'), h('span', { class: 'label' }, t.shuffle)),
      this.turner,
      h('button', { class: 'button primary', onclick: () => !this.waiting && on.done(this.fleet) }, go),
    );
    this.dock.append(this.tools);
    this.element = h(
      'main',
      { class: 'screen game setup' },
      h(
        'div',
        { class: 'bar' },
        h('button', { class: 'icon-button', 'aria-label': t.back, onclick: on.back }, icon('back')),
        h('h1', {}, t.setup),
        on.menu ? h('button', { class: 'icon-button', 'aria-label': t.menu, onclick: on.menu }, icon('menu')) : h('span', { class: 'tally' }),
      ),
      this.status,
      this.stage,
      this.dock,
    );
    this.listen();
    this.render();
    this.say(this.note, false);
  }

  get ships(): Fleet {
    return this.fleet;
  }

  layout(): void {
    const { clientWidth, clientHeight } = this.element;
    const wide = clientHeight <= 480 && clientWidth >= clientHeight;
    this.element.style.setProperty('--dock', wide ? '132px' : '140px');
    const { clientWidth: w, clientHeight: height } = this.stage;
    if (!w) return;
    this.sea.setSize(snap(Math.min(MAX_CELL, (w - LABEL - 4) / SIZE, (height - LABEL - 4) / SIZE)), LABEL);
    if (hasEffects(this.settings.theme)) {
      const next = wall(this.settings.theme, clientWidth, clientHeight);
      if (this.backdrop) this.backdrop.replaceWith(next);
      else this.element.prepend(next);
      this.backdrop = next;
    }
  }

  destroy(): void {
    window.clearTimeout(this.messageTimer);
  }

  /** Флот отправлен: корабли больше не двигаются. */
  wait(message: string): void {
    this.waiting = true;
    this.drag = null;
    this.picked = null;
    this.dock.textContent = '';
    this.dock.append(h('p', { class: 'wait', role: 'status' }, h('i', {}), message));
    this.note = '';
    this.say('', false);
    this.render();
  }

  /** Что известно о сопернике или связи. */
  setNote(note: string): void {
    if (this.waiting) {
      const line = this.dock.querySelector('.wait')!;
      if (line.lastChild!.textContent !== note) line.lastChild!.textContent = note;
    } else if (this.note !== note) {
      this.note = note;
      if (!this.status.classList.contains('wrong')) this.say(note, false);
    }
  }

  private listen(): void {
    const { waters } = this.sea;
    waters.addEventListener('touchend', (event) => event.cancelable && event.preventDefault());
    waters.addEventListener('contextmenu', (event) => event.preventDefault());
    waters.addEventListener('pointerdown', (event) => {
      this.lastPointerAt = performance.now();
      if (!event.isPrimary) return this.cancel();
      if (this.waiting || event.button !== 0) return;
      const { row, column } = this.sea.at(event.clientX, event.clientY);
      const cell = row * SIZE + column;
      const index = this.shipAt(cell);
      waters.setPointerCapture(event.pointerId);
      this.drag = {
        pointerId: event.pointerId,
        index,
        grip: index < 0 ? 0 : cellsOf(this.fleet[index]!).indexOf(cell),
        x: event.clientX,
        y: event.clientY,
        moved: false,
        ship: this.fleet[index] ?? { cell, size: 1, vertical: false },
      };
    });
    waters.addEventListener('pointermove', (event) => {
      const { drag } = this;
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) <= MOVE_TOLERANCE_PX) return;
      drag.moved = true;
      if (drag.index < 0) return;
      const from = this.fleet[drag.index]!;
      const { row, column } = this.sea.at(event.clientX, event.clientY);
      // Корабль не выходит за край, даже если палец ушёл дальше.
      const [long, wide] = from.vertical ? [from.size, 1] : [1, from.size];
      const top = Math.min(SIZE - long, Math.max(0, row - (from.vertical ? drag.grip : 0)));
      const left = Math.min(SIZE - wide, Math.max(0, column - (from.vertical ? 0 : drag.grip)));
      drag.ship = { ...from, cell: top * SIZE + left };
      this.picked = drag.index;
      this.render();
    });
    waters.addEventListener('pointerup', (event) => {
      this.lastPointerAt = performance.now();
      const { drag } = this;
      if (!drag || event.pointerId !== drag.pointerId) return;
      this.drag = null;
      if (!drag.moved) this.tap(drag.ship.cell, drag.index);
      else if (drag.index >= 0) this.move(drag.index, drag.ship);
    });
    waters.addEventListener('pointercancel', () => this.cancel());
    // Клавиатура и чтение с экрана: выбрать корабль, затем пустую клетку для него.
    waters.addEventListener('click', (event) => {
      const cell = Number((event.target as Element).closest<HTMLElement>('[data-cell]')?.dataset.cell);
      if (Number.isNaN(cell) || this.waiting || performance.now() - this.lastPointerAt < 700) return;
      this.tap(cell, this.shipAt(cell));
    });
  }

  private cancel(): void {
    this.drag = null;
    this.render();
  }

  private shipAt(cell: number): number {
    return this.fleet.findIndex((ship) => cellsOf(ship).includes(cell));
  }

  private others(index: number): Fleet {
    return this.fleet.filter((_, i) => i !== index);
  }

  /** Касание корабля поворачивает его, касание воды переносит туда выбранный корабль. */
  private tap(cell: number, index: number): void {
    if (index >= 0) {
      this.picked = index;
      if (this.fleet[index]!.size > 1) this.turn();
      else this.render();
    } else if (this.picked !== null) {
      this.move(this.picked, { ...this.fleet[this.picked]!, cell });
    }
  }

  private move(index: number, ship: Ship): void {
    if (fits(this.others(index), ship)) {
      this.replace(index, ship);
      this.on.cue('select');
    } else {
      this.say(this.text.badPlace, true);
    }
    this.render();
  }

  private turn(): void {
    const { picked } = this;
    if (picked === null || this.waiting) return;
    const next = turned(this.others(picked), this.fleet[picked]!);
    if (next) {
      this.replace(picked, next);
      this.on.cue('select');
    } else {
      this.say(this.text.noRoom, true);
    }
    this.render();
  }

  private replace(index: number, ship: Ship): void {
    this.fleet = this.fleet.map((old, i) => (i === index ? ship : old));
    if (this.status.classList.contains('wrong')) this.say(this.note, false);
  }

  private shuffle(): void {
    if (this.waiting) return;
    this.fleet = randomFleet(this.random);
    this.picked = null;
    this.on.cue('select');
    this.render();
    this.say(this.note, false);
  }

  private render(): void {
    const { fleet, picked, drag, sea, text: t } = this;
    const carried = drag?.moved && drag.index >= 0 ? drag : null;
    const ships = fleet.map((ship, i) => {
      if (carried?.index !== i) return { ship, style: i === picked ? ('picked' as const) : ('' as const) };
      return { ship: carried.ship, style: fits(this.others(i), carried.ship) ? ('carried' as const) : ('carried bad' as const) };
    });
    sea.render({ marks: EMPTY, ships }, false);
    sea.describe((cell) => {
      const index = this.shipAt(cell);
      return index < 0 ? '—' : fill(t.shipOf, fleet[index]!.size);
    });
    this.turner.disabled = picked === null || fleet[picked]!.size === 1;
  }

  private say(message: string, wrong: boolean): void {
    window.clearTimeout(this.messageTimer);
    this.status.classList.toggle('wrong', wrong);
    this.caption.textContent = message;
    if (wrong) this.messageTimer = window.setTimeout(() => this.say(this.note, false), MESSAGE_MS);
  }
}
