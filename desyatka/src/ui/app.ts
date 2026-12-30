import { homeScene } from '../art/desk';
import { canonTexts, type CanonStrings } from '../canon/texts';
import { dictionaries, fill, formatDay, formatTime, modeName, resolveLanguage, type Strings } from '../i18n';
import { LEVEL_COUNT, PICTURE_SIZE, TIER_COUNT, tierLimit, tierSize, type Mode } from '../levels';
import { localDay, utcDay } from '../levels/days';
import type { Catalog } from '../library/catalog';
import { libraryIcons, libraryView } from '../library/view';
import type { Cue, Feedback } from '../platform/feedback';
import { TRACKS } from '../platform/music';
import type { Lifecycle } from '../platform/lifecycle';
import { offlineAds } from '../platform/ads/adapters';
import { parsePending, RewardedAds, type AdAdapter, type AdEvent, type PendingReward, type Reward } from '../platform/ads/controller';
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
import { albumPages, calendar, medalGoal, medalList, photo } from './collections';
import { clear, h } from './dom';
import { GameScreen, type Ending } from './game-screen';
import { digit, icon, useSoftIcons } from './icons';
import { journeyMap } from './journey';
import { logoSvg } from './brand';
import { showSplash } from './splash';

export interface AppPlatform {
  store: KeyValueStore;
  feedback: Feedback;
  lifecycle: Lifecycle;
  clock: Clock;
  /** Откуда берётся реклама. `null` — пробное окно без сети, только для пробной сборки. */
  ads: AdAdapter | null;
  /** Какие игры стоят на полке «Наши игры». */
  catalog: Catalog;
  /** В сборке для магазина — false: игры с отметкой «Скоро» исчезнут с полки. */
  testBuild: boolean;
  /** Число и время по часам телефона. */
  now(): Date;
  createId(): string;
  setBars(color: string, dark: boolean): void;
}

type Toggle = 'sound' | 'vibration' | 'showTimer' | 'highlight' | 'reduceMotion';
type Screen = 'home' | 'tiers' | 'levels' | 'daily' | 'album' | 'medals' | 'library-page' | 'game';

/** Номер этой игры в каталоге серии. */
const GAME_ID = 'g004';

export class DesyatkaApp {
  private readonly writer: QueuedWriter;
  private readonly systemCalm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private settings: Settings = parseSettings(null);
  private progress: Progress = {};
  private free: Free = parseFree(null);
  private daily: DailyLog = {};
  private awards: Awards = EMPTY_AWARDS;
  private session: Session | null = null;
  /** Сколько времени партии уже попало в медали. */
  private counted = 0;
  /** Что принесла последняя победа. */
  private won: { medals: MedalId[]; picture: number | null } = { medals: [], picture: null };
  /** Мелодию слушают в настройках. */
  private trying = false;
  private gameScreen: GameScreen | null = null;
  private screen: Screen = 'home';
  private damaged = false;
  private readonly ads: RewardedAds;
  private sheet: { element: HTMLElement; back: () => void; from: Element | null } | null = null;

  constructor(private readonly root: HTMLElement, private readonly platform: AppPlatform) {
    this.writer = new QueuedWriter(platform.store);
    this.ads = new RewardedAds(platform.ads ?? offlineAds((_, on) => this.openTestAd(on)), {
      createId: platform.createId,
      save: (pending) => this.savePending(pending),
      apply: (pending) => this.applyReward(pending),
      isHidden: () => document.visibilityState === 'hidden',
    });
  }

  async start(): Promise<void> {
    const [settings, progress, free, daily, awards, game, ad] = await Promise.all(['settings', 'progress', 'free', 'daily', 'awards', 'game', 'ad'].map((key) => this.read(key)));
    this.settings = parseSettings(settings);
    this.progress = parseProgress(progress);
    this.free = parseFree(free);
    this.daily = parseDaily(daily);
    this.awards = parseAwards(awards) ?? this.firstAwards();
    this.settleAwards();
    if (game) {
      const saved = parseGame(JSON.stringify(game));
      if (saved) this.session = Session.restore(saved, this.platform.clock);
      this.damaged = !saved;
    }
    // Сама реклама после запуска не включается, но заработанная награда возвращается.
    await this.ads.restore(parsePending(ad));
    this.applyLook();
    this.platform.lifecycle.onHide(() => this.handleHide());
    this.platform.lifecycle.onBack(() => this.handleBack());
    window.addEventListener('resize', () => this.handleResize());
    this.systemCalm.addEventListener('change', () => this.applyLook());
    showSplash(this.text.title, this.settings.theme === 'dark', this.isCalm);
    this.showHome();
    // Заставка и меню уже на странице: после ближайшего кадра знак запуска уступает им место.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => this.platform.lifecycle.ready()));
  }

