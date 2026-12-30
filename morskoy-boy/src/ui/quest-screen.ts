import { wall } from '../art/cabin';
import { canonTexts } from '../canon/texts';
import { HEARTS } from '../canon/rules';
import { cellsOf } from '../engine/fleet';
import { Mark } from '../engine/match';
import { lineCells, sunkIn } from '../engine/puzzle';
import type { Step } from '../engine/reason';
import { cellName, fill, formatTime, type Strings } from '../i18n';
import type { Cue } from '../platform/feedback';
import type { Quest, QuestHint } from '../state/quest';
import { hasEffects, type Settings } from '../state/settings';
import { clear, h } from './dom';
import { Effects } from './effects';
import { attachGestures } from './gestures';
import { icon } from './icons';
import { NOTE, markPicture, Sea, shipPicture, snap, type Shown } from './sea';

export interface QuestResult {
  title: string;
  lines: readonly (string | Node)[];
  /** Главная кнопка и запасная. */
  main: readonly [string, () => void];
  other: readonly [string, () => void];
}
export interface QuestHandlers {
  back(): void;
  menu(): void;
  cue(cue: Cue): void;
  /** Ход сделан: сохранить, проверить сердечки и победу. */
  moved(): void;
  /** `null` — совета сейчас нет: игра сама скажет почему или предложит рекламу. */
  ask(): QuestHint | null;
  result(): QuestResult;
}

const MAX_CELL = 56;
const MESSAGE_MS = 2600;
const FINALE_MS = 1500;
const GUARD_MS = 400;

/** Экран морской задачи: найти весь флот по числам у краёв. */
export class QuestScreen {
  readonly element: HTMLElement;
  private readonly sea: Sea;
  private readonly effects: Effects | null;
  private readonly stage = h('div', { class: 'stage' });
  private readonly dock = h('div', { class: 'dock' });
  private readonly coach: HTMLElement | null;
  private readonly roster = h('div', { class: 'roster-ships' });
  private readonly told = h('span', { class: 'told', role: 'status' });
  private readonly hearts = h('span', { class: 'hearts', role: 'img' });
  private readonly time = h('span', { class: 'timer', id: 'time' });
  private readonly left = h('span', { id: 'left', role: 'img' });
  private readonly weapons: Record<'fire' | 'water', HTMLButtonElement>;
  private readonly hintButton: HTMLButtonElement;
  private readonly hintPanel = h('section', { class: 'hint-panel', role: 'status' });
  private readonly cancelGesture: () => void;
  private readonly clockTimer: number;
  private tool: 'fire' | 'water' = 'fire';
  private aimed: number | null = null;
  private latest: number | null = null;
  private hint: { value: QuestHint; shown: boolean } | null = null;
  private messageTimer = 0;
  private finaleTimer = 0;
  private finale = false;
  private backdrop: HTMLElement | null = null;

  constructor(
    private readonly quest: Quest,
    name: string,
    private readonly text: Strings,
    private readonly settings: Settings,
    private readonly calm: boolean,
    private readonly on: QuestHandlers,
  ) {
    const t = text;
    const { size } = quest.puzzle;
    this.sea = new Sea(t, t.questSea, true, false, size);
    this.stage.append(this.sea.element);
    // Самый первый уровень объясняет, что значат числа.
    this.coach = quest.mode.kind === 'level' && quest.mode.index === 0 ? h('p', { class: 'coach' }, t.questFirst) : null;
    if (this.coach) this.stage.prepend(this.coach);
    const weapon = (tool: 'fire' | 'water', label: string, mark: Shown) =>
      h('button', { class: 'weapon', onclick: () => this.take(tool) }, h('span', { class: 'token' }, markPicture(mark)), label);
    this.weapons = { fire: weapon('fire', t.toolFire, Mark.HIT), water: weapon('water', t.toolWater, NOTE) };
    this.hintButton = h('button', { class: 'hint-button', onclick: () => this.askHint() });
    this.dock.append(h('div', { class: 'quest-dock' }, this.roster, h('div', { class: 'weapons' }, this.weapons.fire, this.weapons.water), this.hintButton));
    this.element = h(
      'main',
      { class: 'screen game quest' },
      h(
        'div',
        { class: 'bar' },
        h('button', { class: 'icon-button', 'aria-label': t.back, onclick: on.back }, icon('back')),
        this.left,
        this.time,
        h('button', { class: 'icon-button pause', 'aria-label': t.pause, onclick: on.menu }, icon('pause')),
      ),
      h('div', { class: 'status' }, h('strong', {}, name), this.told, quest.hasHearts ? this.hearts : null),
      this.stage,
      this.dock,
    );
    this.effects = !calm && hasEffects(settings.theme) ? new Effects(this.element, settings.theme) : null;
    this.cancelGesture = attachGestures(this.sea.waters, (cell) => this.tap(cell));
    this.element.addEventListener('pointerdown', () => this.finale && this.showResult(), true);
    this.clockTimer = window.setInterval(() => this.tick(), 250);
    this.render(false);
  }

