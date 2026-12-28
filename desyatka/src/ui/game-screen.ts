import { wall } from '../art/desk';
import { addsLeft, columnOf, COLUMNS, emptiedRows, hasPair, leftOn, linkOf, pairsOf, rowOf, suits, type Link } from '../engine/game';
import { fill, formatTime, modeName, type Strings } from '../i18n';
import type { Cue } from '../platform/feedback';
import type { Prize, RewardResult } from '../platform/rewards';
import { Adviser } from '../state/adviser';
import type { Action, Session } from '../state/session';
import { hasEffects, type Settings } from '../state/settings';
import { BoardView, ROW_RATIO } from './board';
import { clear, h } from './dom';
import { Effects } from './effects';
import { icon, type IconName } from './icons';

export interface GameHandlers {
  back(): void;
  pause(): void;
  /** После каждого изменения партии. */
  changed(): void;
  cue(cue: Cue): void;
  next(): void;
  /** Что сказать в итоге. Спрашивается, когда итог уже записан. */
  ending(): Ending;
  /** Итог на экране. */
  ended(): void;
  again(): void;
  /** Показывает рекламу и отвечает, чем она кончилась. */
  watchAd(prize: Prize): Promise<RewardResult>;
}

export interface Ending {
  title: string;
  /** Новая медаль, часть картины или ближайшая медаль. */
  note: string;
  /** Подпись главной кнопки после победы. */
  next: string;
}

/** Итог ждёт, пока соберётся «10». Касание пропускает ожидание. */
const FINALE_MS = 1500;
/** Касание, сделавшее последний ход, не должно нажать появившуюся кнопку. */
const GUARD_MS = 400;
const MESSAGE_MS = 2600;
/** Крупнее клетки уже не удобнее. */
const MAX_CELL = 62;

type Advice = { message: string; action?: string; run?: () => void };

export class GameScreen {
  readonly element: HTMLElement;
  private readonly board: BoardView;
  private readonly effects: Effects | null;
  private readonly stage = h('div', { class: 'stage' });
  private readonly dock = h('div', { class: 'dock' });
  private readonly time = h('span', { class: 'timer', id: 'time' });
  private readonly left = h('span', { class: 'left', id: 'left', role: 'img' });
  private readonly caption = h('p', { class: 'caption', role: 'status' });
  private readonly actions: HTMLElement;
  private readonly undo: HTMLButtonElement;
  private readonly adder: HTMLButtonElement;
  private readonly hint: HTMLButtonElement;
  private readonly adviser: Adviser;
  private readonly clockTimer: number;
  private messageTimer = 0;
  private finaleTimer = 0;
  private finale = false;
  /** Ролик уже запрошен: второе касание второго не запросит. */
  private watching = false;
  private backdrop: HTMLElement | null = null;

  constructor(
    private readonly session: Session,
    private readonly text: Strings,
    private readonly settings: Settings,
    private readonly calm: boolean,
    private readonly on: GameHandlers,
  ) {
    const t = text;
    this.adviser = new Adviser(session);
    const { mode } = session;
    this.board = new BoardView(t, mode.kind === 'level' ? mode.index : mode.kind === 'free' ? mode.tier * 3 + mode.index : Number(mode.day.slice(8)), (cell) => this.tapCell(cell));
    const tool = (name: string, picture: IconName, label: string, onclick: () => void) =>
      h('button', { class: `tool ${name}`, onclick }, icon(picture), h('span', { class: 'label' }, label), h('small', { 'aria-hidden': 'true' }));
    this.undo = tool('undo', 'undo', t.undo, () => this.act({ type: 'undo' }));
    this.adder = tool('add', 'plus', t.add, () => this.addNumbers());
    this.hint = tool('hint-key', 'bulb', t.hint, () => this.openHint());
    this.hint.append(icon('play'));
    this.actions = h('div', { class: 'tools' }, this.undo, this.adder, this.hint);
    this.stage.append(this.board.element);
    this.element = h(
      'main',
      { class: 'screen game' },
      h(
        'div',
        { class: 'bar' },
        h('button', { class: 'icon-button', 'aria-label': t.back, onclick: on.back }, icon('back')),
        this.left,
        this.time,
        h('button', { class: 'icon-button pause', 'aria-label': t.pause, onclick: on.pause }, icon('pause')),
      ),
      h('div', { class: 'subtitle' }, this.caption),
      this.stage,
      this.dock,
    );
    this.effects = !calm && hasEffects(settings.theme) ? new Effects(this.element, settings.theme) : null;
    this.element.addEventListener('pointerdown', () => this.finale && this.showResult(), true);
    this.clockTimer = window.setInterval(() => this.tick(), 250);
    if (session.isFinished) this.showResult();
    else if (session.status === 'stuck') this.offerChance();
    else this.showActions();
    this.render();
    this.showCaption();
  }

