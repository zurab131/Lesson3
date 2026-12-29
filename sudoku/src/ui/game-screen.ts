import { wall } from '../art/workshop';
import { completedUnits, digitsLeft, isFixed, isFullWrong, isWrong, showsWrong, type Game } from '../engine/game';
import { findReasoning, type Clearing, type Reasoning } from '../engine/logic';
import type { Deduction } from '../engine/solver';
import { clearingText, formatTime, modeName, type Strings } from '../i18n';
import { LEVEL_COUNT } from '../levels';
import type { Cue } from '../platform/feedback';
import type { AdResult } from '../canon/ads';
import { HEARTS } from '../canon/rules';
import type { Action, Prize, Session } from '../state/session';
import { hasEffects, HOLD_MS, type Settings } from '../state/settings';
import { BoardView } from './board';
import { clear, h } from './dom';
import { Effects } from './effects';
import { icon } from './icons';
import { Keypad, type Key } from './keypad';

/** Что игрок выбрал на экране. Живёт, пока идёт партия, даже если экран перерисован из-за настроек. */
export interface View {
  selected: number | null;
  /** Закреплённая цифра. */
  locked: number | null;
  notes: boolean;
}
export const freshView = (): View => ({ selected: null, locked: null, notes: false });

export interface GameHandlers {
  back(): void;
  pause(): void;
  /** После каждого изменения партии. */
  changed(): void;
  cue(cue: Cue): void;
  next(): void;
  again(): void;
  /** Показывает рекламу и отвечает, чем она кончилась. Награду, если она заслужена, уже выдали. */
  watchAd(prize: Prize): Promise<AdResult>;
  /** Карточка выбора внизу экрана: поле над ней видно. */
  choose(choice: Choice): void;
  dismissChoice(): void;
}

/** Выбор из двух. Он показан, пока игрок не решит. */
export interface Choice {
  title: string;
  message: string;
  main: string;
  /** Главная кнопка включает ролик. */
  ad: boolean;
  run(): void;
  refusal: string;
  refuse(): void;
  /** «Назад» телефона. */
  back(): void;
}

/** Итог ждёт, пока соберётся циферблат. Касание пропускает ожидание. */
const FINALE_MS = 1500;
/** Касание, сделавшее последний ход, не должно нажать появившуюся кнопку. */
const GUARD_MS = 400;
const MESSAGE_MS = 2600;
/** Крупнее клетки на маленьких полях уже не удобнее. */
const MAX_CELL = { 4: 88, 6: 64, 9: 62 } as const;

const inRow = (unit: readonly number[]): boolean => unit[1] === unit[0]! + 1;

export class GameScreen {
  readonly element: HTMLElement;
  private readonly board: BoardView;
  private readonly keypad: Keypad;
  private readonly effects: Effects | null;
  private readonly stage = h('div', { class: 'stage' });
  private readonly dock = h('div', { class: 'dock' });
  private readonly time = h('span', { class: 'timer', id: 'time' });
  private readonly caption = h('p', { class: 'caption', role: 'status' });
  private readonly hearts = h('span', { class: 'hearts', role: 'img' });
  private readonly undo: HTMLButtonElement;
  private readonly clockTimer: number;
  private messageTimer = 0;
  private finaleTimer = 0;
  private finale = false;
  /** Ролик уже запрошен: второе касание второго не запросит. */
  private watching = false;
  /** Открытую карточку совета можно закрыть касанием поля. */
  private canDismiss = false;
  private backdrop: HTMLElement | null = null;

