import { version } from '../../package.json';
import capacitorLicence from '../../public/licenses/Capacitor-MIT.txt?raw';
import interLicence from '../../public/licenses/Inter-OFL.txt?raw';
import manropeLicence from '../../public/licenses/Manrope-OFL.txt?raw';
import { medalArt } from '../art/medals';
import { pictureArt } from '../art/pictures';
import { drawChapter, drawWorld, SceneView } from '../art/scenes';
import { chooseAds, RewardedAds, TEST_OUTCOMES, testAds, type TestOutcome } from '../canon/ads';
import type { Entitlement } from '../canon/entitlement';
import { HEARTS } from '../canon/rules';
import { canonTexts, type CanonStrings } from '../canon/texts';
import { applyHint, findHint, type Hint } from '../engine/hint';
import { isJoined, owners, sameLines, tapLine, type Lines } from '../engine/lines';
import { dictionaries, formatDay, formatTime, resolveLanguage, type Strings } from '../i18n';
import { CHAPTER_STARTS, chapterEnd, chapterOf, DIFFICULTIES, FREE_SIZES, LEVEL_COUNT, PICTURE_COUNT, PICTURE_SIZE, type Difficulty, type Mode } from '../levels';
import type { Catalog, Store } from '../library/catalog';
import { libraryIcons, libraryView } from '../library/view';
import type { AdmobAds } from '../platform/admob';
import type { Feedback } from '../platform/feedback';
import type { Lifecycle } from '../platform/lifecycle';
import { TRACKS } from '../platform/music';
import { QueuedWriter, type KeyValueStore } from '../platform/storage';
import { addPlay, currentDays, EMPTY_AWARDS, medalCount, MEDAL_TOTAL, nearestMedal, parseAwards, recordOutcome, settle, tierOf, type Awards, type Collected, type MedalId } from '../state/awards';
import { parseDaily, recordDaily, type DailyLog } from '../state/daily';
import { daysBetween, dayToDate, localDay, utcDay } from '../state/days';
import { chapterDone, doneCount, isPictureDone, nextLevel, parseProgress, pictureCount, pictureParts, recordLevel, starCount, type Progress } from '../state/progress';
import { parseGame, serializeGame } from '../state/save';
import { Session, type Clock } from '../state/session';
import { DEFAULT_SETTINGS, hasScenes, parseSettings, THEMES, type Language, type Settings, type Switch, type Theme } from '../state/settings';
import { EMPTY_STATS, NO_GAMES, parseFree, parseStats, playedCount, recordResult, resetStats, winPercent, type FreeCount, type Stats } from '../state/stats';
import { BoardView, hintMarks } from './board';
import { Curtain, gameIcon, mark, PAPER, word } from './brand';
import { albumPages, calendar, medalGoal, medalList, photo } from './collections';
import { clear, h } from './dom';
import { icon } from './icons';
import { chapterLight, journeyMap } from './journey';

const KEYS = { game: 'game', settings: 'settings', stats: 'stats', progress: 'progress', daily: 'daily', awards: 'awards', free: 'free' };
const AUTOSAVE_MS = 10_000;
const TICK_MS = 250;
/** Сколько любоваться импульсами, прежде чем покажется итог. Касание пропускает. */
const FINALE_MS = 1250;
/** Первое касание после победы часто запоздалое: кнопки итога в этот миг не слушают. */
const GUARD_MS = 450;
/** Больше поле не растёт и на планшете. */
const BOARD_MAX = 620;
/** Ниже этого сцена над полем уже не читается. */
const SCENE_MIN = 46;

/** Номер этой игры на общей полке. */
const GAME_ID = 'g009';

export interface Platform {
  store: KeyValueStore;
  feedback: Feedback;
  lifecycle: Lifecycle;
  clock: Clock;
  createId: () => string;
  now: () => Date;
  setBars(color: string, dark: boolean): void;
  /** Есть только в сборке `admob`. В остальных пробных вместо ролика окно, в магазинной рекламы нет. */
  admob: AdmobAds | null;
  shop: Entitlement;
  library: { catalog: Catalog; store: Store; testBuild: boolean; openLink(url: string): void };
}

/** Что изменила законченная партия. */
interface Outcome {
  record: boolean;
  medals: MedalId[];
  /** Находка, которую завершил этот уровень. */
  picture: number | null;
  /** Глава, которую завершил этот уровень. */
  chapter: number | null;
}
const NOTHING_NEW: Outcome = { record: false, medals: [], picture: null, chapter: null };

interface Sheet {
  element: HTMLElement;
  returnFocus: Element | null;
  /** Что сделать, если окно закрыли, ничего не выбрав. */
  onDismiss?: () => void;
}
type Screen = 'home' | 'levels' | 'daily' | 'album' | 'medals' | 'game' | 'moment' | 'about' | 'games';

/** Ждёт, пока сделанное попадёт на экран. */
const nextFrame = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

export class SignalApp {
  private readonly writer: QueuedWriter;
  private readonly ads: RewardedAds;
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private stats: Stats = { ...EMPTY_STATS };
  private progress: Progress = {};
  private daily: DailyLog = {};
  private awards: Awards = { ...EMPTY_AWARDS };
  private free: FreeCount = {};
  private session: Session | null = null;
  private solution: number[][] | null = null;
  private screen: Screen = 'home';
  private language: 'ru' | 'en' = 'en';
  private text: Strings = dictionaries.en;
  private canon: CanonStrings = canonTexts.en;
  private month = '';
  private curtain: Curtain | null = null;
  private board: BoardView | null = null;
  private scene: SceneView | null = null;
  private cursor: number | null = null;
  /** Линия, с которой игрок работал последней: её стирает «Стереть». */
  private pair: number | null = null;
  /** Последний совет и поле, для которого он дан: посмотреть его ещё раз ничего не стоит. */
  private lastHint: Lines | null = null;
  /** Итог, который ждёт конца импульсов. */
  private finale: { show: () => void; timer: number } | null = null;
  private momentBack: (() => void) | null = null;
  private sheets: Sheet[] = [];
  private trying = false;
  private waitingAd = false;
  private lastTickAt = 0;
  private lastAutosave = 0;
  private sceneWidth = 0;
  private sceneHeight = 0;

  constructor(private readonly root: HTMLElement, private readonly platform: Platform) {
    this.writer = new QueuedWriter(platform.store);
    this.ads = new RewardedAds(platform.admob ?? chooseAds(platform.library.testBuild, testAds((_, answer) => this.openTestAd(answer))));
  }

  async start(): Promise<void> {
    this.curtain = new Curtain();
    // Знак уже нарисован: системная заставка может уступить ему место.
    void nextFrame().then(() => this.platform.lifecycle.ready());
    const read = async (key: string): Promise<string | null> => {
      try {
        return await this.platform.store.get(key);
      } catch (error) {
        console.warn('Load failed', error);
        return null;
      }
    };
    const [settings, stats, progress, daily, awards, free, game] = await Promise.all(
      [KEYS.settings, KEYS.stats, KEYS.progress, KEYS.daily, KEYS.awards, KEYS.free, KEYS.game].map(read),
    );
    this.settings = parseSettings(parseJson(settings));
    this.stats = parseStats(parseJson(stats));
    this.progress = parseProgress(parseJson(progress));
    this.daily = parseDaily(parseJson(daily));
    this.awards = parseAwards(parseJson(awards)) ?? { ...EMPTY_AWARDS };
    this.free = parseFree(parseJson(free));
    this.applySettings();
    let damaged = false;
    if (game) {
      const saved = parseGame(game);
      damaged = saved === null;
      if (saved) {
        this.session = Session.restore(saved, this.platform.clock);
        // Процесс мог закрыться между сохранением партии и статистики.
        if (this.session.isWon) this.recordFinished(this.session);
        else if (this.session.isLost) this.recordLost(this.session);
      } else this.writer.write(KEYS.game, '');
    }
    this.showHome();
    if (damaged) this.root.querySelector('.hero')?.append(h('p', { class: 'notice', role: 'status' }, this.text.damaged));
    this.platform.lifecycle.onHide(() => this.handleHide());
    this.platform.lifecycle.onBack(() => this.handleBack());
    window.addEventListener('resize', () => this.handleResize());
    window.setInterval(() => this.tick(), TICK_MS);
    await this.paintByParts();
    this.curtain.intro(this.text.title, this.reducedMotion, () => {
      this.curtain = null;
      this.paintBars();
    });
  }

