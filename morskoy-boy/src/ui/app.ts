import { homeScene, wall } from '../art/cabin';
import { chooseAds, RewardedAds, TEST_OUTCOMES, testAds, type Placement, type TestOutcome } from '../canon/ads';
import { canonTexts, type CanonStrings } from '../canon/texts';
import { findHint, type ShotHint } from '../engine/hint';
import { randomFleet, type Fleet } from '../engine/fleet';
import { Mark } from '../engine/match';
import { createRandom } from '../engine/prng';
import { LEVELS, type Level } from '../engine/robot';
import { dictionaries, fill, formatDay, formatTime, resolveLanguage, type Strings } from '../i18n';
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
import { markPicture, NOTE, shipPicture } from './sea';
import { SetupScreen } from './setup-screen';
import { albumPages, calendar, medalGoal, medalList, photo } from './collections';
import { journeyMap } from './journey';
import { QuestScreen, type QuestResult } from './quest-screen';
import { isSameMode, LEVEL_COUNT, PICTURE_COUNT, PICTURE_SIZE, type Mode } from '../levels';
import { TRACKS } from '../platform/music';
import { addPlay, currentDays, EMPTY_AWARDS, MEDAL_TOTAL, medalCount, nearestMedal, parseAwards, recordOutcome, settle, type Awards, type Collected } from '../state/awards';
import { parseDaily, recordDaily, type DailyLog } from '../state/daily';
import { dayToDate, localDay, utcDay } from '../state/days';
import { doneCount, nextLevel, parseProgress, pictureCount, recordLevel, starCount, type Progress } from '../state/progress';
import { parseQuest, Quest, serializeQuest, type QuestHint } from '../state/quest';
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

