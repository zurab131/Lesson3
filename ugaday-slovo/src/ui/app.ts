import { wholeDrawing } from '../art/gallows';
import { homeScene } from '../art/yard';
import { chooseAds, RewardedAds, testAds, type AdResult, type Placement, type TestOutcome } from '../canon/ads';
import { noStore } from '../canon/entitlement';
import { canonTexts } from '../canon/texts';
import { dictionaries, fill, formatDay, formatTime, modeName, resolveLanguage, type Strings } from '../i18n';
import { LEVEL_COUNT, PICTURE_SIZE, TIER_COUNT, type Mode } from '../levels';
import { localDay, utcDay } from '../levels/days';
import type { Catalog } from '../library/catalog';
import { libraryIcons, libraryView } from '../library/view';
import type { Cue, Feedback } from '../platform/feedback';
import { TRACKS } from '../platform/music';
import type { Lifecycle } from '../platform/lifecycle';
import { QueuedWriter, type KeyValueStore } from '../platform/storage';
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
  type SpeedId,
} from '../state/awards';
import { parseDaily, recordDaily, type DailyLog } from '../state/daily';
import { parseFree, recordLoss, recordWin, resetFree, skipFree, winPercent, type Free } from '../state/free';
import { doneCount, isPictureDone, parseProgress, pictureParts, recordLevel, starCount, type Progress } from '../state/progress';
import { parseGame, serializeGame } from '../state/save';
import { Session, type Clock } from '../state/session';
import { hasEffects, isSoft, parseSettings, THEMES, type Settings } from '../state/settings';
import type { Lang } from '../words';
import { albumPages, calendar, medalGoal, medalList, photo } from './collections';
import { clear, h } from './dom';
import { GameScreen, type Ending } from './game-screen';
import { icon, useSoftIcons } from './icons';
import { journeyMap } from './journey';
import { logoSvg } from './brand';
import { showSplash } from './splash';

export interface AppPlatform {
  store: KeyValueStore;
  feedback: Feedback;
  lifecycle: Lifecycle;
  clock: Clock;
  /** Какие игры стоят на полке «Наши игры». */
  catalog: Catalog;
  /** Число и время по часам телефона. */
  now(): Date;
  createId(): string;
  setBars(color: string, dark: boolean): void;
}

type Toggle = 'sound' | 'vibration' | 'showTimer' | 'reduceMotion';
/** Сколько секунд длится пробная реклама. */
type Screen = 'home' | 'tiers' | 'levels' | 'daily' | 'album' | 'medals' | 'library-page' | 'game';

/** Номер этой игры в каталоге серии. */
const GAME_ID = 'g006';
/** В сборке для магазина — false: с полки исчезнут невышедшие игры, а пробного окна вместо рекламы не будет. */
const TEST_BUILD = true;

/** Успехи на одном языке. Русские и английские слова разные, поэтому и дорога у каждого языка своя. */
interface Book {
  progress: Progress;
  free: Free;
  daily: DailyLog;
  session: Session | null;
  damaged: boolean;
}
const LANGS = ['ru', 'en'] as const;
const emptyBook = (): Book => ({ progress: {}, free: parseFree(null), daily: {}, session: null, damaged: false });

export class UgadaySlovoApp {
  private readonly writer: QueuedWriter;
  private readonly systemCalm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private settings: Settings = parseSettings(null);
  private readonly books: Record<Lang, Book> = { ru: emptyBook(), en: emptyBook() };
  private awards: Awards = EMPTY_AWARDS;
  /** Сколько времени партии уже попало в медали. */
  private counted = 0;
  /** Что принесла последняя победа. */
  private won: { medals: MedalId[]; picture: number | null } = { medals: [], picture: null };
  /** Мелодию слушают в настройках. */
  private trying = false;
  private gameScreen: GameScreen | null = null;
  private screen: Screen = 'home';
  /** Пробное окно вместо рекламы. AdMob заменит только его. */
  private readonly ads = new RewardedAds(chooseAds(TEST_BUILD, testAds((_, answer) => this.showTestAd(answer))));
  private sheet: { element: HTMLElement; back: () => void; from: Element | null } | null = null;