  /** Первый экран рисуется под занавесом по частям, каждая в своём кадре: слабому телефону так легче. */
  private async paintByParts(): Promise<void> {
    const parts = [...this.root.querySelectorAll<HTMLElement>('.cover > *, .cover > .menu > *')];
    for (const part of parts) part.style.visibility = 'hidden';
    for (const part of parts) {
      part.style.visibility = '';
      await nextFrame();
    }
  }

  // ---------- Состояние ----------

  private get collected(): Collected {
    return { stars: starCount(this.progress), daily: Object.keys(this.daily).length };
  }

  private settleAwards(): MedalId[] {
    const { awards, fresh } = settle(this.awards, this.collected);
    this.awards = awards;
    this.writer.write(KEYS.awards, JSON.stringify(awards));
    return fresh;
  }

  private saveGame(): void {
    if (this.session) this.writer.write(KEYS.game, serializeGame(this.session.snapshot()));
    this.writer.write(KEYS.awards, JSON.stringify(this.awards));
    this.lastAutosave = this.platform.clock();
  }

  private recordFinished(session: Session): Outcome {
    const { mode, isClean, id } = session;
    const elapsedMs = Math.round(session.elapsedMs);
    const outcome: Outcome = { ...NOTHING_NEW };
    // Рекорд — это улучшение прежнего честного времени.
    const improves = (old: { clean: boolean; bestMs: number } | undefined) => isClean && old?.clean === true && elapsedMs < old.bestMs;
    if (mode.kind === 'level') {
      const { index } = mode;
      const isNew = !(index in this.progress);
      outcome.record = improves(this.progress[index]);
      this.progress = recordLevel(this.progress, index, elapsedMs, isClean);
      this.writer.write(KEYS.progress, JSON.stringify(this.progress));
      const picture = Math.floor(index / PICTURE_SIZE);
      const chapter = chapterOf(index);
      if (isNew && isPictureDone(this.progress, picture)) outcome.picture = picture;
      if (isNew && chapterDone(this.progress, CHAPTER_STARTS[chapter]!, chapterEnd(chapter))) outcome.chapter = chapter;
    } else if (mode.kind === 'daily') {
      outcome.record = improves(this.daily[mode.day]);
      this.daily = recordDaily(this.daily, mode.day, elapsedMs, isClean);
      this.writer.write(KEYS.daily, JSON.stringify(this.daily));
    } else {
      const old = this.stats.by[mode.difficulty]?.bestMs ?? null;
      this.stats = recordResult(this.stats, { gameId: id, difficulty: mode.difficulty, won: true, elapsedMs, clean: isClean });
      this.writer.write(KEYS.stats, JSON.stringify(this.stats));
      outcome.record = old !== null && isClean && elapsedMs < old;
    }
    this.awards = recordOutcome(this.awards, {
      resultId: `${id}/won`,
      won: true,
      board: mode.kind === 'free' && isClean ? mode.difficulty : null,
      elapsedMs,
      day: localDay(this.platform.now()),
    });
    outcome.medals = this.settleAwards();
    return outcome;
  }

  /** Проигрыш: прерывает победы подряд, путешествие и медали не трогает. */
  private recordLost({ mode, id }: Session): void {
    const result = { won: false, elapsedMs: 0, clean: false };
    if (mode.kind === 'free') {
      this.stats = recordResult(this.stats, { ...result, gameId: id, difficulty: mode.difficulty });
      this.writer.write(KEYS.stats, JSON.stringify(this.stats));
    }
    this.awards = recordOutcome(this.awards, { ...result, resultId: `${id}/lost`, board: null, day: localDay(this.platform.now()) });
    this.saveGame();
  }

  /** Поле свободной игры оставлено ради другого: оно сыграно, но не решено. */
  private recordAbandoned(session: Session): void {
    const { mode, id } = session;
    if (mode.kind !== 'free' || !session.isInProgress) return;
    const result = { won: false, elapsedMs: 0, clean: false };
    this.stats = recordResult(this.stats, { ...result, gameId: id, difficulty: mode.difficulty });
    this.writer.write(KEYS.stats, JSON.stringify(this.stats));
    this.awards = recordOutcome(this.awards, { ...result, resultId: `${id}/left`, board: null, day: localDay(this.platform.now()) });
  }

  private changeSettings(change: Partial<Settings>): void {
    this.settings = { ...this.settings, ...change };
    this.writer.write(KEYS.settings, JSON.stringify(this.settings));
    this.applySettings();
  }

  private applySettings(): void {
    const { theme, reduceMotion, showTimer } = this.settings;
    this.language = resolveLanguage(this.settings.language, navigator.languages);
    this.text = dictionaries[this.language];
    this.canon = canonTexts[this.language];
    const page = document.documentElement;
    page.dataset.theme = theme;
    page.lang = this.language;
    document.title = this.text.title;
    page.classList.toggle('calm', reduceMotion);
    page.classList.toggle('no-timer', !showTimer);
    this.paintBars();
  }

  private paintBars(): void {
    if (this.curtain) {
      this.platform.setBars(PAPER, false);
      return;
    }
    const color = getComputedStyle(document.documentElement).getPropertyValue('--page').trim();
    this.platform.setBars(color, this.settings.theme === 'dark');
  }