  /** Испорченная запись равна пустой, но о потерянной партии мы скажем. */
  private async read(key: string): Promise<unknown> {
    try {
      const text = await this.platform.store.get(key).catch(() => this.platform.store.get(key));
      if (!text) return null;
      try {
        return JSON.parse(text);
      } catch {
        return key === 'game' ? 'damaged' : null;
      }
    } catch (error) {
      console.warn('Read failed', error);
      this.writer.protect(key);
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

  /** Игра обновилась с версии без медалей: прежние победы засчитываются. */
  private firstAwards(): Awards {
    const { tiers } = this.free;
    const best: Awards['best'] = {};
    tiers.forEach(({ bestMs }, i) => {
      if (bestMs) best[`tier${i}` as SpeedId] = bestMs;
    });
    return { ...EMPTY_AWARDS, wins: doneCount(this.progress) + tiers.reduce((sum, tier) => sum + tier.solved, 0), best };
  }

  private get collected(): Collected {
    return { stars: starCount(this.progress), daily: Object.keys(this.daily).length };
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
    this.writer.write('game', session?.isInProgress ? serializeGame(session.snapshot()) : '');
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
    const { session, progress } = this;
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
      this.damaged ? h('p', { class: 'notice', role: 'status' }, t.damaged) : null,
      h(
        'nav',
        { class: 'menu' },
        started ? button(t.continue, () => this.resumeGame(), modeName(t, started.mode), 'primary') : null,
        button(t.journey, () => this.showLevels(), `${doneCount(progress)} / ${LEVEL_COUNT}`, started ? '' : 'primary'),
        button(t.daily, () => this.showDaily(), today in this.daily ? t.dailyDone : formatDay(today, t.locale)),
        button(t.play, () => this.showTiers(), this.free.last === null ? '' : t.tiers[this.free.last]),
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
    const { last, tiers } = this.free;
    const card = (tier: number) => {
      const { solved, bestMs, bestScore } = tiers[tier]!;
      const facts = [
        solved ? `${t.solvedCount} ${solved}` : '',
        bestScore === null ? '' : `${t.bestScore} ${bestScore}`,
        bestMs === null ? '' : `${t.bestTime} ${formatTime(bestMs)}`,
      ].filter(Boolean);
      const marks = Array.from({ length: TIER_COUNT }, (_, i) => h('i', { class: i <= tier ? 'on' : '' }));
      return h(
        'button',
        { class: `tier${tier === last ? ' last' : ''}`, onclick: () => this.chooseTier(tier) },
        h('span', { class: 'tier-head' }, h('strong', {}, t.tiers[tier]!), h('span', { class: 'marks', 'aria-hidden': 'true' }, ...marks)),
        h('span', { class: 'tier-hint' }, t.tierHints[tier]!),
        h('small', {}, `${t.numbers} ${tierSize(tier)}, ${t.adds} ${tierLimit(tier)}`),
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
    else this.choose({ kind: 'free', tier, index: this.free.tiers[tier]!.next });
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
    const { progress, text: t } = this;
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
        today in this.daily ? t.dailyReplay : t.dailyPlay,
        h('small', {}, formatDay(today, t.locale)),
      ),
      calendar(t, { month: month ?? today.slice(0, 7), today, log: this.daily, play, turn: (next) => this.showDaily(next) }),
    );
  }

  private showAlbum(): void {
    const { progress, text: t } = this;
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

  /** Успехи по трудностям: партии, победы, серия, лучшее время и очки. */
  private openStats(): void {
    const { free, text: t } = this;
    const back = () => this.dismissSheet();
    const row = (name: string, value: string) => h('div', { class: 'option' }, h('span', {}, name), h('strong', {}, value));
    const cards = free.tiers.flatMap((record, tier) => {
      const { solved, lost, streak, bestMs, bestScore } = record;
      if (solved + lost === 0 && bestScore === null) return [];
      return [
        h(
          'section',
          { class: 'options' },
          h('h3', {}, t.tiers[tier]!),
          row(t.played, String(solved + lost)),
          row(t.wins, `${solved} · ${winPercent(record)} %`),
          row(t.streak, String(streak)),
          row(t.best, bestMs === null ? '—' : formatTime(bestMs)),
          row(t.record, bestScore === null ? '—' : String(bestScore)),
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
    return { catalog: this.platform.catalog, current: GAME_ID, store: 'android', testBuild: this.platform.testBuild } as const;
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
    if (mode.kind === 'free' && this.free.last !== mode.tier) this.saveFree({ ...this.free, last: mode.tier });
    this.session = Session.start(mode, this.platform.createId(), this.platform.clock);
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
    const next: Mode | null = mode.kind === 'daily' || (mode.kind === 'level' && mode.index + 1 >= LEVEL_COUNT) ? null : { ...mode, index: mode.index + 1 };
    const screen = new GameScreen(session, this.text, this.canon, this.settings, this.isCalm, {
      back: () => this.leaveGame(),
      pause: () => this.openPause(),
      changed: () => this.gameChanged(),
      cue: (cue) => this.cue(cue),
      next: () => (next ? this.startGame(next) : mode.kind === 'daily' ? this.showDaily() : this.showLevels()),
      ending: () => this.ending(next !== null),
      ended: () => this.showFoundPicture(),
      again: () => this.startGame(mode),
      watchAd: () => void this.watchAd('continue_game'),
      offerHint: () => this.openHintOffer(),
    });
    this.counted = session.elapsedMs;
    this.show('game', screen.element);
    this.gameScreen = screen;
    screen.layout();
    session.resume();
    this.syncMusic();
  }

  private gameChanged(): void {
    const { session } = this;
    this.countPlay();
    if (session?.isFinished) this.recordEnd(session);
    this.saveGame();
  }

  /** Партия кончилась. Метка партии не даёт засчитать её в медали дважды. */
  private recordEnd(session: Session): void {
    const { mode, isClean, game } = session;
    const won = session.status === 'won';
    const ms = Math.round(session.elapsedMs);
    let picture: number | null = null;
    if (mode.kind === 'free') {
      this.saveFree(won ? recordWin(this.free, mode.tier, mode.index, ms, isClean, game.score) : recordLoss(this.free, mode.tier, game.score));
    } else if (won && mode.kind === 'daily') {
      this.daily = recordDaily(this.daily, mode.day, ms, isClean);
      this.writer.write('daily', JSON.stringify(this.daily));
    } else if (won && mode.kind === 'level') {
      const group = Math.floor(mode.index / PICTURE_SIZE);
      const before = isPictureDone(this.progress, group);
      this.progress = recordLevel(this.progress, mode.index, ms, isClean);
      if (!before && isPictureDone(this.progress, group)) picture = group;
      this.writer.write('progress', JSON.stringify(this.progress));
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
    const { session, text: t, awards, progress } = this;
    const { mode, status } = session!;
    const next = hasNext ? t.next : mode.kind === 'daily' ? t.daily : t.journey;
    const [fresh] = this.won.medals;
    const medal = fresh ? `${t.medalNew} ${t.medalNames[fresh]}, ${t.grades[tierOf(awards, fresh)]}` : '';
    if (status !== 'won') return { title: t.gameOver, note: medal, next };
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
    const panel = this.sheet!.element;
    panel.classList.add('guarded');
    window.setTimeout(() => panel.classList.remove('guarded'), 400);
  }

  // Реклама за награду

  private async savePending(pending: PendingReward | null): Promise<void> {
    this.writer.write('ad', pending ? JSON.stringify(pending) : '');
    await this.writer.flush();
  }

  /** Номер награды записывается вместе с партией, поэтому второй раз она не выдаётся. */
  private applyReward({ id, party, reward }: PendingReward): boolean {
    if (this.session?.id !== party || !this.session.redeem(reward, id)) return false;
    this.saveGame();
    return true;
  }

  /** Партия стоит, поле скрыто: время не идёт, пока игрок решает или смотрит ролик. */
  private hold(): void {
    this.countPlay();
    this.session?.pause();
    this.syncMusic();
    this.gameScreen?.cover(true);
    this.saveGame();
  }

  private openHintOffer(note = ''): void {
    const { canon } = this;
    this.hold();
    const back = () => this.closePause();
    this.openSheet(
      canon.noHints,
      back,
      h('p', { class: 'hint', role: 'status' }, note || canon.noHintsText),
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'button primary', onclick: () => void this.watchAd('extra_hint') }, icon('play'), h('span', {}, canon.hintForAd)),
        h('button', { class: 'button quiet', onclick: back }, canon.noHint),
      ),
    );
  }

  /** Ролик начинается только отсюда, то есть после нажатия игрока. */
  private async watchAd(reward: Reward): Promise<void> {
    const { session, canon } = this;
    if (!session || this.ads.isBusy || !session.needs(reward)) return;
    this.hold();
    const refuse = (note = '') => {
      if (reward === 'extra_hint') {
        this.openHintOffer(note);
        return;
      }
      this.closePause();
      this.gameScreen?.offerChance(note);
    };
    let left = false;
    const leave = () => {
      left = true;
      this.ads.cancel();
      refuse();
    };
    this.openSheet(canon.adLoading, leave, h('div', { class: 'menu' }, h('button', { class: 'button quiet', onclick: leave }, canon.adCancel)));
    const outcome = await this.ads.request(reward, session.id);
    // Игрок не стал ждать или уже ушёл из партии.
    if (left || this.session !== session || this.screen !== 'game') return;
    if (outcome === 'rewarded') {
      this.closePause();
      this.gameScreen?.rewarded(reward);
    } else refuse(outcome === 'cancelled' ? '' : canon.noAd);
  }

  /** Пробное окно вместо ролика. Есть только в пробной сборке. */
  private openTestAd(on: (event: AdEvent) => void): void {
    const { canon } = this;
    const end = (...events: AdEvent[]) => () => {
      this.dismissSheet();
      events.forEach(on);
    };
    this.openSheet(
      canon.adTitle,
      end('closed'),
      h('p', { class: 'hint' }, canon.adHint),
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'button primary', onclick: end('reward', 'closed') }, canon.adReward),
        h('button', { class: 'button quiet', onclick: end('closed') }, canon.adSkip),
        h('button', { class: 'button quiet', onclick: end('failed') }, canon.adNone),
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
        toggle('highlight'),
        toggle('reduceMotion'),
        choice('theme', t.theme, THEMES.map((v) => [v, t.themes[v]] as const)),
        choice('language', t.language, [['auto', t.languageAuto], ['ru', 'Русский'], ['en', 'English']]),
      ),
      this.platform.ads?.privacy
        ? h('button', { class: 'button quiet privacy', onclick: () => void this.platform.ads?.privacy?.() }, t.adPrivacy)
        : null,
      h('button', { class: 'button primary', onclick: back }, t.close),
    );
  }

  private change(part: Partial<Record<keyof Settings, unknown>>, reopen = false): void {
    this.settings = parseSettings({ ...this.settings, ...part });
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
    const sample = (row: number[]) => h('span', { class: 'sample' }, ...row.map((n) => (n ? digit(n) : h('i', {}))));
    const line = (picture: Node, text: string) => h('li', {}, h('span', { class: 'token' }, picture), h('span', {}, text));
    this.openSheet(
      t.help,
      () => this.dismissSheet(),
      h(
        'ul',
        { class: 'rules' },
        line(sample([3, 7]), t.helpRules),
        line(sample([4, 0, 4]), t.helpLines),
        line(icon('sheet'), t.helpWrap),
        line(icon('plus'), t.helpAdd),
        line(icon('undo'), t.helpUndo),
        line(icon('star'), t.helpScore),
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
      if (!this.gameScreen?.closeOnBack()) this.leaveGame();
    } else if (this.screen !== 'home') this.showHome();
    else this.platform.lifecycle.minimize();
  }

  private handleResize(): void {
    if (this.screen === 'game') this.gameScreen?.layout();
    else if (this.screen === 'home' && !this.sheet) this.showHome();
    else if (this.screen === 'levels' && !this.sheet) this.showLevels();
  }
}