  layout(): void {
    const { element, stage } = this;
    const { clientWidth, clientHeight } = element;
    if (!clientWidth) return;
    const { size } = this.quest.puzzle;
    const wide = clientHeight <= 480 && clientWidth >= clientHeight;
    const style = getComputedStyle(element);
    const inner = clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const least = Math.round(150 + (rem - 16) * 4);
    const label = 24;
    const room = this.coach ? this.coach.offsetHeight + 8 : 0;
    const across = Math.min(MAX_CELL, (stage.clientWidth - label - 6) / size);
    const cell = snap(wide ? Math.min(across, (inner - room - label - 4) / size) : Math.min(across, (inner - 54 - 50 - least - room - label - 6) / size));
    this.sea.setSize(cell, label);
    element.style.setProperty('--dock', `${wide ? inner - 116 : least}px`);
    if (hasEffects(this.settings.theme)) {
      const next = wall(this.settings.theme, clientWidth, clientHeight);
      if (this.backdrop) this.backdrop.replaceWith(next);
      else element.prepend(next);
      this.backdrop = next;
    }
  }

  destroy(): void {
    window.clearInterval(this.clockTimer);
    window.clearTimeout(this.messageTimer);
    window.clearTimeout(this.finaleTimer);
    this.cancelGesture();
    this.effects?.stop();
  }
  cover(hidden: boolean): void {
    this.cancelGesture();
    this.element.classList.toggle('covered', hidden);
    this.tick();
  }

  private take(tool: 'fire' | 'water'): void {
    this.tool = tool;
    this.aimed = null;
    this.on.cue('select');
    this.render(false);
  }

  private tap(cell: number): void {
    const { quest, text: t } = this;
    if (quest.isFinished || quest.mustChoose) return;
    if (quest.marks[cell] !== Mark.UNKNOWN) return this.say(t.known);
    if (this.tool === 'water') {
      this.hint = null;
      if (quest.note(cell)) this.on.cue('select');
      this.render(!this.calm);
      this.on.moved();
      return;
    }
    // Отмеченную клетку сначала освобождают: так случайный выстрел сердечка не заберёт.
    if (quest.notes.includes(cell)) return this.say(t.notedCell);
    if (this.settings.aim && this.aimed !== cell) {
      this.aimed = cell;
      this.on.cue('select');
      this.say(fill(t.aimed, cellName(t, cell)), true);
      return this.render(false);
    }
    this.fire([cell]);
  }

  private fire(cells: readonly number[]): void {
    const { quest, text: t } = this;
    this.aimed = null;
    this.hint = null;
    this.told.textContent = '';
    let sunk: number | null = null;
    let result: 'hit' | 'sunk' | 'miss' | null = null;
    for (const cell of cells) {
      const one = quest.fire(cell);
      if (!one) continue;
      this.latest = cell;
      result = result === 'sunk' ? result : one;
      if (one === 'sunk') sunk = cell;
    }
    if (!result) return this.render(false);
    if (!quest.isSolved) {
      this.on.cue(result);
      this.say(result === 'miss' ? t.questMiss : result === 'sunk' ? t.questSunk : t.questHit);
    }
    this.render(!this.calm);
    if (sunk !== null && !quest.isSolved) this.wave(sunk);
    this.on.moved();
  }

  /** Совет в три касания: куда смотреть, почему, ход. */
  askHint(): void {
    if (this.quest.isFinished || this.hint) return;
    const value = this.on.ask();
    if (!value) return;
    this.aimed = null;
    this.hint = { value, shown: false };
    this.on.cue('select');
    this.render(false);
    this.hintPanel.querySelector<HTMLElement>('.primary')?.focus({ preventScroll: true });
  }
  /** Короткого рассуждения нет: говорим честно, совет не тратится. */
  noHint(): void {
    this.say(this.text.noStep, true);
  }

  private act(): void {
    const { value } = this.hint!;
    if (value.kind === 'step' && value.step.ship) return this.fire(value.step.cells);
    const cells = value.kind === 'wrong' ? value.cells : value.step.cells;
    this.hint = null;
    for (const cell of cells) this.quest.note(cell);
    this.on.cue('select');
    this.render(!this.calm);
    this.on.moved();
  }