  /** Подбирает размер клетки под свободное место. По высоте большое поле прокручивается. */
  layout(): void {
    const { clientWidth } = this.stage;
    if (!clientWidth) return;
    // Размер кратен точкам экрана, чтобы линии были ровными.
    const dots = window.devicePixelRatio || 1;
    const cell = Math.min(MAX_CELL, Math.floor(((clientWidth - 4) / COLUMNS) * dots) / dots);
    this.element.style.setProperty('--cell', `${cell}px`);
    this.element.style.setProperty('--row', `${Math.round(cell * ROW_RATIO * dots) / dots}px`);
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
    this.board.cancelGesture();
    this.effects?.stop();
  }

  /** Поле прячется на паузе, чтобы над ним не думали бесплатно. */
  cover(hidden: boolean): void {
    this.board.cancelGesture();
    this.element.classList.toggle('covered', hidden);
    this.tick();
  }

  private get isActive(): boolean {
    return this.session.status === 'playing' && !this.session.isPaused;
  }

  private tapCell(cell: number): void {
    const { session, text: t } = this;
    if (!this.isActive) return;
    this.closeHint();
    const { board } = session.game;
    const { selected } = session;
    if (!board[cell]) {
      session.select(null);
    } else if (selected === cell) {
      session.select(null);
      this.on.cue('select');
    } else if (selected !== null && suits(board[selected]!, board[cell])) {
      if (linkOf(board, selected, cell)) {
        this.act({ type: 'pair', a: selected, b: cell });
        return;
      }
      // Числа подходят, но не видят друг друга. Это не ошибка: игра просто объясняет.
      if (!this.calm) this.board.shake(cell);
      this.say(t.blocked);
      session.select(cell);
      this.on.cue('select');
    } else {
      session.select(cell);
      this.on.cue('select');
    }
    this.render();
    this.on.changed();
  }

  private addNumbers(): void {
    const { session, text: t } = this;
    if (!this.isActive) return;
    if (addsLeft(session.game) <= 0) this.say(t.noAdds);
    else if (hasPair(session.game.board)) this.say(t.pairExists);
    else this.act({ type: 'add' });
  }

  private act(action: Action): void {
    const { session, board } = this;
    const before = session.game;
    if (!session.dispatch(action)) {
      this.render();
      return;
    }
    const { game } = session;
    this.closeHint();
    if (action.type === 'pair' && !this.calm) board.strike(before.board, action.a, action.b);
    this.render();
    if (action.type === 'undo' || action.type === 'back') {
      this.on.cue('select');
      const back = game.board.flatMap((v, cell) => (v && !before.board[cell] ? [cell] : []));
      board.reveal(back, this.calm);
    } else if (action.type === 'add') {
      this.on.cue('add');
      if (!this.calm) board.arrive(before.board.length);
      board.reveal([before.board.length], this.calm);
      this.say(fill(this.text.added, game.board.length - before.board.length));
    } else if (action.type === 'pair') {
      this.paired(before.board, action.a, action.b);
    }
    this.on.changed();
    if (session.isFinished) this.finish();
    else if (session.status === 'stuck') this.offerChance();
    else if (!hasPair(game.board)) this.say(this.text.addNow);
  }

