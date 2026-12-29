import type { Strings } from '../i18n';
import type { Hint } from '../engine/hint';
import { emptyLines, isJoined, isSolved, owners, sameLines, Stroke, type Lines } from '../engine/lines';
import { stationMap, type Puzzle } from '../engine/puzzle';
import type { Theme } from '../state/settings';
import { h } from './dom';
import { drawSign, PALETTES, type Palette } from './palette';

export interface BoardOptions {
  theme: Theme;
  /** Знаки и на линиях. */
  signs: boolean;
  still: boolean;
}
export interface BoardHandlers {
  /** Нынешние линии партии. null — сейчас ходить нельзя. */
  lines(): Lines | null;
  /** Движение закончено. */
  commit(lines: Lines, pair: number, head: number): void;
  tap(cell: number): void;
  /** Палец вошёл в новую клетку. joined — в этот миг пара соединилась. */
  step(pair: number, length: number, joined: boolean): void;
}

/** Сдвиг пальца, после которого касание уже не касание, px. */
const TAP_SHIFT = 10;
/** Край клетки, который ещё не считается входом: иначе палец на углу цепляет лишнее. */
const EDGE = 0.12;
const PULSE_MS = 620;

interface Pulse { path: readonly number[]; color: string; from: number }
export interface Marks {
  /** Обведённые клетки. */
  look?: readonly number[];
  bad?: readonly number[];
  /** Предложенный путь. */
  way?: { pair: number; cells: readonly number[] };
}

/** Поле: холст с линиями, поверх него прозрачные кнопки-клетки для чтения с экрана. */
export class BoardView {
  readonly element: HTMLElement;
  private readonly canvas = h('canvas', { 'aria-hidden': 'true' });
  private readonly context = this.canvas.getContext('2d')!;
  private readonly still = document.createElement('canvas');
  private readonly cells: HTMLButtonElement[];
  private readonly colors: Palette;
  private readonly station: Int8Array;
  private side = 0;
  private lines: Lines;
  private cursor: number | null = null;
  private marks: Marks = {};
  private gaps = false;
  private pulses: Pulse[] = [];
  private frame = 0;
  private gesture: { pointer: number; stroke: Stroke | null; cell: number; x: number; y: number; startX: number; startY: number; moved: boolean; joined: boolean } | null = null;
  /** Касание уже обработано по пальцу: щелчок, который придёт следом, лишний. */
  private handledAt = -1e9;

  constructor(readonly puzzle: Puzzle, private readonly t: Strings, private readonly options: BoardOptions, private readonly on: BoardHandlers) {
    this.colors = PALETTES[options.theme];
    this.lines = emptyLines(puzzle);
    this.station = stationMap(puzzle);
    const { size } = puzzle;
    this.cells = Array.from({ length: size * size }, (_, cell) => h('button', { class: 'cell', type: 'button', 'data-cell': cell }));
    const grid = h('div', { class: 'cells' }, ...this.cells);
    grid.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    this.element = h('div', { class: 'board', role: 'group', 'aria-label': `${t.board} ${size}×${size}` }, this.canvas, grid);
    this.element.addEventListener('pointerdown', (e) => this.down(e));
    this.element.addEventListener('pointermove', (e) => this.move(e));
    this.element.addEventListener('pointerup', (e) => this.up(e));
    // Иначе после быстрого росчерка браузер «докручивает» движение и съедает следующее касание кнопки.
    this.element.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    this.element.addEventListener('pointercancel', (e) => { if (e.pointerId === this.gesture?.pointer) this.finish(); });
    this.element.addEventListener('contextmenu', (e) => e.preventDefault());
    // Чтение с экрана и клавиатура присылают щелчок без касания.
    this.element.addEventListener('click', (e) => {
      const cell = (e.target as HTMLElement).closest<HTMLElement>('.cell')?.dataset.cell;
      if (cell !== undefined && performance.now() - this.handledAt > 700) on.tap(Number(cell));
    });
  }

  // ---------- Палец ----------

  private point(x: number, y: number): { cell: number; core: boolean } | null {
    const box = this.canvas.getBoundingClientRect();
    const { size } = this.puzzle;
    const scale = size / box.width;
    let [cx, cy] = [(x - box.left) * scale, (y - box.top) * scale];
    // Чуть за краем поля — ещё та же клетка, дальше палец ничего не ведёт.
    if (cx < -0.5 || cy < -0.5 || cx > size + 0.5 || cy > size + 0.5) return null;
    cx = Math.min(size - 0.2, Math.max(0.2, cx));
    cy = Math.min(size - 0.2, Math.max(0.2, cy));
    const inside = (v: number) => v % 1 > EDGE && v % 1 < 1 - EDGE;
    return { cell: Math.floor(cy) * size + Math.floor(cx), core: inside(cx) && inside(cy) };
  }

