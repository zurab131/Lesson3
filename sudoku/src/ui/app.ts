import { homeScene } from '../art/workshop';
import { medalArt } from '../art/medals';
import { chooseAds, RewardedAds, TEST_OUTCOMES, testAds, type AdResult, type TestOutcome } from '../canon/ads';
import { noStore, type Entitlement } from '../canon/entitlement';
import { dictionaries, formatDay, formatTime, modeName, resolveLanguage, type Strings } from '../i18n';
import { FIRST_DAILY, LEVEL_COUNT, PICTURE_COUNT, PICTURE_SIZE, TIER_COUNT, type Mode } from '../levels';
import { localDay, utcDay } from '../levels/days';
import type { Cue, Feedback } from '../platform/feedback';
import type { Lifecycle } from '../platform/lifecycle';
import { TRACKS } from '../platform/score';
import { QueuedWriter, type KeyValueStore } from '../platform/storage';
import { addPlay, currentDays, EMPTY_AWARDS, medalCount, MEDAL_TOTAL, nearestMedal, parseAwards, recordOutcome, settle, SPEEDS, tierOf, type Awards, type Collected, type MedalId } from '../state/awards';
import { parseDaily, recordDaily, type DailyLog } from '../state/daily';
import { forgetTimes, parseFree, recordFree, skipFree, type Free } from '../state/free';
import { doneCount, isPictureDone, parseProgress, pictureCount, recordLevel, starCount, type Progress } from '../state/progress';
import { isOldLoss, parseGame, serializeGame } from '../state/save';
import { firstStats, parseStats, recordResult, resetStats, winPercent, type Stats } from '../state/stats';
import { Session, type Clock, type Prize } from '../state/session';
import { hasEffects, HOLDS, isSoft, parseSettings, THEMES, type Settings } from '../state/settings';
import { albumPages, calendar, medalGoal, medalList, photo } from './collections';
import { clear, h } from './dom';
import { freshView, GameScreen, type Choice, type View } from './game-screen';
import { icon, useSoftIcons } from './icons';
import { journeyMap } from './journey';
import { logoSvg } from './brand';
import { libraryIcons, libraryView } from '../library/view';
import type { Catalog } from '../library/catalog';
import catalog from '../library/catalog.json';
import { showSplash } from './splash';

export interface AppPlatform {
  store: KeyValueStore;
  feedback: Feedback;
  lifecycle: Lifecycle;
  clock: Clock;
  now(): Date;
  createId(): string;
  setBars(color: string, dark: boolean): void;
}

type Toggle = 'sound' | 'vibration' | 'showTimer' | 'highlight' | 'showErrors' | 'reduceMotion';
const TICK_MS = 1000;
const AUTOSAVE_MS = 30_000;
/** Общая витрина серии. В сборке для магазина testBuild станет false: пробных ссылок там быть не должно. */
const LIBRARY = { catalog: catalog as Catalog, current: 'g003', store: 'android', testBuild: true } as const;
type Screen = 'home' | 'library' | 'tiers' | 'levels' | 'daily' | 'album' | 'medals' | 'game';
/** Чем закончилась партия, кроме самой победы. */
interface Fresh { medals: MedalId[]; picture: number | null }
const NOTHING: Fresh = { medals: [], picture: null };

export class SudokuApp {
  private readonly writer: QueuedWriter;
  private readonly systemCalm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private settings: Settings = parseSettings(null);
  private progress: Progress = {};
  private free: Free = parseFree(null);
  private session: Session | null = null;
  private view: View = freshView();
  private gameScreen: GameScreen | null = null;
  private screen: Screen = 'home';
  private damaged = false;
  private daily: DailyLog = {};
  private awards: Awards = EMPTY_AWARDS;
  private stats: Stats = firstStats(parseFree(null));
  private fresh: Fresh = NOTHING;
  /** Месяц на экране задач дня. */
  private month: string | null = null;
  /** День, для которого нарисован главный экран. */
  private shownDay = '';
  /** Игрок выбирает мелодию: она звучит и в настройках. */
  private trying = false;
  private mapWidth = 0;
  private lastTickAt = 0;
  private lastSaveAt = 0;
  /** Настоящая сеть заменит только адаптер. В сборке для магазина тестового окна не бывает. */
  private readonly ads = new RewardedAds(chooseAds(LIBRARY.testBuild, testAds((_, answer) => this.showTestAd(answer))));
  /** Покупки «Без рекламы» пока нет: магазин не подключён. */
  private readonly entitlement: Entitlement = noStore;
  /** low — карточка внизу: поле и верхняя строка остаются доступны. */
  private sheet: { element: HTMLElement; back: () => void; from: Element | null; low: boolean } | null = null;

