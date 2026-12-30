import { homeScene } from '../art/cabin';
import { chooseAds, RewardedAds, TEST_OUTCOMES, testAds, type TestOutcome } from '../canon/ads';
import { canonTexts, type CanonStrings } from '../canon/texts';
import { findHint, type ShotHint } from '../engine/hint';
import { randomFleet, type Fleet } from '../engine/fleet';
import { Mark } from '../engine/match';
import { createRandom } from '../engine/prng';
import { LEVELS, type Level } from '../engine/robot';
import { dictionaries, fill, formatTime, resolveLanguage, type Strings } from '../i18n';
import type { Catalog } from '../library/catalog';
import catalog from '../library/catalog.json';
import { libraryIcons, libraryView } from '../library/view';
import { inviteLink } from '../net/address';
import { OnlineRoom, type Ticket, type Wish } from '../net/client';
import { CODE_LENGTH, isCode, type Fault, type RoomState } from '../net/protocol';
import type { AdmobAds } from '../platform/admob';
import type { Cue, Feedback } from '../platform/feedback';
import type { Lifecycle } from '../platform/lifecycle';
import { QueuedWriter, type KeyValueStore } from '../platform/storage';
import { Duel } from '../state/duel';
import { parseDuel, parseTicket, serializeDuel } from '../state/save';
import { parseStats, recordFriend, recordRobot, type Stats, type Tally } from '../state/stats';
import { hasEffects, isSoft, parseSettings, THEMES, type Settings } from '../state/settings';
import type { Clock } from '../state/stopwatch';
import { BattleScreen, type Online } from './battle-screen';
import { logoSvg } from './brand';
import { clear, h } from './dom';
import { icon, useSoftIcons } from './icons';
import { markPicture, shipPicture } from './sea';
import { SetupScreen } from './setup-screen';
import { showSplash } from './splash';

export interface AppPlatform {
  store: KeyValueStore;
  feedback: Feedback;
  lifecycle: Lifecycle;
  clock: Clock;
  /** `null` — пробное окно вместо ролика: без сети, на экране так и написано. */
  admob: AdmobAds | null;
  /** Первый экран нарисован: знак запуска Android можно убрать. */
  ready(): void;
  createId(): string;
  setBars(color: string, dark: boolean): void;
  /** Адрес сервера комнат или `null`, если онлайна в этой сборке нет. */
  server: string | null;
  /** Код из ссылки-приглашения. */
  invited: string | null;
  share(text: string, link: string): Promise<'shared' | 'copied' | 'failed'>;
}

type Toggle = 'sound' | 'vibration' | 'showTimer' | 'aim' | 'reduceMotion';
type Screen = 'home' | 'tiers' | 'library' | 'setup' | 'battle' | 'lobby' | 'room';

/** Что общая витрина знает об этой сборке. В магазинной сборке testBuild станет false. */
const SHELF = { catalog: catalog as Catalog, current: 'g005', store: 'android', testBuild: true } as const;
/** Робот отвечает не сразу: за его выстрелом можно уследить. */
const THINK_MS = 950;

/** Всё о партии с другом. Состояние присылает сервер, здесь оно только хранится. */
interface Friend {
  room: OnlineRoom;
  state: RoomState | null;
  up: boolean;
  /** Соединиться уже пробовали, и не вышло. */
  lost: boolean;
  /** Когда кончится ход и когда перестанут ждать пропавшего, по часам телефона. */
  turnEnds: number | null;
  graceEnds: number | null;
  /** Комната закрылась, пока игрок смотрел итог. */
  closed: boolean;
}

/** Эта сборка пробная: ролик в ней заменяет подписанное окно. */
export const TEST_BUILD = SHELF.testBuild;

export class FleetApp {
  private readonly writer: QueuedWriter;
  private readonly ads: RewardedAds;
  /** Ход, для которого совет уже дан: посмотреть его ещё раз ничего не стоит. */
  private hinted = '';
  private readonly systemCalm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private settings: Settings = parseSettings(null);
  private stats: Stats = parseStats(null);
  private duel: Duel | null = null;
  private friend: Friend | null = null;
  private ticket: Ticket | null = null;
  /** Результат этой онлайн-партии уже записан. */
  private counted = false;
  private battle: BattleScreen | null = null;
  private setup: SetupScreen | null = null;
  /** Для кого идёт расстановка: сила робота или `null` — друг. */
  private setupLevel: Level | null = null;
  private lastFleet: Fleet | null = null;
  private screen: Screen = 'home';
  private damaged = false;
  private sheet: { element: HTMLElement; back: () => void; from: Element | null } | null = null;