  /** Пара зачёркнута: опустел ли с ней ряд. */
  private paired(before: readonly number[], a: number, b: number): void {
    const { session, effects, board, element } = this;
    if (session.isFinished) {
      this.on.cue('win');
      return;
    }
    const rows = emptiedRows(before, session.game.board, [a, b]);
    this.on.cue(rows.length > 0 ? 'row' : 'pair');
    if (rows.length === 0 || !effects) return;
    const spots = rows.flatMap((row) =>
      Array.from({ length: COLUMNS }, (_, i) => ({
        ...board.center(row * COLUMNS + i, element),
        delay: Math.abs(i - columnOf(rowOf(a) === row ? a : b)) * 45,
      })),
    );
    effects.wave(spots, board.cellSize);
  }

  /** Ходов нет и добавления кончились: вернуться туда, где можно победить, взять ещё добавление за рекламу или закончить. Решает только игрок. */
  private offerChance(noAd = false): void {
    const { text: t, session, on } = this;
    const end = () => {
      if (this.watching) return;
      session.giveUp();
      on.cue('over');
      on.changed();
      this.finish();
    };
    const card = this.choice('stuck', noAd ? t.noAdStuck : t.stuck, [
      h('button', { class: 'button primary', onclick: () => !this.watching && this.goBack() }, icon('undo'), h('span', {}, t.goBack)),
      h('button', { class: 'button', onclick: () => void this.earn('add') }, icon('play'), h('span', {}, t.addForAd)),
      h('button', { class: 'button quiet', onclick: end }, t.giveUp),
    ]);
    this.guard(card);
  }

  private offerHint(noAd = false): void {
    const { text: t } = this;
    this.choice('advice', noAd ? t.noAdHint : t.noHints, [
      h('button', { class: 'button primary', onclick: () => void this.earn('hint') }, icon('play'), h('span', {}, t.hintForAd)),
      h('button', { class: 'button quiet', onclick: () => this.closeHint() }, t.noHint),
    ]);
  }

  private async earn(prize: Prize): Promise<void> {
    const { session, on } = this;
    const ticket = session.ask(prize);
    if (!ticket || this.watching) return;
    this.watching = true;
    const result = await on.watchAd(prize);
    this.watching = false;
    if (result === 'earned' && session.redeem(ticket)) {
      on.changed();
      this.showActions();
      this.render();
      if (prize === 'hint') this.openHint();
      else this.addNumbers();
    } else if (prize === 'add') {
      this.offerChance(result === 'unavailable');
    } else {
      this.offerHint(result === 'unavailable');
    }
  }

  /** Карточка выбора растёт вверх, поле под ней не сдвигается. Место для покупки «Играть без рекламы» — перед последней кнопкой. */
  private choice(kind: 'advice' | 'stuck', message: string, buttons: HTMLElement[]): HTMLElement {
    clear(this.dock);
    const card = h('section', { class: `choice ${kind}` }, h('p', { role: 'status' }, message), h('div', { class: 'menu' }, ...buttons));
    this.dock.append(card);
    buttons[0]!.focus({ preventScroll: true });
    return card;
  }

  private finish(): void {
    this.render();
    if (this.session.status === 'won' && this.effects) {
      const box = this.stage.getBoundingClientRect();
      const base = this.element.getBoundingClientRect();
      const paper = this.board.element.getBoundingClientRect();
      const [top, bottom] = [Math.max(box.top, paper.top), Math.min(box.bottom, paper.bottom)];
      this.effects.ten(paper.left - base.left, top - base.top, paper.width, bottom - top);
      this.finale = true;
      this.element.classList.add('finishing');
      this.finaleTimer = window.setTimeout(() => this.showResult(), FINALE_MS);
    } else {
      this.showResult();
    }
  }

