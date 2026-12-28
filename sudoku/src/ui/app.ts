import { homeScene } from '../art/workshop';
import { dictionaries, formatTime, modeName, resolveLanguage, type Strings } from '../i18n';
import { CHAPTERS, LEVEL_COUNT, TIER_COUNT, type Mode } from '../levels';
import type { Cue, Feedback } from '../platform/feedback';
import type { Lifecycle } from '../platform/lifecycle';
import { askReward, type Prize, type RewardEvents, type RewardResult, type RewardSource } from '../platform/rewards';
import { QueuedWriter, type KeyValueStore } from '../platform/storage';
import { parseFree, recordFree, skipFree, type Free } from '../state/free';
import { doneCount, isUnlocked, nextLevel, parseProgress, recordLevel, type Progress } from '../state/progress';
import { isOldLoss, parseGame, serializeGame } from '../state/save';
import { Session, type Clock } from '../state/session';
import { hasEffects, HOLDS, isSoft, parseSettings, THEMES, type Settings } from '../state/settings';
import { clear, h } from './dom';
import { freshView, GameScreen, type View } from './game-screen';
import { icon, useSoftIcons } from './icons';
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
  createId(): string;
  setBars(color: string, dark: boolean): void;
}

type Toggle = 'sound' | 'vibration' | 'showTimer' | 'highlight' | 'reduceMotion';
/** Сколько секунд длится пробная реклама. */
const AD_SECONDS = 5;
/** Общая витрина серии. В сборке для магазина testBuild станет false: пробных ссылок там быть не должно. */
const LIBRARY = { catalog: catalog as Catalog, current: 'g003', store: 'android', testBuild: true } as const;
type Screen = 'home' | 'library' | 'tiers' | 'levels' | 'game';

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
  /** Пробное окно вместо рекламы. Настоящий источник заменит только его. */
  private readonly rewards: RewardSource = { show: (_, on) => this.showTestAd(on) };
  private sheet: { element: HTMLElement; back: () => void; from: Element | null } | null = null;

  constructor(private readonly root: HTMLElement, private readonly platform: AppPlatform) {
    this.writer = new QueuedWriter(platform.store);
  }

  async start(): Promise<void> {
    const [settings, progress, free, game] = await Promise.all(['settings', 'progress', 'free', 'game'].map((key) => this.read(key)));
    this.settings = parseSettings(settings);
    this.progress = parseProgress(progress);
    this.free = parseFree(free);
    if (game) {
      const saved = parseGame(JSON.stringify(game));
      if (saved) this.session = Session.restore(saved, this.platform.clock);
      this.damaged = !saved && !isOldLoss(game);
    }
    this.applyLook();
    this.platform.lifecycle.onHide(() => this.handleHide());
    this.platform.lifecycle.onBack(() => this.handleBack());
    window.addEventListener('resize', () => this.handleResize());
    this.systemCalm.addEventListener('change', () => this.applyLook());
    showSplash(this.text.title, this.settings.theme === 'dark', this.isCalm);
    this.showHome();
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
  }

  // Экраны

  private show(screen: Screen, element: HTMLElement): void {
    this.dismissSheet();
    this.gameScreen?.destroy();
    this.gameScreen = null;
    this.screen = screen;
    clear(this.root);
    this.root.append(element);
  }

  private showHome(): void {
    const t = this.text;
    const { session, progress } = this;
    const started = session?.isInProgress ? session : null;
    const land = h('div', { class: 'land' });
    const hero = h('header', { class: 'hero' }, h('h1', {}, t.title), h('p', {}, t.tagline));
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
        button(t.play, () => this.showTiers(), this.free.last === null ? '' : t.tiers[this.free.last]),
        h('button', { class: 'button shelf-button', onclick: () => this.showLibrary() }, libraryIcons(LIBRARY), t.ourGames),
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
    this.show(
      'library',
      h(
        'main',
        { class: 'screen page' },
        h(
          'div',
          { class: 'bar' },
          h('button', { class: 'icon-button', 'aria-label': t.back, onclick: () => this.showHome() }, icon('back')),
          h('h1', {}, t.ourGames),
          h('span', { class: 'tally' }),
        ),
        h('div', { class: 'scroll' }, logo, shelf),
      ),
    );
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

  private showLevels(): void {
    const t = this.text;
    const { progress } = this;
    const next = nextLevel(progress);
    const node = (index: number) => {
      const result = progress[index];
      const open = isUnlocked(progress, index);
      const state = result ? (result.clean ? t.levelStar : t.levelDone) : open ? '' : t.levelLocked;
      return h(
        'button',
        {
          class: `level ${result ? 'done' : open ? 'ready' : 'locked'}${index === next ? ' next' : ''}`,
          disabled: !open,
          'aria-label': [`${t.level} ${index + 1}`, state].filter(Boolean).join(', '),
          onclick: () => this.choose({ kind: 'level', index }),
        },
        h('span', {}, String(index + 1)),
        result ? icon(result.clean ? 'star' : 'check') : open ? null : icon('lock'),
      );
    };
    const chapters = CHAPTERS.map(({ start }, i) => {
      const end = CHAPTERS[i + 1]?.start ?? LEVEL_COUNT;
      return h(
        'section',
        { class: 'chapter' },
        h('h2', {}, t.chapters[i]!),
        h('div', { class: 'levels-grid' }, ...Array.from({ length: end - start }, (_, n) => node(start + n))),
      );
    });
    const page = h(
      'main',
      { class: 'screen page' },
      h(
        'div',
        { class: 'bar' },
        h('button', { class: 'icon-button', 'aria-label': t.back, onclick: () => this.showHome() }, icon('back')),
        h('h1', {}, t.journey),
        h('span', { class: 'tally' }, `${doneCount(progress)}/${LEVEL_COUNT}`),
      ),
      h('div', { class: 'scroll' }, ...chapters, h('p', { class: 'hint' }, t.moreSoon)),
    );
    this.show('levels', page);
    page.querySelector('.level.next')?.scrollIntoView({ block: 'center' });
  }

  private choose(mode: Mode): void {
    const t = this.text;
    const { session } = this;
    if (!session?.isInProgress) this.startGame(mode);
    else if (session.mode.kind === mode.kind && session.mode.index === mode.index && mode.kind === 'level') this.resumeGame();
    else this.confirm(t.otherAsk, t.otherHint, t.yes, () => this.startGame(mode), () => this.dismissSheet());
  }

  private startGame(mode: Mode): void {
    if (mode.kind === 'free' && this.free.last !== mode.tier) this.saveFree({ ...this.free, last: mode.tier });
    this.session = Session.start(mode, this.platform.createId(), this.platform.clock);
    this.view = freshView();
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
    const next: Mode | null = mode.kind === 'level' && mode.index + 1 >= LEVEL_COUNT ? null : { ...mode, index: mode.index + 1 };
    const screen = new GameScreen(session, this.view, this.text, this.settings, this.isCalm, next !== null, {
      back: () => this.leaveGame(),
      pause: () => this.openPause(),
      changed: () => this.gameChanged(),
      cue: (cue) => this.cue(cue),
      next: () => (next ? this.startGame(next) : this.showLevels()),
      again: () => this.startGame(mode),
      watchAd: (prize) => this.watchAd(prize),
    });
    this.show('game', screen.element);
    this.gameScreen = screen;
    screen.layout();
    session.resume();
  }

  private gameChanged(): void {
    const { session } = this;
    if (session?.status === 'won') {
      const { mode, isClean } = session;
      const ms = Math.round(session.elapsedMs);
      if (mode.kind === 'free') {
        this.saveFree(recordFree(this.free, mode.tier, mode.index, ms, isClean));
      } else {
        this.progress = recordLevel(this.progress, mode.index, ms, isClean);
        this.writer.write('progress', JSON.stringify(this.progress));
      }
    }
    this.saveGame();
  }

  /** Пока ролик на экране, партия стоит: ни время, ни ходы не идут. */
  private async watchAd(prize: Prize): Promise<RewardResult> {
    const { session, gameScreen } = this;
    session?.pause();
    gameScreen?.cover(true);
    this.saveGame();
    const result = await askReward(this.rewards, prize);
    gameScreen?.cover(false);
    session?.resume();
    return result;
  }

  private showTestAd(on: RewardEvents): void {
    const t = this.text;
    let left = AD_SECONDS;
    const count = h('p', { class: 'ad-count', role: 'timer' }, String(left));
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      left--;
      count.textContent = left > 0 ? String(left) : '✓';
      if (left > 0) return;
      window.clearInterval(timer);
      reward.disabled = false;
    }, 1000);
    const end = (...events: (keyof RewardEvents)[]) => {
      window.clearInterval(timer);
      this.dismissSheet();
      for (const event of events) on[event]();
    };
    const reward = h('button', { class: 'button primary', disabled: true, onclick: () => end('earned', 'closed') }, t.adReward);
    this.openSheet(
      t.adTitle,
      () => end('closed'),
      h('p', { class: 'hint' }, t.adHint),
      count,
      h(
        'div',
        { class: 'menu' },
        reward,
        h('button', { class: 'button quiet', onclick: () => end('closed') }, t.adSkip),
        h('button', { class: 'button quiet', onclick: () => end('unavailable') }, t.adNone),
      ),
    );
  }

  private leaveGame(): void {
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
    this.gameScreen?.cover(false);
    this.session?.resume();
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
    const toggle = (name: Toggle) => {
      const input = h('input', { type: 'checkbox', name, onchange: () => this.change({ [name]: input.checked }) });
      input.checked = settings[name];
      return h('label', { class: 'option' }, h('span', {}, t[name]), input);
    };
    const choice = <K extends 'theme' | 'hold' | 'language'>(name: K, label: string, options: readonly (readonly [Settings[K], string])[]) => {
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
        toggle('vibration'),
        toggle('showTimer'),
        toggle('highlight'),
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
    this.applyLook();
    const scroll = this.sheet?.element.querySelector('.panel')?.scrollTop ?? 0;
    this.redraw();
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
      ),
      h('button', { class: 'button primary', onclick: () => this.dismissSheet() }, t.close),
    );
  }

  // События телефона

  private handleHide(): void {
    this.platform.feedback.suspend();
    // На других экранах партия уже записана, лишняя запись могла бы её только испортить.
    if (this.screen !== 'game' || !this.session) return;
    if (!this.session.isFinished && !this.sheet) this.openPause();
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
  }
}