  constructor(private readonly root: HTMLElement, private readonly platform: AppPlatform) {
    this.writer = new QueuedWriter(platform.store);
    this.ads = new RewardedAds(platform.admob ?? chooseAds(TEST_BUILD, testAds((_, answer) => this.openTestAd(answer))));
  }

  async start(): Promise<void> {
    const [settings, stats, game, seat] = await Promise.all(['settings', 'stats', 'game', 'seat'].map((key) => this.read(key)));
    this.settings = parseSettings(settings);
    this.stats = parseStats(stats);
    this.ticket = this.platform.server ? parseTicket(seat) : null;
    this.counted = (seat as { counted?: unknown } | null)?.counted === true;
    if (game) {
      const saved = parseDuel(game);
      if (saved) this.duel = Duel.restore(saved, this.platform.clock, this.thinking, this.duelChanged);
      this.damaged = !saved;
    }
    this.applyLook();
    this.platform.lifecycle.onHide(() => this.handleHide());
    this.platform.lifecycle.onShow(() => this.friend?.room.wake());
    this.platform.lifecycle.onBack(() => this.handleBack());
    window.addEventListener('resize', () => this.handleResize());
    window.setInterval(() => this.friendTick(), 1000);
    this.systemCalm.addEventListener('change', () => this.applyLook());
    showSplash(this.text.title, this.settings.theme === 'dark', this.isCalm);
    this.showHome();
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => this.platform.ready()));
    const { invited } = this.platform;
    if (isCode(invited)) this.connect(this.ticket?.code === invited ? { t: 'resume', ticket: this.ticket } : { t: 'join', code: invited });
  }

  /** Испорченная запись равна пустой, но о потерянной партии мы скажем. */
  private async read(key: string): Promise<unknown> {
    try {
      const text = await this.platform.store.get(key);
      if (!text) return null;
      try {
        return JSON.parse(text);
      } catch {
        return key === 'game' ? 'damaged' : null;
      }
    } catch (error) {
      console.warn('Read failed', error);
      return null;
    }
  }

  private get text(): Strings {
    return dictionaries[this.language];
  }
  private get canon(): CanonStrings {
    return canonTexts[this.language];
  }
  private get language(): 'ru' | 'en' {
    return resolveLanguage(this.settings.language, navigator.languages);
  }
  private get isCalm(): boolean {
    return this.settings.reduceMotion || this.systemCalm.matches;
  }
  private readonly thinking = () => THINK_MS;

  private applyLook(): void {
    const { theme, showTimer } = this.settings;
    const page = document.documentElement;
    page.lang = this.language;
    page.dataset.theme = theme;
    page.dataset.shape = isSoft(theme) ? 'soft' : 'classic';
    page.classList.toggle('calm', this.isCalm);
    page.classList.toggle('no-timer', !showTimer);
    document.title = this.text.title;
    useSoftIcons(theme !== 'light');
    this.platform.setBars(getComputedStyle(page).getPropertyValue('--wall').trim(), theme === 'dark');
  }

  private readonly cue = (cue: Cue): void => {
    const { sound, vibration } = this.settings;
    this.platform.feedback.play(cue, { sound, vibration });
  };

  private saveGame(): void {
    const { duel } = this;
    this.writer.write('game', duel && !duel.isFinished ? serializeDuel(duel.snapshot()) : '');
  }
  private saveStats(stats: Stats): void {
    this.stats = stats;
    this.writer.write('stats', JSON.stringify(stats));
  }
  private saveSeat(): void {
    this.writer.write('seat', this.ticket ? JSON.stringify({ ...this.ticket, counted: this.counted }) : '');
  }

  // Экраны

  private show(screen: Screen, element: HTMLElement): void {
    this.dismissSheet();
    this.battle?.destroy();
    this.battle = null;
    this.setup?.destroy();
    this.setup = null;
    this.screen = screen;
    clear(this.root);
    this.root.append(element);
  }

  private get canContinue(): boolean {
    return !!this.duel && !this.duel.isFinished;
  }

  private showHome(): void {
    const t = this.text;
    const land = h('div', { class: 'land' });
    const button = (label: string, onclick: () => void, detail = '', style = '') =>
      h('button', { class: `button ${style}`, onclick }, label, detail ? h('small', {}, detail) : null);
    const main = this.ticket ? 'friend' : this.canContinue ? 'continue' : 'robot';
    const cover = h(
      'div',
      { class: 'cover' },
      h('header', { class: 'hero' }, h('h1', {}, t.title), h('p', {}, t.tagline)),
      land,
      this.damaged ? h('p', { class: 'notice', role: 'status' }, t.damaged) : null,
      h(
        'nav',
        { class: 'menu' },
        this.ticket ? button(t.backToFriend, () => this.connect({ t: 'resume', ticket: this.ticket! }), '', 'primary') : null,
        this.canContinue ? button(t.continue, () => this.resumeDuel(), t.tiers[this.duel!.level], main === 'continue' ? 'primary' : '') : null,
        button(t.robot, () => this.showTiers(), '', main === 'robot' ? 'primary' : ''),
        this.ticket ? null : button(t.friend, () => this.showLobby(), this.platform.server ? '' : t.soon),
        h('button', { class: 'button shelf-button', onclick: () => this.showLibrary() }, libraryIcons(SHELF), t.library),
        h('div', { class: 'menu-row' }, button(t.settings, () => this.openSettings(), '', 'quiet'), button(t.help, () => this.openHelp(), '', 'quiet')),
      ),
    );
    this.show('home', h('main', { class: 'screen home' }, cover));
    const { theme } = this.settings;
    if (!hasEffects(theme)) return;
    const base = cover.getBoundingClientRect();
    const box = land.getBoundingClientRect();
    cover.prepend(homeScene(theme, cover.clientWidth, cover.scrollHeight, box.top - base.top, box.bottom - base.top - 14));
  }

  private page(title: string, back: () => void, ...content: (Node | null)[]): HTMLElement {
    return h(
      'main',
      { class: 'screen page' },
      h('div', { class: 'bar' }, h('button', { class: 'icon-button', 'aria-label': this.text.back, onclick: back }, icon('back')), h('h1', {}, title), h('span', { class: 'tally' })),
      h('div', { class: 'scroll' }, ...content),
    );
  }

  private facts({ games, wins, best }: Tally): HTMLElement | null {
    const t = this.text;
    return games === 0 ? null : h('small', { class: 'facts' }, [`${t.wins} ${wins} ${t.of} ${games}`, best === null ? '' : `${t.best} ${best}`].filter(Boolean).join(' · '));
  }

  private showTiers(): void {
    const t = this.text;
    const { last, robot } = this.stats;
    const card = (level: Level) =>
      h(
        'button',
        { class: `tier${level === last ? ' last' : ''}`, onclick: () => this.chooseLevel(level) },
        h(
          'span',
          { class: 'tier-head' },
          h('strong', {}, t.tiers[level]!),
          h('span', { class: 'marks', 'aria-hidden': 'true' }, ...LEVELS.map((i) => h('i', { class: i <= level ? 'on' : '' }))),
        ),
        h('span', { class: 'tier-hint' }, t.tierHints[level]!),
        this.facts(robot[level]),
      );
    this.show('tiers', this.page(t.chooseTier, () => this.showHome(), ...LEVELS.map(card), h('p', { class: 'hint' }, t.tierRules)));
  }

  /** «Наши игры»: одна витрина на всю серию, правило G-CELL-R01. Партию не трогает. */
  private showLibrary(): void {
    const logo = h('div', { class: 'library-logo' });
    logo.innerHTML = logoSvg(this.settings.theme === 'dark');
    const open = (url: string) => void window.open(url, '_blank');
    const view = libraryView({ ...SHELF, language: this.language, still: this.isCalm, button: 'button primary', open });
    this.show('library', this.page(this.text.library, () => this.showHome(), logo, view));
  }

  // Партия с роботом

  private chooseLevel(level: Level): void {
    const t = this.text;
    if (this.canContinue) this.confirm(t.restartAsk, t.otherHint, t.yes, () => this.showSetup(level), () => this.dismissSheet());
    else this.showSetup(level);
  }

  private showSetup(level: Level | null, fleet: Fleet = this.lastFleet ?? this.newFleet()): void {
    const t = this.text;
    const online = level === null;
    const screen = new SetupScreen(fleet, createRandom(this.platform.createId()), t, this.settings, online ? t.ready : t.start, {
      back: () => (online ? this.askLeave() : this.showTiers()),
      menu: online ? () => this.openFriendMenu() : null,
      cue: this.cue,
      done: (ready) => {
        this.lastFleet = ready;
        if (online) this.friend?.room.send({ t: 'fleet', fleet: ready });
        else this.startDuel(ready, level);
      },
    });
    this.show('setup', screen.element);
    this.setup = screen;
    this.setupLevel = level;
    screen.layout();
  }

  private newFleet(): Fleet {
    return randomFleet(createRandom(this.platform.createId()));
  }

  private startDuel(fleet: Fleet, level: Level): void {
    this.duel?.pause();
    this.duel = Duel.start(fleet, level, this.platform.createId(), this.platform.clock, this.thinking, this.duelChanged);
    this.damaged = false;
    if (this.stats.last !== level) this.saveStats({ ...this.stats, last: level });
    this.saveGame();
    this.cue('call');
    this.showDuel();
  }

  private resumeDuel(): void {
    this.damaged = false;
    this.showDuel();
  }

  private showDuel(): void {
    const duel = this.duel!;
    const screen = new BattleScreen(duel.view, null, this.text, this.settings, this.isCalm, {
      back: () => this.leaveDuel(),
      menu: () => this.openPause(),
      cue: this.cue,
      fire: (cell) => duel.fire(cell),
      again: () => this.showSetup(duel.level),
      home: () => this.leaveDuel(),
      time: () => duel.elapsedMs,
      hint: { left: () => duel.hintsLeft, used: () => !duel.isClean, ask: () => this.takeHint(duel) },
    });
    this.show('battle', screen.element);
    this.battle = screen;
    screen.layout();
    duel.resume();
  }

  private readonly duelChanged = (): void => {
    const duel = this.duel!;
    const { view } = duel;
    if (view.winner) this.saveStats(recordRobot(this.stats, duel.level, view.winner === 'me', duel.isClean ? view.shots : null));
    this.saveGame();
    this.battle?.update(view);
  };

  // Советы и добровольная реклама. Только в партии с роботом.

  private takeHint(duel: Duel): ShotHint | null {
    const { foeMarks, shots } = duel.view;
    const hint = findHint(foeMarks);
    if (!hint) return null;
    const move = `${duel.id}-${shots}`;
    if (this.hinted !== move) {
      if (!duel.useHint()) {
        this.openHintOffer();
        return null;
      }
      this.hinted = move;
      this.saveGame();
    }
    return hint;
  }

  /** Советы кончились: партия стоит, пока игрок решает. */
  private openHintOffer(note = ''): void {
    const { duel, battle, canon } = this;
    if (!duel || !battle) return;
    duel.pause();
    battle.cover(true);
    this.saveGame();
    this.openSheet(
      canon.noHints,
      () => this.closePause(),
      h('p', { class: 'hint', role: 'status' }, note || canon.noHintsText),
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'button primary', onclick: () => void this.watchAd() }, icon('film'), h('span', {}, canon.hintForAd)),
        h('button', { class: 'button', onclick: () => this.closePause() }, canon.noHint),
      ),
    );
  }

  private async watchAd(): Promise<void> {
    const { duel, battle, canon } = this;
    if (!duel || !battle) return;
    // Номер просьбы записывается вместе с партией только по награде, поэтому дважды она не начислится.
    const id = this.platform.createId();
    const answer = this.ads.request('extra_hint', () => {
      if (this.duel === duel && !duel.isFinished && duel.grantHint(id)) this.saveGame();
    });
    if (this.ads.state === 'loading') {
      const stop = () => this.ads.stopWaiting();
      this.openSheet(canon.adLoading, stop, h('p', { class: 'hint' }, canon.adLoadingText), h('div', { class: 'menu' }, h('button', { class: 'button', onclick: stop }, canon.dontWait)));
    }
    const result = await answer;
    // Пока ждали, игрок мог уйти: чужой экран не трогаем.
    if (result === 'busy' || this.battle !== battle || this.duel !== duel) return;
    if (result === 'rewarded') {
      this.closePause();
      battle.askHint();
    } else this.openHintOffer(result === 'cancelled' ? '' : canon.noAdHint);
  }

  /** Пробное окно вместо ролика: каждый исход можно выбрать. */
  private openTestAd(answer: (outcome: TestOutcome) => void): void {
    const { canon } = this;
    const names: Record<TestOutcome, string> = {
      rewarded: canon.testRewarded,
      closed: canon.testClosed,
      noFill: canon.testNoFill,
      offline: canon.testOffline,
      failed: canon.testFailed,
      slow: canon.testSlow,
    };
    this.openSheet(
      canon.testTitle,
      () => answer('closed'),
      h('p', { class: 'hint' }, canon.testText),
      h('div', { class: 'menu' }, ...TEST_OUTCOMES.map((outcome) => h('button', { class: outcome === 'rewarded' ? 'button primary' : 'button', onclick: () => answer(outcome) }, names[outcome]))),
    );
  }

  private leaveDuel(): void {
    this.duel?.pause();
    this.saveGame();
    this.showHome();
  }

  // Партия с другом

  private showLobby(fault: Fault | null = null): void {
    const t = this.text;
    const { server } = this.platform;
    const input = h('input', {
      class: 'code-input',
      id: 'code',
      type: 'text',
      inputmode: 'numeric',
      autocomplete: 'off',
      maxlength: CODE_LENGTH + 2,
      placeholder: '••••••',
      oninput: () => {
        const digits = input.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
        if (digits !== input.value) input.value = digits;
        enter.disabled = !isCode(digits);
      },
    });
    const enter = h('button', { class: 'button', type: 'submit', disabled: true }, t.join);
    const form = h('form', { class: 'chapter' }, h('h2', {}, t.haveCode), h('label', { for: 'code' }, t.codeLabel), input, h('div', { class: 'menu' }, enter));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (isCode(input.value)) this.connect({ t: 'join', code: input.value });
    });
    const { friend } = this.stats;
    this.show(
      'lobby',
      this.page(
        t.friend,
        () => this.showHome(),
        fault ? h('p', { class: 'notice', role: 'alert' }, t.faults[fault]) : null,
        ...(server
          ? [
              h('p', { class: 'hint' }, t.onlineHint),
              h('section', { class: 'chapter' }, h('button', { class: 'button primary', onclick: () => this.connect({ t: 'create' }) }, t.createRoom)),
              h('div', { class: 'room' }, form),
              friend.games > 0 ? h('p', { class: 'hint' }, `${t.wins} ${friend.wins} ${t.of} ${friend.games}`) : null,
            ]
          : [h('p', { class: 'notice' }, t.noServer)]),
      ),
    );
  }

  private connect(wish: Wish): void {
    const { server } = this.platform;
    if (!server) return this.showLobby();
    this.friend?.room.close();
    if (wish.t !== 'resume') this.forgetSeat();
    const mine = () => this.friend === friend;
    const friend: Friend = {
      state: null,
      up: false,
      lost: false,
      turnEnds: null,
      graceEnds: null,
      closed: false,
      room: new OnlineRoom(server, wish, {
        seat: (ticket) => {
          if (!mine()) return;
          this.ticket = ticket;
          this.saveSeat();
        },
        state: (state) => mine() && this.friendState(state),
        fault: (fault) => mine() && this.friendFault(fault),
        link: (up) => {
          if (!mine()) return;
          friend.up = up;
          friend.lost = !up;
          if (!up) this.battle?.release();
          this.friendTick();
          if (this.screen === 'room') this.showRoom();
        },
      }),
    };
    this.friend = friend;
    this.showRoom();
  }

  /** Ожидание: соединение, затем код для друга. */
  private showRoom(): void {
    const t = this.text;
    const { friend } = this;
    const code = friend?.state?.code;
    const wait = (line: string) => h('p', { class: 'wait', role: 'status' }, h('i', {}), line);
    const share = h('button', { class: 'button primary', onclick: () => void send() }, icon('share'), h('span', {}, t.share));
    const send = async () => {
      const result = await this.platform.share(fill(t.invite, code!), inviteLink(this.platform.server!, code!));
      if (result === 'copied') share.lastChild!.textContent = t.copied;
    };
    this.show(
      'room',
      this.page(
        t.friend,
        () => this.leaveFriend(),
        code && friend?.up
          ? h('section', { class: 'chapter room' }, h('h2', {}, t.roomCode), h('p', { class: 'room-code' }, `${code.slice(0, 3)} ${code.slice(3)}`), h('p', { class: 'hint' }, t.sendCode), share, wait(t.waitingFoe))
          : h('section', { class: 'chapter room' }, wait(friend?.lost ? t.noLink : t.connecting)),
      ),
    );
  }

  private friendState(state: RoomState): void {
    const friend = this.friend!;
    const before = friend.state;
    const now = this.platform.clock();
    friend.state = state;
    friend.up = true;
    friend.turnEnds = state.turnMs === null ? null : now + state.turnMs;
    friend.graceEnds = state.graceMs === null ? null : now + state.graceMs;
    const { phase, view } = state;
    if (phase !== 'over' && this.counted) {
      this.counted = false;
      this.saveSeat();
    }
    if (phase === 'over' && view && !this.counted) {
      this.counted = true;
      this.saveSeat();
      this.saveStats(recordFriend(this.stats, view.winner === 'me', state.reason === 'fleet' ? view.shots : null));
    }
    if (phase === 'waiting') {
      this.showRoom();
    } else if (phase === 'placing') {
      if (this.screen !== 'setup' || this.setupLevel !== null || before?.phase === 'over') {
        this.showSetup(null);
        this.cue('call');
      }
      if (state.ready) this.setup!.wait(this.text.waitingFleet);
      this.friendTick();
    } else if (view) {
      if (this.screen === 'battle' && this.battle && (before?.phase === 'battle' || before?.phase === 'over')) {
        this.battle.update(view, this.onlineNow());
      } else {
        this.showFriendBattle();
        if (phase === 'battle') this.cue('call');
      }
    }
  }

  private showFriendBattle(): void {
    const { friend } = this;
    const view = friend?.state?.view;
    if (!friend || !view) return;
    const screen = new BattleScreen(view, this.onlineNow(), this.text, this.settings, this.isCalm, {
      back: () => this.askLeave(),
      menu: () => this.openFriendMenu(),
      cue: this.cue,
      fire: (cell) => friend.up && !!friend.state && friend.room.send({ t: 'fire', cell, v: friend.state.v }),
      again: () => void friend.room.send({ t: 'rematch' }),
      home: () => this.leaveFriend(),
      time: () => (friend.turnEnds === null ? null : Math.max(0, friend.turnEnds - this.platform.clock())),
    });
    this.show('battle', screen.element);
    this.battle = screen;
    screen.layout();
  }

  private onlineNow(): Online {
    const friend = this.friend!;
    const { state, up, closed, graceEnds } = friend;
    const foe = state?.foe;
    const gone = closed || !foe || foe.gone;
    return {
      notice: this.linkNotice(up, graceEnds),
      reason: state?.reason ?? null,
      rematch: gone ? 'gone' : state!.rematch ? 'sent' : foe.rematch ? 'asked' : 'none',
    };
  }

  /** Обратный отсчёт меняется раз в десять секунд: иначе его без конца читали бы вслух. */
  private linkNotice(up: boolean, graceEnds: number | null): string {
    const t = this.text;
    if (!up) return t.noLink;
    if (graceEnds === null) return '';
    const left = Math.max(0, graceEnds - this.platform.clock());
    return fill(t.foeOffline, formatTime(Math.ceil(left / 10_000) * 10_000));
  }

  private friendTick(): void {
    const { friend, setup, battle, text: t } = this;
    if (!friend?.state) return;
    const { phase, foe, ready } = friend.state;
    if (battle && this.screen === 'battle' && (phase === 'battle' || phase === 'over')) battle.refresh(this.onlineNow());
    else if (setup && this.setupLevel === null && phase === 'placing') {
      const quiet = ready ? t.waitingFleet : foe?.ready ? t.foeReady : t.setupHint;
      setup.setNote(!friend.up ? t.noLink : quiet);
    }
  }

  private friendFault(fault: Fault): void {
    const friend = this.friend!;
    if (fault === 'bad-fleet') {
      this.showSetup(null, this.newFleet());
      return;
    }
    // Своё место в другом окне остаётся: забывать его нельзя.
    if (fault !== 'replaced') this.forgetSeat();
    else this.ticket = null;
    if (this.screen === 'battle' && friend.state?.phase === 'over') {
      friend.closed = true;
      this.battle?.update(friend.state.view!, this.onlineNow());
      return;
    }
    this.friend = null;
    this.showLobby(fault);
  }

  private forgetSeat(): void {
    this.ticket = null;
    this.counted = false;
    this.saveSeat();
  }

  private leaveFriend(): void {
    const { friend } = this;
    this.friend = null;
    friend?.room.send({ t: 'leave' });
    friend?.room.close();
    this.forgetSeat();
    this.showHome();
  }

  private askLeave(): void {
    const t = this.text;
    const phase = this.friend?.state?.phase;
    if (phase === 'over' || !this.friend) return this.leaveFriend();
    this.confirm(t.leaveAsk, phase === 'battle' ? t.leaveHint : t.leaveRoomHint, t.leave, () => this.leaveFriend(), () => this.dismissSheet(), t.stay);
  }

  private openFriendMenu(): void {
    const t = this.text;
    const button = (label: string, onclick: () => void, style = '') => h('button', { class: `button ${style}`, onclick }, label);
    this.openSheet(
      t.menu,
      () => this.dismissSheet(),
      h('p', { class: 'hint' }, t.onlineRunning),
      h(
        'div',
        { class: 'menu' },
        button(t.continue, () => this.dismissSheet(), 'primary'),
        button(t.settings, () => this.openSettings()),
        button(t.help, () => this.openHelp()),
        button(t.leave, () => this.askLeave(), 'quiet'),
      ),
    );
  }

  // Окна

  private openSheet(title: string, back: () => void, ...content: (Node | null)[]): void {
    const from = this.sheet ? this.sheet.from : document.activeElement;
    this.sheet?.element.remove();
    const heading = h('h2', { id: 'sheet-title', tabindex: '-1' }, title);
    const element = h(
      'div',
      { class: 'sheet' },
      h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' }, heading, ...content),
    );
    this.sheet = { element, back, from };
    this.root.firstElementChild?.setAttribute('aria-hidden', 'true');
    this.root.append(element);
    heading.focus({ preventScroll: true });
  }

  private dismissSheet(): void {
    const { sheet } = this;
    if (!sheet) return;
    this.sheet = null;
    sheet.element.remove();
    this.root.firstElementChild?.removeAttribute('aria-hidden');
    if (sheet.from instanceof HTMLElement && sheet.from.isConnected) sheet.from.focus({ preventScroll: true });
  }

  private confirm(title: string, hint: string, yes: string, run: () => void, back: () => void, no = this.text.cancel): void {
    this.openSheet(
      title,
      back,
      h('p', { class: 'hint' }, hint),
      h('div', { class: 'menu' }, h('button', { class: 'button primary', onclick: run }, yes), h('button', { class: 'button quiet', onclick: back }, no)),
    );
  }

  private get inDuel(): boolean {
    return this.screen === 'battle' && !this.friend;
  }

  private openPause(): void {
    const { duel, text: t } = this;
    if (!duel || duel.isFinished || !this.battle) return;
    duel.pause();
    this.battle.cover(true);
    this.saveGame();
    const button = (label: string, onclick: () => void, style = '') => h('button', { class: `button ${style}`, onclick }, label);
    this.openSheet(
      t.pause,
      () => this.closePause(),
      h('p', { class: 'hint' }, t.pausedHint),
      h(
        'div',
        { class: 'menu' },
        button(t.continue, () => this.closePause(), 'primary'),
        button(t.restart, () => this.confirm(t.restartAsk, t.otherHint, t.yes, () => this.showSetup(duel.level), () => this.openPause())),
        button(t.settings, () => this.openSettings(), 'quiet'),
        button(t.home, () => this.leaveDuel(), 'quiet'),
      ),
    );
  }

  private closePause(): void {
    this.dismissSheet();
    this.battle?.cover(false);
    this.duel?.resume();
  }

  private openSettings(): void {
    const t = this.text;
    const { settings } = this;
    const back = () => (this.inDuel ? this.openPause() : this.dismissSheet());
    const toggle = (name: Toggle) => {
      const input = h('input', { type: 'checkbox', name, onchange: () => this.change({ [name]: input.checked }) });
      input.checked = settings[name];
      return h('label', { class: 'option' }, h('span', {}, t[name]), input);
    };
    const choice = <K extends 'theme' | 'language'>(name: K, label: string, options: readonly (readonly [Settings[K], string])[]) => {
      const select = h(
        'select',
        { name, onchange: () => this.change({ [name]: select.value }) },
        ...options.map(([value, title]) => h('option', { value, selected: settings[name] === value }, title)),
      );
      return h('label', { class: name === 'theme' ? 'option tall' : 'option' }, h('span', {}, label), select);
    };
    this.openSheet(
      t.settings,
      back,
      h(
        'div',
        { class: 'options' },
        toggle('sound'),
        toggle('vibration'),
        toggle('showTimer'),
        toggle('aim'),
        toggle('reduceMotion'),
        choice('theme', t.theme, THEMES.map((v) => [v, t.themes[v]] as const)),
        choice('language', t.language, [['auto', t.languageAuto], ['ru', 'Русский'], ['en', 'English']]),
      ),
      this.platform.admob ? h('button', { class: 'button quiet', onclick: () => this.platform.admob!.privacy() }, t.adPrivacy) : null,
      h('button', { class: 'button primary', onclick: back }, t.close),
    );
  }

  private change(part: Partial<Record<keyof Settings, unknown>>): void {
    this.settings = parseSettings({ ...this.settings, ...part });
    this.writer.write('settings', JSON.stringify(this.settings));
    this.applyLook();
    const scroll = this.sheet?.element.querySelector('.panel')?.scrollTop ?? 0;
    this.redraw();
    this.openSettings();
    const panel = this.sheet!.element.querySelector('.panel')!;
    panel.scrollTop = scroll;
    panel.querySelector<HTMLElement>(`[name="${Object.keys(part)[0]}"]`)?.focus({ preventScroll: true });
    this.sheet!.element.classList.add('steady');
  }

  /** Перерисовывает экран под окном настроек. Партия и расстановка остаются. */
  private redraw(): void {
    if (this.screen === 'home') this.showHome();
    else if (this.screen === 'setup') {
      this.showSetup(this.setupLevel, this.setup!.ships);
      if (this.setupLevel === null && this.friend?.state?.ready) this.setup!.wait(this.text.waitingFleet);
      this.friendTick();
    } else if (this.screen === 'battle' && this.friend) {
      this.showFriendBattle();
    } else if (this.screen === 'battle') {
      this.showDuel();
      this.duel!.pause();
      this.battle!.cover(true);
    }
  }

  private openHelp(): void {
    const t = this.text;
    const line = (picture: Node, text: string) => h('li', {}, h('span', { class: 'token' }, picture), h('span', {}, text));
    this.openSheet(
      t.help,
      () => this.dismissSheet(),
      h(
        'ul',
        { class: 'rules' },
        line(shipPicture(3), t.helpFleet),
        line(markPicture(Mark.MISS), t.helpFire),
        line(markPicture(Mark.HIT), t.helpHit),
        line(markPicture(Mark.SUNK), t.helpSunk),
        line(icon('ship'), t.helpWin),
        line(icon('bulb'), t.helpHint),
        line(icon('share'), t.helpFriend),
      ),
      h('button', { class: 'button primary', onclick: () => this.dismissSheet() }, t.close),
    );
  }

  // События телефона

  private handleHide(): void {
    this.platform.feedback.suspend();
    if (!this.inDuel || !this.duel) return;
    if (!this.duel.isFinished && !this.sheet) this.openPause();
    this.saveGame();
  }

  private handleBack(): void {
    if (this.sheet) this.sheet.back();
    else if (this.screen === 'battle' && !this.friend) this.leaveDuel();
    else if (this.screen === 'setup' && this.setupLevel !== null) this.showTiers();
    else if (this.screen === 'battle' || this.screen === 'setup') this.askLeave();
    else if (this.screen === 'room') this.leaveFriend();
    else if (this.screen !== 'home') this.showHome();
    else this.platform.lifecycle.minimize();
  }

  private handleResize(): void {
    this.battle?.layout();
    this.setup?.layout();
    if (this.screen === 'home' && !this.sheet) this.showHome();
  }
}
