import { Gallows } from '../art/gallows';
import { wall } from '../art/yard';
import { CLUES, TRIES, triesLeft } from '../engine/game';
import { formatTime, modeName, type Strings } from '../i18n';
import type { Cue } from '../platform/feedback';
import type { Prize, RewardResult } from '../platform/rewards';
import type { Session } from '../state/session';
import { hasEffects, type Settings } from '../state/settings';
import { entryOf, type Entry } from '../words';
import { clear, h } from './dom';
import { Effects } from './effects';
import { icon } from './icons';
import { Keyboard } from './keyboard';
import { WordView } from './word-view';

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

/** Итог ждёт, пока человечек помашет. Касание пропускает ожидание. */
const FINALE_MS = 1500;
/** Касание, назвавшее последнюю букву, не должно нажать появившуюся кнопку. */
const GUARD_MS = 400;
const MESSAGE_MS = 2600;

export class GameScreen {
  readonly element: HTMLElement;
  private readonly entry: Entry;
  private readonly word: WordView;
  private readonly keyboard: Keyboard;
  private readonly drawing = new Gallows();
  private readonly effects: Effects | null;
  private readonly clue = h('p', { class: 'clue' });
  private readonly stage: HTMLElement;
  private readonly dock = h('div', { class: 'dock' });
  private readonly time = h('span', { class: 'timer', id: 'time' });
  private readonly left = h('span', { class: 'left', id: 'left', role: 'img' });
  private readonly caption = h('p', { class: 'caption', role: 'status' });
  private readonly hint: HTMLButtonElement;
  private readonly actions: HTMLElement;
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
    this.entry = entryOf(session.lang, session.game.puzzle.word);
    this.word = new WordView(t, this.entry.word);
    this.keyboard = new Keyboard(t, session.lang, (letter) => this.guess(letter));
    this.hint = h('button', { class: 'button hint-key', onclick: () => this.takeHint() }, icon('bulb'), h('span', { class: 'label' }, t.hint), h('small', { 'aria-hidden': 'true' }), icon('play'));
    this.actions = h('div', { class: 'actions' }, this.keyboard.element, this.hint);
    this.stage = h('div', { class: 'stage' }, this.drawing.element, this.word.element, this.clue);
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
    this.render();
    if (session.isFinished) this.showResult();
    else if (session.status === 'stuck') this.offerChance();
    else this.showActions();
    this.showCaption();
  }

  layout(): void {
    const { clientWidth } = this.stage;
    if (!clientWidth) return;
    this.word.layout(Math.min(clientWidth - 4, 560));
    if (!hasEffects(this.settings.theme)) return;
    const next = wall(this.settings.theme, this.element.clientWidth, this.element.clientHeight);
    if (this.backdrop) this.backdrop.replaceWith(next);
    else this.element.prepend(next);
    this.backdrop = next;
  }

  destroy(): void {
    window.clearInterval(this.clockTimer);
    window.clearTimeout(this.messageTimer);
    window.clearTimeout(this.finaleTimer);
    this.keyboard.cancelGesture();
    this.effects?.stop();
  }

  /** Слово прячется на паузе, чтобы над ним не думали бесплатно. */
  cover(hidden: boolean): void {
    this.keyboard.cancelGesture();
    this.element.classList.toggle('covered', hidden);
    this.tick();
  }

  private guess(letter: string): void {
    const { session, text: t } = this;
    if (session.status !== 'playing' || session.isPaused || !session.guess(letter)) return;
    const { game } = session;
    const hit = game.puzzle.word.includes(letter);
    this.render();
    if (hit) this.opened(letter);
    else if (triesLeft(game) > 0) this.on.cue('miss');
    this.on.changed();
    if (this.concluded()) return;
    this.say(hit ? t.hit : triesLeft(game) === 1 ? t.lastTry : t.miss);
  }

  /** Буква встала на свои места: тихий сигнал и щепотка блёсток. */
  private opened(letter: string): void {
    this.on.cue(this.session.isFinished ? 'win' : 'hit');
    this.effects?.sparkle(this.word.centers(letter, this.element).map((spot) => ({ ...spot, delay: 0 })), 34);
  }

  /** Партия кончилась или ждёт выбора игрока. */
  private concluded(): boolean {
    const { session } = this;
    if (session.isFinished) {
      if (session.status === 'lost') this.on.cue('over');
      this.finish();
    } else if (session.status === 'stuck') {
      this.on.cue('miss');
      this.offerChance();
    } else return false;
    return true;
  }

  /** Первый совет даёт подсказку точнее, следующие открывают буквы. */
  private takeHint(): void {
    const { session, text: t } = this;
    if (session.status !== 'playing' || session.isPaused) return;
    const move = session.useHint();
    if (!move) {
      this.offerHint();
      return;
    }
    this.render();
    if (move === '?') this.on.cue('clue');
    else this.opened(move.slice(1));
    this.on.changed();
    if (this.concluded()) return;
    this.say(move === '?' ? (session.game.clues === CLUES ? t.exactShown : t.foggyShown) : `${t.letterShown}: ${move.slice(1)}`);
  }

  /** Рисунок закончен: стереть палочку за рекламу или остановиться. Решает только игрок. */
  private offerChance(noAd = false): void {
    const { text: t, session, on } = this;
    this.showCaption();
    const end = () => {
      if (this.watching) return;
      session.giveUp();
      on.cue('over');
      on.changed();
      this.finish();
    };
    const card = this.choice('stuck', noAd ? t.noAdStuck : t.stuck, [
      h('button', { class: 'button primary', onclick: () => void this.earn('try') }, icon('play'), h('span', {}, t.tryForAd)),
      h('button', { class: 'button quiet', onclick: end }, t.giveUp),
    ]);
    this.guard(card);
  }

  private offerHint(noAd = false): void {
    const { text: t } = this;
    this.choice('advice', noAd ? t.noAdHint : t.noHints, [
      h('button', { class: 'button primary', onclick: () => void this.earn('hint') }, icon('play'), h('span', {}, t.hintForAd)),
      h('button', { class: 'button quiet', onclick: () => this.showActions() }, t.noHint),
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
      if (prize === 'hint') this.takeHint();
      else on.cue('hit');
    } else if (prize === 'try') {
      this.offerChance(result === 'unavailable');
    } else {
      this.offerHint(result === 'unavailable');
    }
  }

  /** Карточка выбора на месте букв. Место для покупки «Играть без рекламы» — перед последней кнопкой. */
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
      const spots = this.drawing.spots(this.element).map((spot, i) => ({ ...spot, delay: i * 90 }));
      this.effects.sparkle(spots, 48);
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
    const { text: t, session, on, entry } = this;
    const won = session.status === 'won';
    const { title, note, next } = on.ending();
    const heading = h('h2', { tabindex: '-1' }, title);
    const details = h('p', { class: 'details' });
    if (won) {
      details.append(h('span', { class: 'timer' }, formatTime(session.elapsedMs)));
      details.append(session.isClean ? h('span', { class: 'badge' }, icon('star'), t.star) : h('span', { class: 'plain' }, t.withHelp));
    } else {
      details.append(h('span', { class: 'plain' }, t.tryAgain));
    }
    // После проигрыша слово уже известно, поэтому в свободной игре главным становится следующее.
    const fresh = !won && session.mode.kind === 'free';
    const buttons = fresh
      ? [h('button', { class: 'button quiet', onclick: on.back }, t.home), h('button', { class: 'button primary', onclick: on.next }, t.otherWord)]
      : won
        ? [h('button', { class: 'button quiet', onclick: on.again }, t.again), h('button', { class: 'button primary', onclick: on.next }, next)]
        : [h('button', { class: 'button quiet', onclick: on.back }, t.home), h('button', { class: 'button primary', onclick: on.again }, t.again)];
    const story = h('p', { class: 'story' }, entry.exact);
    const result = h('section', { class: `result ${won ? 'won' : 'lost'}` }, heading, details, story, h('div', { class: 'pair' }, ...buttons));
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

  /** «Назад» телефона сначала закрывает предложение совета. */
  closeOnBack(): boolean {
    if (!this.dock.querySelector('.advice')) return false;
    this.showActions();
    return true;
  }

  private render(): void {
    const { session, text: t, entry } = this;
    const { game, hintsLeft, status, isFinished } = session;
    this.word.render(game.found, isFinished, this.calm);
    this.keyboard.render(game.found, game.missed);
    this.drawing.render(TRIES - triesLeft(game), status);
    clear(this.clue);
    const clue = isFinished || game.clues === 1 ? entry.foggy : game.clues === CLUES ? entry.exact : t.noClue;
    this.clue.append(h('strong', {}, t.wordThemes[entry.theme]), h('span', { class: game.clues === 0 && !isFinished ? 'none' : '' }, clue));
    this.hint.querySelector('small')!.textContent = hintsLeft > 0 ? String(hintsLeft) : '';
    this.hint.querySelector('.icon-play')!.classList.toggle('shown', hintsLeft <= 0);
    this.hint.setAttribute('aria-label', `${t.hint}, ${hintsLeft > 0 ? `${t.leftHints} ${hintsLeft}` : t.forAd}`);
    const left = triesLeft(game);
    this.left.textContent = String(left);
    this.left.prepend(icon('heart'));
    this.left.setAttribute('aria-label', `${t.triesLeft} ${left}`);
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
    this.caption.classList.remove('message');
    this.caption.textContent = modeName(this.text, this.session.mode);
  }

  /** Короткое сообщение на месте номера уровня. */
  private say(message: string): void {
    window.clearTimeout(this.messageTimer);
    this.caption.classList.add('message');
    this.caption.textContent = message;
    this.messageTimer = window.setTimeout(() => this.showCaption(), MESSAGE_MS);
  }
}
