import { wall } from '../art/cabin';
import { cellsOf, FLEET, SIZE } from '../engine/fleet';
import { Mark, sizesLeft, type Last, type View } from '../engine/match';
import { cellName, fill, formatTime, type Strings } from '../i18n';
import type { Reason } from '../net/protocol';
import { canonTexts } from '../canon/texts';
import type { ShotHint } from '../engine/hint';
import type { Cue } from '../platform/feedback';
import { hasEffects, type Settings } from '../state/settings';
import { clear, h } from './dom';
import { Effects } from './effects';
import { attachGestures } from './gestures';
import { icon } from './icons';
import { Sea, shipPicture, snap } from './sea';

export interface BattleHandlers {
  back(): void;
  /** Пауза с роботом, меню с другом. */
  menu(): void;
  cue(cue: Cue): void;
  /** Возвращает ложь, если выстрел сейчас невозможен. */
  fire(cell: number): boolean;
  again(): void;
  home(): void;
  /** Советы есть только в партии с роботом: в игре с другом их не бывает. */
  hint?: {
    left(): number;
    used(): boolean;
    /** `null` — совета сейчас нет: игра сама предложит рекламу. */
    ask(): ShotHint | null;
  };
  /** Новые медали, их показывает итог. */
  news?(): readonly string[];
  /** Что показать в строке времени, мс. */
  time(): number | null;
}

/** Чем партия с другом отличается от партии с роботом. */
export interface Online {
  /** Сообщение о связи важнее хода боя. */
  notice: string;
  reason: Reason | null;
  rematch: 'none' | 'sent' | 'asked' | 'gone';
}

const LABEL = 18;
const MAX_CELL = 50;
const MESSAGE_MS = 2200;
/** Итог ждёт, пока блёстки соберутся в якорь. Касание пропускает ожидание. */
const FINALE_MS = 1500;
/** Касание, сделавшее последний ход, не должно нажать появившуюся кнопку. */
const GUARD_MS = 400;
const HURRY_MS = 15_000;

/** Бой. Экран одинаков для робота и друга: он знает только то, что игроку можно видеть. */
export class BattleScreen {
  readonly element: HTMLElement;
  private readonly foeSea: Sea;
  private readonly mySea: Sea;
  private readonly effects: Effects | null;
  private readonly stage = h('div', { class: 'stage' });
  private readonly dock = h('div', { class: 'dock' });
  private readonly log: HTMLElement;
  private readonly roster = h('div', { class: 'roster-ships' });
  private readonly turnLine = h('strong', {});
  private readonly event = h('span', { role: 'status' });
  private readonly status = h('div', { class: 'status' }, this.turnLine, this.event);
  private readonly time = h('span', { class: 'timer', id: 'time' });
  private readonly left = h('span', { id: 'left', role: 'img' });
  private readonly cancelGesture: () => void;
  private readonly clockTimer: number;
  private readonly foeName: string;
  private aimed: number | null = null;
  private hint: { shot: ShotHint; shown: boolean } | null = null;
  private readonly hintButton: HTMLButtonElement | null = null;
  private readonly hintPanel = h('section', { class: 'hint-panel', role: 'status' });
  /** Выстрел ушёл на сервер, ответа ещё нет. */
  private sent: number | null = null;
  private message = '';
  private messageTimer = 0;
  private finaleTimer = 0;
  private finale = false;
  private online: Online | null;
  private backdrop: HTMLElement | null = null;

  constructor(
    private view: View,
    online: Online | null,
    private readonly text: Strings,
    private readonly settings: Settings,
    private readonly calm: boolean,
    private readonly on: BattleHandlers,
  ) {
    const t = text;
    this.online = online;
    this.foeName = online ? t.friendName : t.robotName;
    this.foeSea = new Sea(t, t.foeSea, true, true);
    this.mySea = new Sea(t, t.mySea, false, false);
    this.mySea.element.classList.add('mini');
    this.stage.append(this.foeSea.element);
    this.log = h('div', { class: 'log' }, this.mySea.element, h('section', { class: 'roster' }, h('h2', {}, t.foeFleet), this.roster));
    if (on.hint) {
      this.hintButton = h('button', { class: 'hint-button', onclick: () => this.askHint() });
      this.log.lastElementChild!.append(this.hintButton);
    }
    this.dock.append(this.log);
    this.element = h(
      'main',
      { class: 'screen game battle' },
      h(
        'div',
        { class: 'bar' },
        h('button', { class: 'icon-button', 'aria-label': t.back, onclick: on.back }, icon('back')),
        this.left,
        this.time,
        h('button', { class: 'icon-button pause', 'aria-label': online ? t.menu : t.pause, onclick: on.menu }, icon(online ? 'menu' : 'pause')),
      ),
      this.status,
      this.stage,
      this.dock,
    );
    this.effects = !calm && hasEffects(settings.theme) ? new Effects(this.element, settings.theme) : null;
    this.cancelGesture = attachGestures(this.foeSea.waters, (cell) => this.tap(cell));
    this.element.addEventListener('pointerdown', () => this.finale && this.showResult(), true);
    this.clockTimer = window.setInterval(() => this.tick(), 250);
    this.render(false);
    if (view.winner) this.showResult();
  }