  constructor(private readonly root: HTMLElement, private readonly platform: AppPlatform) {
    this.writer = new QueuedWriter(platform.store);
  }

  async start(): Promise<void> {
    const [settings, progress, free, game, daily, awards, stats] = await Promise.all(
      ['settings', 'progress', 'free', 'game', 'daily', 'awards', 'stats'].map((key) => this.read(key)),
    );
    this.settings = parseSettings(settings);
    this.progress = parseProgress(progress);
    this.free = parseFree(free);
    this.daily = parseDaily(daily);
    this.stats = parseStats(stats) ?? firstStats(this.free);
    this.awards = parseAwards(awards) ?? this.firstAwards();
    if (game) {
      const saved = parseGame(JSON.stringify(game));
      if (saved) this.session = Session.restore(saved, this.platform.clock);
      this.damaged = !saved && !isOldLoss(game);
    }
    this.settleAwards();
    this.applyLook();
    this.platform.lifecycle.onHide(() => this.handleHide());
    this.platform.lifecycle.onBack(() => this.handleBack());
    window.addEventListener('resize', () => this.handleResize());
    this.systemCalm.addEventListener('change', () => this.applyLook());
    showSplash(this.text.title, this.settings.theme === 'dark', this.isCalm);
    this.showHome();
    this.lastTickAt = this.platform.clock();
    window.setInterval(() => this.tick(), TICK_MS);
  }

  /** Победы и рекорды из прошлых версий, где медалей ещё не было, сразу идут в зачёт. */
  private firstAwards(): Awards {
    const { tiers } = this.free;
    const best: Awards['best'] = {};
    SPEEDS.forEach((speed, i) => {
      const { bestMs } = tiers[i]!;
      if (bestMs !== null) best[speed] = bestMs;
    });
    return { ...EMPTY_AWARDS, wins: doneCount(this.progress) + tiers.reduce((sum, { solved }) => sum + solved, 0), best };
  }

  private get collected(): Collected {
    return { stars: starCount(this.progress), daily: Object.keys(this.daily).length };
  }

  /** Вручает заслуженные медали и сохраняет. */
  private settleAwards(): MedalId[] {
    const { awards, fresh } = settle(this.awards, this.collected);
    this.awards = awards;
    this.write('awards', awards);
    return fresh;
  }

  private write(key: string, value: unknown): void {
    this.writer.write(key, JSON.stringify(value));
  }

  /** Сегодняшняя задача. Часы телефона могут отставать, но раньше первой задачи не бывает. */
  private get today(): string {
    const day = utcDay(this.platform.now());
    return day < FIRST_DAILY ? FIRST_DAILY : day;
  }

  private tick(): void {
    const now = this.platform.clock();
    const passed = now - this.lastTickAt;
    this.lastTickAt = now;
    const { session } = this;
    if (this.screen === 'home' && !this.sheet && this.shownDay !== this.today) this.showHome();
    if (this.screen !== 'game' || !session?.isRunning) return;
    // Большой скачок значит, что приложение спало.
    if (passed < TICK_MS * 8) this.awards = addPlay(this.awards, passed, this.platform.now().getTime());
    if (now - this.lastSaveAt > AUTOSAVE_MS) this.saveGame();
  }