  constructor(
    private readonly session: Session,
    private readonly view: View,
    private readonly text: Strings,
    private readonly settings: Settings,
    private readonly calm: boolean,
    /** Куда ведёт кнопка после победы. */
    private readonly nextLabel: string,
    private readonly language: string,
    /** Полоска с медалью или картиной под итогом. */
    private readonly strip: () => HTMLElement | null,
    private readonly on: GameHandlers,
  ) {
    const t = text;
    const { shape } = session.game;
    const holdMs = HOLD_MS[settings.hold];
    this.board = new BoardView(shape, t, {
      tap: (cell) => this.tapCell(cell),
      longPress: (cell) => this.tapCell(cell),
      holdMs,
    });
    this.keypad = new Keypad(shape.size, t, {
      press: (key) => this.press(key),
      hold: (digit) => this.lock(digit),
      holdMs,
    });
    this.undo = h('button', { class: 'icon-button undo', 'aria-label': t.undo, onclick: () => this.act({ type: 'undo' }) }, icon('undo'));
    this.stage.append(this.board.element);
    this.element = h(
      'main',
      { class: 'screen game' },
      h(
        'div',
        { class: 'bar' },
        h('button', { class: 'icon-button', 'aria-label': t.back, onclick: on.back }, icon('back')),
        this.time,
        h(
          'div',
          { class: 'bar-end' },
          this.undo,
          h('button', { class: 'icon-button pause', 'aria-label': t.pause, onclick: on.pause }, icon('pause')),
        ),
      ),
      h('div', { class: 'subtitle' }, this.caption, session.game.hearts ? this.hearts : null),
      this.stage,
      this.dock,
    );
    this.effects = !calm && hasEffects(settings.theme) ? new Effects(this.element, settings.theme) : null;
    this.element.addEventListener('pointerdown', () => this.finale && this.showResult(), true);
    this.clockTimer = window.setInterval(() => this.tick(), 250);
    if (!session.isFinished) this.showKeypad();
    this.render();
    this.showCaption();
  }

  /** Экран на месте: показывает итог или выбор, на котором партия остановилась. */
  begin(): void {
    if (this.session.isFinished) this.showResult();
    else if (this.session.status === 'stuck') this.offerChance();
  }