  private get reducedMotion(): boolean {
    return this.settings.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Музыка звучит, пока идёт партия, и в настройках, когда её выбирают. */
  private syncMusic(): void {
    const { session, board, settings } = this;
    const playing = board !== null && session !== null && !session.isPaused && !session.isFinished;
    this.platform.feedback.music(settings.music !== 'off' && (playing || this.trying) ? settings.music : null);
  }

  private tick(): void {
    const now = this.platform.clock();
    const passed = now - this.lastTickAt;
    this.lastTickAt = now;
    if (this.screen !== 'game' || !this.session) return;
    this.renderTime();
    if (!this.session.isRunning) return;
    // Большой скачок значит, что приложение спало.
    if (passed < TICK_MS * 8) this.awards = addPlay(this.awards, passed, this.platform.now().getTime());
    if (now - this.lastAutosave > AUTOSAVE_MS) this.saveGame();
  }

  private handleResize(): void {
    this.fitBoard();
    this.placeResult();
    const sameWidth = this.root.clientWidth === this.sceneWidth;
    const same = sameWidth && this.root.clientHeight === this.sceneHeight;
    if (this.screen === 'home' && !same) this.showHome();
    else if (this.screen === 'levels' && !sameWidth) this.showLevels();
    else if (this.screen === 'moment' && !same) this.fitMoment();
  }

  private handleHide(): void {
    // Недоведённая линия не пропадёт.
    this.board?.finish();
    this.trying = false;
    if (this.session && this.screen === 'game' && !this.session.isFinished) {
      if (this.sheets.length === 0) this.openPause();
      this.session.pause();
    }
    if (this.session) this.saveGame();
    this.syncMusic();
    this.platform.feedback.suspend();
  }

  private handleBack(): void {
    if (this.curtain) this.curtain.close();
    else if (this.finale) this.finale.show();
    else if (this.sheets.length > 0) this.dismissSheet();
    else if (this.screen === 'game') this.leaveGame();
    else if (this.screen === 'home') this.platform.lifecycle.minimize();
    else if (this.screen === 'moment') this.momentBack?.();
    else this.showHome();
  }

  // ---------- Реклама ----------

  /** Советы кончились: партия стоит, пока игрок решает. */
  private openHintOffer(note = ''): void {
    const { session, canon } = this;
    if (!session) return;
    session.pause();
    this.saveGame();
    this.renderPaused();
    this.openSheet(
      canon.noHints,
      [
        h('p', { class: 'hint', role: 'status' }, note || canon.noHintsText),
        h(
          'div',
          { class: 'menu' },
          h('button', { class: 'button primary', onclick: () => void this.watchAd('extra_hint') }, icon('film'), h('span', {}, canon.hintForAd)),
          h('button', { class: 'button', onclick: () => this.continueGame() }, canon.noHint),
        ),
      ],
      () => this.continueGame(),
    );
  }

  /** Третья и следующие ошибки: вернуть ход за рекламу или закончить. Выбор переживает перезапуск. */
  private openHeartsOffer(note = ''): void {
    const { session, canon, text: t } = this;
    if (!session?.isStuck) return;
    if (this.platform.shop.adFree) {
      session.grantTry(this.platform.createId());
      this.afterReturn();
      return;
    }
    this.saveGame();
    this.openSheet(
      canon.noHearts,
      [
        h('p', { class: 'hint', role: 'status' }, note || `${canon.noHeartsText} ${t.wrongBack}`),
        h(
          'div',
          { class: 'menu' },
          h('button', { class: 'button primary', onclick: () => void this.watchAd('continue_game') }, icon('film'), h('span', {}, canon.tryForAd)),
          h('button', { class: 'button', onclick: () => this.giveUp() }, canon.giveUp),
        ),
      ],
      () => this.leaveGame(),
    );
  }

  private giveUp(): void {
    const { session } = this;
    if (!session?.giveUp()) return;
    this.recordLost(session);
    this.closeAllSheets();
    this.closeHint();
    this.renderGame();
    this.showResult(NOTHING_NEW);
    this.syncMusic();
  }

  /** Неверный ход убран, игра идёт дальше. */
  private afterReturn(): void {
    this.cursor = null;
    this.saveGame();
    this.closeHint();
    this.renderGame();
    this.scene?.shine(this.light, 0.7);
  }

  /** Ролик начинается только отсюда, то есть после нажатия игрока. Награда записана сразу по подтверждению. */
  private async watchAd(placement: 'extra_hint' | 'continue_game'): Promise<void> {
    const { session, canon } = this;
    if (!session || this.waitingAd) return;
    this.waitingAd = true;
    // Партия уже сохранена окном с предложением: если игру закроют, награды нет, но поле цело.
    const id = this.platform.createId();
    this.closeAllSheets();
    const wait = this.ads.request(placement, () => {
      if (this.session === session && (placement === 'extra_hint' ? session.grantHint(id) : session.grantTry(id))) this.saveGame();
    });
    if (this.ads.state === 'loading') {
      const stop = () => this.ads.stopWaiting();
      this.openSheet(canon.adLoading, [
        h('p', { class: 'hint', role: 'status' }, canon.adLoadingText),
        h('div', { class: 'menu' }, h('button', { class: 'button', onclick: stop }, canon.dontWait)),
      ], stop);
    }
    const result = await wait;
    this.waitingAd = false;
    if (this.session !== session || this.screen !== 'game') return;
    this.closeAllSheets();
    const failed = result === 'unavailable' || result === 'failed';
    if (placement === 'continue_game') {
      if (result === 'rewarded') {
        this.continueGame();
        this.afterReturn();
      } else this.openHeartsOffer(failed ? canon.noAd : '');
    } else if (result === 'rewarded') {
      this.continueGame();
      this.openHint();
    } else this.openHintOffer(failed ? canon.noAdHint : '');
  }

  /** Окно для проверяющего вместо ролика, есть только в пробной сборке. Каждая кнопка — один из исходов настоящей рекламы. */
  private openTestAd(answer: (outcome: TestOutcome) => void): void {
    const { canon } = this;
    const labels = { rewarded: canon.testRewarded, closed: canon.testClosed, noFill: canon.testNoFill, offline: canon.testOffline, failed: canon.testFailed, slow: canon.testSlow };
    const end = (outcome: TestOutcome) => () => {
      this.closeSheet();
      answer(outcome);
    };
    this.openSheet(
      canon.testTitle,
      [
        h('p', { class: 'hint' }, canon.testText),
        h('div', { class: 'menu' }, ...TEST_OUTCOMES.map((outcome, i) => h('button', { class: `button ${i ? 'quiet' : 'primary'}`, onclick: end(outcome) }, labels[outcome]))),
      ],
      () => answer('closed'),
    );
  }

  // ---------- Переходы ----------

  /** С уровня возвращаемся на карту, с задачи дня в календарь, из свободной игры на главный. */
  private leaveGame(): void {
    this.board?.finish();
    this.session?.pause();
    this.saveGame();
    this.closeAllSheets();
    const kind = this.session?.mode.kind;
    if (kind === 'level') this.showLevels();
    else if (kind === 'daily') this.showDaily();
    else this.showHome();
  }

  /** Спрашивает, если текущая партия пропадёт. */
  private request(start: () => void): void {
    if (this.session?.isInProgress) this.confirm(this.text.newAsk, this.text.newAskHint, this.text.newYes, start);
    else start();
  }

  private startMode(mode: Mode): void {
    this.closeAllSheets();
    if (this.session) this.recordAbandoned(this.session);
    if (mode.kind === 'free') {
      this.free = { ...this.free, [mode.difficulty]: mode.number + 1 };
      this.writer.write(KEYS.free, JSON.stringify(this.free));
    }
    this.session = Session.start(mode, this.platform.createId(), this.platform.clock);
    this.session.resume();
    this.cursor = this.pair = null;
    this.saveGame();
    this.showGame();
  }

  private freeMode(difficulty: Difficulty): Mode {
    return { kind: 'free', difficulty, number: this.free[difficulty] ?? 0 };
  }

  private openLevel(index: number): void {
    const mode = this.session?.mode;
    const same = mode?.kind === 'level' && mode.index === index;
    if (same && this.session!.isInProgress) this.continueGame();
    else this.request(() => this.enter(index));
  }

  private openDaily(day: string): void {
    const mode = this.session?.mode;
    const same = mode?.kind === 'daily' && mode.day === day;
    if (same && this.session!.isInProgress) this.continueGame();
    else this.request(() => this.startMode({ kind: 'daily', day }));
  }

  /** Глава начинается с короткой карточки, но только в первый раз. */
  private enter(index: number): void {
    const chapter = (CHAPTER_STARTS as readonly number[]).indexOf(index);
    const go = () => this.startMode({ kind: 'level', index });
    if (chapter < 0 || index in this.progress) {
      go();
      return;
    }
    const t = this.text;
    this.closeAllSheets();
    this.showMoment({
      over: `${t.chapter} ${chapter + 1}`,
      card: t.chapters[chapter]!,
      paint: (c, w, hh, light, time, theme) => drawChapter(c, w, hh, chapter, light, time, theme),
      from: 0,
      to: 0,
      button: t.start,
      next: go,
      back: () => this.showLevels(),
    });
  }

  private continueGame(): void {
    this.closeAllSheets();
    if (this.screen !== 'game') this.showGame();
    this.session?.resume();
    this.renderPaused();
    this.openHeartsOffer();
  }

  // ---------- Экраны ----------

  private leaveBoard(): void {
    if (this.finale) window.clearTimeout(this.finale.timer);
    this.finale = null;
    this.board?.stop();
    this.board = null;
    this.scene?.stop();
    this.scene = null;
    this.momentBack = null;
    this.lastHint = null;
    this.syncMusic();
  }

  /** Общая рамка экрана: «Назад», заголовок, счёт и прокрутка. */
  private showPage(name: Screen, title: string, tally: string, ...body: (Node | null)[]): HTMLElement {
    this.leaveBoard();
    this.screen = name;
    const scroll = h('div', { class: 'scroll' }, ...body);
    clear(this.root);
    this.root.append(
      h(
        'main',
        { class: `screen page ${name}` },
        h(
          'header',
          { class: 'bar' },
          h('button', { class: 'icon-button', 'aria-label': this.text.back, onclick: () => this.handleBack() }, icon('back')),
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
    this.leaveBoard();
    this.screen = 'home';
    const session = this.session?.isInProgress ? this.session : null;
    const today = utcDay(this.platform.now());
    const days = currentDays(this.awards, localDay(this.platform.now()));
    const wide = (label: string, note: string, action: () => void, look = '') =>
      h('button', { class: `button ${look}`, onclick: action }, h('span', {}, label), note ? h('small', {}, note) : null);
    const small = (label: string, action: () => void) => h('button', { class: 'button quiet', onclick: action }, label);
    const menu = h(
      'nav',
      { class: 'menu' },
      session ? wide(t.continue, this.modeName(session.mode), () => this.continueGame(), 'primary') : null,
      wide(t.journey, `${doneCount(this.progress)} / ${LEVEL_COUNT}`, () => this.showLevels(), session ? '' : 'primary'),
      wide(t.daily, today in this.daily ? t.dailyDone : formatDay(dayToDate(today), this.language), () => this.showDaily()),
      wide(t.play, '', () => this.openFreePlay()),
      h('button', { class: 'button shelf-button', onclick: () => this.showLibrary() }, libraryIcons({ ...this.platform.library, current: GAME_ID }), h('span', {}, t.library)),
      h(
        'div',
        { class: 'pairs' },
        small(t.album, () => this.showAlbum()),
        small(t.medals, () => this.showMedals()),
        small(t.settings, () => this.openSettings()),
        small(t.help, () => this.openHelp()),
      ),
    );
    const cover = h(
      'div',
      { class: 'cover' },
      h('header', { class: 'hero' }, h('h1', {}, t.title), h('p', {}, t.tagline), days > 1 ? h('p', { class: 'days' }, `${t.daysNow}: ${days}`) : null),
      h('div', { class: 'land' }),
      menu,
      h('div', { class: 'imprint' }, mark(), word()),
    );
    clear(this.root);
    this.root.append(h('main', { class: 'screen home' }, cover));
    this.sceneWidth = this.root.clientWidth;
    this.sceneHeight = this.root.clientHeight;
    const { theme } = this.settings;
    if (!hasScenes(theme)) return;
    const lit = CHAPTER_STARTS.map((_, chapter) => chapterLight(this.progress, chapter));
    this.scene = new SceneView(theme, this.reducedMotion, (c, w, hh, _, time) => drawWorld(c, w, hh, lit, time, theme, 0.69), 1, true);
    cover.prepend(this.scene.canvas);
    this.scene.resize(cover.clientWidth, menu.offsetTop + 26);
  }

  /** Витрина всех игр GRIDMORO. Общая для линейки часть лежит в src/library. */
  private showLibrary(): void {
    const { catalog, store, testBuild, openLink } = this.platform.library;
    this.showPage(
      'games',
      this.text.library,
      '',
      h('div', { class: 'library-head' }, mark(), word()),
      libraryView({ catalog, current: GAME_ID, language: this.language, store, testBuild, still: this.reducedMotion, button: 'button primary', open: openLink }),
    );
  }

  private modeName(mode: Mode): string {
    if (mode.kind === 'level') return `${this.text.level} ${mode.index + 1}`;
    if (mode.kind === 'daily') return formatDay(dayToDate(mode.day), this.language);
    return `${this.text.difficulties[mode.difficulty]}, № ${mode.number + 1}`;
  }

  private showLevels(): void {
    const t = this.text;
    const scroll = this.showPage('levels', t.journey, `${doneCount(this.progress)}/${LEVEL_COUNT}`);
    this.sceneWidth = this.root.clientWidth;
    if (nextLevel(this.progress) === null) scroll.append(h('button', { class: 'button primary finale-again', onclick: () => this.showFinale() }, t.finaleAgain));
    scroll.append(journeyMap(t, this.progress, this.settings.theme, scroll.clientWidth, (index) => this.openLevel(index), (chapter) => this.showRevival(chapter, () => this.showLevels())));
    if (doneCount(this.progress) > 0) this.root.querySelector('.level.next')?.scrollIntoView({ block: 'center' });
  }

  private showDaily(month?: string): void {
    const t = this.text;
    const today = utcDay(this.platform.now());
    this.month = month ?? today.slice(0, 7);
    this.showPage(
      'daily',
      t.daily,
      '',
      h('p', { class: 'hint' }, t.dailyHint),
      h(
        'button',
        { class: 'button primary play', onclick: () => this.openDaily(today) },
        h('span', {}, today in this.daily ? t.dailyReplay : t.dailyPlay),
        h('small', {}, formatDay(dayToDate(today), this.language)),
      ),
      calendar(t, { month: this.month, today, language: this.language, log: this.daily, play: (day) => this.openDaily(day), turn: (next) => this.showDaily(next) }),
    );
  }

  private showAlbum(): void {
    const t = this.text;
    this.showPage(
      'album',
      t.album,
      `${pictureCount(this.progress)}/${PICTURE_COUNT}`,
      h('p', { class: 'hint' }, t.albumHint),
      albumPages(t, this.progress, (picture) => this.openSheet(t.album, [photo(t, picture), this.closeButton()])),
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
      medalList(t, this.awards, this.collected),
      h('button', { class: 'button', onclick: () => this.openStats() }, t.stats),
    );
  }

  private showAbout(): void {
    const t = this.text;
    const [first, second] = t.slogan;
    this.closeAllSheets();
    this.showPage(
      'about',
      t.about,
      '',
      h('section', { class: 'brand-card' }, mark(), word(), h('p', {}, first), h('p', {}, second)),
      h('section', { class: 'about-game' }, gameIcon(), h('div', {}, h('h2', {}, t.title), h('p', {}, `${t.version} ${version}`))),
      h('ul', { class: 'facts' }, ...t.facts.map((fact) => h('li', {}, fact))),
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'button', onclick: () => this.openPrivacy() }, t.privacy),
        h('button', { class: 'button', onclick: () => this.openLicences() }, t.licences),
      ),
    );
  }

  private openPrivacy(): void {
    const t = this.text;
    const { admob } = this.platform;
    this.openSheet(t.privacy, [
      ...t.privacyText.map((line) => h('p', { class: 'hint' }, line)),
      h('div', { class: 'menu' }, admob ? h('button', { class: 'button', onclick: () => admob.privacy() }, t.privacyChange) : null, this.closeButton()),
    ]);
  }

  private openLicences(): void {
    const texts = [['Manrope', manropeLicence], ['Inter', interLicence], ['Capacitor', capacitorLicence]] as const;
    this.openSheet(this.text.licences, [
      ...texts.map(([name, text]) => h('details', { class: 'licence' }, h('summary', {}, name), h('pre', { lang: 'en' }, text))),
      h('p', { class: 'hint' }, 'AndroidX: Apache License 2.0.'),
      this.closeButton(),
    ]);
  }

  // ---------- Сюжет: начало главы, оживление, находка, финал ----------

  private showMoment(o: {
    over: string;
    card: readonly [string, string];
    paint?: ConstructorParameters<typeof SceneView>[2];
    picture?: number;
    from: number;
    to: number;
    button: string;
    next: () => void;
    back: () => void;
    extra?: HTMLElement;
  }): void {
    this.leaveBoard();
    this.screen = 'moment';
    this.momentBack = o.back;
    const { theme } = this.settings;
    const [title, text] = o.card;
    const view = o.paint && hasScenes(theme) ? h('div', { class: 'view' }) : null;
    clear(this.root);
    this.root.append(
      h(
        'main',
        { class: `screen moment${o.picture === undefined ? '' : ' found'}` },
        view,
        o.picture === undefined ? null : h('span', { class: 'frame' }, pictureArt(o.picture)),
        h(
          'section',
          { class: 'card' },
          h('p', { class: 'over' }, o.over),
          h('h1', {}, title),
          h('p', {}, text),
          h('div', { class: 'menu' }, h('button', { class: 'button primary', onclick: o.next }, o.button), o.extra ?? null),
        ),
      ),
    );
    if (view) {
      this.scene = new SceneView(theme as Exclude<Theme, 'contrast'>, this.reducedMotion, o.paint!, o.from, true);
      view.append(this.scene.canvas);
      this.fitMoment();
      if (o.to !== o.from) this.scene.shine(o.to, 3.2);
      // Касание сцены сразу показывает её зажжённой.
      const { scene } = this;
      view.addEventListener('click', () => scene.finish());
    }
  }

  private fitMoment(): void {
    this.sceneWidth = this.root.clientWidth;
    this.sceneHeight = this.root.clientHeight;
    const view = this.root.querySelector<HTMLElement>('.view');
    if (view) this.scene?.resize(view.clientWidth, view.clientHeight);
  }

  private showPicture(picture: number, next: () => void, isLast: boolean): void {
    const t = this.text;
    this.showMoment({
      over: `${t.pictureOpen}: ${pictureCount(this.progress)} ${t.of} ${PICTURE_COUNT}`,
      card: t.pictures[picture]!,
      picture,
      from: 0,
      to: 0,
      button: t.next,
      next,
      back: next,
      // После последнего уровня главы ещё ждёт её оживление: уводить от него нельзя.
      extra: isLast ? undefined : h('button', { class: 'button', onclick: () => this.showAlbum() }, t.toAlbum),
    });
    this.platform.feedback.play('medal', this.settings);
  }

  private showRevival(chapter: number, next: () => void): void {
    const t = this.text;
    this.showMoment({
      over: `${t.radiogram} ${chapter + 1}`,
      card: t.revivals[chapter]!,
      paint: (c, w, hh, light, time, theme) => drawChapter(c, w, hh, chapter, light, time, theme),
      from: 0.05,
      to: 1,
      button: t.next,
      next,
      back: next,
    });
    this.platform.feedback.play('revive', this.settings);
  }

  /** Финал: ответный сигнал, запись с катушки и огни всей сети. */
  private showFinale(step = 0): void {
    const t = this.text;
    const last = step === t.finale.length - 1;
    const whole = [1, 1, 1, 1, 1, 1, 1, 1];
    this.showMoment({
      over: t.chapters[7]![0],
      card: t.finale[step]!,
      paint: (c, w, hh, light, time, theme) => drawWorld(c, w, hh, step === 0 ? whole.map((_, i) => Math.max(0.05, Math.min(1, light * 8 - i))) : whole, time, theme),
      ...(step === 1 ? { picture: 17 } : {}),
      from: step === 0 ? 0 : 1,
      to: 1,
      button: last ? t.toNetwork : t.next,
      next: () => (last ? this.showHome() : this.showFinale(step + 1)),
      back: () => this.showHome(),
    });
    if (step !== 1) this.platform.feedback.play('revive', this.settings);
  }

  // ---------- Игра ----------

  private showGame(): void {
    const session = this.session!;
    const t = this.text;
    this.leaveBoard();
    this.screen = 'game';
    this.solution = session.solution;
    const { theme, signs } = this.settings;
    const still = this.reducedMotion;
    this.board = new BoardView(session.puzzle, t, { theme, signs, still }, {
      lines: () => (this.finale || this.sheets.length > 0 || session.isPaused || session.isFinished ? null : session.lines),
      commit: (lines, pair, head) => this.commit(lines, pair, head),
      tap: (cell) => this.tap(cell),
      step: (pair, length, joined) => {
        session.wake();
        this.pair = pair;
        this.platform.feedback.play(joined ? 'join' : 'step', { sound: this.settings.sound, vibration: joined && this.settings.vibration }, joined ? pair % 5 : Math.min(12, length));
      },
    });
    const chapter = this.sceneOf(session.mode);
    this.scene = hasScenes(theme) ? new SceneView(theme, still, (c, w, hh, light, time) => drawChapter(c, w, hh, chapter, light, time, theme), this.light) : null;
    clear(this.root);
    this.root.append(
      h(
        'main',
        { class: 'screen game' },
        h(
          'header',
          { class: 'bar' },
          h('button', { class: 'icon-button', 'aria-label': t.back, onclick: () => this.leaveGame() }, icon('back')),
          h(
            'div',
            { class: 'readouts' },
            h('div', { class: 'readout' }, icon('link'), h('span', { class: 'sr' }, `${t.links}: `), h('output', { id: 'links', 'aria-live': 'off' })),
            h('div', { class: 'readout timer' }, h('span', { class: 'sr' }, `${t.time}: `), h('output', { id: 'time', 'aria-live': 'off' })),
          ),
          h('button', { class: 'icon-button', 'aria-label': t.pause, onclick: () => this.openPause() }, icon('pause')),
        ),
        h('p', { class: 'caption' }, h('span', {}, this.modeName(session.mode)), h('span', { class: 'hearts', role: 'img' })),
        h('div', { class: 'stage' }, this.scene ? h('div', { class: 'strip' }, this.scene.canvas) : null, this.board.element),
        h('footer', { class: 'dock' }, this.controls()),
      ),
    );
    this.renderGame();
    this.fitBoard();
    this.renderPaused();
    if (session.isFinished) this.showResult(NOTHING_NEW);
  }

  /** Сцена над полем: на уровне — его глава, в других играх место меняется от поля к полю. */
  private sceneOf(mode: Mode): number {
    if (mode.kind === 'level') return chapterOf(mode.index);
    return mode.kind === 'free' ? mode.number % 8 : daysBetween('2026-11-30', mode.day) % 8;
  }

  /** Свет сцены: каждая связь добавляет, победа зажигает всё. */
  private get light(): number {
    const session = this.session!;
    return session.isWon ? 1 : (session.joined / session.puzzle.pairs.length) * 0.75;
  }

  private commit(lines: Lines, pair: number, head: number | null): void {
    const { session, board } = this;
    if (!session || !board || !session.commit(lines)) return;
    this.pair = pair;
    this.cursor = isJoined(session.puzzle, lines, pair) ? null : head;
    this.afterMove();
  }

  /** Поле изменилось: сохранить, показать, проверить победу. */
  private afterMove(): void {
    const session = this.session!;
    this.saveGame();
    this.closeHint();
    this.renderGame();
    this.scene?.shine(this.light, session.isFinished ? 1.1 : 0.7);
    if (session.isFinished) {
      const outcome = this.recordFinished(session);
      this.platform.feedback.play(outcome.medals.length > 0 ? 'medal' : 'win', this.settings);
      this.board!.pulseAll();
      this.finish(outcome);
    } else if (session.slip) {
      this.platform.feedback.play('mistake', this.settings);
      if (session.isStuck) this.openHeartsOffer();
      else this.offerReturn(session.slip);
    } else if (session.isGapped) this.platform.feedback.play('gap', this.settings);
    this.syncMusic();
  }

  /** Первая и вторая ошибки: ход можно вернуть сразу и бесплатно, а можно оставить и играть дальше. */
  private offerReturn({ cell, fresh }: { cell: number; fresh: boolean }): void {
    const { text: t } = this;
    this.board!.mark({ look: [cell] });
    this.showHint(fresh ? t.wrongMove : t.wrongAgain, [[t.takeBack, () => this.undo()]], t.keep);
  }

  private tap(cell: number): void {
    const { session, board } = this;
    if (!session || !board || session.isPaused || session.isFinished) return;
    const { puzzle } = session;
    const { lines, cursor } = tapLine(puzzle, session.lines, this.cursor, cell);
    const owner = owners(puzzle, lines);
    if (sameLines(lines, session.lines)) {
      session.wake();
      this.cursor = cursor;
      if (cursor !== null) this.pair = owner[cursor]!;
      this.renderGame();
      return;
    }
    const pair = owner[cell]!;
    const joined = isJoined(puzzle, lines, pair) && !isJoined(puzzle, session.lines, pair);
    this.commit(lines, pair, cursor);
    if (joined) board.pulse(pair);
    if (!session.isFinished && !session.slip) this.platform.feedback.play(joined ? 'join' : 'step', this.settings, joined ? pair % 5 : 4);
  }

  private undo(): void {
    if (!this.session?.undo()) return;
    this.cursor = null;
    this.platform.feedback.play('cut', this.settings);
    this.afterMove();
  }

  private erase(): void {
    if (this.pair === null || !this.session?.erase(this.pair)) return;
    this.cursor = null;
    this.platform.feedback.play('cut', this.settings);
    this.afterMove();
  }

  private renderTime(): void {
    const time = this.root.querySelector('#time');
    const text = formatTime(this.session!.elapsedMs);
    if (time && time.textContent !== text) time.textContent = text;
  }

  private renderGame(): void {
    const { session, board, text: t } = this;
    if (!session || !board) return;
    const { pairs, size } = session.puzzle;
    board.render(session.lines, this.cursor, session.isGapped);
    this.root.querySelector('#links')!.textContent = `${session.joined}/${pairs.length}`;
    this.renderTime();
    const hearts = this.root.querySelector<HTMLElement>('.hearts')!;
    clear(hearts);
    for (let i = 0; i < HEARTS; i++) hearts.append(h('i', { class: i < session.hearts ? 'heart' : 'heart spent' }, icon('heart')));
    hearts.setAttribute('aria-label', `${this.canon.hearts}: ${session.hearts} ${this.canon.of} ${HEARTS}`);
    const status = this.root.querySelector<HTMLElement>('.status');
    if (!status) return;
    const text = session.isGapped ? t.gap : `${session.filled} ${t.of} ${size * size}`;
    if (status.textContent !== text) status.textContent = text;
    status.classList.toggle('gap', session.isGapped);
    this.root.querySelector<HTMLButtonElement>('.undo')!.disabled = !session.canUndo;
    const drawn = this.pair !== null && session.lines[this.pair]!.some((strand) => strand.length > 1);
    const erase = this.root.querySelector<HTMLButtonElement>('.erase')!;
    erase.disabled = !drawn;
    erase.setAttribute('aria-label', drawn ? `${t.erase}: ${t.signs[this.pair!]}` : t.erase);
  }

  private controls(): HTMLElement {
    const { session, text: t, canon } = this;
    const left = session!.hintsLeft;
    const badge = this.platform.shop.adFree
      ? null
      : left > 0
        ? h('b', { role: 'img', 'aria-label': `${canon.hintsLeft}: ${left}` }, String(left))
        : h('b', { role: 'img', 'aria-label': canon.forAd }, icon('film'));
    const tool = (name: 'undo' | 'erase', label: string, action: () => void) =>
      h('button', { class: `tool ${name}`, onclick: action }, icon(name), h('span', {}, label));
    return h(
      'div',
      { class: 'controls' },
      h('p', { class: 'status', role: 'status' }),
      h(
        'div',
        { class: 'tools' },
        tool('undo', t.undo, () => this.undo()),
        tool('erase', t.erase, () => this.erase()),
        h('button', { class: 'tool hint-button', onclick: () => this.openHint() }, icon('bulb'), h('span', {}, t.hint), badge),
      ),
    );
  }

  /** Поле — самое крупное, какое помещается; что осталось, достаётся сцене. */
  private fitBoard(): void {
    const stage = this.root.querySelector<HTMLElement>('.stage');
    if (!stage || !this.board) return;
    const strip = stage.querySelector<HTMLElement>('.strip');
    const { clientWidth: width, clientHeight: height } = stage;
    // Сторона кратна числу клеток, тогда все клетки одинаковы.
    const { size } = this.board.puzzle;
    const side = Math.floor(Math.min(width, height, BOARD_MAX) / size) * size;
    this.board.resize(side);
    if (!strip) return;
    const spare = height - side - 8;
    const shown = spare >= SCENE_MIN && window.innerHeight > 480;
    strip.hidden = !shown;
    if (shown) this.scene!.resize(side, Math.min(spare, Math.round(side * 0.62)));
  }

  private renderPaused(): void {
    const covered = this.session !== null && this.session.isPaused && !this.session.isFinished;
    this.root.querySelector('.game')?.classList.toggle('covered', covered);
    this.syncMusic();
  }

  // ---------- Совет: показать, куда смотреть → объяснить → предложить ход ----------

  private openHint(): void {
    const { session, board, text: t } = this;
    if (!session || !board || session.isPaused || session.isFinished || this.finale) return;
    const hint = findHint(session.puzzle, session.lines, this.solution);
    if (!hint) {
      this.showHint(t.hintNothing, []);
      return;
    }
    if (!(this.lastHint && sameLines(this.lastHint, session.lines))) {
      if (!session.useHint()) {
        if (!this.platform.shop.adFree) {
          this.openHintOffer();
          return;
        }
        // После выкупа советы без счёта, звезды с ними по-прежнему нет.
        session.grantHint(this.platform.createId());
        session.useHint();
      }
      this.lastHint = session.lines;
      this.saveGame();
    }
    const sign = t.signs[hint.pair]!;
    board.mark(hintMarks(hint, 'look'));
    if (hint.kind === 'wrong') this.showHint(t.hintLookWrong.replace('#', sign), [[t.hintWhy, () => this.explainHint(hint)]]);
    else this.showHint(t.hintLook.replace('#', sign), [[t.hintWhy, () => this.explainHint(hint)]]);
  }

  private explainHint(hint: Hint): void {
    const { text: t, board } = this;
    const marks = hintMarks(hint, 'why');
    let line = t.hintPlain;
    if (hint.kind === 'wrong') line = t.hintWrong;
    else if (hint.kind === 'step') {
      const reasons = [...new Set(hint.bad.map(({ trouble }) => (trouble.kind === 'cut' ? t.trouble.cut.replace('#', t.signs[trouble.pair]!) : t.trouble[trouble.kind])))];
      line = reasons.length === 0 ? t.hintOne : t.hintElse.replace('%', reasons.join(this.language === 'ru' ? ' или ' : ' or '));
      const cells = hint.bad.flatMap(({ trouble }) => ('cell' in trouble ? [trouble.cell] : []));
      marks.look = [...marks.look!, ...cells.filter((cell) => !marks.bad!.includes(cell))];
    }
    board!.mark(marks);
    this.showHint(line, [[hint.kind === 'wrong' ? t.hintFix : t.hintDo, () => this.doHint(hint)]]);
  }

  private doHint(hint: Hint): void {
    const session = this.session!;
    const { puzzle } = session;
    const lines = applyHint(session.lines, hint, puzzle);
    const joined = isJoined(puzzle, lines, hint.pair) && !isJoined(puzzle, session.lines, hint.pair);
    this.commit(lines, hint.pair, hint.kind === 'wrong' ? hint.cell : hint.cells[hint.cells.length - 1]!);
    if (joined) this.board!.pulse(hint.pair);
    if (!session.isFinished) this.platform.feedback.play(joined ? 'join' : hint.kind === 'wrong' ? 'cut' : 'step', this.settings);
  }

  private showHint(message: string, actions: [string, () => void][], close = this.text.close): void {
    const dock = this.root.querySelector('.dock')!;
    clear(dock);
    dock.append(
      h(
        'section',
        { class: 'advice', role: 'status' },
        h('p', {}, message),
        h(
          'div',
          { class: 'menu-row' },
          h('button', { class: 'button', onclick: () => { this.closeHint(); this.renderGame(); } }, close),
          ...actions.map(([label, action]) => h('button', { class: 'button primary', onclick: action }, label)),
        ),
      ),
    );
    this.fitBoard();
  }

  private closeHint(): void {
    const dock = this.root.querySelector('.dock');
    if (!dock) return;
    this.board?.mark({});
    clear(dock);
    dock.append(this.controls());
    this.fitBoard();
  }

  // ---------- Итог ----------

  /** Итог появляется после импульсов. Результат к этому времени уже сохранён. */
  private finish(outcome: Outcome): void {
    const show = () => {
      if (this.finale) window.clearTimeout(this.finale.timer);
      this.finale = null;
      this.scene?.finish();
      this.showResult(outcome);
    };
    if (this.reducedMotion) {
      show();
      return;
    }
    const game = this.root.querySelector('.game')!;
    game.classList.add('finishing');
    // Касание где угодно пропускает импульсы.
    game.addEventListener('pointerdown', () => this.finale?.show());
    this.finale = { show, timer: window.setTimeout(show, FINALE_MS) };
  }

  private showResult({ record, medals, picture, chapter }: Outcome): void {
    const { text: t } = this;
    const session = this.session!;
    const { mode } = session;
    const dock = this.root.querySelector<HTMLElement>('.dock')!;
    // Низ экрана остаётся той же высоты, иначе поле сдвинется. Лишнее ложится поверх.
    dock.style.height = `${dock.offsetHeight}px`;
    const best = mode.kind === 'level' ? this.progress[mode.index]?.bestMs : mode.kind === 'daily' ? this.daily[mode.day]?.bestMs : this.stats.by[mode.difficulty]?.bestMs;
    let title = t.won;
    let next = () => this.startMode(this.freeMode((mode as { difficulty: Difficulty }).difficulty));
    let label = t.newGame;
    if (session.isLost) {
      title = this.canon.gameOver;
      next = () => this.restart();
      label = this.canon.again;
    } else if (mode.kind === 'daily') {
      title = t.dailyWon;
      next = () => this.showDaily();
      label = t.next;
    } else if (mode.kind === 'level') {
      const target = nextLevel(this.progress);
      const after = mode.index + 1;
      title = target === null ? t.journeyDone : t.levelWon;
      label = t.next;
      // Дальше — следующий по порядку, а если он уже пройден, то первый непройденный.
      const onward = () => {
        if (target === null) this.showFinale();
        else this.enter(after < LEVEL_COUNT && !(after in this.progress) ? after : target);
      };
      const revive = chapter !== null && chapter < 7 ? () => this.showRevival(chapter, onward) : onward;
      next = picture !== null ? () => this.showPicture(picture, revive, chapter !== null) : revive;
    }
    const badge = session.isLost
      ? null
      : record
      ? h('strong', { class: 'badge timer' }, t.record)
      : !session.isClean
        ? h('span', { class: 'badge' }, session.hints > 0 ? t.withHint : t.withAd)
        : best === undefined || best === null || best >= Math.round(session.elapsedMs)
          ? null
          : h('span', { class: 'timer' }, ` · ${t.best} ${formatTime(best)}`);
    const index = mode.kind === 'level' ? Math.floor(mode.index / PICTURE_SIZE) : null;
    clear(dock);
    dock.append(
      h(
        'section',
        { class: 'result guarded', role: 'status' },
        h('button', { class: 'fold', hidden: true, 'aria-expanded': 'true', onclick: () => this.foldResult() }, t.showField),
        h(
          'div',
          { class: 'summary' },
          index !== null ? h('span', { class: 'frame' }, pictureArt(index, pictureParts(this.progress, index))) : null,
          h(
            'div',
            {},
            h('h2', {}, title, mode.kind === 'level' && session.isClean && !session.isLost ? icon('star') : null),
            h('p', {}, h('span', { class: 'timer' }, `${t.time} ${formatTime(session.elapsedMs)}`), badge),
          ),
        ),
        session.isLost ? null : this.medalStrip(medals),
        h(
          'div',
          { class: 'menu-row' },
          h('button', { class: 'button', onclick: () => (mode.kind === 'daily' ? this.showHome() : this.leaveGame()) }, mode.kind === 'level' ? t.journey : t.home),
          h('button', { class: 'button primary', onclick: next }, label),
        ),
      ),
    );
    window.setTimeout(() => this.root.querySelector('.result')?.classList.remove('guarded'), GUARD_MS);
    const game = this.root.querySelector('.game')!;
    game.classList.remove('finishing');
    game.classList.add('finished');
    this.placeResult();
  }

  /** Если итогу мало места под полем, его можно свернуть и рассмотреть всё поле. */
  private placeResult(): void {
    const result = this.root.querySelector<HTMLElement>('.result');
    if (!result || !this.board || result.classList.contains('folded')) return;
    const dock = result.parentElement!;
    dock.classList.toggle('tall', result.offsetHeight > dock.offsetHeight);
    const covers = result.getBoundingClientRect().top < this.board.element.getBoundingClientRect().bottom - 1;
    result.classList.toggle('over', covers);
    result.querySelector<HTMLElement>('.fold')!.hidden = !covers;
  }

  private foldResult(): void {
    const result = this.root.querySelector<HTMLElement>('.result')!;
    const fold = result.querySelector<HTMLElement>('.fold')!;
    const folded = result.classList.toggle('folded');
    fold.textContent = folded ? this.text.showResult : this.text.showField;
    fold.setAttribute('aria-expanded', String(!folded));
  }

  /** Новая медаль или, если её нет, сколько осталось до ближайшей. */
  private medalStrip(fresh: MedalId[]): HTMLElement | null {
    const t = this.text;
    const id = fresh[0] ?? nearestMedal(this.awards, this.collected);
    if (!id) return null;
    const tier = tierOf(this.awards, id);
    const isNew = fresh.length > 0;
    const more = fresh.length > 1 ? ` +${fresh.length - 1}` : '';
    return h(
      'button',
      { class: `award${isNew ? ' new' : ''}`, onclick: () => this.showMedals() },
      medalArt(id, isNew ? tier : tier + 1),
      h(
        'span',
        {},
        h('strong', {}, isNew ? `${t.medalNew}: ${t.tiers[tier]}${more}` : t.medalNext),
        h('span', {}, isNew ? t.medalNames[id] : `${t.medalNames[id]}: ${medalGoal(t, this.awards, id, this.collected)}`),
      ),
    );
  }

  // ---------- Окна ----------

  private openSheet(title: string, body: (Node | null)[], onDismiss?: () => void): Sheet {
    const panel = h('section', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: -1 }, h('h2', {}, title), ...body);
    const element = h('div', { class: 'sheet' }, panel);
    element.addEventListener('click', (event) => {
      if (event.target === element) this.dismissSheet();
    });
    const sheet: Sheet = { element, returnFocus: document.activeElement, onDismiss };
    this.sheets.push(sheet);
    document.body.append(element);
    this.root.setAttribute('aria-hidden', 'true');
    panel.focus();
    return sheet;
  }