  private lineName(line: number): string {
    const { size } = this.quest.puzzle;
    const { text: t } = this;
    return line < size ? fill(t.rowOf, line + 1) : fill(t.columnOf, line - size + 1);
  }
  private explain(step: Step): string {
    const { text: t } = this;
    const line = step.line === null ? '' : this.lineName(step.line);
    if (step.reason === 'try') return `${step.ship ? t.whyTryWater : t.whyTryShip} ${fill(t.clash[step.clash!], line)} ${step.ship ? t.soShip : t.soWater}`;
    if (step.reason === 'line') return fill(step.ship ? t.whyLineShip : t.whyLineWater, line);
    if (step.reason === 'place') return fill(t.whyPlace, step.length);
    return fill(step.reason === 'all' ? t.whyAll : t.whyExtend, line);
  }

  private renderHint(): void {
    const { hint, hintButton, hintPanel, text: t, quest } = this;
    const canon = canonTexts[t.code];
    const left = quest.hintsLeft;
    clear(hintButton);
    hintButton.append(
      icon('bulb'),
      h('span', {}, t.hint),
      left > 0 ? h('b', { role: 'img', 'aria-label': `${canon.hintsLeft}: ${left}` }, String(left)) : h('b', { role: 'img', 'aria-label': canon.forAd }, icon('film')),
    );
    this.dock.classList.toggle('hinting', hint !== null);
    if (!hint) return hintPanel.remove();
    const { value, shown } = hint;
    const step = value.kind === 'step' ? value.step : null;
    const cells = value.kind === 'step' ? value.step.cells : value.cells;
    const where = !step ? t.lookWrong : step.line !== null ? fill(t.lookLine, this.lineName(step.line)) : step.reason === 'extend' ? t.hintLookShip : t.hintLookSea;
    const why = step ? this.explain(step) : t.whyWrong;
    const names = h('span', { class: 'sr' }, ` ${cells.map((c) => cellName(t, c)).join(', ')}`);
    const action = !step ? t.doErase : step.ship ? t.hintFire : t.doWater;
    clear(hintPanel);
    hintPanel.append(
      h('p', {}, h('span', {}, shown ? why : where, shown ? names : null)),
      h(
        'div',
        { class: 'pair' },
        h('button', { class: 'button quiet', onclick: () => this.closeHint() }, t.close),
        shown
          ? h('button', { class: 'button primary', onclick: () => this.act() }, action)
          : h('button', { class: 'button primary', onclick: () => this.showWhy() }, t.hintAsk),
      ),
    );
    if (!hintPanel.isConnected) this.dock.append(hintPanel);
    // Панель растёт вверх. Если рассуждение длинное, а шрифт крупный, слова чуть мельче, зато поле видно.
    const words = hintPanel.firstElementChild as HTMLElement;
    const wide = this.element.clientHeight <= 480 && this.element.clientWidth >= this.element.clientHeight;
    const top = (wide ? this.told.parentElement! : this.sea.waters).getBoundingClientRect().bottom + 2;
    for (let size = 17; size >= 12; size -= 0.5) {
      words.style.fontSize = `${size}px`;
      if (hintPanel.getBoundingClientRect().top >= top) break;
    }
  }
  private showWhy(): void {
    if (!this.hint) return;
    this.hint = { ...this.hint, shown: true };
    this.render(false);
    this.hintPanel.querySelector<HTMLElement>('.primary')?.focus({ preventScroll: true });
  }
  private closeHint(): void {
    this.hint = null;
    this.render(false);
    this.hintButton.focus({ preventScroll: true });
  }

  private say(message: string, stay = false): void {
    window.clearTimeout(this.messageTimer);
    this.told.textContent = message;
    if (!stay) this.messageTimer = window.setTimeout(() => (this.told.textContent = ''), MESSAGE_MS);
  }

  private wave(cell: number): void {
    const { effects, quest, sea } = this;
    const ship = quest.puzzle.ships.find((s) => cellsOf(s).includes(cell));
    if (!effects || !ship) return;
    const cells = cellsOf(ship);
    const from = cells.indexOf(cell);
    effects.wave(cells.map((c, i) => ({ ...sea.center(c, this.element), delay: Math.abs(i - from) * 70 })), sea.cellSize);
  }