  private showActions(): void {
    clear(this.dock);
    this.dock.append(this.actions);
  }

  private showResult(): void {
    window.clearTimeout(this.finaleTimer);
    this.finale = false;
    this.element.classList.remove('finishing');
    this.element.classList.add('finished');
    const { text: t, session, on } = this;
    const won = session.status === 'won';
    const free = session.mode.kind === 'free';
    const { title, note, next } = on.ending();
    const heading = h('h2', { tabindex: '-1' }, title);
    const details = h('p', {});
    if (free) details.append(h('span', { class: 'points' }, `${t.points} ${session.game.score}`));
    if (won) {
      details.append(h('span', { class: 'timer' }, formatTime(session.elapsedMs)));
      if (session.isClean) details.append(h('span', { class: 'badge' }, icon('star'), t.star));
      else details.append(h('span', { class: 'plain' }, t.withHelp));
    } else {
      details.append(h('span', { class: 'plain' }, `${t.left} ${leftOn(session.game.board)}`));
    }
    const buttons = won
      ? [
          h('button', { class: 'button quiet', onclick: on.again }, t.again),
          h('button', { class: 'button primary', onclick: on.next }, next),
        ]
      : [
          h('button', { class: 'button quiet', onclick: on.back }, t.home),
          h('button', { class: 'button primary', onclick: on.again }, t.again),
        ];
    const result = h('section', { class: `result ${won ? 'won' : 'lost'}` }, heading, details, h('div', { class: 'pair' }, ...buttons));
    clear(this.dock);
    this.dock.append(result);
    this.guard(result);
    heading.focus({ preventScroll: true });
    this.showCaption();
    if (note) this.caption.textContent = note;
    on.ended();
  }

  private guard(panel: HTMLElement): void {
    panel.classList.add('guarded');
    window.setTimeout(() => panel.classList.remove('guarded'), GUARD_MS);
  }

  /** Возвращает к последнему полю, с которого ещё можно победить. */
  private goBack(): void {
    const step = this.adviser.next();
    const { length } = this.session.game.moves;
    const keep = step && 'keep' in step ? step.keep : length - 1;
    this.act({ type: 'back', keep });
    if (hasPair(this.session.game.board)) this.say(fill(this.text.wentBack, length - keep));
  }

  // Совет в три шага: где смотреть, почему пара подходит, зачеркнуть.

  private openHint(): void {
    const { session, text: t, board } = this;
    if (!this.isActive) return;
    const { game } = session;
    const step = this.adviser.next();
    // Вернуться и добавить числа можно бесплатно: игрок пока ничего не выбирает.
    if (step && 'keep' in step) {
      this.advise({ message: step.dead ? t.hintDead : t.hintLost, action: t.goBack, run: () => this.goBack() });
      return;
    }
    if (step?.move === 'add' || !hasPair(game.board)) {
      this.advise({ message: t.hintAdd, action: t.addShort, run: () => this.act({ type: 'add' }) });
      return;
    }
    if (!session.useHint()) {
      this.offerHint();
      return;
    }
    this.on.changed();
    session.select(null);
    this.render();
    const [a, b] = step?.move ?? pairsOf(game.board)[0]!;
    const link = linkOf(game.board, a, b)!;
    const look = { row: t.hintLookRow, wrap: t.hintLookWrap, column: t.hintLookColumn, diagonal: t.hintLookDiagonal }[link.way];
    board.highlight(this.areaOf(a, b, link));
    board.reveal([a, b], this.calm);
    this.advise({ message: look, action: t.why, run: () => this.explain(a, b, link) });
  }

