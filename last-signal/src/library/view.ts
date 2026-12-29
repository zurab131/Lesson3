import { isStoreUrl, isTrialUrl, shelf, type Card, type Catalog, type Store } from './catalog';
import './library.css';

const TEXT = {
  ru: {
    lead: 'Игры с характером. Все работают без интернета.',
    tap: 'Нажмите на игру, чтобы скачать её.',
    here: 'Вы здесь',
    soon: 'Скоро',
    get: { android: 'Открыть в Google Play', ios: 'Открыть в App Store', appgallery: 'Открыть в AppGallery' },
    trial: 'Скачать',
    trialHint: 'Пробная версия. Откроется Google Диск: выберите файл .apk, скачайте и установите.',
    about: 'об игре',
    offline: 'Чтобы скачать игру, нужен интернет.',
    shot: 'Снимок поля',
  },
  en: {
    lead: 'Games with character. All of them play offline.',
    tap: 'Tap a game to download it.',
    here: 'You are here',
    soon: 'Coming soon',
    get: { android: 'Open in Google Play', ios: 'Open in the App Store', appgallery: 'Open in AppGallery' },
    trial: 'Download',
    trialHint: 'Trial version. Google Drive will open: choose the .apk file, download and install it.',
    about: 'about the game',
    offline: 'You need the internet to download the game.',
    shot: 'Board screenshot',
  },
} as const;

const files = import.meta.glob<string>('./assets/*.webp', { eager: true, query: '?url', import: 'default' });
const file = (name: string): string => files[`./assets/${name}`] ?? '';

export interface LibraryOptions {
  catalog: Catalog;
  /** Номер игры, в которой открыта полка. */
  current: string;
  language: 'ru' | 'en';
  store: Store;
  testBuild: boolean;
  /** Прокручивать без плавности. */
  still: boolean;
  /** Класс кнопки, принятый в игре. */
  button: string;
  /** Открывает страницу магазина или папку со сборкой. Вызывается только после нажатия игрока. */
  open(url: string): void;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...inside);
  return element;
}

function picture(className: string, name: string, alt: string): HTMLImageElement {
  const img = make('img', className);
  img.src = file(name);
  img.alt = alt;
  img.draggable = false;
  return img;
}

/** Маленькие иконки для кнопки меню, не больше трёх. */
export function libraryIcons(o: Pick<LibraryOptions, 'catalog' | 'current' | 'store' | 'testBuild'>): HTMLElement {
  const cards = shelf(o.catalog, o.current, o.store, o.testBuild).slice(0, 3);
  return make('span', 'library-mini', ...cards.map(({ game }) => picture('', game.icon, '')));
}

/**
 * Витрина: иконки на полке, под ней карточки. Касание иконки или карточки сразу открывает место скачивания.
 * Свою игру и «Скоро» скачать нельзя: касание иконки приводит к карточке.
 */
export function libraryView(o: LibraryOptions): HTMLElement {
  const t = TEXT[o.language];
  const cards = shelf(o.catalog, o.current, o.store, o.testBuild);
  const label = ({ state }: Card) => (state === 'here' || state === 'soon' ? t[state] : '');

  const list = cards.map((card) => {
    const { game, state, url } = card;
    const title = make('h2', '', game.title[o.language]);
    title.tabIndex = -1;
    const words = make('div', 'library-words', title, make('p', '', game.description[o.language]));
    const body = make('article', `library-card ${state}`, picture('library-shot', game.screenshot, t.shot), words);
    let download: (() => boolean) | null = null;
    if (state === 'here' || state === 'soon') words.append(make('span', 'library-label', label(card)));
    else {
      const get = make('button', o.button, state === 'trial' ? t.trial : t.get[o.store]);
      if (state === 'trial') words.append(make('p', 'library-hint', t.trialHint));
      get.setAttribute('aria-label', `${get.textContent}: ${game.title[o.language]}`);
      const note = make('p', 'library-note');
      note.setAttribute('role', 'status');
      download = () => {
        note.textContent = navigator.onLine ? '' : t.offline;
        if (navigator.onLine && (isStoreUrl(o.store, url) || (state === 'trial' && isTrialUrl(url)))) o.open(url);
        return navigator.onLine;
      };
      // Касание кнопки всплывает сюда же, поэтому игра открывается один раз.
      body.addEventListener('click', download);
      body.append(get, note);
    }
    return { body, title, download };
  });

  const icons = cards.map((card, i) => {
    const name = card.game.title[o.language];
    const item = make('button', `library-item ${card.state}`, picture('library-icon', card.game.icon, ''), make('span', '', name));
    const action = card.state === 'trial' ? t.trial : card.state === 'store' ? t.get[o.store] : '';
    item.setAttribute('aria-label', action ? `${name}, ${action}` : [name, label(card), t.about].filter(Boolean).join(', '));
    item.addEventListener('click', () => {
      const { body, title, download } = list[i]!;
      // Без интернета показываем карточку: там написано, что нужно.
      if (download?.()) return;
      body.scrollIntoView({ block: 'center', behavior: o.still ? 'auto' : 'smooth' });
      for (const other of list) other.body.classList.toggle('chosen', other.body === body);
      title.focus({ preventScroll: true });
    });
    return item;
  });

  const lead = make('p', 'library-lead', t.lead);
  if (list.some((l) => l.download)) lead.append(' ', make('strong', '', t.tap));
  return make('section', 'library', lead, make('div', 'library-shelf', ...icons), ...list.map((l) => l.body));
}