  constructor(private readonly root: HTMLElement, private readonly platform: AppPlatform) {
    this.writer = new QueuedWriter(platform.store);
  }

  async start(): Promise<void> {
    const [settings, awards] = await Promise.all(['settings', 'awards'].map((key) => this.read(key)));
    this.settings = parseSettings(settings);
    await Promise.all(LANGS.map((lang) => this.openBook(lang)));
    this.awards = parseAwards(awards) ?? this.firstAwards();
    this.settleAwards();
    this.applyLook();
    this.platform.lifecycle.onHide(() => this.handleHide());
    this.platform.lifecycle.onBack(() => this.handleBack());
    window.addEventListener('resize', () => this.handleResize());
    this.systemCalm.addEventListener('change', () => this.applyLook());
    showSplash(this.text.title, this.settings.theme === 'dark', this.isCalm);
    this.showHome();
  }

  private async openBook(lang: Lang): Promise<void> {
    const [progress, free, daily, game] = await Promise.all(['progress', 'free', 'daily', 'game'].map((key) => this.read(`${key}.${lang}`)));
    const saved = game ? parseGame(JSON.stringify(game)) : null;
    const usable = saved?.lang === lang ? saved : null;
    this.books[lang] = {
      progress: parseProgress(progress),
      free: parseFree(free),
      daily: parseDaily(daily),
      session: usable && Session.restore(usable, this.platform.clock),
      damaged: Boolean(game) && !usable,
    };
  }

  /** Испорченная запись равна пустой, но о потерянной партии мы скажем. */
  private async read(key: string): Promise<unknown> {
    try {
      const text = await this.platform.store.get(key);
      if (!text) return null;
      try {
        return JSON.parse(text);
      } catch {
        return key.startsWith('game') ? 'damaged' : null;
      }
    } catch (error) {
      console.warn('Read failed', error);
      return null;
    }
  }

  private get book(): Book {
    return this.books[this.language];
  }

  private get session(): Session | null {
    return this.book.session;
  }

  private get text(): Strings {
    return dictionaries[this.language];
  }

