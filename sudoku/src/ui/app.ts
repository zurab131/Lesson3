import { medalArt } from '../art/medals';
import { pictureArt } from '../art/pictures';
import { capsuleArt, homeScene, skyline } from '../art/scenes';
import { adjacentMines, minesLeft, neighbours, type Game } from '../engine/game';
import { findHint, type Deduction } from '../engine/solver';
import { dictionaries, formatDay, formatTime, resolveLanguage, type Strings } from '../i18n';
import {
  DIFFICULTIES,
  FREE_PLAY,
  LEVEL_COUNT,
  PICTURE_COUNT,
  PICTURE_SIZE,
  type Difficulty,
  type Mode,
} from '../levels';
import type { Cue, Feedback } from '../platform/feedback';
import { TRACKS } from '../platform/music';
import type { Lifecycle } from '../platform/lifecycle';
import type { KeyValueStore } from '../platform/storage';
import { QueuedWriter } from '../platform/storage';
import {
  addPlay,
  currentDays,
  EMPTY_AWARDS,
  medalCount,
  MEDAL_TOTAL,
  nearestMedal,
  parseAwards,
  recordOutcome,
  settle,
  tierOf,
  type Awards,
  type Collected,
  type MedalId,
} from '../state/awards';
import { parseDaily, recordDaily, type DailyLog } from '../state/daily';
import { dayToDate, localDay, utcDay } from '../state/days';
import {
  doneCount,
  isPictureDone,
  nextLevel,
  parseProgress,
  pictureCount,
  pictureParts,
  recordLevel,
  starCount,
  type Progress,
} from '../state/progress';
import { parseGame, serializeGame, type SavedGame } from '../state/save';
import { MAX_UNDOS, Session, type Action, type Clock } from '../state/session';
import {
  DEFAULT_SETTINGS,
  HOLD_MS,
  HOLDS,
  hasEffects,
  isSoft,
  parseSettings,
  THEMES,
  type Hold,
  type Language,
  type Settings,
  type Theme,
} from '../state/settings';
import {
  EMPTY_STATS,
  parseStats,
  recordResult,
  resetStats,
  winPercent,
  type Stats,
} from '../state/stats';
import { BoardView } from './board';
import { Viewport } from './viewport';
import { albumPages, calendar, medalGoal, medalList, photo } from './collections';
import { clear, h } from './dom';
import { Effects } from './effects';
import { digit, icon, useSoftIcons } from './icons';
import { journeyMap, journeyTotal } from './journey';

const KEYS = {
  game: 'game',
  settings: 'settings',
  stats: 'stats',
  progress: 'progress',
  daily: 'daily',
  awards: 'awards',
};
const AUTOSAVE_MS = 10_000;
const TICK_MS = 250;
/** Если долго нет ходов, время в медали не идёт: телефон могли просто оставить. */
const IDLE_MS = 120_000;
/** Сколько любоваться взрывом или салютом, прежде чем покажется итог. Касание поля пропускает. */
const SHOW_MS = { lost: 1500, won: 900 };

export interface Platform {
  store: KeyValueStore;
  feedback: Feedback;
  lifecycle: Lifecycle;
  clock: Clock;
  createSeed: () => string;
  /** Уникальная метка партии. */
  createId: () => string;
  now: () => Date;
  setBars(color: string, dark: boolean): void;
}

/** Что изменила законченная партия. */
interface Outcome {
  record: boolean;
  medals: MedalId[];
  /** Картина, которую завершил этот уровень. */
  picture: number | null;
}

interface Sheet {
  element: HTMLElement;
  returnFocus: Element | null;
  /** Что сделать, если окно закрыли, ничего не выбрав. */
  onDismiss?: () => void;
}