  /** Большое поле занимает ширину, низу остаётся не меньше, чем нужно итогу. */
  layout(): void {
    const { element, stage } = this;
    const { clientWidth, clientHeight } = element;
    if (!clientWidth) return;
    const wide = clientHeight <= 480 && clientWidth >= clientHeight;
    const style = getComputedStyle(element);
    const inner = clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const across = Math.min(MAX_CELL, (stage.clientWidth - LABEL - 4) / SIZE);
    const least = 142;
    const cell = snap(wide ? Math.min(across, (inner - LABEL - 4) / SIZE) : Math.min(across, (inner - 54 - 56 - least - LABEL - 4) / SIZE));
    this.foeSea.setSize(cell, LABEL);
    const dock = wide ? inner - 122 : Math.min(260, inner - 54 - 56 - cell * SIZE - LABEL - 6);
    element.style.setProperty('--dock', `${Math.max(least, dock)}px`);
    this.mySea.setSize(snap(Math.min(24, (Math.max(least, dock) - 14) / SIZE, (wide ? 300 * 0.46 : Math.min(clientWidth, 566) * 0.56) / SIZE)), 0);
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

  /** Новое состояние партии: от робота или с сервера. */
  update(view: View, online: Online | null = this.online): void {
    const before = this.view;
    this.view = view;
    this.online = online;
    this.hint = null;
    const moved = view.last !== null && (view.shots !== before.shots || !same(view.last, before.last) || view.turn !== before.turn);
    const shot = view.last && !same(view.last, before.last) ? view.last : null;
    this.sent = null;
    if (moved && this.aimed !== null && view.foeMarks[this.aimed] !== Mark.UNKNOWN) this.aimed = null;
    if (shot) {
      this.message = '';
      this.on.cue(view.winner ? (view.winner === 'me' ? 'win' : 'over') : shot.result);
    }
    this.render(!this.calm);
    if (shot?.result === 'sunk' && !view.winner) this.splash(shot);
    if (view.winner && !before.winner) {
      if (!shot) this.on.cue(view.winner === 'me' ? 'win' : 'over');
      this.finish();
    } else if (view.winner && !this.finale) {
      this.showResult(false);
    }
  }

  /** Партия та же, изменились только связь или время. */
  refresh(online: Online): void {
    this.online = online;
    this.showStatus();
  }

  /** Связь пропала: выстрел мог не дойти. */
  release(): void {
    this.sent = null;
    this.render(false);
  }

  private tap(cell: number): void {
    const { view, text: t } = this;
    if (view.turn !== 'me' || this.sent !== null) return;
    if (view.foeMarks[cell] !== Mark.UNKNOWN) {
      this.say(t.known);
      return;
    }
    if (this.settings.aim && this.aimed !== cell && !this.hint?.shown) {
      this.aimed = cell;
      this.on.cue('select');
      this.say(fill(t.aimed, cellName(t, cell)), true);
      this.render(false);
      return;
    }
    this.aimed = null;
    this.message = '';
    // Пока ответ в пути, клетка помечена. Робот отвечает сразу, и пометку снимет обновление.
    this.sent = cell;
    if (!this.on.fire(cell)) this.sent = null;
    if (this.sent !== null && this.online) this.render(false);
  }

  /** Совет в три касания: куда смотреть, почему, выстрел. Стреляет всегда сам игрок. */
  askHint(): void {
    if (this.view.turn !== 'me' || this.view.winner || this.hint) return;
    const shot = this.on.hint!.ask();
    if (!shot) return;
    this.aimed = null;
    this.hint = { shot, shown: false };
    this.on.cue('select');
    this.render(false);
    this.hintPanel.querySelector<HTMLElement>('.primary')?.focus({ preventScroll: true });
  }

  private renderHint(): void {
    const { hint, hintButton, hintPanel, text: t } = this;
    if (hintButton) {
      const canon = canonTexts[t.code];
      const left = this.on.hint!.left();
      clear(hintButton);
      hintButton.append(
        icon('bulb'),
        h('span', {}, t.hint),
        left > 0 ? h('b', { role: 'img', 'aria-label': `${canon.hintsLeft}: ${left}` }, String(left)) : h('b', { role: 'img', 'aria-label': canon.forAd }, icon('film')),
      );
      hintButton.disabled = this.view.turn !== 'me';
    }
    this.dock.classList.toggle('hinting', hint !== null);
    if (!hint) return hintPanel.remove();
    const { shot, shown } = hint;
    const where = shot.reason === 'likely' ? t.hintLookSea : t.hintLookShip;
    const why = fill(t.hintWhy[shot.reason], cellName(t, shot.cell));
    clear(hintPanel);
    hintPanel.append(
      h('p', {}, shown ? why : where),
      h(
        'div',
        { class: 'pair' },
        h('button', { class: 'button quiet', onclick: () => this.closeHint() }, t.close),
        shown
          ? h('button', { class: 'button primary', onclick: () => this.tap(shot.cell) }, t.hintFire)
          : h('button', { class: 'button primary', onclick: () => this.explainHint() }, t.hintAsk),
      ),
    );
    if (!hintPanel.isConnected) this.dock.append(hintPanel);
    // Крупный системный шрифт на маленьком экране: пояснение чуть мельче, зато кнопки видны.
    const words = hintPanel.firstElementChild as HTMLElement;
    for (let size = 17; size >= 11 && hintPanel.getBoundingClientRect().bottom > this.element.getBoundingClientRect().bottom - 6; size--) words.style.fontSize = `${size}px`;
  }

  private explainHint(): void {
    if (!this.hint) return;
    this.hint = { ...this.hint, shown: true };
    this.render(false);
    this.hintPanel.querySelector<HTMLElement>('.primary')?.focus({ preventScroll: true });
  }

  private closeHint(): void {
    this.hint = null;
    this.render(false);
    this.hintButton?.focus({ preventScroll: true });
  }

  private say(message: string, stay = false): void {
    window.clearTimeout(this.messageTimer);
    this.message = message;
    this.showStatus();
    if (!stay) {
      this.messageTimer = window.setTimeout(() => {
        this.message = '';
        this.showStatus();
      }, MESSAGE_MS);
    }
  }

  private splash({ by, cell }: Last): void {
    const { effects, view } = this;
    if (!effects) return;
    const sea = by === 'me' ? this.foeSea : this.mySea;
    const ship = (by === 'me' ? view.foeSunk : view.fleet).find((s) => cellsOf(s).includes(cell));
    if (!ship) return;
    const cells = cellsOf(ship);
    const from = cells.indexOf(cell);
    effects.wave(cells.map((c, i) => ({ ...sea.center(c, this.element), delay: Math.abs(i - from) * 70 })), sea.cellSize);
  }

  private render(fresh: boolean): void {
    const { view, text: t } = this;
    const { last } = view;
    this.foeSea.render(
      {
        marks: view.foeMarks,
        ships: [...view.foeSunk.map((ship) => ({ ship, style: 'found' as const })), ...view.foeRest.map((ship) => ({ ship, style: 'rest' as const }))],
        latest: last?.by === 'me' ? last.cell : null,
        aimed: this.hint?.shown ? this.hint.shot.cell : this.aimed,
        zone: this.hint?.shot.zone ?? [],
        sent: this.sent,
      },
      fresh,
    );
    this.foeSea.describe((cell) => t.marks[view.foeMarks[cell]!]!);
    this.mySea.render({ marks: view.myMarks, ships: view.fleet.map((ship) => ({ ship })), latest: last?.by === 'foe' ? last.cell : null }, fresh);
    const hurt = view.fleet.filter((ship) => cellsOf(ship).every((c) => view.myMarks[c] === Mark.SUNK)).length;
    this.mySea.waters.setAttribute('aria-label', `${t.mySea}: ${FLEET.length - hurt} ${t.of} ${FLEET.length}`);
    this.foeSea.element.classList.toggle('resting', view.turn === 'foe');

    const left = sizesLeft(view.foeSunk);
    this.left.textContent = String(left.length);
    this.left.prepend(icon('ship'));
    this.left.setAttribute('aria-label', `${t.left} ${left.length}`);
    // Два ряда по два вида: длинный рядом с коротким, чтобы на узком экране осталось место для «Совета».
    clear(this.roster);
    for (const size of [4, 1, 3, 2]) {
      const count = left.filter((s) => s === size).length;
      this.roster.append(
        h('span', { class: count ? 'kind' : 'kind gone', role: 'img', 'aria-label': `${fill(t.shipOf, String(size))}: ${count}` }, shipPicture(size, count === 0), h('b', {}, String(count))),
      );
    }
    this.renderHint();
    this.showStatus();
    this.tick();
  }

  private showStatus(): void {
    const { view, text: t, online, foeName } = this;
    const { last, turn } = view;
    const again = turn === 'me' && last?.by === 'me' && last.result !== 'miss';
    this.turnLine.textContent = turn === null ? '' : turn === 'foe' ? (online ? t.friendTurn : t.robotTurn) : again ? t.fireAgain : t.yourTurn;
    this.status.classList.toggle('mine', turn === 'me');
    const told = last ? `${last.by === 'me' ? t.you : foeName}: ${cellName(t, last.cell)}, ${(last.by === 'me' ? t.youResults : t.results)[last.result]}` : '';
    const line = (turn !== null && online?.notice) || this.message || told;
    // Одинаковую строку не переписываем, чтобы её не читали вслух дважды.
    if (this.event.textContent !== line) this.event.textContent = line;
  }

  private tick(): void {
    const ms = this.on.time();
    const text = ms === null ? '' : formatTime(this.online ? Math.ceil(ms / 1000) * 1000 : ms);
    if (this.time.textContent !== text) this.time.textContent = text;
    this.time.setAttribute('aria-label', `${this.online ? this.text.turnTime : this.text.time} ${text}`);
    this.time.classList.toggle('hurry', !!this.online && this.view.turn === 'me' && ms !== null && ms <= HURRY_MS);
    // Обратный отсчёт с другом — правило партии, его настройка не прячет.
    this.time.classList.toggle('timer', !this.online);
  }

  private finish(): void {
    if (this.view.winner !== 'me' || !this.effects) {
      this.showResult();
      return;
    }
    const box = this.foeSea.waters.getBoundingClientRect();
    const base = this.element.getBoundingClientRect();
    this.effects.anchor(box.left - base.left, box.top - base.top, box.width, box.height);
    this.finale = true;
    this.element.classList.add('finishing');
    this.finaleTimer = window.setTimeout(() => this.showResult(), FINALE_MS);
  }

  private showResult(first = true): void {
    window.clearTimeout(this.finaleTimer);
    this.finale = false;
    this.element.classList.remove('finishing');
    this.element.classList.add('finished');
    const { text: t, view, online, on } = this;
    const won = view.winner === 'me';
    const heading = h('h2', { tabindex: '-1' }, won ? t.won : t.lost);
    const ms = online ? null : on.time();
    const why = online?.reason && online.reason !== 'fleet' ? (won ? t.reasons : t.lostReasons)[online.reason] : '';
    const asked = online?.rematch === 'asked' ? t.rematchAsked : online?.rematch === 'gone' && !why ? t.foeGone : '';
    const details = h(
      'p',
      {},
      asked || why ? h('span', {}, asked || why) : h('span', {}, `${t.shots} ${view.shots}`),
      ms !== null ? h('span', { class: 'timer' }, formatTime(ms)) : null,
      on.hint?.used() ? h('span', {}, t.withHints) : null,
      ...(on.news?.() ?? []).slice(0, 1).map((line) => h('span', {}, line)),
    );
    const label = !online ? t.again : online.rematch === 'sent' ? t.rematchSent : t.rematch;
    const again = h('button', { class: 'button primary', onclick: on.again, disabled: online?.rematch === 'sent' || online?.rematch === 'gone' }, label);
    const result = h(
      'section',
      { class: `result ${won ? 'won' : 'lost'}` },
      heading,
      details,
      h('div', { class: 'pair' }, h('button', { class: 'button quiet', onclick: on.home }, t.home), again),
    );
    clear(this.dock);
    this.dock.append(result);
    if (!first) return;
    result.classList.add('guarded');
    window.setTimeout(() => result.classList.remove('guarded'), GUARD_MS);
    heading.focus({ preventScroll: true });
  }
}

const same = (a: Last | null, b: Last | null): boolean => a?.by === b?.by && a?.cell === b?.cell;