  private get language(): Lang {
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

  /** Запись медалей пропала: победы восстанавливаются по пройденному. */
  private firstAwards(): Awards {
    const best: Awards['best'] = {};
    let wins = 0;
    for (const { progress, free } of Object.values(this.books)) {
      wins += doneCount(progress);
      free.tiers.forEach(({ bestMs, solved }, i) => {
        wins += solved;
        const id = `tier${i}` as SpeedId;
        if (bestMs) best[id] = Math.min(bestMs, best[id] ?? Infinity);
      });
    }
    return { ...EMPTY_AWARDS, wins, best };
  }

  /** Медали общие. Звёзды и дни считаются по тому языку, где их больше. */
  private get collected(): Collected {
    const { ru, en } = this.books;
    const most = (count: (book: Book) => number) => Math.max(count(ru), count(en));
    return { stars: most((book) => starCount(book.progress)), daily: most((book) => Object.keys(book.daily).length) };
  }

  private settleAwards(): MedalId[] {
    const { awards, fresh } = settle(this.awards, this.collected);
    this.awards = awards;
    this.saveAwards();
    return fresh;
  }

  private saveAwards(): void {
    this.writer.write('awards', JSON.stringify(this.awards));
  }

  /** Прибавляет к медалям время, прошедшее в партии с прошлого раза. */
  private countPlay(): void {
    if (this.screen !== 'game' || !this.session) return;
    const { elapsedMs } = this.session;
    if (elapsedMs > this.counted) this.awards = addPlay(this.awards, elapsedMs - this.counted, this.platform.now().getTime());
    this.counted = elapsedMs;
  }

  /** Музыка звучит, пока идёт партия, и когда мелодию выбирают в настройках. */
  private syncMusic(): void {
    const { music } = this.settings;
    const playing = this.trying || (this.screen === 'game' && this.session !== null && !this.session.isPaused);
    this.platform.feedback.music(playing && music !== 'off' ? music : null);
  }

  private cue(cue: Cue): void {
    const { sound, vibration } = this.settings;
    this.platform.feedback.play(cue, { sound, vibration });
  }

  private saveGame(): void {
    const { session } = this;
    this.writer.write(`game.${this.language}`, session?.isInProgress ? serializeGame(session.snapshot()) : '');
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

  private showHome(): void {
    const t = this.text;
    const { session, progress, daily, free, damaged } = this.book;
    const started = session?.isInProgress ? session : null;
    const land = h('div', { class: 'land' });
    const now = this.platform.now();
    const today = utcDay(now);
    const days = currentDays(this.awards, localDay(now));
    const hero = h(
      'header',
      { class: 'hero' },
      h('h1', {}, t.title),
      h('p', {}, t.tagline),
      days > 1 ? h('p', { class: 'days' }, `${t.daysNow}: ${days}`) : null,
    );
    const button = (label: string, onclick: () => void, detail = '', style = '') =>
      h('button', { class: `button ${style}`, onclick }, label, detail ? h('small', {}, detail) : null);
    const cover = h(
      'div',
      { class: 'cover' },
      hero,
      land,
      damaged ? h('p', { class: 'notice', role: 'status' }, t.damaged) : null,
      h(
        'nav',
        { class: 'menu' },
        started ? button(t.continue, () => this.resumeGame(), modeName(t, started.mode), 'primary') : null,
        button(t.journey, () => this.showLevels(), `${doneCount(progress)} / ${LEVEL_COUNT}`, started ? '' : 'primary'),
        button(t.daily, () => this.showDaily(), today in daily ? t.dailyDone : formatDay(today, t.locale)),
        button(t.play, () => this.showTiers(), free.last === null ? '' : t.tiers[free.last]),
        h('button', { class: 'button shelf-button', onclick: () => this.showLibrary() }, libraryIcons(this.shelf), t.library),
        h('div', { class: 'menu-row' }, button(t.album, () => this.showAlbum(), '', 'quiet'), button(t.medals, () => this.showMedals(), '', 'quiet')),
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

  /** Игрок сам выбирает трудность. */
  private showTiers(): void {
    const t = this.text;
    const { last, tiers } = this.book.free;
    const card = (tier: number) => {
      const { solved, bestMs } = tiers[tier]!;
      const facts = [
        solved ? `${t.solvedCount} ${solved}` : '',
        bestMs === null ? '' : `${t.bestTime} ${formatTime(bestMs)}`,
      ].filter(Boolean);
      const marks = Array.from({ length: TIER_COUNT }, (_, i) => h('i', { class: i <= tier ? 'on' : '' }));
      return h(
        'button',
        { class: `tier${tier === last ? ' last' : ''}`, onclick: () => this.chooseTier(tier) },
        h('span', { class: 'tier-head' }, h('strong', {}, t.tiers[tier]!), h('span', { class: 'marks', 'aria-hidden': 'true' }, ...marks)),
        h('span', { class: 'tier-hint' }, t.tierHints[tier]!),
        facts.length > 0 ? h('small', { class: 'facts' }, facts.join(' · ')) : null,
      );
    };
    this.show(
      'tiers',
      h(
        'main',
        { class: 'screen page' },
        h(
          'div',
          { class: 'bar' },
          h('button', { class: 'icon-button', 'aria-label': t.back, onclick: () => this.showHome() }, icon('back')),
          h('h1', {}, t.chooseTier),
          h('span', { class: 'tally' }),
        ),
        h('div', { class: 'scroll' }, ...t.tiers.map((_, tier) => card(tier)), h('p', { class: 'hint' }, t.tierRules)),
      ),
    );
  }

  private chooseTier(tier: number): void {
    const { session } = this;
    if (session?.isInProgress && session.mode.kind === 'free' && session.mode.tier === tier) this.resumeGame();
    else this.choose({ kind: 'free', tier, index: this.book.free.tiers[tier]!.next });
  }

  /** Страница с заголовком и прокруткой. */
  private page(screen: Screen, title: string, tally: string, ...content: (Node | null)[]): HTMLElement {
    const page = h(
      'main',
      { class: `screen page ${screen}` },
      h(
        'div',
        { class: 'bar' },
        h('button', { class: 'icon-button', 'aria-label': this.text.back, onclick: () => this.showHome() }, icon('back')),
        h('h1', {}, title),
        h('span', { class: 'tally' }, tally),
      ),
      h('div', { class: 'scroll' }, ...content),
    );
    this.show(screen, page);
    return page;
  }

  private showLevels(): void {
    const t = this.text;
    const { progress } = this.book;
    const page = this.page('levels', t.journey, `${doneCount(progress)}/${LEVEL_COUNT}`);
    const scroll = page.querySelector<HTMLElement>('.scroll')!;
    scroll.append(
      journeyMap(t, progress, scroll.clientWidth, hasEffects(this.settings.theme), {
        level: (index) => this.choose({ kind: 'level', index }),
        picture: (index) => this.openPicture(index),
      }),
    );
    page.querySelector('.level.next')?.scrollIntoView({ block: 'center' });
  }

  private showDaily(month?: string): void {
    const t = this.text;
    const { daily } = this.book;
    const today = utcDay(this.platform.now());
    const play = (day: string) => this.choose({ kind: 'daily', day });
    this.page(
      'daily',
      t.daily,
      '',
      h('p', { class: 'hint' }, t.dailyHint),
      h(
        'button',
        { class: 'button primary play', onclick: () => play(today) },
        today in daily ? t.dailyReplay : t.dailyPlay,
        h('small', {}, formatDay(today, t.locale)),
      ),
      calendar(t, { month: month ?? today.slice(0, 7), today, log: daily, play, turn: (next) => this.showDaily(next) }),
    );
  }

  private showAlbum(): void {
    const t = this.text;
    const { progress } = this.book;
    const done = t.pictures.filter((_, i) => isPictureDone(progress, i)).length;
    this.page(
      'album',
      t.album,
      `${done}/${t.pictures.length}`,
      h('p', { class: 'hint' }, t.albumHint),
      albumPages(t, progress, (picture) => this.openPicture(picture)),
    );
  }

  private showMedals(): void {
    const { awards, text: t } = this;
    this.page(
      'medals',
      t.medals,
      `${medalCount(awards)}/${MEDAL_TOTAL}`,
      h('p', { class: 'hint' }, t.medalsHint),
      medalList(t, awards, this.collected),
      h('button', { class: 'button', onclick: () => this.openStats() }, t.stats),
    );
  }

  private openPicture(picture: number, title = this.text.album): void {
    const close = () => this.dismissSheet();
    this.openSheet(title, close, photo(this.text, picture), h('button', { class: 'button primary', onclick: close }, this.text.close));
  }

  /** Успехи по трудностям: партии, победы, серия и лучшее время. */
  private openStats(): void {
    const t = this.text;
    const { free } = this.book;
    const back = () => this.dismissSheet();
    const row = (name: string, value: string) => h('div', { class: 'option' }, h('span', {}, name), h('strong', {}, value));
    const cards = free.tiers.flatMap((record, tier) => {
      const { solved, lost, streak, bestMs } = record;
      if (solved + lost === 0) return [];
      return [
        h(
          'section',
          { class: 'options' },
          h('h3', {}, t.tiers[tier]!),
          row(t.played, String(solved + lost)),
          row(t.wins, `${solved} · ${winPercent(record)} %`),
          row(t.streak, String(streak)),
          row(t.best, bestMs === null ? '—' : formatTime(bestMs)),
        ),
      ];
    });
    const reset = () => {
      this.saveFree(resetFree(free));
      this.openStats();
    };
    this.openSheet(
      t.stats,
      back,
      ...(cards.length > 0 ? cards : [h('p', { class: 'hint' }, t.noStats)]),
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'button primary', onclick: back }, t.close),
        cards.length > 0
          ? h('button', { class: 'button quiet', onclick: () => this.confirm(t.resetAsk, t.resetHint, t.resetYes, reset, () => this.openStats()) }, t.reset)
          : null,
      ),
    );
  }

  private get shelf() {
    return { catalog: this.platform.catalog, current: GAME_ID, store: 'android', testBuild: TEST_BUILD } as const;
  }

  /** Общая полка GRIDMORO, канон R01. Партию не трогает. */
  private showLibrary(): void {
    const { settings } = this;
    const logo = h('div', { class: 'library-logo', role: 'img', 'aria-label': 'GRIDMORO' });
    // Знак собран нашим кодом из постоянных чисел.
    logo.innerHTML = logoSvg(settings.theme === 'dark');
    this.page(
      'library-page',
      this.text.library,
      '',
      logo,
      libraryView({
        ...this.shelf,
        language: this.language,
        still: this.isCalm,
        button: 'button primary',
        open: (url) => void window.open(url, '_blank'),
      }),
    );
  }

  private choose(mode: Mode): void {
    const t = this.text;
    const { session } = this;
    if (!session?.isInProgress) this.startGame(mode);
    else if (mode.kind !== 'free' && JSON.stringify(session.mode) === JSON.stringify(mode)) this.resumeGame();
    else this.confirm(t.otherAsk, t.otherHint, t.yes, () => this.startGame(mode), () => this.dismissSheet());
  }

  private startGame(mode: Mode): void {
    const { book, language } = this;
    if (mode.kind === 'free' && book.free.last !== mode.tier) this.saveFree({ ...book.free, last: mode.tier });
    book.session = Session.start(language, mode, this.platform.createId(), this.platform.clock);
    this.book.damaged = false;
    this.saveGame();
    this.showGame();
  }

  private saveFree(free: Free): void {
    this.book.free = free;
    this.writer.write(`free.${this.language}`, JSON.stringify(free));
  }

  private resumeGame(): void {
    this.book.damaged = false;
    this.showGame();
  }

  private showGame(): void {
    const session = this.session!;
    const { mode } = session;
    const next: Mode | null = mode.kind === 'daily' || (mode.kind === 'level' && mode.index + 1 >= LEVEL_COUNT) ? null : { ...mode, index: mode.index + 1 };
    const screen = new GameScreen(session, this.text, this.settings, this.isCalm, {
      back: () => this.leaveGame(),
      pause: () => this.openPause(),
      changed: () => this.gameChanged(),
      cue: (cue) => this.cue(cue),
      next: () => (next ? this.startGame(next) : mode.kind === 'daily' ? this.showDaily() : this.showLevels()),
      ending: () => this.ending(next !== null),
      ended: () => this.showFoundPicture(),
      again: () => this.startGame(mode),
      watchAd: (prize) => this.watchAd(prize),
      offer: (title, message, back, buttons) => this.openOffer(title, message, back, buttons),
      closeOffer: () => this.closePause(),
    });
    this.counted = session.elapsedMs;
    this.show('game', screen.element);
    this.gameScreen = screen;
    screen.layout();
    session.resume();
    this.syncMusic();
    screen.opened();
  }

  private gameChanged(): void {
    const { session } = this;
    this.countPlay();
    if (session?.isFinished) this.recordEnd(session);
    this.saveGame();
  }

  /** Партия кончилась. Метка партии не даёт засчитать её в медали дважды. */
  private recordEnd(session: Session): void {
    const { book, language } = this;
    const { mode, isClean } = session;
    const won = session.status === 'won';
    const ms = Math.round(session.elapsedMs);
    let picture: number | null = null;
    if (mode.kind === 'free') {
      this.saveFree(won ? recordWin(book.free, mode.tier, mode.index, ms, isClean) : recordLoss(book.free, mode.tier, mode.index));
    } else if (won && mode.kind === 'daily') {
      book.daily = recordDaily(book.daily, mode.day, ms, isClean);
      this.writer.write(`daily.${language}`, JSON.stringify(book.daily));
    } else if (won && mode.kind === 'level') {
      const group = Math.floor(mode.index / PICTURE_SIZE);
      const before = isPictureDone(book.progress, group);
      book.progress = recordLevel(book.progress, mode.index, ms, isClean);
      if (!before && isPictureDone(book.progress, group)) picture = group;
      this.writer.write(`progress.${language}`, JSON.stringify(book.progress));
    }
    this.awards = recordOutcome(this.awards, {
      resultId: session.id,
      won,
      board: won && isClean && mode.kind === 'free' ? (`tier${mode.tier}` as SpeedId) : null,
      elapsedMs: ms,
      day: localDay(this.platform.now()),
    });
    this.won = { medals: this.settleAwards(), picture };
    if (this.won.medals.length > 0 && picture === null) this.cue('medal');
  }

  private ending(hasNext: boolean): Ending {
    const { session, text: t, awards } = this;
    const { progress } = this.book;
    const { mode, status } = session!;
    const next = hasNext ? t.next : mode.kind === 'daily' ? t.daily : t.journey;
    const [fresh] = this.won.medals;
    const medal = fresh ? `${t.medalNew} ${t.medalNames[fresh]}, ${t.grades[tierOf(awards, fresh)]}` : '';
    if (status !== 'won') return { title: canonTexts[this.language].gameOver, note: medal, next };
    const title = mode.kind === 'daily' ? t.dailyWon : mode.kind === 'free' ? t.solved : doneCount(progress) < LEVEL_COUNT ? t.won : t.allDone;
    if (medal) return { title, note: medal, next };
    if (mode.kind === 'level') {
      const parts = pictureParts(progress, Math.floor(mode.index / PICTURE_SIZE)).filter(Boolean).length;
      if (parts < PICTURE_SIZE) return { title, note: fill(t.pictureNote, parts, PICTURE_SIZE), next };
    }
    const near = nearestMedal(awards, this.collected);
    return { title, note: near ? `${t.medalNames[near]}: ${medalGoal(t, awards, near, this.collected)}` : '', next };
  }

  /** Последняя часть нашлась: картина показывается целиком. */
  private showFoundPicture(): void {
    const { picture } = this.won;
    if (picture === null) return;
    this.won = { ...this.won, picture: null };
    this.cue('picture');
    this.openPicture(picture, this.text.pictureFound);
    // Касание, пропустившее ожидание, не должно сразу закрыть картину.
    this.guardSheet();
  }

  /** Выбор «реклама или нет». Время, звук и поле стоят, пока игрок решает. */
  private openOffer(title: string, message: string, back: () => void, buttons: HTMLElement[]): void {
    this.countPlay();
    this.session?.pause();
    this.syncMusic();
    // Над советом бесплатно не думают, а когда попытки кончились, слово видно: решать легче.
    this.gameScreen?.cover(this.session?.status === 'playing');
    this.openSheet(title, back, h('p', { class: 'hint', role: 'status' }, message), h('div', { class: 'menu' }, ...buttons));
    // Касание, назвавшее последнюю букву, не должно нажать появившуюся кнопку.
    this.guardSheet();
  }

  private guardSheet(): void {
    const panel = this.sheet!.element;
    panel.classList.add('guarded');
    window.setTimeout(() => panel.classList.remove('guarded'), 400);
  }

  /** До показа партия записана вместе с меткой запроса, награда записывается в миг подтверждения. */
  private async watchAd(prize: Placement): Promise<AdResult> {
    const { session } = this;
    if (!session) return 'cancelled';
    const ticket = session.ask(prize, this.platform.createId());
    if (!ticket) return 'cancelled';
    this.saveGame();
    let given = false;
    const reward = () => {
      given = session.redeem(ticket);
      if (given && this.session === session) this.saveGame();
    };
    if (noStore.adFree) {
      reward();
      return 'rewarded';
    }
    const wait = this.ads.request(prize, reward);
    if (this.ads.state === 'loading') this.showAdLoading();
    const result = await wait;
    session.forget();
    if (this.session === session && this.screen === 'game') this.saveGame();
    return result === 'rewarded' && !given ? 'cancelled' : result;
  }

  private showAdLoading(): void {
    const t = canonTexts[this.language];
    const stop = () => this.ads.stopWaiting();
    this.openSheet(t.adLoading, stop, h('p', { class: 'hint', role: 'status' }, t.adLoadingText), h('div', { class: 'menu' }, h('button', { class: 'button quiet', onclick: stop }, t.dontWait)));
  }

  /** Окно для проверяющего вместо ролика. Каждая кнопка — один из исходов настоящей рекламы. */
  private showTestAd(answer: (outcome: TestOutcome) => void): void {
    const t = canonTexts[this.language];
    const labels = { rewarded: t.testRewarded, closed: t.testClosed, noFill: t.testNoFill, offline: t.testOffline, failed: t.testFailed, slow: t.testSlow };
    this.openSheet(
      t.testTitle,
      () => answer('closed'),
      h('p', { class: 'hint' }, t.testText),
      h(
        'div',
        { class: 'menu test-ad' },
        ...Object.entries(labels).map(([outcome, label]) =>
          h('button', { class: `button ${outcome === 'rewarded' ? 'primary' : 'quiet'}`, onclick: () => answer(outcome as TestOutcome) }, label),
        ),
      ),
    );
  }

  private leaveGame(): void {
    this.countPlay();
    this.saveAwards();
    this.session?.pause();
    this.saveGame();
    this.showHome();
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
    if (this.trying) {
      this.trying = false;
      this.syncMusic();
    }
    sheet.element.remove();
    this.root.firstElementChild?.removeAttribute('aria-hidden');
    if (sheet.from instanceof HTMLElement && sheet.from.isConnected) sheet.from.focus({ preventScroll: true });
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
    this.countPlay();
    this.saveAwards();
    session.pause();
    this.trying = false;
    this.syncMusic();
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
        button(t.restart, () =>
          this.confirm(t.restartAsk, t.otherHint, t.yes, () => this.startGame(session.mode), () => this.openPause()),
        ),
        mode.kind === 'free'
          ? button(t.otherWord, () => this.confirm(t.otherWordAsk, t.otherHint, t.yes, () => this.skipWord(mode), () => this.openPause()))
          : null,
        button(t.settings, () => this.openSettings(), 'quiet'),
        button(t.home, () => this.leaveGame(), 'quiet'),
      ),
    );
  }