  private down(e: PointerEvent): void {
    if (this.gesture) {
      // Второй палец: что проведено, остаётся, жест окончен.
      this.finish();
      return;
    }
    if (e.button > 0) return;
    const at = this.point(e.clientX, e.clientY);
    const lines = this.on.lines();
    if (!at || !lines) return;
    this.handledAt = performance.now();
    try { this.element.setPointerCapture(e.pointerId); } catch { /* палец уже ушёл */ }
    const stroke = Stroke.begin(this.puzzle, lines, at.cell);
    this.gesture = { pointer: e.pointerId, stroke, cell: at.cell, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false, joined: stroke !== null && isJoined(this.puzzle, lines, stroke.pair) };
  }

  private move(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || e.pointerId !== g.pointer) return;
    this.handledAt = performance.now();
    if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > TAP_SHIFT) g.moved = true;
    const events = e.getCoalescedEvents?.() ?? [];
    for (const point of events.length > 0 ? events : [e]) {
      this.walk(g, point.clientX, point.clientY);
      // Поле решено прямо под пальцем: ждать, пока его уберут, незачем.
      if (this.gesture !== g) return;
    }
  }

  /** Проходит весь отрезок, поэтому быстрое движение не пропускает клеток. */
  private walk(g: NonNullable<BoardView['gesture']>, x: number, y: number): void {
    const { stroke } = g;
    const steps = Math.max(1, Math.ceil(Math.hypot(x - g.x, y - g.y) / (this.side / this.puzzle.size / 4)));
    const [x0, y0] = [g.x, g.y];
    [g.x, g.y] = [x, y];
    if (!stroke) return;
    for (let i = 1; i <= steps; i++) {
      const at = this.point(x0 + ((x - x0) * i) / steps, y0 + ((y - y0) * i) / steps);
      if (!at || !at.core || at.cell === g.cell) continue;
      g.cell = at.cell;
      if (!stroke.move(at.cell)) continue;
      g.moved = true;
      this.lines = stroke.lines;
      this.cursor = stroke.head;
      this.marks = {};
      this.gaps = false;
      const joined = isJoined(this.puzzle, this.lines, stroke.pair);
      if (joined && !g.joined) this.pulse(stroke.pair);
      this.on.step(stroke.pair, this.lines[stroke.pair]!.reduce((n, s) => n + s.length, 0), joined && !g.joined);
      g.joined = joined;
      this.draw();
      if (isSolved(this.puzzle, this.lines)) {
        this.finish();
        return;
      }
    }
  }

  private up(e: PointerEvent): void {
    const g = this.gesture;
    if (!g || e.pointerId !== g.pointer) return;
    this.handledAt = performance.now();
    const { cell, moved } = g;
    this.finish();
    if (!moved) this.on.tap(cell);
  }

  /** Заканчивает движение и отдаёт то, что проведено. Зовётся и когда игру сворачивают. */
  finish(): void {
    const g = this.gesture;
    this.gesture = null;
    if (!g?.stroke || !g.moved) return;
    const before = this.on.lines();
    const { lines, pair, head } = g.stroke;
    if (before && !sameLines(before, lines)) this.on.commit(lines, pair, head);
    else this.render(before ?? this.lines, this.cursor);
  }

  // ---------- Рисование ----------

  render(lines: Lines, cursor: number | null, gaps = false): void {
    this.lines = lines;
    this.cursor = cursor;
    this.gaps = gaps;
    this.draw();
    this.label();
  }

  mark(marks: Marks): void {
    this.marks = marks;
    this.draw();
  }

  resize(side: number): void {
    if (side === this.side) return;
    this.side = side;
    this.element.style.width = this.element.style.height = `${side}px`;
    const scale = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = this.still.width = this.still.height = Math.round(side * scale);
    this.draw();
  }

  private label(): void {
    const { puzzle, t, lines } = this;
    const owner = owners(puzzle, lines);
    this.cells.forEach((button, cell) => {
      const pair = owner[cell]!;
      const what = pair < 0 ? t.cellEmpty : `${this.station[cell]! >= 0 ? t.cellStation : t.cellLine}: ${t.signs[pair]}${isJoined(puzzle, lines, pair) ? `, ${t.cellJoined}` : ''}`;
      const text = `${t.cell(Math.floor(cell / puzzle.size) + 1, (cell % puzzle.size) + 1)}, ${what}`;
      if (button.getAttribute('aria-label') !== text) button.setAttribute('aria-label', text);
      const pressed = cell === this.cursor;
      if (button.hasAttribute('aria-pressed') !== pressed) button.toggleAttribute('aria-pressed', pressed);
      if (pressed) button.setAttribute('aria-pressed', 'true');
    });
  }

  private centre(cell: number, s: number): [number, number] {
    const { size } = this.puzzle;
    return [((cell % size) + 0.5) * s, (Math.floor(cell / size) + 0.5) * s];
  }

  private trace(c: CanvasRenderingContext2D, path: readonly number[], s: number): void {
    c.beginPath();
    path.forEach((cell, i) => c[i ? 'lineTo' : 'moveTo'](...this.centre(cell, s)));
    if (path.length === 1) c.lineTo(...this.centre(path[0]!, s));
  }

  private draw(): void {
    const c = this.still.getContext('2d')!;
    const { puzzle, colors, lines, marks, options } = this;
    const { size } = puzzle;
    const s = this.still.width / size;
    if (s === 0) return;
    const signs = options.signs || options.theme === 'contrast';
    const flat = options.theme === 'contrast' || options.theme === 'light';
    const owner = owners(puzzle, lines);
    c.fillStyle = colors.board;
    c.fillRect(0, 0, this.still.width, this.still.height);
    const gap = Math.max(1, s * (flat ? 0.022 : 0.03));
    const r = s * (flat ? 0.05 : 0.17);
    const box = (cell: number, inset: number) => {
      const [x, y] = [(cell % size) * s + inset, Math.floor(cell / size) * s + inset];
      const w = s - inset * 2;
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + w, r);
      c.arcTo(x + w, y + w, x, y + w, r);
      c.arcTo(x, y + w, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    };
    for (let cell = 0; cell < size * size; cell++) {
      box(cell, gap);
      c.fillStyle = colors.cell;
      c.fill();
      const pair = owner[cell]!;
      if (pair >= 0 && options.theme !== 'contrast') {
        c.globalAlpha = 0.17;
        c.fillStyle = colors.lines[pair]!;
        c.fill();
        c.globalAlpha = 1;
      }
      if (this.gaps && pair < 0) {
        box(cell, s * 0.14);
        c.setLineDash([s * 0.14, s * 0.1]);
        c.lineWidth = s * 0.07;
        c.strokeStyle = colors.mark;
        c.stroke();
        c.setLineDash([]);
      }
    }

    c.lineCap = c.lineJoin = 'round';
    const width = s * (signs ? 0.44 : 0.34);
    lines.forEach((strands, pair) => {
      const joined = isJoined(puzzle, lines, pair);
      for (const strand of strands) {
        if (strand.length < 2) continue;
        this.trace(c, strand, s);
        c.strokeStyle = colors.lines[pair]!;
        if (colors.glow > 0) {
          for (const [grow, alpha] of [[0.5, 0.09], [0.26, 0.13]] as const) {
            c.globalAlpha = alpha * colors.glow * (joined ? 1.5 : 0.8);
            c.lineWidth = width + s * grow;
            c.stroke();
          }
          c.globalAlpha = 1;
        }
        c.lineWidth = width;
        c.stroke();
        if (joined && !flat && !signs) {
          c.globalAlpha = 0.55;
          c.strokeStyle = '#ffffff';
          c.lineWidth = width * 0.22;
          c.stroke();
          c.globalAlpha = 1;
        }
        if (signs) {
          c.fillStyle = colors.sign;
          strand.forEach((cell) => { if (this.station[cell]! < 0) drawSign(c, pair, ...this.centre(cell, s), s * 0.15); });
        }
      }
    });

    puzzle.pairs.forEach((ends, pair) => ends.forEach((cell) => {
      const [x, y] = this.centre(cell, s);
      const joined = isJoined(puzzle, lines, pair);
      if (joined && colors.glow > 0) {
        c.globalAlpha = 0.28 * colors.glow;
        c.fillStyle = colors.lines[pair]!;
        c.beginPath();
        c.arc(x, y, s * 0.49, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha = 1;
      }
      c.fillStyle = colors.lines[pair]!;
      c.beginPath();
      c.arc(x, y, s * 0.41, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = colors.sign;
      drawSign(c, pair, x, y, s * 0.26);
    }));

    if (this.cursor !== null && owner[this.cursor]! >= 0) {
      const [x, y] = this.centre(this.cursor, s);
      c.strokeStyle = colors.mark;
      c.lineWidth = s * 0.055;
      c.beginPath();
      c.arc(x, y, s * 0.455, 0, Math.PI * 2);
      c.stroke();
    }

    if (marks.way) {
      const { pair, cells } = marks.way;
      this.trace(c, cells, s);
      c.strokeStyle = colors.lines[pair]!;
      c.lineWidth = s * 0.15;
      c.setLineDash([s * 0.02, s * 0.25]);
      c.stroke();
      c.setLineDash([]);
    }
    for (const [cells, color] of [[marks.look, colors.mark], [marks.bad, colors.bad]] as const) {
      for (const cell of cells ?? []) {
        box(cell, s * 0.045);
        c.strokeStyle = color;
        c.lineWidth = s * 0.085;
        c.stroke();
        if (color !== colors.bad || owner[cell]! >= 0) continue;
        // Запрещённая клетка перечёркнута: одного цвета мало.
        const [x, y] = this.centre(cell, s);
        const d = s * 0.17;
        c.beginPath();
        c.moveTo(x - d, y - d); c.lineTo(x + d, y + d);
        c.moveTo(x + d, y - d); c.lineTo(x - d, y + d);
        c.stroke();
      }
    }
    this.paint();
  }

  private paint(): void {
    this.context.drawImage(this.still, 0, 0);
  }

  // ---------- Импульс ----------

  /** Мягкий импульс проходит по линии от начала до конца. */
  pulse(pair: number, delay = 0): void {
    if (this.options.still || this.options.theme === 'contrast') return;
    const path = this.lines[pair]![0];
    // Линию закончил палец: импульс бежит ему навстречу, к началу и обратно не нужно.
    this.pulses.push({ path, color: this.colors.lines[pair]!, from: performance.now() + delay });
    this.frame ||= requestAnimationFrame(() => this.animate());
  }

  pulseAll(): void {
    this.puzzle.pairs.forEach((_, pair) => this.pulse(pair, 90 + pair * 45));
  }

  private animate(): void {
    this.frame = 0;
    const now = performance.now();
    const c = this.context;
    const s = this.canvas.width / this.puzzle.size;
    this.paint();
    this.pulses = this.pulses.filter((p) => now < p.from + PULSE_MS + 380);
    for (const { path, color, from } of this.pulses) {
      const passed = (now - from) / PULSE_MS;
      if (passed < 0) continue;
      const at = (t: number): [number, number] => {
        const along = Math.max(0, Math.min(1, t)) * (path.length - 1);
        const i = Math.min(path.length - 2, Math.floor(along));
        const [x0, y0] = this.centre(path[i]!, s);
        const [x1, y1] = this.centre(path[i + 1]!, s);
        return [x0 + (x1 - x0) * (along - i), y0 + (y1 - y0) * (along - i)];
      };
      if (passed <= 1) {
        // Хвост из мягких пятен вместо размытия: слабому телефону так легче.
        for (let k = 5; k >= 0; k--) {
          const [x, y] = at(passed - (k * 0.28) / path.length);
          c.globalAlpha = 0.5 - k * 0.08;
          c.fillStyle = k === 0 ? '#ffffff' : color;
          c.beginPath();
          c.arc(x, y, s * (0.2 + k * 0.025), 0, Math.PI * 2);
          c.fill();
        }
      }
      // Станции оживают: первая сразу, вторая, когда импульс дошёл.
      [[path[0]!, passed], [path[path.length - 1]!, passed - 1]].forEach(([cell, since]) => {
        if (since! < 0 || since! > 0.6) return;
        const [x, y] = this.centre(cell!, s);
        c.globalAlpha = 0.75 * (1 - since! / 0.6);
        c.strokeStyle = color;
        c.lineWidth = s * 0.07;
        c.beginPath();
        c.arc(x, y, s * (0.42 + since! * 0.5), 0, Math.PI * 2);
        c.stroke();
      });
      c.globalAlpha = 1;
    }
    if (this.pulses.length > 0) this.frame = requestAnimationFrame(() => this.animate());
    else this.paint();
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.pulses = [];
    this.gesture = null;
  }
}

/** Что показать на поле на каждом шаге совета. */
export function hintMarks(hint: Hint, step: 'look' | 'why'): Marks {
  if (hint.kind === 'wrong') return step === 'look' ? {} : { look: [hint.cell] };
  if (step === 'look') return { look: [hint.head] };
  const way = { pair: hint.pair, cells: [hint.head, ...hint.cells] };
  return { look: [hint.head], bad: hint.kind === 'step' ? hint.bad.map((b) => b.cell) : [], way };
}