  private closeSheet(): Sheet | undefined {
    const sheet = this.sheets.pop();
    sheet?.element.remove();
    if (this.sheets.length === 0) this.root.removeAttribute('aria-hidden');
    if (sheet?.returnFocus instanceof HTMLElement) sheet.returnFocus.focus();
    this.trying = false;
    this.syncMusic();
    return sheet;
  }

  private dismissSheet(): void {
    this.closeSheet()?.onDismiss?.();
  }

  private closeAllSheets(): void {
    while (this.sheets.length > 0) this.closeSheet();
  }

  private closeButton(): HTMLElement {
    return h('button', { class: 'button', onclick: () => this.dismissSheet() }, this.text.close);
  }

  private openPause(): void {
    const { session, text: t } = this;
    if (!session || session.isFinished || this.finale) return;
    this.board?.finish();
    // Последняя линия могла решить поле или забрать последнее сердечко.
    if (session.isFinished || session.isStuck) return;
    session.pause();
    this.saveGame();
    this.renderPaused();
    const again = () => this.confirm(t.clearAsk, '', t.newYes, () => this.restart());
    this.openSheet(
      t.pause,
      [
        h('p', { class: 'hint' }, t.pausedHint),
        h(
          'div',
          { class: 'menu' },
          h('button', { class: 'button primary', onclick: () => this.continueGame() }, t.continue),
          h('button', { class: 'button', onclick: session.isInProgress ? again : () => this.restart() }, t.restart),
          h('button', { class: 'button', onclick: () => this.openSettings() }, t.settings),
          h('button', { class: 'button', onclick: () => { this.leaveGame(); this.showHome(); } }, t.home),
        ),
      ],
      () => this.continueGame(),
    );
  }