  /** Слово не понравилось: следующее той же трудности. */
  private skipWord(mode: Mode & { kind: 'free' }): void {
    this.saveFree(skipFree(this.book.free, mode.tier, mode.index));
    this.startGame({ ...mode, index: mode.index + 1 });
  }

  private closePause(): void {
    this.dismissSheet();
    this.gameScreen?.cover(false);
    this.session?.resume();
    this.syncMusic();
  }

  private openSettings(): void {
    const t = this.text;
    const { settings } = this;
    const inGame = this.screen === 'game';
    const back = () => (inGame ? this.openPause() : this.dismissSheet());
    const toggle = (name: Toggle) => {
      const input = h('input', { type: 'checkbox', name, onchange: () => this.change({ [name]: input.checked }) });
      input.checked = settings[name];
      return h('label', { class: 'option' }, h('span', {}, t[name]), input);
    };
    const choice = <K extends 'theme' | 'language' | 'music'>(name: K, label: string, options: readonly (readonly [Settings[K], string])[]) => {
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
        toggle('reduceMotion'),
        choice('theme', t.theme, THEMES.map((v) => [v, t.themes[v]] as const)),
        choice('language', t.language, [['auto', t.languageAuto], ['ru', 'Русский'], ['en', 'English']]),
      ),
      h('button', { class: 'button primary', onclick: back }, t.close),
    );
  }

  private change(part: Partial<Record<keyof Settings, unknown>>, reopen = false): void {
    // У другого языка свои слова: начатое записано и ждёт, а игрок попадает на главный экран.
    const before = this.language;
    const settings = parseSettings({ ...this.settings, ...part });
    const moving = this.screen === 'game' && resolveLanguage(settings.language, navigator.languages) !== before;
    if (moving) {
      this.countPlay();
      this.saveAwards();
      this.session?.pause();
      this.saveGame();
      this.screen = 'home';
    }
    this.settings = settings;
    this.writer.write('settings', JSON.stringify(this.settings));
    this.applyLook();
    const scroll = this.sheet?.element.querySelector('.panel')?.scrollTop ?? 0;
    this.redraw();
    this.trying = 'music' in part;
    this.syncMusic();
    this.openSettings();
    const panel = this.sheet!.element.querySelector('.panel')!;
    panel.scrollTop = scroll;
    const name = Object.keys(part)[0]!;
    panel.querySelector<HTMLElement>(`[name="${name}"]`)?.focus({ preventScroll: true });
    if (reopen) this.sheet!.element.classList.add('steady');
  }

  /** Перерисовывает экран под окном настроек. Партия и выбор игрока остаются. */
  private redraw(): void {
    if (this.screen === 'levels') {
      this.showLevels();
    } else if (this.screen === 'tiers') {
      this.showTiers();
    } else if (this.screen === 'library-page') {
      this.showLibrary();
    } else if (this.screen === 'home') {
      this.showHome();
    } else {
      this.showGame();
      this.session!.pause();
      this.gameScreen!.cover(true);
    }
  }

  private openHelp(): void {
    const t = this.text;
    const letter = h('span', { class: 'slot open' }, h('b', {}, this.language === 'ru' ? 'А' : 'A'));
    const board = h('span', { class: 'slate' }, wholeDrawing());
    const line = (picture: Node, text: string) => h('li', {}, h('span', { class: 'token' }, picture), h('span', {}, text));
    this.openSheet(
      t.help,
      () => this.dismissSheet(),
      h(
        'ul',
        { class: 'rules' },
        line(letter, t.helpRules),
        line(board, t.helpTries),
        line(h('b', {}, '«»'), t.helpClue),
        line(h('b', {}, this.language === 'ru' ? 'Ё' : 'Z'), t.helpYo),
        line(icon('star'), t.helpWin),
        line(icon('bulb'), t.helpHint),
      ),
      h('button', { class: 'button primary', onclick: () => this.dismissSheet() }, t.close),
    );
  }

  // События телефона

  private handleHide(): void {
    // На других экранах партия уже записана, лишняя запись могла бы её только испортить.
    if (this.screen === 'game' && this.session) {
      if (!this.session.isFinished && !this.sheet) this.openPause();
      this.saveGame();
    }
    // Последним, чтобы ничто снова не разбудило звук.
    this.platform.feedback.suspend();
  }

  private handleBack(): void {
    if (this.sheet) this.sheet.back();
    else if (this.screen === 'game') {
      this.leaveGame();
    } else if (this.screen !== 'home') this.showHome();
    else this.platform.lifecycle.minimize();
  }

  private handleResize(): void {
    if (this.screen === 'game') this.gameScreen?.layout();
    else if (this.screen === 'home' && !this.sheet) this.showHome();
    else if (this.screen === 'levels' && !this.sheet) this.showLevels();
  }
}