  /** Состояние поменялось снаружи: реклама вернула попытку, игрок сдался. */
  render(fresh: boolean): void {
    const { quest, text: t, sea, hint } = this;
    const { puzzle } = quest;
    const { size } = puzzle;
    const marks: Shown[] = [...quest.marks];
    for (const cell of quest.notes) marks[cell] = NOTE;
    const sunk = sunkIn(puzzle, new Set([...puzzle.open, ...quest.shots]));
    const step = hint?.value.kind === 'step' ? hint.value.step : null;
    const target = !hint ? [] : hint.value.kind === 'wrong' ? hint.value.cells : hint.shown ? hint.value.step.cells : [];
    sea.render(
      {
        marks,
        ships: sunk.map((ship) => ({ ship, style: 'found' as const })),
        latest: this.latest,
        aimed: this.aimed,
        targets: target,
        zone: step?.zone ?? [],
      },
      fresh,
    );
    sea.describe((cell) => t.marks[marks[cell]!]!);
    const found = (cell: number) => marks[cell] === Mark.HIT || marks[cell] === Mark.SUNK;
    const full = (line: number) => lineCells(size, line).filter(found).length === [...puzzle.rows, ...puzzle.columns][line];
    sea.showCounts(puzzle.columns, puzzle.rows, full, step?.line ?? null);
    const spoken = (counts: readonly (number | null)[]) => counts.map((n) => n ?? '?').join(', ');
    sea.waters.setAttribute('aria-label', `${t.questSea}. ${t.countsRows}: ${spoken(puzzle.rows)}. ${t.countsColumns}: ${spoken(puzzle.columns)}`);

    const rest = puzzle.ships.length - sunk.length;
    this.left.textContent = String(rest);
    this.left.prepend(icon('ship'));
    this.left.setAttribute('aria-label', `${t.questLeft} ${rest}`);
    clear(this.roster);
    for (const length of [...new Set(puzzle.ships.map((s) => s.size))].sort((a, b) => b - a)) {
      const count = puzzle.ships.filter((s) => s.size === length && !sunk.includes(s)).length;
      this.roster.append(
        h('span', { class: count ? 'kind' : 'kind gone', role: 'img', 'aria-label': `${fill(t.shipOf, String(length))}: ${count}` }, shipPicture(length, count === 0), h('b', {}, String(count))),
      );
    }
    const canon = canonTexts[t.code];
    const { hearts } = quest;
    clear(this.hearts);
    for (let i = 0; i < HEARTS; i++) {
      const heart = icon('heart');
      if (i >= hearts) heart.classList.add('lost');
      this.hearts.append(heart);
    }
    this.hearts.setAttribute('aria-label', `${canon.hearts}: ${hearts} ${canon.of} ${HEARTS}`);
    for (const tool of ['fire', 'water'] as const) this.weapons[tool].setAttribute('aria-pressed', String(this.tool === tool));
    this.renderHint();
    this.tick();
  }

  private tick(): void {
    const text = formatTime(this.quest.elapsedMs);
    if (this.time.textContent !== text) this.time.textContent = text;
    this.time.setAttribute('aria-label', `${this.text.time} ${text}`);
  }

  /** Победа: блёстки собираются в якорь, потом итог. Касание пропускает ожидание. */
  finish(): void {
    this.hint = null;
    this.told.textContent = '';
    this.render(false);
    if (!this.quest.isSolved || !this.effects) return this.showResult();
    const box = this.sea.waters.getBoundingClientRect();
    const base = this.element.getBoundingClientRect();
    this.effects.anchor(box.left - base.left, box.top - base.top, box.width, box.height);
    this.finale = true;
    this.element.classList.add('finishing');
    this.finaleTimer = window.setTimeout(() => this.showResult(), FINALE_MS);
  }
  showResult(first = true): void {
    window.clearTimeout(this.finaleTimer);
    this.finale = false;
    this.element.classList.remove('finishing');
    this.element.classList.add('finished');
    const { title, lines, main, other } = this.on.result();
    const heading = h('h2', { tabindex: '-1' }, title);
    const result = h(
      'section',
      { class: `result ${this.quest.isSolved ? 'won' : 'lost'}` },
      heading,
      h('p', {}, ...lines.map((line) => (typeof line === 'string' ? h('span', {}, line) : line))),
      h('div', { class: 'pair' }, h('button', { class: 'button quiet', onclick: other[1] }, other[0]), h('button', { class: 'button primary', onclick: main[1] }, main[0])),
    );
    clear(this.dock);
    this.dock.classList.remove('hinting');
    this.dock.append(result);
    if (!first) return;
    result.classList.add('guarded');
    window.setTimeout(() => result.classList.remove('guarded'), GUARD_MS);
    heading.focus({ preventScroll: true });
  }
}
