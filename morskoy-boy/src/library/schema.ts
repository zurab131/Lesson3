export const SCHEMA_VERSION = 1;
export const STORES = ['android', 'ios', 'appgallery'] as const;
export type Store = (typeof STORES)[number];
export const CATEGORIES = ['logic', 'numbers'] as const;
export const ICONS = ['mines', 'balls', 'sudoku', 'ten', 'sea'] as const;
export type GameIcon = (typeof ICONS)[number];
export type Localized = Readonly<Record<'ru' | 'en', string>>;

export interface GameCard {
  readonly gameId: string;
  readonly title: Localized;
  readonly description: Localized;
  readonly categories: readonly (typeof CATEGORIES)[number][];
  /** Рисунок внутри приложения, не ссылка. */
  readonly icon: GameIcon;
  readonly status: 'soon' | 'published';
  /** Только проверенные страницы официальных магазинов. */
  readonly stores: Readonly<Partial<Record<Store, string>>>;
  readonly publishedAt: string | null;
}
export interface Manifest {
  readonly schemaVersion: number;
  readonly catalogVersion: string;
  readonly games: readonly GameCard[];
}

/** Настоящие страницы игр: другой адрес того же магазина не подходит. */
const PAGES: Record<Store, (url: URL) => boolean> = {
  android: (url) => url.host === 'play.google.com' && url.pathname === '/store/apps/details' && /^[\w.]+$/.test(url.searchParams.get('id') ?? ''),
  ios: (url) => url.host === 'apps.apple.com' && /\/id\d+$/.test(url.pathname),
  appgallery: (url) => url.host === 'appgallery.huawei.com' && /^\/app\/C\d+$/.test(url.pathname),
};

export function isStorePage(store: Store, address: unknown): address is string {
  if (typeof address !== 'string') return false;
  try {
    const url = new URL(address);
    return url.protocol === 'https:' && !url.username && !url.password && PAGES[store](url);
  } catch {
    return false;
  }
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isLocalized = (v: unknown): v is Localized => {
  const { ru, en } = (v ?? {}) as Record<string, unknown>;
  return isText(ru) && isText(en);
};

/** Что не так с карточкой. Пусто — всё верно. */
function faultsOf(raw: unknown): string[] {
  const card = (raw ?? {}) as Record<string, unknown>;
  const faults: string[] = [];
  if (!/^G\d{3}$/.test(String(card.gameId))) faults.push('gameId');
  if (!isLocalized(card.title)) faults.push('title');
  if (!isLocalized(card.description)) faults.push('description');
  if (!Array.isArray(card.categories) || !card.categories.length || !card.categories.every((c) => CATEGORIES.includes(c))) faults.push('categories');
  if (!ICONS.includes(card.icon as GameIcon)) faults.push('icon');
  const stores = Object.entries((card.stores ?? {}) as Record<string, unknown>);
  if (!stores.every(([name, url]) => STORES.includes(name as Store) && isStorePage(name as Store, url))) faults.push('stores');
  if (card.status === 'published') {
    if (!stores.length) faults.push('published without a store');
    if (typeof card.publishedAt !== 'string' || Number.isNaN(Date.parse(card.publishedAt))) faults.push('publishedAt');
  } else if (card.status !== 'soon') faults.push('status');
  else if (stores.length || card.publishedAt !== null) faults.push('soon with a store');
  return faults;
}

/** Все ошибки списка игр. Проверяется тестами и при показе полки. */
export function manifestFaults(raw: unknown): string[] {
  const { schemaVersion, catalogVersion, games } = (raw ?? {}) as Record<string, unknown>;
  if (schemaVersion !== SCHEMA_VERSION) return ['schemaVersion'];
  if (!isText(catalogVersion)) return ['catalogVersion'];
  if (!Array.isArray(games)) return ['games'];
  const ids = games.map((game: Partial<GameCard> | null) => game?.gameId);
  return [
    ...games.flatMap((game, i) => faultsOf(game).map((fault) => `${ids[i] ?? i}: ${fault}`)),
    ...(new Set(ids).size === ids.length ? [] : ['duplicate gameId']),
  ];
}

/** Страница магазина для кнопки. null — кнопки нет, игра «Скоро». */
export function storeLink(card: GameCard, store: Store): string | null {
  const url = card.stores[store];
  return card.status === 'published' && isStorePage(store, url) ? url : null;
}