  /** Музыка звучит, пока идёт партия, и в настройках, когда её выбирают. */
  private syncMusic(): void {
    const { session, settings } = this;
    const playing = this.screen === 'game' && session !== null && !session.isPaused && !session.isFinished && session.status !== 'stuck';
    this.platform.feedback.music(settings.music !== 'off' && (playing || this.trying) ? settings.music : null);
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

  private get language(): 'ru' | 'en' {
    return resolveLanguage(this.settings.language, navigator.languages);
  }

  private get isCalm(): boolean {
    return this.settings.reduceMotion || this.systemCalm.matches;
  }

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

  private cue(cue: Cue): void {
    const { sound, vibration } = this.settings;
    this.platform.feedback.play(cue, { sound, vibration });
  }

  private saveGame(): void {
    const { session } = this;
    this.writer.write('game', session?.isInProgress ? serializeGame(session.snapshot()) : '');
    this.write('awards', this.awards);
    this.lastSaveAt = this.platform.clock();
  }

  // Экраны

  private show(screen: Screen, element: HTMLElement): void {
    this.dismissSheet();
    this.gameScreen?.destroy();
    this.gameScreen = null;
    this.screen = screen;
    clear(this.root);
    this.root.append(element);
    this.syncMusic();
  }

  /** Экран с заголовком, кнопкой «Назад» и прокруткой. */
  private showPage(screen: Screen, title: string, tally: string, ...content: (Node | null)[]): HTMLElement {
    const scroll = h('div', { class: 'scroll' }, ...content);
    this.show(
      screen,
      h(
        'main',
        { class: `screen page page-${screen}` },
        h(
          'div',
          { class: 'bar' },
          h('button', { class: 'icon-button', 'aria-label': this.text.back, onclick: () => this.showHome() }, icon('back')),
          h('h1', {}, title),
          h('span', { class: 'tally' }, tally),
        ),
        scroll,
      ),
    );
    return scroll;
  }

  private showHome(): void {
    const t = this.text;
    const { session, progress } = this;
    const started = session?.isInProgress ? session : null;
    const today = (this.shownDay = this.today);
    const days = currentDays(this.awards, localDay(this.platform.now()));
    const land = h('div', { class: 'land' });
    const hero = h('header', { class: 'hero' }, h('h1', {}, t.title), h('p', {}, t.tagline), days > 1 ? h('p', { class: 'days' }, `${t.daysInRow} ${days}`) : null);
    const button = (label: string, onclick: () => void, detail = '', style = '') =>
      h('button', { class: `button ${style}`, onclick }, label, detail ? h('small', {}, detail) : null);
    const cover = h(
      'div',
      { class: 'cover' },
      hero,
      land,
      this.damaged ? h('p', { class: 'notice', role: 'status' }, t.damaged) : null,
      h(
        'nav',
        { class: 'menu' },
        started ? button(t.continue, () => this.resumeGame(), modeName(t, started.mode, this.language), 'primary') : null,
        button(t.journey, () => this.showLevels(), `${doneCount(progress)} / ${LEVEL_COUNT}`, started ? '' : 'primary'),
        button(t.daily, () => this.showDaily(), formatDay(today, this.language), today in this.daily ? 'solved' : ''),
        button(t.play, () => this.showTiers(), this.free.last === null ? '' : t.tiers[this.free.last]),
        h('button', { class: 'button shelf-button', onclick: () => this.showLibrary() }, libraryIcons(LIBRARY), t.ourGames),
        h(
          'div',
          { class: 'menu-row' },
          button(t.album, () => this.showAlbum(), `${pictureCount(progress)}/${PICTURE_COUNT}`, 'quiet'),
          button(t.medals, () => this.showMedals(), `${medalCount(this.awards)}/${MEDAL_TOTAL}`, 'quiet'),
        ),
        h('div', { class: 'menu-row' }, button(t.settings, () => this.openSettings(), '', 'quiet'), button(t.help, () => this.openHelp(), '', 'quiet')),
      ),
    );
    this.show('home', h('main', { class: 'screen home' }, cover));
    const { theme } = this.settings;
    if (!hasEffects(theme)) return;
    const base = cover.getBoundingClientRect();
    const box = land.getBoundingClientRect();
    cover.prepend(homeScene(theme, cover.clientWidth, cover.scrollHeight, box.top - base.top, box.bottom - base.top - 14, pictureCount(progress)));
  }

  private showLibrary(): void {
    const t = this.text;
    const logo = h('div', { class: 'library-logo', role: 'img', 'aria-label': 'GRIDMORO' });
    // Строка собрана нашим кодом из постоянных чисел.
    logo.innerHTML = logoSvg(this.settings.theme === 'dark');
    const shelf = libraryView({
      ...LIBRARY,
      language: this.language,
      still: this.isCalm,
      button: 'button primary',
      open: (url) => void window.open(url, '_blank'),
    });
    this.showPage('library', t.ourGames, '', logo, shelf);
  }

  /** Игрок сам выбирает трудность. */
  private showTiers(): void {
    const t = this.text;
    const { last, tiers } = this.free;
    const card = (tier: number) => {
      const { solved, bestMs } = tiers[tier]!;
      const facts = [solved ? `${t.solvedCount} ${solved}` : '', bestMs === null ? '' : `${t.bestTime} ${formatTime(bestMs)}`];
      const marks = Array.from({ length: TIER_COUNT }, (_, i) => h('i', { class: i <= tier ? 'on' : '' }));
      return h(
        'button',
        { class: `tier${tier === last ? ' last' : ''}`, onclick: () => this.chooseTier(tier) },
        h('span', { class: 'tier-head' }, h('strong', {}, t.tiers[tier]!), h('span', { class: 'marks', 'aria-hidden': 'true' }, ...marks)),
        h('span', { class: 'tier-hint' }, t.tierHints[tier]!),
        solved ? h('small', {}, facts.filter(Boolean).join(' · ')) : null,
      );
    };
    this.showPage('tiers', t.chooseTier, '', ...t.tiers.map((_, tier) => card(tier)), h('p', { class: 'hint' }, t.tierRules));
  }

  private chooseTier(tier: number): void {
    const { session } = this;
    if (session?.isInProgress && session.mode.kind === 'free' && session.mode.tier === tier) this.resumeGame();
    else this.choose({ kind: 'free', tier, index: this.free.tiers[tier]!.next });
  }

  private showLevels(): void {
    const t = this.text;
    const scroll = this.showPage('levels', t.journey, `${doneCount(this.progress)}/${LEVEL_COUNT}`);
    this.mapWidth = scroll.clientWidth;
    scroll.append(
      journeyMap(t, this.progress, this.settings.theme, scroll, {
        level: (index) => this.choose({ kind: 'level', index }),
        picture: (picture) => this.openPicture(picture, () => this.dismissSheet()),
      }),
    );
    const next = scroll.querySelector<HTMLElement>('.level.next') ?? scroll.querySelector<HTMLElement>('.level:last-of-type');
    if (next) scroll.scrollTop = Math.max(0, next.offsetTop - scroll.clientHeight / 2);
  }

  private showDaily(month?: string): void {
    const t = this.text;
    const { today } = this;
    this.month = month ?? today.slice(0, 7);
    const open = (day: string) => this.choose({ kind: 'daily', day });
    this.showPage(
      'daily',
      t.daily,
      '',
      h('p', { class: 'hint' }, t.dailyHint),
      h('button', { class: 'button primary', onclick: () => open(today) }, today in this.daily ? t.dailyReplay : t.dailyPlay, h('small', {}, formatDay(today, this.language))),
      calendar(t, {
        month: this.month,
        today,
        language: this.language,
        log: this.daily,
        play: open,
        turn: (next) => {
          const forward = next > this.month!;
          this.showDaily(next);
          // Фокус остаётся на той же стрелке, а у края месяцев — на соседней.
          const arrows = [...this.root.querySelectorAll<HTMLButtonElement>('.calendar header button')];
          (arrows.find((arrow) => arrow.classList.contains('forward') === forward && !arrow.disabled) ?? arrows.find((arrow) => !arrow.disabled))?.focus();
        },
      }),
    );
  }

  private showAlbum(): void {
    const t = this.text;
    this.showPage(
      'album',
      t.album,
      `${pictureCount(this.progress)}/${PICTURE_COUNT}`,
      h('p', { class: 'hint' }, t.albumHint),
      albumPages(t, this.progress, (picture) => this.openPicture(picture, () => this.dismissSheet())),
    );
  }

  private showMedals(): void {
    const t = this.text;
    this.settleAwards();
    this.showPage(
      'medals',
      t.medals,
      `${medalCount(this.awards)}/${MEDAL_TOTAL}`,
      h('p', { class: 'hint' }, t.medalsHint),
      h('button', { class: 'button', onclick: () => this.openStats() }, t.stats),
      medalList(t, this.awards, this.collected),
    );
  }

  private openPicture(picture: number, close: () => void, title = this.text.album, label = this.text.close): void {
    this.openSheet(title, close, photo(this.text, picture), h('button', { class: 'button primary', onclick: close }, label));
  }

  private openStats(): void {
    const t = this.text;
    const rows = this.stats.tiers.flatMap((tier, i) => {
      if (tier.played === 0) return [];
      const { bestMs } = this.free.tiers[i]!;
      const facts = [
        `${t.statPlayed} ${tier.played}`,
        `${t.statWon} ${tier.won} (${winPercent(tier)}%)`,
        `${t.statStreak} ${tier.streak}`,
        bestMs === null ? '' : `${t.statBest} ${formatTime(bestMs)}`,
      ];
      return [h('div', {}, h('dt', {}, t.tiers[i]!), h('dd', {}, facts.filter(Boolean).join(' · ')))];
    });
    const close = () => this.dismissSheet();
    this.openSheet(
      t.stats,
      close,
      h('p', { class: 'hint' }, rows.length ? t.statsHint : t.noStats),
      rows.length ? h('dl', { class: 'numbers' }, ...rows) : null,
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'button primary', onclick: close }, t.close),
        rows.length ? h('button', { class: 'button quiet', onclick: () => this.askReset() }, t.reset) : null,
      ),
    );
  }

  private askReset(): void {
    const t = this.text;
    this.confirm(t.resetAsk, t.resetHint, t.resetYes, () => {
      this.stats = resetStats(this.stats);
      this.write('stats', this.stats);
      this.saveFree(forgetTimes(this.free));
      this.openStats();
    }, () => this.openStats());
  }

  private choose(mode: Mode): void {
    const t = this.text;
    const { session } = this;
    if (!session?.isInProgress) this.startGame(mode);
    else if (isSame(session.mode, mode)) this.resumeGame();
    else this.confirm(t.otherAsk, t.otherHint, t.yes, () => this.startGame(mode), () => this.dismissSheet());
  }

  private startGame(mode: Mode): void {
    if (mode.kind === 'free' && this.free.last !== mode.tier) this.saveFree({ ...this.free, last: mode.tier });
    this.session = Session.start(mode, this.platform.createId(), this.platform.clock);
    if (mode.kind === 'daily' && !this.settings.showErrors) this.session.setBlind(true);
    this.view = freshView();
    this.fresh = NOTHING;
    this.damaged = false;
    this.saveGame();
    this.showGame();
  }

  private saveFree(free: Free): void {
    this.free = free;
    this.writer.write('free', JSON.stringify(free));
  }

  private resumeGame(): void {
    this.damaged = false;
    this.showGame();
  }

  private showGame(): void {
    const session = this.session!;
    const { mode } = session;
    const t = this.text;
    const next: Mode | null = mode.kind === 'daily' || (mode.kind === 'level' && mode.index + 1 >= LEVEL_COUNT) ? null : { ...mode, index: mode.index + 1 };
    const go = () => (next ? this.startGame(next) : mode.kind === 'daily' ? this.showDaily(mode.day.slice(0, 7)) : this.showLevels());
    const label = next ? t.next : mode.kind === 'daily' ? t.dailyMore : t.journey;
    const screen = new GameScreen(session, this.view, t, this.settings, this.isCalm, label, this.language, () => this.strip(), {
      back: () => this.leaveGame(),
      pause: () => this.openPause(),
      changed: () => this.gameChanged(),
      cue: (cue) => this.cue(cue),
      next: () => {
        const { picture } = this.fresh;
        this.fresh = NOTHING;
        if (picture === null) go();
        else this.openPicture(picture, go, t.pictureDone, label);
      },
      again: () => this.startGame(mode),
      watchAd: (prize) => this.watchAd(prize),
      choose: (choice) => this.openChoice(choice),
      dismissChoice: () => this.sheet?.low && this.dismissSheet(),
    });
    this.show('game', screen.element);
    this.gameScreen = screen;
    screen.layout();
    session.resume();
    screen.begin();
    this.syncMusic();
  }

  /** Под итогом: новая медаль, собранная картина или сколько осталось до ближайшей медали. */
  private strip(): HTMLElement | null {
    const t = this.text;
    const { medals, picture } = this.fresh;
    const id = medals[0] ?? nearestMedal(this.awards, this.collected);
    if (!id) return null;
    const isNew = medals.length > 0;
    const tier = tierOf(this.awards, id);
    const more = medals.length > 1 ? ` +${medals.length - 1}` : '';
    return h(
      'button',
      { class: `award${isNew ? ' new' : ''}`, onclick: () => (picture === null ? this.showMedals() : this.openPicture(picture, () => this.showMedals(), t.pictureDone, t.medals)) },
      medalArt(id, isNew ? tier : tier + 1),
      h(
        'span',
        {},
        h('strong', {}, isNew ? `${t.medalNew}: ${t.medalTiers[tier]}${more}` : `${t.medalNext}: ${medalGoal(t, this.awards, id, this.collected)}`),
        h('span', {}, t.medalNames[id]),
      ),
    );
  }

  private gameChanged(): void {
    const { session } = this;
    if (session?.isFinished) this.recordFinished(session);
    this.saveGame();
    this.syncMusic();
  }

  private recordFinished({ mode, id, isClean, status, elapsedMs }: Session): void {
    const won = status === 'won';
    const ms = Math.round(elapsedMs);
    let picture: number | null = null;
    if (mode.kind === 'free') {
      if (won) this.saveFree(recordFree(this.free, mode.tier, mode.index, ms, isClean));
      this.stats = recordResult(this.stats, id, mode.tier, won);
      this.write('stats', this.stats);
    } else if (won && mode.kind === 'daily') {
      this.daily = recordDaily(this.daily, mode.day, ms, isClean);
      this.write('daily', this.daily);
    } else if (won && mode.kind === 'level') {
      const isNew = !(mode.index in this.progress);
      this.progress = recordLevel(this.progress, mode.index, ms, isClean);
      this.write('progress', this.progress);
      const index = Math.floor(mode.index / PICTURE_SIZE);
      if (isNew && isPictureDone(this.progress, index)) picture = index;
    }
    this.awards = recordOutcome(this.awards, {
      resultId: `${id}/${status}`,
      won,
      board: mode.kind === 'free' && isClean ? SPEEDS[mode.tier]! : null,
      elapsedMs: ms,
      day: localDay(this.platform.now()),
    });
    this.fresh = { medals: this.settleAwards(), picture };
    if (this.fresh.medals.length > 0) this.cue('medal');
  }

  /** Пока ролик на экране, партия стоит: ни время, ни ходы не идут. Запрос записан до показа. */
  private async watchAd(prize: Prize): Promise<AdResult> {
    const { session, gameScreen } = this;
    const pending = session?.ask(prize);
    if (!session || !pending) return 'busy';
    if (this.entitlement.adFree) {
      session.redeem(pending);
      this.saveGame();
      this.dismissSheet();
      return 'rewarded';
    }
    session.pause();
    gameScreen?.cover(true);
    this.syncMusic();
    this.saveGame();
    const wait = this.ads.request(prize === 'attempt' ? 'continue_game' : 'extra_hint', () => {
      session.redeem(pending);
      this.saveGame();
    });
    if (this.ads.state === 'loading') this.showAdLoading();
    const result = await wait;
    if (result === 'busy') return result;
    session.drop(pending);
    this.dismissSheet();
    gameScreen?.cover(false);
    session.resume();
    this.saveGame();
    this.syncMusic();
    return result;
  }

  private showAdLoading(): void {
    const t = this.text;
    const stop = () => this.ads.stopWaiting();
    this.openSheet(t.adLoading, stop, h('p', { class: 'hint', role: 'status' }, t.adLoadingText), h('div', { class: 'menu' }, h('button', { class: 'button quiet', onclick: stop }, t.dontWait)));
  }

  /** Окно для проверяющего вместо ролика. Каждая кнопка — один из исходов настоящей рекламы. */
  private showTestAd(answer: (outcome: TestOutcome) => void): void {
    const t = this.text;
    const labels = { rewarded: t.testRewarded, closed: t.testClosed, noFill: t.testNoFill, offline: t.testOffline, failed: t.testFailed, slow: t.testSlow };
    this.openSheet(
      t.testTitle,
      () => answer('closed'),
      h('p', { class: 'hint' }, t.testText),
      h(
        'div',
        { class: 'menu' },
        ...TEST_OUTCOMES.map((outcome, i) => h('button', { class: `button ${i ? 'quiet' : 'primary'}`, onclick: () => answer(outcome) }, labels[outcome])),
      ),
    );
  }

  private leaveGame(): void {
    this.session?.pause();
    this.saveGame();
    this.showHome();
  }

  // Окна

  /** Карточка внизу: поле над ней видно, «Назад» и пауза работают. */
  private openChoice({ title, message, main, ad, run, refusal, refuse, back }: Choice): void {
    const action = h('button', { class: 'button primary', onclick: run }, ad ? icon('play') : null, h('span', {}, main));
    this.openSheet(title, back, h('p', { class: 'hint', role: 'status' }, message), h('div', { class: 'menu' }, action, h('button', { class: 'button quiet', onclick: refuse }, refusal)));
    const { element } = this.sheet!;
    element.className = 'sheet low';
    element.firstElementChild!.removeAttribute('aria-modal');
    // Касание, сделавшее ход, не должно нажать появившуюся кнопку.
    element.classList.add('guarded');
    window.setTimeout(() => element.classList.remove('guarded'), 400);
    this.sheet!.low = true;
    this.root.firstElementChild?.removeAttribute('aria-hidden');
    this.root.firstElementChild?.classList.add('choosing');
    this.syncMusic();
  }

  private openSheet(title: string, back: () => void, ...content: (Node | null)[]): void {
    this.root.firstElementChild?.classList.remove('choosing');
    const from = this.sheet ? this.sheet.from : document.activeElement;
    this.sheet?.element.remove();
    const heading = h('h2', { id: 'sheet-title', tabindex: '-1' }, title);
    const element = h(
      'div',
      { class: 'sheet' },
      h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' }, heading, ...content),
    );
    this.sheet = { element, back, from, low: false };
    this.root.firstElementChild?.setAttribute('aria-hidden', 'true');
    this.root.append(element);
    heading.focus({ preventScroll: true });
    this.syncMusic();
  }

  private dismissSheet(): void {
    const { sheet } = this;
    if (!sheet) return;
    this.sheet = null;
    this.trying = false;
    sheet.element.remove();
    this.root.firstElementChild?.classList.remove('choosing');
    this.root.firstElementChild?.removeAttribute('aria-hidden');
    if (sheet.from instanceof HTMLElement && sheet.from.isConnected) sheet.from.focus({ preventScroll: true });
    this.syncMusic();
  }

  private confirm(title: string, hint: string, yes: string, run: () => void, back: () => void): void {
    this.openSheet(
      title,
      back,
      h('p', { class: 'hint' }, hint),
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'button primary', onclick: run }, yes),
        h('button', { class: 'button quiet', onclick: back }, this.text.cancel),
      ),
    );
  }

  private openPause(): void {
    const { session, text: t } = this;
    if (!session || session.isFinished || !this.gameScreen) return;
    const { mode } = session;
    session.pause();
    this.gameScreen.cover(true);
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
        session.status === 'stuck' ? null : button(t.fillNotes, () => this.confirm(t.fillAsk, t.fillHint, t.fillYes, () => this.fillNotes(), () => this.openPause())),
        button(t.restart, () =>
          this.confirm(t.restartAsk, t.otherHint, t.yes, () => this.startGame(session.mode), () => this.openPause()),
        ),
        mode.kind === 'free'
          ? button(t.otherField, () => this.confirm(t.otherFieldAsk, t.otherHint, t.yes, () => this.skipField(mode), () => this.openPause()))
          : null,
        button(t.settings, () => this.openSettings(), 'quiet'),
        button(t.home, () => this.leaveGame(), 'quiet'),
      ),
    );
  }

  /** Поле не понравилось или не даётся: следующее той же трудности. */
  private skipField(mode: Mode & { kind: 'free' }): void {
    this.saveFree(skipFree(this.free, mode.tier, mode.index));
    this.startGame({ ...mode, index: mode.index + 1 });
  }

  private closePause(): void {
    this.dismissSheet();
    this.session?.resume();
    this.gameScreen?.uncover();
    this.syncMusic();
  }

  private fillNotes(): void {
    this.closePause();
    this.gameScreen?.fillNotes();
  }

  private openSettings(): void {
    const t = this.text;
    const { settings } = this;
    const inGame = this.screen === 'game';
    const back = () => (inGame ? this.openPause() : this.dismissSheet());
    const toggle = (name: Toggle, hint = '') => {
      const input = h('input', { type: 'checkbox', name, onchange: () => this.change({ [name]: input.checked }) });
      input.checked = settings[name];
      return h('label', { class: 'option' }, h('span', {}, t[name], hint ? h('small', {}, hint) : null), input);
    };
    const choice = <K extends 'theme' | 'music' | 'hold' | 'language'>(name: K, label: string, options: readonly (readonly [Settings[K], string])[]) => {
      const select = h(
        'select',
        { name, onchange: () => this.change({ [name]: select.value }, true) },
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
        choice('music', t.music, (['off', ...TRACKS] as const).map((v) => [v, t.tracks[v]] as const)),
        toggle('vibration'),
        toggle('showTimer'),
        toggle('highlight'),
        toggle('showErrors', t.showErrorsHint),
        toggle('reduceMotion'),
        choice('theme', t.theme, THEMES.map((v) => [v, t.themes[v]] as const)),
        choice('hold', t.hold, HOLDS.map((v) => [v, t.holds[v]] as const)),
        choice('language', t.language, [['auto', t.languageAuto], ['ru', 'Русский'], ['en', 'English']]),
      ),
      h('button', { class: 'button primary', onclick: back }, t.close),
    );
  }

  private change(part: Partial<Record<keyof Settings, unknown>>, reopen = false): void {
    this.settings = parseSettings({ ...this.settings, ...part });
    this.writer.write('settings', JSON.stringify(this.settings));
    if ('music' in part) this.trying = true;
    const { session } = this;
    if ('showErrors' in part && session?.mode.kind === 'daily') session.setBlind(!this.settings.showErrors);
    this.applyLook();
    const scroll = this.sheet?.element.querySelector('.panel')?.scrollTop ?? 0;
    const { trying } = this;
    this.redraw();
    this.trying = trying;
    this.openSettings();
    const panel = this.sheet!.element.querySelector('.panel')!;
    panel.scrollTop = scroll;
    const name = Object.keys(part)[0]!;
    panel.querySelector<HTMLElement>(`[name="${name}"]`)?.focus({ preventScroll: true });
    if (reopen) this.sheet!.element.classList.add('steady');
  }

  /** Перерисовывает экран под окном настроек. Партия и выбор игрока остаются. */
  private redraw(): void {
    if (this.screen !== 'home' && this.screen !== 'game') {
      this.redrawPage();
    } else if (this.screen === 'home') {
      this.showHome();
    } else {
      this.showGame();
      this.session!.pause();
      this.gameScreen!.cover(true);
    }
  }

  private redrawPage(): void {
    const { month } = this;
    if (this.screen === 'levels') this.showLevels();
    else if (this.screen === 'tiers') this.showTiers();
    else if (this.screen === 'daily') this.showDaily(month ?? undefined);
    else if (this.screen === 'album') this.showAlbum();
    else if (this.screen === 'medals') this.showMedals();
    else if (this.screen === 'library') this.showLibrary();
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
        line(icon('check'), t.helpRules),
        line(icon('hand'), t.helpMove),
        line(icon('lock'), t.helpLock),
        line(icon('pencil'), t.helpNotes),
        line(icon('heart'), t.helpHearts),
        line(icon('bulb'), t.helpHint),
        line(icon('star'), t.helpDaily),
      ),
      h('button', { class: 'button primary', onclick: () => this.dismissSheet() }, t.close),
    );
  }

  // События телефона

  private handleHide(): void {
    this.platform.feedback.suspend();
    // На других экранах партия уже записана, лишняя запись могла бы её только испортить.
    if (this.screen !== 'game' || !this.session) return;
    // Во время ролика и в окнах партия и так стоит, а выбор после третьей ошибки подождёт сам.
    if (!this.session.isFinished && (!this.sheet || (this.sheet.low && this.session.status !== 'stuck'))) this.openPause();
    this.saveGame();
  }

  private handleBack(): void {
    if (this.sheet) this.sheet.back();
    else if (this.screen === 'game') {
      if (!this.gameScreen?.closeOnBack()) this.leaveGame();
    } else if (this.screen !== 'home') this.showHome();
    else this.platform.lifecycle.minimize();
  }

  private handleResize(): void {
    if (this.screen === 'game') this.gameScreen?.layout();
    else if (this.screen === 'home' && !this.sheet) this.showHome();
    else if (this.screen === 'levels' && !this.sheet && this.root.clientWidth !== this.mapWidth) this.showLevels();
  }
}

const isSame = (a: Mode, b: Mode): boolean =>
  (a.kind === 'level' && b.kind === 'level' && a.index === b.index) || (a.kind === 'daily' && b.kind === 'daily' && a.day === b.day);