type Pages = 'levels' | 'daily' | 'album' | 'medals';
type Toggle = 'sound' | 'vibration' | 'showTimer' | 'aim' | 'reduceMotion';
type Screen = Pages | 'quest' | 'home' | 'tiers' | 'library' | 'setup' | 'battle' | 'lobby' | 'room';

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
  private quest: Quest | null = null;
  private questScreen: QuestScreen | null = null;
  /** Что нового принесла законченная партия: медаль, картина. */
  private news: string[] = [];
  private progress: Progress = {};
  private dailyLog: DailyLog = {};
  private awards: Awards = EMPTY_AWARDS;
  /** Во что играли последним: туда и ведёт «Продолжить». */
  private recent: 'robot' | 'quest' = 'robot';
  /** До какой отметки время этой партии уже сосчитано. */
  private countedMs = 0;
  /** Мелодию слушают в настройках. */
  private trying = false;
  private month = '';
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
    const [settings, stats, game, seat, quest, progress, daily, awards, recent] = await Promise.all(
      ['settings', 'stats', 'game', 'seat', 'quest', 'progress', 'daily', 'awards', 'recent'].map((key) => this.read(key)),
    );
    this.settings = parseSettings(settings);
    this.stats = parseStats(stats);
    this.ticket = this.platform.server ? parseTicket(seat) : null;
    this.counted = (seat as { counted?: unknown } | null)?.counted === true;
    if (game) {
      const saved = parseDuel(game);
      if (saved) this.duel = Duel.restore(saved, this.platform.clock, this.thinking, this.duelChanged);
      this.damaged = !saved;
    }
    this.progress = parseProgress(progress);
    this.dailyLog = parseDaily(daily);
    // Награды появились в 0.3.0: прежние победы засчитаны.
    this.awards = parseAwards(awards) ?? { ...EMPTY_AWARDS, wins: [...this.stats.robot, this.stats.friend].reduce((sum, tally) => sum + tally.wins, 0) };
    if (quest) {
      const saved = parseQuest(quest);
      if (saved) this.quest = Quest.restore(saved, this.platform.clock);
      if (this.quest?.isFinished) this.quest = null;
      this.damaged ||= !saved;
    }
    this.recent = this.quest && (recent === 'quest' || !this.duel) ? 'quest' : 'robot';
    this.applyLook();
    this.platform.lifecycle.onHide(() => this.handleHide());
    this.platform.lifecycle.onShow(() => {
      this.friend?.room.wake();
      this.tune();
    });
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
        return key === 'game' || key === 'quest' ? 'damaged' : null;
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
    this.countPlay();
    const { duel } = this;
    this.writer.write('game', duel && !duel.isFinished ? serializeDuel(duel.snapshot()) : '');
  }
  private saveQuest(): void {
    this.countPlay();
    const { quest } = this;
    this.writer.write('quest', quest && !quest.isFinished ? serializeQuest(quest.snapshot()) : '');
  }
  private remember(recent: 'robot' | 'quest'): void {
    this.recent = recent;
    this.writer.write('recent', JSON.stringify(recent));
  }

  /** Партия на экране, у которой есть пауза, советы и время. У игры с другом их нет. */
  private get play(): { game: Duel | Quest; screen: BattleScreen | QuestScreen; save: () => void } | null {
    if (this.quest && this.questScreen) return { game: this.quest, screen: this.questScreen, save: () => this.saveQuest() };
    if (this.duel && this.battle && !this.friend) return { game: this.duel, screen: this.battle, save: () => this.saveGame() };
    return null;
  }
  private countPlay(): void {
    const { play } = this;
    if (!play) return;
    const ms = play.game.elapsedMs - this.countedMs;
    if (ms <= 0) return;
    this.countedMs += ms;
    this.saveAwards(addPlay(this.awards, ms, Date.now()));
  }
  private saveAwards(awards: Awards): void {
    this.awards = awards;
    this.writer.write('awards', JSON.stringify(awards));
  }
  private get collected(): Collected {
    return { stars: starCount(this.progress), daily: Object.keys(this.dailyLog).length, aims: this.stats.robot.map((tally) => tally.best) };
  }
  /** Итог партии для медалей. Возвращает названия новых. */
  private reward(resultId: string, won: boolean): string[] {
    const { awards, fresh } = settle(recordOutcome(this.awards, { resultId, won, day: localDay(new Date()) }), this.collected);
    this.saveAwards(awards);
    const t = this.text;
    return fresh.map((id) => fill(t.medalGot, `${t.medalNames[id]}, ${t.medalTiers[awards.tiers[id]! - 1]!.toLowerCase()}`));
  }

  /** Музыка звучит только в идущей партии. На паузе и в свёрнутой игре тихо. */
  private tune(): void {
    const { music } = this.settings;
    const { play, friend } = this;
    const playing = !this.sheet && !document.hidden && (play ? !play.game.isFinished : !!friend && this.screen === 'battle' && !friend.state?.view?.winner);
    this.platform.feedback.music(music !== 'off' && (playing || this.trying) ? music : null);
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
    this.questScreen?.destroy();
    this.questScreen = null;
    this.setup?.destroy();
    this.setup = null;
    this.screen = screen;
    clear(this.root);
    this.root.append(element);
    this.tune();
  }

  private get canContinue(): boolean {
    return !!this.duel && !this.duel.isFinished;
  }

  private showHome(): void {
    const t = this.text;
    const land = h('div', { class: 'land' });
    const button = (label: string, onclick: () => void, detail = '', style = '') =>
      h('button', { class: `button ${style}`, onclick }, label, detail ? h('small', {}, detail) : null);
    const { duel, quest } = this;
    const today = utcDay(new Date());
    const days = currentDays(this.awards, localDay(new Date()));
    const goOn = quest && this.recent === 'quest' ? 'quest' : this.canContinue ? 'robot' : null;
    const main = this.ticket ? 'friend' : goOn ? 'continue' : 'journey';
    const cover = h(
      'div',
      { class: 'cover' },
      h('header', { class: 'hero' }, h('h1', {}, t.title), h('p', {}, days > 1 ? fill(t.daysInRow, days) : t.tagline)),
      land,
      this.damaged ? h('p', { class: 'notice', role: 'status' }, t.damaged) : null,
      h(
        'nav',
        { class: 'menu' },
        this.ticket ? button(t.backToFriend, () => this.connect({ t: 'resume', ticket: this.ticket! }), '', 'primary') : null,
        goOn === 'quest' ? button(t.continue, () => this.showQuest(), this.questName(quest!.mode), main === 'continue' ? 'primary' : '') : null,
        goOn === 'robot' ? button(t.continue, () => this.resumeDuel(), t.tiers[duel!.level], main === 'continue' ? 'primary' : '') : null,
        button(t.journey, () => this.showLevels(), `${doneCount(this.progress)} / ${LEVEL_COUNT}`, main === 'journey' ? 'primary' : ''),
        button(t.daily, () => this.showDaily(), formatDay(dayToDate(today), t.code)),
        h(
          'div',
          { class: 'menu-row' },
          button(t.withRobot, () => this.showTiers(), goOn === 'quest' && this.canContinue ? t.robotOn : ''),
          this.ticket ? null : button(t.withFriend, () => this.showLobby(), this.platform.server ? '' : t.soon),
        ),
        h('button', { class: 'button shelf-button', onclick: () => this.showLibrary() }, libraryIcons(SHELF), t.library),
        h('div', { class: 'menu-row' }, button(t.album, () => this.showAlbum()), button(t.medals, () => this.showMedals())),
        h('div', { class: 'menu-row' }, button(t.settings, () => this.openSettings(), '', 'quiet'), button(t.help, () => this.openHelp(), '', 'quiet')),
      ),
    );
    this.show('home', h('main', { class: 'screen home' }, cover));
    const { theme } = this.settings;
    if (!hasEffects(theme)) return;
    const base = cover.getBoundingClientRect();
    const box = land.getBoundingClientRect();
    // На низком экране места на полку с вещами нет: остаётся только стена, чтобы рисунок не лез под название.
    if (box.height < 126) cover.prepend(wall(theme, cover.clientWidth, cover.scrollHeight));
    else cover.prepend(homeScene(theme, cover.clientWidth, cover.scrollHeight, box.top - base.top, box.bottom - base.top - 14));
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
    const going = this.canContinue ? h('button', { class: 'button primary going', onclick: () => this.resumeDuel() }, t.continue, h('small', {}, t.tiers[this.duel!.level]!)) : null;
    this.show('tiers', this.page(t.chooseTier, () => this.showHome(), going, ...LEVELS.map(card), h('p', { class: 'hint' }, t.tierRules)));
  }

  // Морские задачи: карта, задача дня, альбом и медали

  private questName(mode: Mode): string {
    return mode.kind === 'level' ? `${this.text.level} ${mode.index + 1}` : formatDay(dayToDate(mode.day), this.language);
  }

  private showLevels(): void {
    const t = this.text;
    const page = this.page(t.journey, () => this.showHome());
    page.classList.add('levels');
    page.querySelector('.tally')!.textContent = `${doneCount(this.progress)}/${LEVEL_COUNT}`;
    this.show('levels', page);
    const scroll = page.querySelector<HTMLElement>('.scroll')!;
    scroll.append(journeyMap(t, this.progress, scroll.clientWidth, (index) => this.openQuest({ kind: 'level', index })));
    const next = scroll.querySelector<HTMLElement>('.level.next');
    if (next) scroll.scrollTop = next.offsetTop - scroll.clientHeight / 2;
  }
  private showDaily(month = this.month || utcDay(new Date()).slice(0, 7)): void {
    const t = this.text;
    const today = utcDay(new Date());
    this.month = month;
    const view = calendar(t, { month, today, language: t.code, log: this.dailyLog, play: (day) => this.openQuest({ kind: 'daily', day }), turn: (to) => this.showDaily(to) });
    this.show(
      'daily',
      this.page(
        t.daily,
        () => this.showHome(),
        h('button', { class: 'button primary play', onclick: () => this.openQuest({ kind: 'daily', day: today }) }, formatDay(dayToDate(today), t.code)),
        view,
        h('p', { class: 'hint' }, t.dailyHint),
      ),
    );
  }
  private showAlbum(): void {
    const t = this.text;
    const open = (picture: number) =>
      this.openSheet(t.album, () => this.dismissSheet(), photo(t, picture), h('button', { class: 'button primary', onclick: () => this.dismissSheet() }, t.close));
    this.show('album', this.page(t.album, () => this.showHome(), h('p', { class: 'hint' }, `${t.albumHint} ${pictureCount(this.progress)} ${t.of} ${PICTURE_COUNT}.`), albumPages(t, this.progress, open)));
  }
  private showMedals(): void {
    this.show('medals', this.page(this.text.medals, () => this.showHome(), h('p', { class: 'hint' }, `${medalCount(this.awards)} ${this.text.of} ${MEDAL_TOTAL}`), medalList(this.text, this.awards, this.collected)));
  }

  private openQuest(mode: Mode): void {
    const t = this.text;
    const { quest } = this;
    if (quest && isSameMode(quest.mode, mode)) this.showQuest();
    else if (quest?.isStarted) this.confirm(t.resetAsk, t.resetHint, t.yes, () => this.startQuest(mode), () => this.dismissSheet());
    else this.startQuest(mode);
  }
  private startQuest(mode: Mode): void {
    this.quest?.pause();
    this.quest = Quest.start(mode, this.platform.createId(), this.platform.clock);
    this.showQuest();
    this.saveQuest();
  }
  private showQuest(): void {
    const quest = this.quest!;
    this.damaged = false;
    const toList = () => this.leaveQuest(true);
    const screen = new QuestScreen(quest, this.questName(quest.mode), this.text, this.settings, this.isCalm, {
      back: toList,
      menu: () => this.openPause(),
      cue: this.cue,
      moved: () => this.questMoved(),
      ask: () => this.takeQuestHint(quest),
      result: () => this.questResult(quest),
    });
    this.show('quest', screen.element);
    this.questScreen = screen;
    this.countedMs = quest.elapsedMs;
    this.remember('quest');
    screen.layout();
    quest.resume();
    this.tune();
    // Сердечки кончились до перезапуска: выбор ждёт, реклама сама не начинается.
    if (quest.mustChoose) this.openNoHearts();
  }
  private leaveQuest(toList: boolean): void {
    this.quest?.pause();
    this.saveQuest();
    const kind = this.quest?.mode.kind;
    if (this.quest?.isFinished) this.quest = null;
    if (!toList) this.showHome();
    else if (kind === 'daily') this.showDaily();
    else this.showLevels();
  }

  private questMoved(): void {
    const quest = this.quest!;
    if (quest.mustChoose) this.openNoHearts();
    if (!quest.isSolved) return this.saveQuest();
    const { mode, isClean, elapsedMs } = quest;
    const t = this.text;
    const pictures = pictureCount(this.progress);
    if (mode.kind === 'level') {
      this.progress = recordLevel(this.progress, mode.index, elapsedMs, isClean);
      this.writer.write('progress', JSON.stringify(this.progress));
    } else {
      this.dailyLog = recordDaily(this.dailyLog, mode.day, elapsedMs, isClean);
      this.writer.write('daily', JSON.stringify(this.dailyLog));
    }
    this.news = this.reward(quest.id, true);
    this.cue('win');
    if (this.news.length) this.cue('medal');
    if (mode.kind === 'level' && pictureCount(this.progress) > pictures) this.news.unshift(fill(t.opened, t.pictures[Math.floor(mode.index / PICTURE_SIZE)]!));
    this.saveQuest();
    this.tune();
    this.questScreen?.finish();
  }
  private questResult(quest: Quest): QuestResult {
    const t = this.text;
    const { mode } = quest;
    const other: QuestResult['other'] = [mode.kind === 'level' ? t.toMap : t.toCalendar, () => this.leaveQuest(true)];
    const time = h('span', { class: 'timer' }, formatTime(quest.elapsedMs));
    if (!quest.isSolved) return { title: this.canon.gameOver, lines: [time], main: [this.canon.again, () => this.startQuest(mode)], other };
    const lines: (string | Node)[] = [time];
    if (quest.isClean) lines.push(h('span', { class: 'badge' }, icon('star'), t.cleanWin));
    if (quest.usedHints) lines.push(t.withHints);
    if (quest.mistakes) lines.push(fill(t.mistakesOf, quest.mistakes));
    const near = nearestMedal(this.awards, this.collected);
    if (this.news.length) lines.push(...this.news.slice(0, 2));
    else if (near) lines.push(`${fill(t.nearest, t.medalNames[near])}, ${medalGoal(t, this.awards, near, this.collected)}`);
    if (mode.kind === 'daily') return { title: t.dailyWon, lines, main: other, other: [t.home, () => this.leaveQuest(false)] };
    const last = mode.index === LEVEL_COUNT - 1;
    return {
      title: nextLevel(this.progress) === null ? t.journeyDone : t.questWon,
      lines,
      main: last ? [t.home, () => this.leaveQuest(false)] : [t.next, () => this.startQuest({ kind: 'level', index: mode.index + 1 })],
      other,
    };
  }

  private takeQuestHint(quest: Quest): QuestHint | null {
    const hint = quest.findHint();
    if (!hint) {
      this.questScreen?.noHint();
      return null;
    }
    return this.payHint(quest, `${quest.id}-${quest.shots.length}-${quest.notes.join()}`) ? hint : null;
  }
  /** Один совет — все его шаги: пока поле то же, посмотреть его ещё раз ничего не стоит. */
  private payHint(game: Duel | Quest, move: string): boolean {
    if (this.hinted === move) return true;
    if (!game.useHint()) {
      this.openHintOffer();
      return false;
    }
    this.hinted = move;
    this.play?.save();
    return true;
  }

  /** Последнее сердечко потеряно: ещё одна попытка за рекламу или конец. Выбор каждый раз одинаковый. */
  private openNoHearts(note = ''): void {
    const { quest, questScreen: screen, canon } = this;
    if (!quest || !screen) return;
    quest.pause();
    this.openSheet(
      canon.noHearts,
      () => this.leaveQuest(true),
      h('p', { class: 'hint', role: 'status' }, note || canon.noHeartsText),
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'button primary', onclick: () => void this.watchAd('continue_game') }, icon('film'), h('span', {}, canon.tryForAd)),
        h('button', { class: 'button', onclick: () => this.giveUp() }, canon.giveUp),
      ),
    );
  }
  private giveUp(): void {
    const quest = this.quest!;
    quest.giveUp();
    this.saveQuest();
    this.reward(quest.id, false);
    this.dismissSheet();
    this.questScreen!.cover(false);
    this.cue('over');
    this.questScreen!.finish();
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
      news: () => this.news,
      hint: { left: () => duel.hintsLeft, used: () => !duel.isClean, ask: () => this.takeHint(duel) },
    });
    this.show('battle', screen.element);
    this.battle = screen;
    this.countedMs = duel.elapsedMs;
    this.remember('robot');
    screen.layout();
    duel.resume();
    this.tune();
  }

  private readonly duelChanged = (): void => {
    const duel = this.duel!;
    const { view } = duel;
    if (view.winner) {
      this.saveStats(recordRobot(this.stats, duel.level, view.winner === 'me', duel.isClean ? view.shots : null));
      this.news = this.reward(duel.id, view.winner === 'me');
      if (this.news.length) this.cue('medal');
      this.tune();
    }
    this.saveGame();
    this.battle?.update(view);
  };

  // Советы и добровольная реклама. Только в партии с роботом.

  private takeHint(duel: Duel): ShotHint | null {
    const { foeMarks, shots } = duel.view;
    const hint = findHint(foeMarks);
    if (!hint) return null;
    return this.payHint(duel, `${duel.id}-${shots}`) ? hint : null;
  }

  /** Советы кончились: партия стоит, пока игрок решает. */
  private openHintOffer(note = ''): void {
    const { play, canon } = this;
    if (!play) return;
    play.game.pause();
    play.screen.cover(true);
    play.save();
    this.openSheet(
      canon.noHints,
      () => this.closePause(),
      h('p', { class: 'hint', role: 'status' }, note || canon.noHintsText),
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'button primary', onclick: () => void this.watchAd('extra_hint') }, icon('film'), h('span', {}, canon.hintForAd)),
        h('button', { class: 'button', onclick: () => this.closePause() }, canon.noHint),
      ),
    );
  }

  private async watchAd(place: Placement): Promise<void> {
    const { play, canon } = this;
    if (!play) return;
    const { game, screen } = play;
    // Номер просьбы записывается вместе с партией только по награде, поэтому дважды она не начислится.
    const id = this.platform.createId();
    const answer = this.ads.request(place, () => {
      if (game.isFinished || (this.duel !== game && this.quest !== game)) return;
      const granted = place === 'extra_hint' ? game.grantHint(id) : game instanceof Quest && game.grantTry(id);
      if (granted && game === this.quest) this.saveQuest();
      else if (granted) this.saveGame();
    });
    if (this.ads.state === 'loading') {
      const stop = () => this.ads.stopWaiting();
      this.openSheet(canon.adLoading, stop, h('p', { class: 'hint' }, canon.adLoadingText), h('div', { class: 'menu' }, h('button', { class: 'button', onclick: stop }, canon.dontWait)));
    }
    const result = await answer;
    // Пока ждали, игрок мог уйти: чужой экран не трогаем.
    if (result === 'busy' || this.play?.screen !== screen || this.play.game !== game) return;
    if (result === 'rewarded') {
      this.closePause();
      if (place === 'extra_hint') screen.askHint();
      else (screen as QuestScreen).render(false);
    } else if (place === 'extra_hint') this.openHintOffer(result === 'cancelled' ? '' : canon.noAdHint);
    else this.openNoHearts(result === 'cancelled' ? '' : canon.noAd);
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
      if (this.reward(this.platform.createId(), view.winner === 'me').length) this.cue('medal');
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
    this.tune();
  }

  private dismissSheet(): void {
    const { sheet } = this;
    if (!sheet) return;
    this.sheet = null;
    this.trying = false;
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

  private openPause(): void {
    const { play, text: t } = this;
    if (!play || play.game.isFinished) return;
    const { game, screen, save } = play;
    game.pause();
    screen.cover(true);
    save();
    const restart = () =>
      game instanceof Quest
        ? this.confirm(t.resetSame, t.resetHint, t.yes, () => this.startQuest(game.mode), () => this.openPause())
        : this.confirm(t.restartAsk, t.otherHint, t.yes, () => this.showSetup(game.level), () => this.openPause());
    const button = (label: string, onclick: () => void, style = '') => h('button', { class: `button ${style}`, onclick }, label);
    this.openSheet(
      t.pause,
      () => this.closePause(),
      h('p', { class: 'hint' }, t.pausedHint),
      h(
        'div',
        { class: 'menu' },
        button(t.continue, () => this.closePause(), 'primary'),
        button(t.restart, restart),
        button(t.settings, () => this.openSettings(), 'quiet'),
        button(t.home, () => (game instanceof Quest ? this.leaveQuest(false) : this.leaveDuel()), 'quiet'),
      ),
    );
  }

  private closePause(): void {
    this.dismissSheet();
    const { play } = this;
    play?.screen.cover(false);
    play?.game.resume();
    this.tune();
  }

  private openSettings(): void {
    const t = this.text;
    const { settings } = this;
    const back = () => (this.play ? this.openPause() : this.dismissSheet());
    const toggle = (name: Toggle) => {
      const input = h('input', { type: 'checkbox', name, onchange: () => this.change({ [name]: input.checked }) });
      input.checked = settings[name];
      return h('label', { class: 'option' }, h('span', {}, t[name]), input);
    };
    const choice = <K extends 'theme' | 'language' | 'music'>(name: K, label: string, options: readonly (readonly [Settings[K], string])[]) => {
      const select = h(
        'select',
        { name, onchange: () => {
            this.trying = name === 'music';
            this.change({ [name]: select.value });
          } },
        ...options.map(([value, title]) => h('option', { value, selected: settings[name] === value }, title)),
      );
      return h('label', { class: name !== 'language' ? 'option tall' : 'option' }, h('span', {}, label), select);
    };
    this.openSheet(
      t.settings,
      back,
      h(
        'div',
        { class: 'options' },
        toggle('sound'),
        choice('music', t.music, (['off', ...TRACKS] as const).map((v) => [v, t.tracks[v]] as const)),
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
    const { trying } = this;
    this.redraw();
    this.openSettings();
    this.trying = trying;
    this.tune();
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
    } else if (this.screen === 'quest') {
      this.showQuest();
      this.quest!.pause();
      this.questScreen!.cover(true);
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
        line(icon('ship'), t.helpQuest),
        line(markPicture(NOTE), t.helpNote),
        line(icon('heart'), t.helpHearts),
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
    const { play } = this;
    this.platform.feedback.music(null);
    if (!play) return;
    if (!play.game.isFinished && !this.sheet) this.openPause();
    play.save();
  }

  private handleBack(): void {
    if (this.sheet) this.sheet.back();
    else if (this.screen === 'quest') this.leaveQuest(true);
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
    this.questScreen?.layout();
    if (this.screen === 'levels' && !this.sheet) this.showLevels();
    if (this.screen === 'home' && !this.sheet) this.showHome();
  }
}