export class MinesweeperApp {
  private readonly writer: QueuedWriter;
  private settings: Settings = { ...DEFAULT_SETTINGS };
  private stats: Stats = { ...EMPTY_STATS };
  private progress: Progress = {};
  private daily: DailyLog = {};
  private awards: Awards = { ...EMPTY_AWARDS };
  private session: Session | null = null;
  private screen: 'home' | 'levels' | 'daily' | 'album' | 'medals' | 'capsule' | 'game' = 'home';
  private language: 'ru' | 'en' = 'en';
  private month = '';
  private effects: Effects | null = null;
  /** Итог, который ждёт конца взрыва. */
  private finale: { show: () => void; timer: number } | null = null;
  private lastActionAt = 0;
  private lastTickAt = 0;
  private sceneWidth = 0;
  private sceneHeight = 0;
  /** В настройках слушают музыку на пробу. */
  private trying = false;
  private flagMode = false;
  private text: Strings = dictionaries.en;
  private board: BoardView | null = null;
  private viewport: Viewport | null = null;
  /** Клетка последнего хода этой партии: к ней возвращаемся после отмены взрыва и настроек. */
  private lastMove: { id: string; cell: number | null } | null = null;
  private sheets: Sheet[] = [];
  private lastAutosave = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly platform: Platform,
  ) {
    this.writer = new QueuedWriter(platform.store);
  }

  async start(): Promise<void> {
    const [settings, stats, progress, daily, awards, game] = await Promise.all([
      this.read(KEYS.settings),
      this.read(KEYS.stats),
      this.read(KEYS.progress),
      this.read(KEYS.daily),
      this.read(KEYS.awards),
      this.read(KEYS.game),
    ]);
    this.settings = parseSettings(parseJson(settings));
    this.stats = parseStats(parseJson(stats));
    this.progress = parseProgress(parseJson(progress));
    this.daily = parseDaily(parseJson(daily));
    this.awards = parseAwards(parseJson(awards)) ?? this.firstAwards();
    this.applySettings();

    let damaged = false;
    if (game) {
      const saved = parseGame(game);
      damaged = saved === null;
      if (saved) this.restore(saved);
      else this.writer.write(KEYS.game, '');
    }

    this.showHome();
    if (damaged) this.showNotice(this.text.damaged);
    this.platform.lifecycle.onHide(() => this.handleHide());
    this.platform.lifecycle.onBack(() => this.handleBack());
    window.addEventListener('resize', () => this.handleResize());
    window.setInterval(() => this.tick(), TICK_MS);
  }

  // ---------- Состояние ----------

  /** Победы и рекорды из прошлых версий сразу идут в зачёт. */
  private firstAwards(): Awards {
    const { classic: _, ...best } = this.stats.best;
    return { ...EMPTY_AWARDS, wins: this.stats.won + doneCount(this.progress), bestStreak: this.stats.streak, streak: this.stats.streak, best };
  }

  private get collected(): Collected {
    return { stars: starCount(this.progress), daily: Object.keys(this.daily).length };
  }

  /** Вручает заслуженные медали и сохраняет. */
  private settleAwards(): MedalId[] {
    const { awards, fresh } = settle(this.awards, this.collected);
    this.awards = awards;
    this.writer.write(KEYS.awards, JSON.stringify(awards));
    return fresh;
  }

  private async read(key: string): Promise<string | null> {
    try {
      return await this.platform.store.get(key);
    } catch (error) {
      console.warn('Load failed', error);
      return null;
    }
  }

  private restore(saved: SavedGame): void {
    this.session = Session.restore(saved, this.platform.clock);
    // Процесс мог закрыться между сохранением партии и статистики.
    if (this.session.isFinished) this.recordFinished(this.session);
  }

  private saveGame(): void {
    if (this.session) this.writer.write(KEYS.game, serializeGame(this.session.snapshot()));
    this.writer.write(KEYS.awards, JSON.stringify(this.awards));
    this.lastAutosave = this.platform.clock();
  }

  private recordFinished(session: Session): Outcome {
    const { mode, isClean, id, undos } = session;
    const { status } = session.game;
    const won = status === 'won';
    const elapsedMs = Math.round(session.elapsedMs);
    const outcome: Outcome = { record: false, medals: [], picture: null };
    // Рекорд — это улучшение прежнего честного времени.
    const improves = (old: { clean: boolean; bestMs: number } | undefined) =>
      isClean && old?.clean === true && elapsedMs < old.bestMs;

    if (mode.kind === 'level') {
      if (won) {
        const isNew = !(mode.index in this.progress);
        outcome.record = improves(this.progress[mode.index]);
        this.progress = recordLevel(this.progress, mode.index, elapsedMs, isClean);
        this.writer.write(KEYS.progress, JSON.stringify(this.progress));
        const picture = Math.floor(mode.index / PICTURE_SIZE);
        if (isNew && isPictureDone(this.progress, picture)) outcome.picture = picture;
      }
    } else if (mode.kind === 'daily') {
      if (won) {
        outcome.record = improves(this.daily[mode.day]);
        this.daily = recordDaily(this.daily, mode.day, elapsedMs, isClean);
        this.writer.write(KEYS.daily, JSON.stringify(this.daily));
      }
    } else {
      const board = mode.kind === 'free' ? mode.difficulty : 'classic';
      const previous = this.stats;
      this.stats = recordResult(previous, { gameId: id, board, won, elapsedMs, clean: isClean });
      if (this.stats !== previous) this.writer.write(KEYS.stats, JSON.stringify(this.stats));
      outcome.record = this.stats.best !== previous.best;
    }

    this.awards = recordOutcome(this.awards, {
      resultId: `${id}/${status}/${undos}`,
      won,
      board: mode.kind === 'free' && isClean ? mode.difficulty : null,
      elapsedMs,
      day: localDay(this.platform.now()),
    });
    outcome.medals = this.settleAwards();
    return outcome;
  }

  private changeSettings(change: Partial<Settings>): void {
    this.settings = { ...this.settings, ...change };
    this.writer.write(KEYS.settings, JSON.stringify(this.settings));
    this.applySettings();
  }

  private applySettings(): void {
    const language = resolveLanguage(this.settings.language, navigator.languages);
    this.language = language;
    this.text = dictionaries[language];
    document.documentElement.dataset.theme = this.settings.theme;
    document.documentElement.dataset.shape = isSoft(this.settings.theme) ? 'soft' : 'classic';
    document.documentElement.dataset.effects = hasEffects(this.settings.theme) ? 'on' : 'off';
    useSoftIcons(isSoft(this.settings.theme));
    const color = getComputedStyle(document.documentElement).getPropertyValue('--case').trim();
    this.platform.setBars(color, this.settings.theme === 'dark');
    document.documentElement.lang = language;
    document.title = this.text.title;
    document.documentElement.classList.toggle('calm', this.settings.reduceMotion);
    document.documentElement.classList.toggle('no-timer', !this.settings.showTimer);
  }

  private act(action: Action): void {
    const { session, board } = this;
    if (!session || !board || this.sheets.length > 0) return;
    const before = session.game;
    if (!session.dispatch(action)) return;
    const after = session.game;
    this.lastActionAt = this.platform.clock();
    this.lastMove = { id: session.id, cell: action.cell };
    this.saveGame();
    this.closeHint();
    board.render(after, action.cell);
    this.renderCounters();

    let cue: Cue = 'flag';
    if (action.type === 'reveal') {
      cue = after.revealed.size - before.revealed.size > 1 ? 'area' : 'open';
    }
    if (session.isFinished) {
      cue = after.status === 'won' ? 'win' : 'boom';
      const outcome = this.recordFinished(session);
      if (cue === 'win' && outcome.medals.length > 0) cue = 'medal';
      this.finish(outcome);
    }
    this.animate(action, before, after);
    this.syncMusic();
    this.platform.feedback.play(cue, this.settings);
  }

  /** Музыка звучит, пока идёт партия, и в настройках, когда её выбирают. */
  private syncMusic(): void {
    const { session, board, settings } = this;
    const playing = board !== null && session !== null && !session.isPaused && !session.isFinished;
    this.platform.feedback.music(settings.music !== 'off' && (playing || this.trying) ? settings.music : null);
  }

  /** Блёстки и взрыв. Нет в «Контрастном» и при выключенном движении. */
  private animate(action: Action, before: Game, after: Game): void {
    const { board, effects } = this;
    if (!board || !effects) return;
    const { canvas } = effects;
    const size = board.cellSize;
    const { x, y } = board.center(action.cell, canvas);
    const area = this.stageArea(canvas);
    if (after.status === 'lost') {
      effects.explode(x, y, size);
      board.push(action.cell);
    } else if (action.type === 'flag') {
      if (after.flagged.has(action.cell)) effects.flag(x, y, size);
    } else {
      const opened = [...after.revealed].filter((cell) => !before.revealed.has(cell));
      effects.reveal(
        opened
          .map((cell) => ({ ...board.center(cell, canvas), delay: board.delay(action.cell, cell) }))
          .filter((spot) => spot.x > area.left && spot.x < area.right && spot.y > area.top && spot.y < area.bottom),
        size,
      );
      if (after.status === 'won') {
        const first = board.center(0, canvas);
        const { width, height } = after.config;
        // От большого поля видна только часть, там и салют.
        const left = Math.max(area.left, first.x - size / 2);
        const top = Math.max(area.top, first.y - size / 2);
        const right = Math.min(area.right, first.x + (width - 0.5) * size);
        const bottom = Math.min(area.bottom, first.y + (height - 0.5) * size);
        effects.win(left, top, right - left, bottom - top, size);
      }
    }
  }

  /** Видимая часть поля относительно холста со спецэффектами. */
  private stageArea(canvas: HTMLElement): { left: number; top: number; right: number; bottom: number } {
    const stage = this.viewport!.stage.getBoundingClientRect();
    const base = canvas.getBoundingClientRect();
    return {
      left: stage.left - base.left,
      top: stage.top - base.top,
      right: stage.right - base.left,
      bottom: stage.bottom - base.top,
    };
  }

  /** Показывает итог: сразу или после взрыва. Результат к этому времени уже сохранён. */
  private finish(outcome: Outcome): void {
    if (!this.effects) {
      this.showResult(outcome);
      return;
    }
    this.root.querySelector('.game')!.classList.add('finishing');
    const show = () => {
      this.dropFinale();
      this.showResult(outcome);
    };
    const wait = this.session!.game.status === 'lost' ? SHOW_MS.lost : SHOW_MS.won;
    this.finale = { show, timer: window.setTimeout(show, wait) };
  }

  private dropFinale(): void {
    if (this.finale) window.clearTimeout(this.finale.timer);
    this.finale = null;
  }

  private tap(cell: number): void {
    if (this.finale) {
      this.finale.show();
      return;
    }
    if (this.approach(cell)) return;
    this.act({ type: this.flagMode ? 'flag' : 'reveal', cell });
  }

  /** Когда поле видно целиком, клетки мелкие: нажатие не ход, а просьба приблизить это место. */
  private approach(cell: number): boolean {
    const view = this.viewport;
    if (!view || (!view.isOverview && !view.isMoving)) return false;
    if (!view.isMoving) view.zoomTo([cell]);
    return true;
  }

  private tick(): void {
    const now = this.platform.clock();
    const passed = now - this.lastTickAt;
    this.lastTickAt = now;
    if (this.screen !== 'game' || !this.session) return;
    this.renderCounters();
    if (!this.session.isRunning) return;
    // Большой скачок значит, что приложение спало.
    if (passed < TICK_MS * 8 && now - this.lastActionAt < IDLE_MS) {
      this.awards = addPlay(this.awards, passed, this.platform.now().getTime());
    }
    if (now - this.lastAutosave > AUTOSAVE_MS) this.saveGame();
  }

  private handleResize(): void {
    this.fitBoard();
    this.renderView();
    // Рисунки сделаны под размер экрана. Android может изменить его сразу после запуска,
    // когда отступит от часов и кнопок. От высоты зависит только главный экран.
    const sameWidth = this.root.clientWidth === this.sceneWidth;
    if (this.screen === 'home' && !(sameWidth && this.root.clientHeight === this.sceneHeight)) this.showHome();
    else if (sameWidth) return;
    else if (this.screen === 'levels') this.showLevels();
    else if (this.screen === 'game') this.drawSkyline();
  }

  private handleHide(): void {
    this.board?.cancelGesture();
    this.trying = false;
    this.syncMusic();
    if (!this.session) {
      this.platform.feedback.suspend();
      return;
    }
    if (this.screen === 'game' && this.session.isInProgress) {
      if (this.sheets.length === 0) this.openPause();
      this.session.pause();
    }
    this.saveGame();
    this.platform.feedback.suspend();
  }

  private handleBack(): void {
    if (this.finale) this.finale.show();
    else if (this.sheets.length > 0) this.dismissSheet();
    else if (this.screen === 'game') this.leaveGame();
    else if (this.screen === 'home') this.platform.lifecycle.minimize();
    else if (this.screen === 'capsule') this.showLevels();
    else this.showHome();
  }

  // ---------- Переходы ----------

  /** С уровня возвращаемся на карту, с задачи дня в календарь, из свободной игры на главный. */
  private leaveGame(): void {
    this.board?.cancelGesture();
    this.session?.pause();
    this.saveGame();
    this.closeAllSheets();
    if (this.session?.mode.kind === 'level') this.showLevels();
    else if (this.session?.mode.kind === 'daily') this.showDaily();
    else this.showHome();
  }

  /** Спрашивает, если текущая партия пропадёт. */
  private request(start: () => void): void {
    if (this.session?.isInProgress) {
      this.confirm(this.text.newAsk, this.text.newAskHint, this.text.newYes, start);
    } else {
      start();
    }
  }

  private startMode(mode: Mode): void {
    const { clock, createSeed, createId } = this.platform;
    this.closeAllSheets();
    this.session =
      mode.kind === 'level'
        ? Session.level(mode.index, createId(), clock)
        : mode.kind === 'daily'
          ? Session.daily(mode.day, createId(), clock)
          : Session.free(mode.kind === 'free' ? mode.difficulty : 'medium', createSeed(), createId(), clock);
    this.flagMode = false;
    this.saveGame();
    this.showGame();
  }

  private openLevel(index: number): void {
    const mode = this.session?.mode;
    this.openMode({ kind: 'level', index }, mode?.kind === 'level' && mode.index === index);
  }

  private openDaily(day: string): void {
    const mode = this.session?.mode;
    this.openMode({ kind: 'daily', day }, mode?.kind === 'daily' && mode.day === day);
  }

  private openMode(mode: Mode, same: boolean): void {
    if (same && this.session!.isInProgress) this.continueGame();
    else this.request(() => this.startMode(mode));
  }

  /** Роковой ход отменяется: поле снова такое, каким было до него. */
  private undo(): void {
    if (!this.session?.undo()) return;
    this.lastActionAt = this.platform.clock();
    this.saveGame();
    this.showGame();
  }

  private continueGame(): void {
    this.closeAllSheets();
    if (this.screen !== 'game') this.showGame();
    this.session?.resume();
    this.lastActionAt = this.platform.clock();
    this.renderPaused();
  }

  // ---------- Экраны ----------

  /** Общая рамка экрана: «Назад», заголовок, счёт и прокрутка. */
  private showPage(name: typeof this.screen, title: string, tally: string, ...body: (Node | null)[]): HTMLElement {
    this.leaveBoard();
    this.screen = name;
    const scroll = h('div', { class: 'scroll' });
    for (const node of body) if (node) scroll.append(node);
    clear(this.root);
    this.root.append(
      h(
        'main',
        { class: `screen page ${name}` },
        h(
          'header',
          { class: 'bar' },
          h(
            'button',
            { class: 'icon-button', 'aria-label': this.text.back, onclick: () => this.showHome() },
            icon('back'),
          ),
          h('h1', {}, title),
          h('span', { class: 'tally' }, tally),
        ),
        scroll,
      ),
    );
    return scroll;
  }

  private leaveBoard(): void {
    this.dropFinale();
    this.effects?.stop();
    this.effects = null;
    this.board = null;
    this.viewport?.stop();
    this.viewport = null;
    this.lastMove = null;
    this.syncMusic();
  }

  private showHome(): void {
    const t = this.text;
    this.leaveBoard();
    this.screen = 'home';
    const session = this.session?.isInProgress ? this.session : null;
    const today = utcDay(this.platform.now());
    const days = currentDays(this.awards, localDay(this.platform.now()));
    const small = (label: string, open: () => void) =>
      h('button', { class: 'button quiet', onclick: open }, label);
    const menu = h(
      'nav',
      { class: 'menu' },
      session
        ? h(
            'button',
            { class: 'button primary', onclick: () => this.continueGame() },
            h('span', {}, t.continue),
            h('small', {}, this.modeName(session.mode)),
          )
        : null,
      h(
        'button',
        { class: session ? 'button' : 'button primary', onclick: () => this.showLevels() },
        h('span', {}, t.levels),
        h('small', {}, `${doneCount(this.progress)} / ${LEVEL_COUNT}`),
      ),
      h(
        'button',
        { class: 'button', onclick: () => this.showDaily() },
        h('span', {}, t.daily),
        h('small', {}, today in this.daily ? t.dailyDone : formatDay(dayToDate(today), this.language)),
      ),
      h('button', { class: 'button', onclick: () => this.openFreePlay() }, t.freePlay),
      h(
        'div',
        { class: 'menu-row' },
        small(t.album, () => this.showAlbum()),
        small(t.medals, () => this.showMedals()),
        small(t.settings, () => this.openSettings()),
        small(t.help, () => this.openHelp()),
      ),
    );
    const land = h('div', { class: 'land' });
    const page = h(
      'div',
      { class: 'cover' },
      h(
        'header',
        { class: 'hero' },
        h('h1', {}, t.title),
        h('p', {}, t.tagline),
        days > 1 ? h('p', { class: 'days' }, `${t.daysNow}: ${days}`) : null,
      ),
      land,
      menu,
    );
    clear(this.root);
    this.root.append(h('main', { class: 'screen home' }, page));
    this.sceneWidth = this.root.clientWidth;
    this.sceneHeight = this.root.clientHeight;
    if (this.settings.theme !== 'contrast') {
      const chest = 98;
      page.prepend(
        homeScene(this.settings.theme, page.clientWidth, page.offsetHeight, menu.offsetTop - chest, menu.offsetTop),
      );
    }
  }

  private modeName(mode: Mode): string {
    if (mode.kind === 'level') return `${this.text.level} ${mode.index + 1}`;
    if (mode.kind === 'daily') return formatDay(dayToDate(mode.day), this.language);
    return this.text[mode.kind === 'free' ? mode.difficulty : 'classic'];
  }

  private showLevels(): void {
    const t = this.text;
    const scroll = this.showPage('levels', t.levels, journeyTotal(this.progress));
    this.sceneWidth = this.root.clientWidth;
    scroll.append(
      journeyMap(t, this.progress, this.settings.theme, scroll, {
        level: (index) => this.openLevel(index),
        picture: (picture) => this.openPicture(picture),
      }),
    );
    this.root.querySelector('.level.next')?.scrollIntoView({ block: 'center' });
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
      calendar(t, {
        month: this.month,
        today,
        language: this.language,
        log: this.daily,
        play: (day) => this.openDaily(day),
        turn: (next) => this.showDaily(next),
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
      albumPages(t, this.progress, (picture) => this.openPicture(picture)),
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

  private openPicture(picture: number): void {
    this.openSheet(this.text.album, [photo(this.text, picture), this.closeButton()]);
  }

  /** Картина собрана целиком. */
  private showCapsule(picture: number): void {
    const t = this.text;
    this.leaveBoard();
    this.screen = 'capsule';
    clear(this.root);
    this.root.append(
      h(
        'main',
        { class: 'screen capsule' },
        h('h1', {}, t.capsuleOpen),
        photo(t, picture),
        capsuleArt(this.settings.theme),
        h('p', {}, `${t.picturesFound}: ${pictureCount(this.progress)} ${t.of} ${PICTURE_COUNT}`),
        h(
          'div',
          { class: 'menu' },
          h('button', { class: 'button primary', onclick: () => this.showLevels() }, t.onwards),
          h('button', { class: 'button', onclick: () => this.showAlbum() }, t.album),
        ),
      ),
    );
    this.platform.feedback.play('capsule', this.settings);
  }

  private showGame(): void {
    const session = this.session!;
    const t = this.text;
    const { width, height } = session.game.config;
    this.dropFinale();
    this.screen = 'game';
    const board = new BoardView(width, height, t, {
      tap: (cell) => this.tap(cell),
      longPress: (cell) => {
        if (!this.approach(cell)) this.act({ type: 'flag', cell });
      },
      holdMs: HOLD_MS[this.settings.hold],
    }, hasEffects(this.settings.theme));
    this.board = board;
    board.render(session.game);
    clear(this.root);
    this.root.append(
      h(
        'main',
        { class: 'screen game' },
        h(
          'header',
          { class: 'bar' },
          h(
            'button',
            { class: 'icon-button', 'aria-label': t.back, onclick: () => this.leaveGame() },
            icon('back'),
          ),
          h(
            'div',
            { class: 'readouts' },
            h(
              'div',
              { class: 'readout mines' },
              icon('flag'),
              h('span', { class: 'sr' }, `${t.minesLeft}: `),
              h('output', { id: 'mines', 'aria-live': 'off' }),
            ),
            h(
              'div',
              { class: 'readout timer' },
              h('span', { class: 'sr' }, `${t.time}: `),
              h('output', { id: 'time', 'aria-live': 'off' }),
            ),
          ),
          h(
            'button',
            { class: 'icon-button', 'aria-label': t.pause, onclick: () => this.openPause() },
            icon('pause'),
          ),
        ),
        h(
          'div',
          { class: 'subtitle' },
          h('p', { class: 'caption' }, this.modeName(session.mode)),
          session.mode.kind === 'level' ? this.lives(session.undosLeft) : null,
          h('button', { class: 'whole', hidden: true, onclick: () => this.toggleView() }),
        ),
        h('div', { class: 'stage' }, h('div', { class: 'field' }, board.element)),
        h('footer', { class: 'dock' }, this.controls()),
      ),
    );
    this.effects?.stop();
    const { theme } = this.settings;
    this.effects = hasEffects(theme) && !this.reducedMotion ? new Effects(this.root.querySelector<HTMLElement>('.game')!, theme) : null;
    this.viewport?.stop();
    const view = new Viewport(this.root.querySelector<HTMLElement>('.stage')!, board.element, width, height, this.reducedMotion, () => this.renderView());
    this.viewport = view;
    this.fitBoard();
    this.renderView();
    // Кнопка «Всё поле» занимает место, поэтому с ней поле примеряем ещё раз.
    if (view.isWide) this.fitBoard();
    this.drawSkyline();
    if (this.lastMove?.id === session.id) {
      view.jumpTo([this.lastMove.cell ?? startingPoint(session.game)]);
    } else {
      this.lastMove = { id: session.id, cell: null };
      view.introduce(startingPoint(session.game));
    }
    this.renderCounters();
    this.renderPaused();
  }

  private toggleView(): void {
    const view = this.viewport;
    if (!view || view.isMoving) return;
    if (view.isOverview) view.zoomTo([this.lastMove?.cell ?? startingPoint(this.session!.game)]);
    else view.showAll();
  }

  /** Кнопка «Всё поле» есть только там, где поле не помещается. */
  private renderView(): void {
    const button = this.root.querySelector<HTMLElement>('.whole');
    const view = this.viewport;
    if (!button || !view) return;
    button.hidden = !view.isWide;
    clear(button);
    button.append(icon(view.isOverview ? 'near' : 'far'), h('span', {}, view.isOverview ? this.text.viewNear : this.text.viewWhole));
  }

  /** Сердечки: сколько взрывов ещё можно отменить. */
  private lives(left: number): HTMLElement {
    return h(
      'span',
      { class: 'lives', role: 'img', 'aria-label': `${this.text.undosLeft}: ${left}` },
      ...Array.from({ length: MAX_UNDOS }, (_, i) => h('span', { class: i < left ? 'life' : 'life spent' }, icon('heart'))),
    );
  }

  private drawSkyline(): void {
    this.sceneWidth = this.root.clientWidth;
    this.root.querySelector('.game > .backdrop')?.remove();
    if (this.settings.theme === 'contrast') return;
    const caption = this.root.querySelector<HTMLElement>('.subtitle')!;
    const height = caption.offsetTop + caption.offsetHeight + 10;
    this.root.querySelector('.game')!.prepend(skyline(this.settings.theme, this.sceneWidth, height));
  }

  private controls(): HTMLElement {
    return h(
      'div',
      { class: 'controls' },
      this.modeSwitch(),
      h(
        'button',
        { class: 'hint-button', onclick: () => this.openHint() },
        icon('bulb'),
        h('span', {}, this.text.hint),
      ),
    );
  }

  // ---------- Подсказка: показать, куда смотреть → объяснить → сделать ход ----------

  private openHint(): void {
    const { session, board, text: t } = this;
    if (!session || !board || session.isPaused || session.isFinished) return;
    board.cancelGesture();
    if (session.game.status === 'ready') {
      this.showHint(t.hintStart, []);
      return;
    }
    const { game } = session;
    const deduction = findHint(game, (cell) => adjacentMines(game, cell));
    if (!deduction) {
      this.showHint(t.hintNone, []);
      return;
    }
    session.useHint();
    this.saveGame();
    const { rule, sources } = deduction;
    const look = rule === 'single' ? t.hintLook : rule === 'pair' ? t.hintLookPair : t.hintLookTotal;
    board.highlight(sources);
    this.showHint(look, [[t.hintWhy, () => this.explainHint(deduction)]]);
    this.viewport?.reveal(sources);
  }

  private explainHint(deduction: Deduction): void {
    const { rule, mine, sources, cells } = deduction;
    const t = this.text;
    const reasons = {
      single: mine ? t.hintSingleMine : t.hintSingleSafe,
      pair: mine ? t.hintPairMine : t.hintPairSafe,
      total: mine ? t.hintTotalMine : t.hintTotalSafe,
    };
    const flags = this.session!.game.flagged;
    const wrongFlag = !mine && cells.some((cell) => flags.has(cell));
    this.board!.highlight(sources, cells);
    this.showHint(wrongFlag ? `${reasons[rule]} ${t.hintWrongFlag}` : reasons[rule], [
      [t.hintDo, () => this.applyHint(deduction)],
    ]);
    this.viewport?.reveal([...sources, ...cells]);
  }

  private applyHint({ mine, cells }: Deduction): void {
    for (const cell of cells) {
      if (mine) {
        this.act({ type: 'flag', cell });
        continue;
      }
      if (this.session!.game.flagged.has(cell)) this.act({ type: 'flag', cell });
      this.act({ type: 'reveal', cell });
    }
  }

  private showHint(message: string, actions: [string, () => void][]): void {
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
          h('button', { class: 'button quiet', onclick: () => this.closeHint() }, this.text.close),
          ...actions.map(([label, action]) =>
            h('button', { class: 'button primary', onclick: action }, label),
          ),
        ),
      ),
    );
    this.fitBoard();
  }

  private closeHint(): void {
    const advice = this.root.querySelector('.advice');
    if (!advice) return;
    this.board?.highlight([]);
    advice.replaceWith(this.controls());
    this.fitBoard();
  }

  private modeSwitch(): HTMLElement {
    const t = this.text;
    const option = (flag: boolean, label: string) =>
      h(
        'button',
        {
          class: 'mode',
          type: 'button',
          role: 'radio',
          'aria-checked': String(this.flagMode === flag),
          onclick: () => {
            this.flagMode = flag;
            group.querySelectorAll('.mode').forEach((element, index) => {
              element.setAttribute('aria-checked', String((index === 1) === flag));
            });
          },
        },
        icon(flag ? 'flag' : 'open'),
        h('span', {}, label),
      );
    const group = h('div', { class: 'modes', role: 'radiogroup', 'aria-label': t.mode });
    group.append(option(false, t.modeOpen), option(true, t.modeFlag));
    return group;
  }

  private showResult({ record, medals, picture }: Outcome): void {
    const t = this.text;
    const session = this.session!;
    const { mode, hints, undos } = session;
    const won = session.game.status === 'won';
    const dock = this.root.querySelector('.dock')!;
    const best =
      mode.kind === 'level'
        ? this.progress[mode.index]?.bestMs
        : mode.kind === 'daily'
          ? this.daily[mode.day]?.bestMs
          : this.stats.best[mode.kind === 'free' ? mode.difficulty : 'classic'];
    const primary = (label: string, action: () => void) =>
      h('button', { class: 'button primary', onclick: action }, label);

    // Отмены закончились: партия проиграна окончательно.
    const over = !won && mode.kind === 'level' && session.undosLeft === 0;
    let title = won ? t.won : over ? t.gameOver : t.lost;
    let action = primary(over ? t.restart : t.again, () => this.startMode(mode));
    if (won && mode.kind === 'daily') {
      title = t.dailyWon;
      action = primary(t.onwards, () => this.showDaily());
    }
    if (won && mode.kind === 'level') {
      const next = nextLevel(this.progress);
      title = next === null ? t.journeyDone : t.levelWon;
      // Дальше — следующий по порядку, а если он уже пройден, то первый непройденный.
      const following = mode.index + 1;
      const target = following < LEVEL_COUNT && !(following in this.progress) ? following : next;
      if (picture !== null) action = primary(t.openCapsule, () => this.showCapsule(picture));
      else if (target !== null) action = primary(t.next, () => this.startMode({ kind: 'level', index: target }));
    }

    const badge = record
      ? h('strong', { class: 'badge timer' }, t.record)
      : undos > 0
        ? h('span', { class: 'badge' }, t.withUndo)
        : hints > 0
          ? h('span', { class: 'badge' }, t.withHints)
          : best === undefined
            ? null
            : h('span', { class: 'timer' }, ` · ${t.best} ${formatTime(best)}`);
    const index = mode.kind === 'level' ? Math.floor(mode.index / PICTURE_SIZE) : null;
    clear(dock);
    dock.append(
      h(
        'section',
        { class: `result ${won ? 'won' : 'lost'}`, role: 'status' },
        h(
          'div',
          { class: 'summary' },
          won && index !== null
            ? h('span', { class: 'frame' }, pictureArt(index, pictureParts(this.progress, index)))
            : null,
          h(
            'div',
            {},
            h('h2', {}, title),
            over ? h('p', {}, t.gameOverHint) : null,
            h('p', {}, h('span', { class: 'timer' }, `${t.time} ${formatTime(session.elapsedMs)}`), won ? badge : null),
          ),
        ),
        won ? this.medalStrip(medals) : null,
        !won && session.canUndo
          ? h(
              'button',
              { class: 'button undo', onclick: () => this.undo() },
              h('span', {}, t.undo),
              h('small', {}, `${t.undosLeft}: ${session.undosLeft} · ${t.noStar}`),
            )
          : null,
        h(
          'div',
          { class: 'menu-row' },
          h(
            'button',
            {
              class: 'button quiet',
              onclick: () => (won && mode.kind === 'daily' ? this.showHome() : this.leaveGame()),
            },
            mode.kind === 'level' ? t.levels : mode.kind === 'daily' && !won ? t.back : t.home,
          ),
          action,
        ),
      ),
    );
    this.root.querySelector('.game')!.classList.remove('finishing');
    this.root.querySelector('.game')!.classList.add('finished', won ? 'is-won' : 'is-lost');
    if (won) this.celebrate();
    if (over) this.platform.feedback.play('over', this.settings);
    this.fitBoard();
    this.viewport?.showAll();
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

  private get reducedMotion(): boolean {
    return this.settings.reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /** Короткий салют из пикселей. При выключенном движении его нет. */
  private celebrate(): void {
    // Там, где есть спецэффекты, салют уже запущен вместе с последним ходом.
    if (this.reducedMotion || this.effects) return;
    const sparks = h('div', { class: 'sparks', 'aria-hidden': 'true' });
    for (let i = 0; i < 28; i++) {
      const spark = h('i', {});
      spark.style.left = `${(i * 37) % 100}%`;
      spark.style.animationDelay = `${(i * 53) % 500}ms`;
      sparks.append(spark);
    }
    this.root.querySelector('.stage')?.append(sparks);
    window.setTimeout(() => sparks.remove(), 2200);
  }

  private renderCounters(): void {
    if (!this.session) return;
    setText(this.root, '#mines', String(minesLeft(this.session.game)));
    setText(this.root, '#time', formatTime(this.session.elapsedMs));
  }

  private renderPaused(): void {
    const covered = this.session !== null && this.session.isPaused && !this.session.isFinished;
    this.root.querySelector('.game')?.classList.toggle('covered', covered);
    this.syncMusic();
  }

  private fitBoard(): void {
    this.viewport?.fit();
  }

  // ---------- Окна ----------

  private openSheet(title: string, body: (Node | null)[], onDismiss?: () => void): Sheet {
    const panel = h(
      'section',
      { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: -1 },
      h('h2', {}, title),
      ...body,
    );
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

  private closeButton(look = ''): HTMLElement {
    return h('button', { class: `button ${look}`, onclick: () => this.dismissSheet() }, this.text.close);
  }

  private openPause(): void {
    const { session, text: t } = this;
    if (!session || session.isFinished) return;
    this.board?.cancelGesture();
    session.pause();
    this.saveGame();
    this.renderPaused();
    this.openSheet(
      t.pause,
      [
        h('p', { class: 'hint' }, t.pausedHint),
        h(
          'div',
          { class: 'menu' },
          h('button', { class: 'button primary', onclick: () => this.continueGame() }, t.continue),
          h('button', { class: 'button', onclick: () => this.request(() => this.startMode(session.mode)) }, session.mode.kind === 'free' || session.mode.kind === 'classic' ? t.newGame : t.restart),
          h('button', { class: 'button quiet', onclick: () => this.openSettings() }, t.settings),
          h(
            'button',
            { class: 'button quiet', onclick: () => this.leaveGame() },
            session.mode.kind === 'level' ? t.levels : session.mode.kind === 'daily' ? t.daily : t.home,
          ),
        ),
      ],
      () => this.continueGame(),
    );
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

  private showNotice(message: string): void {
    const notice = h('p', { class: 'notice', role: 'status' }, message);
    this.root.querySelector('.cover')?.append(notice);
  }

  private openSettings(): void {
    const t = this.text;
    const toggle = (key: 'sound' | 'vibration' | 'showTimer' | 'reduceMotion', label: string) => {
      const input = h('input', { type: 'checkbox', role: 'switch', checked: this.settings[key] });
      input.addEventListener('change', () => this.changeSettings({ [key]: input.checked }));
      return h('label', { class: 'option' }, h('span', {}, label), input);
    };
    const choice = <T extends string>(label: string, value: T, options: [T, string][], change: (value: T) => void) => {
      const select = h(
        'select',
        {},
        ...options.map(([key, name]) => h('option', { value: key, selected: key === value }, name)),
      );
      select.addEventListener('change', () => change(select.value as T));
      return h('label', { class: 'option' }, h('span', {}, label), select);
    };
    const { theme, hold, language } = this.settings;
    this.openSheet(t.settings, [
      h(
        'div',
        { class: 'options' },
        choice<Theme>(t.theme, theme, THEMES.map((v) => [v, t.themes[v]]), (v) => this.changeLook({ theme: v })),
        choice<Language>(
          t.language,
          language,
          [['auto', t.languageAuto], ['ru', 'Русский'], ['en', 'English']],
          (v) => this.changeLook({ language: v }),
        ),
        choice<Hold>(t.hold, hold, HOLDS.map((v) => [v, t.holds[v]]), (v) => this.changeLook({ hold: v })),
        choice<Settings['music']>(t.music, this.settings.music, (['off', ...TRACKS] as const).map((v) => [v, t.tracks[v]]), (v) => {
          this.changeSettings({ music: v });
          this.trying = true;
          this.syncMusic();
        }),
        toggle('sound', t.sound),
        toggle('vibration', t.vibration),
        toggle('showTimer', t.showTimer),
        toggle('reduceMotion', t.reduceMotion),
      ),
      this.closeButton(),
    ]);
  }

  /** Сменился язык или вид: перерисовать экран и открытые окна, не трогая партию. */
  private changeLook(change: Partial<Settings>): void {
    this.changeSettings(change);
    this.closeAllSheets();
    if (this.screen !== 'game') {
      this.showHome();
    } else {
      this.showGame();
      this.openPause();
    }
    this.openSettings();
  }

  private openFreePlay(): void {
    const t = this.text;
    const option = (difficulty: Difficulty) => {
      const { width, height, mines } = FREE_PLAY[difficulty];
      return h(
        'button',
        {
          class: 'button',
          onclick: () => this.request(() => this.startMode({ kind: 'free', difficulty })),
        },
        h('span', {}, t[difficulty]),
        h('small', {}, `${width}×${height}, ${mines} ${t.minesWord}`),
      );
    };
    this.openSheet(t.freePlay, [
      h('p', { class: 'hint' }, t.levelsHint),
      h('div', { class: 'menu' }, ...DIFFICULTIES.map(option), this.closeButton('quiet')),
    ]);
  }

  private openHelp(): void {
    const t = this.text;
    const sample = (look: string, ...art: (SVGSVGElement | null)[]) =>
      h('span', { class: `cell ${look}`, 'aria-hidden': 'true' }, ...art);
    const rows: [HTMLElement, string][] = [
      [sample('hidden'), t.help1],
      [sample('open', digit(2)), t.help2],
      [sample('flag', icon('flag')), t.help3],
      [sample('hidden', icon('open')), t.help4],
      [sample('bulb', icon('bulb')), t.help5],
      [sample('hidden', icon('far')), t.help6],
    ];
    this.openSheet(t.help, [
      h(
        'ul',
        { class: 'help' },
        ...rows.map(([art, line]) => h('li', {}, art, h('span', {}, line))),
      ),
      this.closeButton(),
    ]);
  }

  private openStats(): void {
    const { stats, text: t } = this;
    const row = (label: string, value: string) =>
      h('div', {}, h('dt', {}, label), h('dd', {}, value));
    this.openSheet(
      `${t.stats}: ${t.freePlay.toLowerCase()}`,
      stats.played === 0
        ? [h('p', { class: 'hint' }, t.noStats), this.closeButton()]
        : [
            h(
              'dl',
              { class: 'numbers' },
              row(t.played, String(stats.played)),
              row(t.wins, String(stats.won)),
              row(t.percent, `${winPercent(stats)}%`),
              row(t.streak, String(stats.streak)),
              ...([...DIFFICULTIES, 'classic'] as const)
                .filter((board) => stats.best[board] !== undefined)
                .map((board) => row(`${t.best}: ${t[board].toLowerCase()}`, formatTime(stats.best[board]!))),
            ),
            h(
              'div',
              { class: 'menu' },
              this.closeButton(),
              h('button', { class: 'button quiet', onclick: () => this.askReset() }, t.reset),
            ),
          ],
    );
  }

  private askReset(): void {
    const t = this.text;
    this.confirm(t.resetAsk, '', t.resetYes, () => {
      this.stats = resetStats(this.stats);
      this.writer.write(KEYS.stats, JSON.stringify(this.stats));
      this.closeAllSheets();
      this.openStats();
    });
  }
}

function parseJson(text: string | null): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Куда приблизить поле: в середину, а в начатой партии туда, где есть что решать. */
function startingPoint({ config, revealed }: Game): number {
  const { width, height } = config;
  const edge = [...revealed].filter((cell) => neighbours(config, cell).some((n) => !revealed.has(n)));
  const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
  if (edge.length === 0) return Math.floor(height / 2) * width + Math.floor(width / 2);
  const x = mean(edge.map((cell) => cell % width));
  const y = mean(edge.map((cell) => Math.floor(cell / width)));
  const far = (cell: number) => Math.hypot((cell % width) - x, Math.floor(cell / width) - y);
  return edge.reduce((best, cell) => (far(cell) < far(best) ? cell : best));
}

function setText(root: Element, selector: string, value: string): void {
  const element = root.querySelector(selector);
  if (element && element.textContent !== value) element.textContent = value;
}