  /** То же поле с чистого листа, новая честная попытка. */
  private restart(): void {
    const { mode } = this.session!;
    this.closeAllSheets();
    this.session = Session.start(mode, this.platform.createId(), this.platform.clock);
    this.session.resume();
    this.cursor = this.pair = null;
    this.saveGame();
    this.showGame();
  }

  private confirm(title: string, hint: string, yes: string, action: () => void): void {
    this.openSheet(title, [
      hint ? h('p', { class: 'hint' }, hint) : null,
      h(
        'div',
        { class: 'menu-row' },
        h('button', { class: 'button', onclick: () => this.dismissSheet() }, this.text.cancel),
        h('button', { class: 'button primary', onclick: action }, yes),
      ),
    ]);
  }

  private openSettings(): void {
    const t = this.text;
    const toggle = (key: Switch, label: string) => {
      const input = h('input', { type: 'checkbox', role: 'switch', checked: this.settings[key] });
      input.addEventListener('change', () => {
        if (key === 'signs' || key === 'reduceMotion') this.changeLook({ [key]: input.checked });
        else this.changeSettings({ [key]: input.checked });
      });
      return h('label', { class: 'option' }, h('span', {}, label), input);
    };
    const choice = <T extends string>(label: string, value: T, options: [T, string][], change: (value: T) => void) => {
      const select = h('select', {}, ...options.map(([key, name]) => h('option', { value: key, selected: key === value }, name)));
      select.addEventListener('change', () => change(select.value as T));
      return h('label', { class: 'option' }, h('span', {}, label), select);
    };
    const { theme, language, music } = this.settings;
    this.openSheet(t.settings, [
      h(
        'div',
        { class: 'options' },
        choice<Theme>(t.theme, theme, THEMES.map((v) => [v, t.themes[v]]), (v) => this.changeLook({ theme: v })),
        choice<Language>(t.language, language, [['auto', t.languageAuto], ['ru', 'Русский'], ['en', 'English']], (v) => this.changeLook({ language: v })),
        choice<Settings['music']>(t.music, music, (['off', ...TRACKS] as const).map((v) => [v, t.tracks[v]]), (v) => {
          this.changeSettings({ music: v });
          this.trying = true;
          this.syncMusic();
        }),
        toggle('sound', t.sound),
        toggle('vibration', t.vibration),
        toggle('showTimer', t.showTimer),
        toggle('signs', t.signsOnLines),
        toggle('reduceMotion', t.reduceMotion),
      ),
      h(
        'div',
        { class: 'menu' },
        this.closeButton(),
        playedCount(this.stats) > 0 ? h('button', { class: 'button quiet', onclick: () => this.askReset() }, t.reset) : null,
        this.screen === 'home' ? h('button', { class: 'button quiet', onclick: () => this.showAbout() }, t.about) : null,
      ),
    ]);
  }