  /** Подбирает размер клетки под свободное место. */
  layout(): void {
    const { size } = this.session.game.shape;
    const { clientWidth, clientHeight } = this.stage;
    if (!clientWidth || !clientHeight) return;
    const cell = Math.min(MAX_CELL[size as 4 | 6 | 9], Math.floor((Math.min(clientWidth, clientHeight) - 8) / size));
    this.element.style.setProperty('--cell', `${cell}px`);
    if (hasEffects(this.settings.theme)) {
      const next = wall(this.settings.theme, this.element.clientWidth, this.element.clientHeight);
      if (this.backdrop) this.backdrop.replaceWith(next);
      else this.element.prepend(next);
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

  /** Пауза закрыта. Если партия ждала выбора, он снова на экране. */
  uncover(): void {
    this.cover(false);
    if (this.session.status === 'stuck') this.offerChance();
  }

  /** Поле прячется на паузе, чтобы над ним не думали бесплатно. */
  cover(hidden: boolean): void {
    this.cancelGesture();
    this.element.classList.toggle('covered', hidden);
    this.tick();
  }

  fillNotes(): void {
    this.act({ type: 'fill' });
  }

  private cancelGesture(): void {
    this.board.cancelGesture();
    this.keypad.cancelGesture();
  }

  private get game(): Game {
    return this.session.game;
  }

  private tapCell(cell: number): void {
    if (this.session.status !== 'playing' || this.session.isPaused) return;
    const { view, game } = this;
    this.closeHint();
    view.selected = cell;
    if (view.locked !== null && !isFixed(game, cell)) this.put(cell, view.locked);
    else this.render();
  }

  private press(key: Key): void {
    if (this.session.status !== 'playing' || this.session.isPaused) return;
    const { view } = this;
    switch (key.type) {
      case 'hint':
        this.openHint();
        break;
      case 'notes':
        view.notes = !view.notes;
        this.say(view.notes ? this.text.notesOn : this.text.notesOff);
        this.render();
        break;
      case 'erase':
        if (view.selected === null) this.say(this.text.chooseCell);
        else this.act({ type: 'erase', cell: view.selected });
        break;
      case 'digit':
        // Пока цифра закреплена, клавиша закрепляет другую цифру или отпускает эту.
        if (view.locked !== null) this.lock(key.digit);
        else if (view.selected === null) this.say(this.text.chooseCell);
        else this.put(view.selected, key.digit);
        break;
    }
  }

  private lock(digit: number): void {
    if (this.session.status !== 'playing') return;
    const { view } = this;
    view.locked = view.locked === digit ? null : digit;
    this.on.cue('lock');
    if (view.locked !== null) this.say(`${digit}: ${this.text.lockedNow}`);
    this.render();
  }

  private put(cell: number, digit: number): void {
    const { game } = this;
    if (isFixed(game, cell)) {
      this.render();
      return;
    }
    // В клетке с ошибочной цифрой заметке места нет: сначала её стирают или ставят верную.
    if (this.view.notes && !game.values[cell]) this.act({ type: 'note', cell, digit });
    else this.act({ type: 'place', cell, digit });
  }

  private act(action: Action): void {
    const { session, board } = this;
    const before = session.game;
    if (!session.dispatch(action)) {
      this.render();
      return;
    }
    const { game } = this;
    this.closeHint();
    if (action.type === 'undo') this.view.selected = before.history[before.history.length - 1]![0]![0];
    this.render();
    if (action.type !== 'place') {
      this.on.cue('note');
    } else if (showsWrong(game, action.cell)) {
      const fresh = game.mistakes.length > before.mistakes.length;
      this.say(fresh ? this.text.mistake : this.text.sameMistake);
      this.on.cue(session.isFinished ? 'over' : 'mistake');
    } else {
      this.right(action.cell);
      if (!this.calm) board.settle(action.cell);
    }
    this.on.changed();
    if (session.isFinished) this.finish();
    else if (session.status === 'stuck') this.offerChance();
    else if (action.type === 'place' && game.blind && isFullWrong(game)) this.offerErrors(this.text.hasErrorText);
  }

  /** Сердечки кончились: ещё одна попытка за рекламу или конец игры. Игру заканчивает только сам игрок. */
  private offerChance(noAd = false): void {
    const { text: t, session, on } = this;
    this.canDismiss = false;
    on.choose({
      title: t.noHearts,
      message: noAd ? t.noAd : t.noHeartsText,
      main: t.tryForAd,
      ad: true,
      run: () => void this.earn('attempt'),
      refusal: t.giveUp,
      refuse: () => {
        if (this.watching || session.status !== 'stuck') return;
        session.giveUp();
        on.dismissChoice();
        on.cue('over');
        on.changed();
        this.finish();
      },
      back: on.back,
    });
  }

  private offerHint(noAd = false): void {
    const { text: t } = this;
    this.canDismiss = true;
    this.on.choose({
      title: t.noHints,
      message: noAd ? t.noAdHint : t.noHintsText,
      main: t.hintForAd,
      ad: true,
      run: () => void this.earn('hint'),
      refusal: t.noHint,
      refuse: () => this.closeHint(),
      back: () => this.closeHint(),
    });
  }

  /** Игрок просил не показывать ошибки, но без этого дальше не пройти. */
  private offerErrors(message: string): void {
    const { text: t } = this;
    this.canDismiss = true;
    this.on.choose({
      title: t.hasError,
      message,
      main: t.revealErrors,
      ad: false,
      run: () => {
        this.closeHint();
        this.session.setBlind(false);
        this.view.selected = this.game.values.findIndex((_, cell) => isWrong(this.game, cell));
        this.on.cue('mistake');
        this.render();
        this.on.changed();
      },
      refusal: t.searchAlone,
      refuse: () => this.closeHint(),
      back: () => this.closeHint(),
    });
  }

  private async earn(prize: Prize): Promise<void> {
    if (this.watching) return;
    this.watching = true;
    const result = await this.on.watchAd(prize);
    this.watching = false;
    if (result === 'busy') return;
    if (result === 'rewarded') {
      this.canDismiss = false;
      this.render();
      if (prize === 'hint') this.openHint();
    } else if (prize === 'attempt') {
      this.offerChance(result !== 'cancelled');
    } else {
      this.offerHint(result !== 'cancelled');
    }
  }

  /** Верная цифра: закончена ли с ней область или сама цифра. */
  private right(cell: number): void {
    const { game, view } = this;
    const digit = game.values[cell]!;
    if (view.locked === digit && digitsLeft(game, digit) === 0) {
      view.locked = null;
      this.render();
    }
    if (this.session.isFinished) {
      this.on.cue('win');
      return;
    }
    // Пока ошибки спрятаны, праздник выдал бы, что цифры верны.
    const cells = game.blind ? [] : [...new Set(completedUnits(game, cell).flat())];
    this.on.cue(cells.length > 0 ? 'unit' : 'digit');
    if (cells.length === 0 || !this.effects) return;
    const { board, element, effects } = this;
    // Светлые клетки почти белые: сильнее светлеть им некуда.
    board.wave(cells, cell, this.settings.theme === 'dark' ? 1.3 : 1.04);
    effects.wave(cells.map((c) => ({ ...board.center(c, element), delay: board.delay(cell, c) })), board.cellSize);
  }

  private finish(): void {
    this.view.selected = null;
    this.view.locked = null;
    this.render();
    if (this.session.status === 'won' && this.effects) {
      const box = this.board.element.getBoundingClientRect();
      const base = this.element.getBoundingClientRect();
      this.effects.clock(box.left - base.left, box.top - base.top, box.width, box.height);
      this.finale = true;
      this.element.classList.add('finishing');
      this.finaleTimer = window.setTimeout(() => this.showResult(), FINALE_MS);
    } else {
      this.showResult();
    }
  }

  private showKeypad(): void {
    clear(this.dock);
    this.dock.append(this.keypad.element);
  }

  private showResult(): void {
    window.clearTimeout(this.finaleTimer);
    this.finale = false;
    this.element.classList.remove('finishing');
    this.element.classList.add('finished');
    const { text: t, session, on } = this;
    const won = session.status === 'won';
    const isLast = session.mode.kind === 'level' && session.mode.index === LEVEL_COUNT - 1;
    const heading = h('h2', { tabindex: '-1' }, won ? { free: t.solved, daily: t.dailySolved, level: isLast ? t.allDone : t.won }[session.mode.kind] : t.gameOver);
    const details = h('p', {});
    if (won) {
      details.append(h('span', { class: 'timer' }, formatTime(session.elapsedMs)));
      if (session.isClean) details.append(h('span', { class: 'badge' }, icon('star'), t.star));
      else details.append(h('span', { class: 'plain' }, session.game.mistakes.length > 0 ? t.withMistakes : t.withHelp));
    } else {
      details.append(t.gameOverHint);
    }
    const buttons = won
      ? [
          h('button', { class: 'button quiet', onclick: on.again }, t.again),
          h('button', { class: 'button primary', onclick: on.next }, this.nextLabel),
        ]
      : [
          h('button', { class: 'button quiet', onclick: on.back }, t.home),
          h('button', { class: 'button primary', onclick: on.again }, t.again),
        ];
    const result = h('section', { class: `result ${won ? 'won' : 'lost'}` }, heading, details, won ? this.strip() : null, h('div', { class: 'pair' }, ...buttons));
    clear(this.dock);
    this.dock.append(result);
    // Итогу нужно больше места: поле чуть уменьшается, но целиком остаётся на виду.
    this.layout();
    this.guard(result);
    heading.focus({ preventScroll: true });
    this.showCaption();
  }

  private guard(panel: HTMLElement): void {
    panel.classList.add('guarded');
    window.setTimeout(() => panel.classList.remove('guarded'), GUARD_MS);
  }

  // Совет в три шага: куда смотреть, почему, сделать ход.

  private openHint(): void {
    const { game, text: t } = this;
    const wrong = game.values.findIndex((_, cell) => isWrong(game, cell));
    if (wrong >= 0 && game.blind) {
      this.offerErrors(t.hasErrorHint);
      return;
    }
    if (wrong >= 0) {
      // Ошибка и так отмечена на поле, поэтому такой совет бесплатный.
      this.view.selected = wrong;
      this.board.highlight([], [], wrong);
      this.advise(t.hintWrong, t.erase, () => this.act({ type: 'erase', cell: wrong }));
      return;
    }
    const reasoning = findReasoning(game.values);
    if (!reasoning) {
      this.advise(t.hintNone, null, null);
      return;
    }
    if (!this.session.useHint()) {
      this.offerHint();
      return;
    }
    this.on.changed();
    this.view.selected = null;
    this.render();
    const { clearings, move } = reasoning;
    const [first] = clearings;
    const { rule, unit } = move;
    const look = { single: t.hintLookCell, box: t.hintLookBox, line: inRow(unit) ? t.hintLookRow : t.hintLookColumn }[rule];
    this.board.highlight(first ? first.cells : unit);
    this.advise(first ? t.hintLookCells : look, t.why, () => this.explain(reasoning, 0));
  }

  /** Трудный вывод объясняется по шагам: каждый исключает лишние цифры, последний ставит нужную. */
  private explain(reasoning: Reasoning, index: number): void {
    const clearing = reasoning.clearings[index];
    if (!clearing) {
      this.conclude(reasoning.move, reasoning.clearings.length > 0);
      return;
    }
    this.showClearing(clearing);
    this.advise(clearingText(this.text, clearing), this.text.further, () => this.explain(reasoning, index + 1));
  }

  private showClearing({ rule, unit, cells, removed }: Clearing): void {
    const cut = removed.map(([cell]) => cell).filter((cell) => !cells.includes(cell));
    this.board.highlight(unit, cells, rule === 'wing' ? cells[0]! : null, cut);
  }

  private conclude(step: Deduction, cleared: boolean): void {
    const t = this.text;
    const line = inRow(step.unit) ? (['hintRow', 'nowRow'] as const) : (['hintColumn', 'nowColumn'] as const);
    const names = { single: ['hintSingle', 'nowSingle'], box: ['hintBox', 'nowBox'], line } as const;
    const reason = t[names[step.rule][cleared ? 1 : 0]];
    this.board.highlight(step.unit, step.reasons, step.cell);
    this.advise(reason.replace('%', String(step.digit)), `${t.put} ${step.digit}`, () => {
      this.view.selected = step.cell;
      this.act({ type: 'place', cell: step.cell, digit: step.digit });
    });
  }

  private advise(message: string, action: string | null, run: (() => void) | null): void {
    const go = action && run ? h('button', { class: 'button primary', onclick: () => run() }, action) : null;
    this.advicePanel(message, this.closeButton(), go);
  }

  private closeButton(): HTMLElement {
    return h('button', { class: 'button quiet', onclick: () => this.closeHint() }, this.text.close);
  }

  /** Сообщение и две кнопки на месте клавиш. */
  private advicePanel(message: string, quiet: HTMLElement, main: HTMLElement | null): void {
    clear(this.dock);
    const panel = h('section', { class: 'message-panel advice' }, h('p', { role: 'status' }, message), h('div', { class: 'pair' }, quiet, main));
    this.dock.append(panel);
    main?.focus({ preventScroll: true });
  }

  private closeHint(): void {
    if (this.canDismiss && !this.watching) {
      this.canDismiss = false;
      this.on.dismissChoice();
    }
    if (!this.dock.querySelector('.advice')) return;
    this.board.highlight([]);
    this.showKeypad();
  }

  /** «Назад» телефона сначала закрывает совет. */
  closeOnBack(): boolean {
    if (!this.dock.querySelector('.advice')) return false;
    this.closeHint();
    return true;
  }

  private render(): void {
    const { view, game, session, text: t, settings } = this;
    const chosen = view.selected === null ? 0 : game.values[view.selected]!;
    this.board.render(game, { selected: view.selected, digit: view.locked ?? chosen, around: settings.highlight });
    this.keypad.render(game, view.locked, view.notes, session.hintsLeft);
    this.undo.disabled = !session.canUndo;
    clear(this.hearts);
    for (let i = 0; i < HEARTS; i++) this.hearts.append(h('i', { class: i < session.hearts ? 'heart' : 'heart spent' }, icon('heart')));
    this.hearts.setAttribute('aria-label', `${t.hearts}: ${session.hearts} ${t.of} ${HEARTS}`);
    this.tick();
  }

  private tick(): void {
    const text = formatTime(this.session.elapsedMs);
    if (this.time.textContent !== text) this.time.textContent = text;
    this.time.setAttribute('aria-label', `${this.text.time} ${text}`);
  }

  private showCaption(): void {
    window.clearTimeout(this.messageTimer);
    this.caption.classList.remove('message');
    this.caption.textContent = modeName(this.text, this.session.mode, this.language);
  }

  /** Короткое сообщение на месте номера уровня. */
  private say(message: string): void {
    window.clearTimeout(this.messageTimer);
    this.caption.classList.add('message');
    this.caption.textContent = message;
    this.messageTimer = window.setTimeout(() => this.showCaption(), MESSAGE_MS);
  }
}