  /** Все клетки линии, на которой стоит пара. */
  private areaOf(a: number, b: number, { way }: Link): number[] {
    const { board } = this.session.game;
    const slope = Math.sign(columnOf(b) - columnOf(a));
    const inLine = (cell: number) => {
      if (way === 'row' || way === 'wrap') return rowOf(cell) === rowOf(a) || rowOf(cell) === rowOf(b);
      if (way === 'column') return columnOf(cell) === columnOf(a);
      return columnOf(cell) - columnOf(a) === slope * (rowOf(cell) - rowOf(a));
    };
    return board.flatMap((_, cell) => (inLine(cell) ? [cell] : []));
  }

  private explain(a: number, b: number, link: Link): void {
    const { text: t, session } = this;
    const { board } = session.game;
    const [one, two] = [board[a]!, board[b]!];
    const why = one === two ? fill(t.whyEqual, one) : fill(t.whyTen, one, two);
    const road = link.way === 'wrap' ? t.roadWrap : link.between.length > 0 ? t.roadEmpty : t.roadNear;
    this.board.highlight([], [a, b], link.between);
    this.advise({ message: `${why} ${road}`, action: t.cross, run: () => this.act({ type: 'pair', a, b }) });
  }

  /** Сообщение и две кнопки на месте действий. */
  private advise({ message, action, run }: Advice): void {
    clear(this.dock);
    const main = action && run ? h('button', { class: 'button primary', onclick: run }, action) : null;
    const close = h('button', { class: 'button quiet', onclick: () => this.closeHint() }, this.text.close);
    this.dock.append(h('section', { class: 'message-panel advice' }, h('p', { role: 'status' }, message), h('div', { class: 'pair' }, close, main)));
    main?.focus({ preventScroll: true });
  }

  private closeHint(): void {
    this.board.highlight([]);
    if (!this.dock.contains(this.actions) && this.session.status === 'playing') this.showActions();
  }

  /** «Назад» телефона сначала закрывает совет. */
  closeOnBack(): boolean {
    if (!this.dock.querySelector('.advice')) return false;
    this.closeHint();
    return true;
  }

  private render(): void {
    const { session, text: t, settings } = this;
    const { game, hintsLeft } = session;
    this.board.render(game.board, { selected: session.selected, mates: settings.highlight });
    const adds = addsLeft(game);
    const ready = adds > 0 && !hasPair(game.board);
    this.undo.disabled = !session.canUndo;
    this.adder.classList.toggle('ready', ready);
    this.adder.classList.toggle('spent', adds <= 0);
    this.adder.querySelector('small')!.textContent = String(adds);
    this.adder.setAttribute('aria-label', `${t.add}, ${t.leftAdds} ${adds}`);
    this.hint.querySelector('small')!.textContent = hintsLeft > 0 ? String(hintsLeft) : '';
    this.hint.querySelector('.icon-play')!.classList.toggle('shown', hintsLeft <= 0);
    this.hint.setAttribute('aria-label', `${t.hint}, ${hintsLeft > 0 ? `${t.leftAdds} ${hintsLeft}` : t.forAd}`);
    const left = leftOn(game.board);
    this.left.textContent = String(left);
    this.left.prepend(icon('sheet'));
    this.left.setAttribute('aria-label', `${t.left} ${left}`);
    if (!this.caption.classList.contains('message')) this.showCaption();
    this.tick();
  }

  private tick(): void {
    const text = formatTime(this.session.elapsedMs);
    if (this.time.textContent !== text) this.time.textContent = text;
    this.time.setAttribute('aria-label', `${this.text.time} ${text}`);
  }

  private showCaption(): void {
    window.clearTimeout(this.messageTimer);
    const { mode, game } = this.session;
    this.caption.classList.remove('message');
    this.caption.textContent = `${modeName(this.text, mode)}${mode.kind === 'free' ? ` · ${this.text.points} ${game.score}` : ''}`;
  }

  /** Короткое сообщение на месте номера уровня. */
  private say(message: string): void {
    window.clearTimeout(this.messageTimer);
    this.caption.classList.add('message');
    this.caption.textContent = message;
    this.messageTimer = window.setTimeout(() => this.showCaption(), MESSAGE_MS);
  }
}