  /** Сменился язык или вид: перерисовать экран и открытые окна, не трогая партию. */
  private changeLook(change: Partial<Settings>): void {
    this.changeSettings(change);
    this.closeAllSheets();
    if (this.screen === 'game') {
      this.showGame();
      this.openPause();
    } else this.showHome();
    this.openSettings();
  }

  private openFreePlay(): void {
    const t = this.text;
    this.openSheet(t.play, [
      h('p', { class: 'hint' }, t.freeHint),
      h(
        'div',
        { class: 'menu' },
        ...DIFFICULTIES.map((d) =>
          h('button', { class: 'button', onclick: () => this.request(() => this.startMode(this.freeMode(d))) }, h('span', {}, t.difficulties[d]), h('small', {}, FREE_SIZES[d])),
        ),
        h('button', { class: 'button quiet', onclick: () => this.dismissSheet() }, t.close),
      ),
    ]);
  }

  private openHelp(): void {
    const t = this.text;
    this.openSheet(t.help, [h('ol', { class: 'help' }, ...t.helpLines.map((line) => h('li', {}, line))), this.closeButton()]);
  }

  private openStats(): void {
    const { stats, text: t } = this;
    const row = (label: string, value: string) => h('div', {}, h('dt', {}, label), h('dd', {}, value));
    this.openSheet(
      `${t.stats}: ${t.play.toLowerCase()}`,
      playedCount(stats) === 0
        ? [h('p', { class: 'hint' }, t.noStats), this.closeButton()]
        : [
            h('p', { class: 'hint' }, t.statsHint),
            ...DIFFICULTIES.map((d) => {
              const tally = stats.by[d] ?? NO_GAMES;
              return h(
                'section',
                { class: 'board-stats' },
                h('h3', {}, t.difficulties[d]),
                h(
                  'dl',
                  { class: 'numbers' },
                  row(t.played, String(tally.played)),
                  row(t.wins, String(tally.won)),
                  row(t.percent, tally.played === 0 ? '—' : `${winPercent(tally)}%`),
                  row(t.streak, String(tally.streak)),
                  row(t.best, tally.bestMs === null ? '—' : formatTime(tally.bestMs)),
                ),
              );
            }),
            h('div', { class: 'menu' }, this.closeButton(), h('button', { class: 'button quiet', onclick: () => this.askReset() }, t.reset)),
          ],
    );
  }

  private askReset(): void {
    const t = this.text;
    this.confirm(t.resetAsk, t.resetHint, t.resetYes, () => {
      this.stats = resetStats(this.stats);
      this.writer.write(KEYS.stats, JSON.stringify(this.stats));
      this.closeAllSheets();
      if (this.screen === 'game') this.openPause();
      else this.openStats();
    });
  }
}

function parseJson(text: string | null | undefined): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
