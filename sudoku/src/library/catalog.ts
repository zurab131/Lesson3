/**
 * Каталог «Библиотеки GRIDMORO»: типы, проверка и отбор карточек. Правило: G-CELL-R01 v1.0.
 * Одинаков во всех играх линейки. Ничего не берёт из самой игры и не обращается к сети.
 */
export type Store = 'android' | 'ios' | 'appgallery';
export type Status = 'coming_soon' | 'published';
export type Words = { ru: string; en: string };

export interface CatalogGame {
  /** Номер игры, например g001. Не меняется никогда. */
  gameId: string;
  title: Words;
  description: Words;
  categories: string[];
  /** Имена файлов в папке assets. */
  icon: string;
  screenshot: string;
  status: Status;
  /** Только проверенные страницы уже вышедшей игры. */
  stores: Partial<Record<Store, string>>;
  /**
   * Папка на Google Диске с последней пробной сборкой, пока игра не вышла. Ссылка на папку постоянна:
   * новую версию кладут внутрь, каталог при этом не меняется.
   */
  trial?: string;
  /** День выхода, ГГГГ-ММ-ДД. */
  publishedAt?: string;
}

export interface Catalog {
  schemaVersion: 1;
  /** Растёт с каждой релизной волной. */
  catalogVersion: number;
  games: CatalogGame[];
}

const STORES: readonly Store[] = ['android', 'ios', 'appgallery'];
const PAGES: Record<Store, RegExp> = {
  android: /^https:\/\/play\.google\.com\/store\/apps\/details\?id=[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$/,
  ios: /^https:\/\/apps\.apple\.com\/([a-z]{2}\/)?app\/([\w-]+\/)?id\d+$/,
  appgallery: /^https:\/\/appgallery\.huawei\.com\/app\/C\d+$/,
};

/** Только страница игры в официальном магазине. Пробное имя пакета (.dev) выпущенной игрой не считается. */
export function isStoreUrl(store: Store, url: unknown): url is string {
  return typeof url === 'string' && PAGES[store].test(url) && !url.endsWith('.dev');
}

/** Только папка Google Диска. Прямые файлы и чужие адреса не проходят. */
export const isTrialUrl = (url: unknown): url is string => typeof url === 'string' && /^https:\/\/drive\.google\.com\/drive\/folders\/[\w-]{20,}$/.test(url) && !/\s/.test(url);

/** Список ошибок каталога; пустой — всё в порядке. */
export function catalogErrors(raw: unknown): string[] {
  const errors: string[] = [];
  const c = raw as Partial<Catalog> | null;
  if (c?.schemaVersion !== 1) errors.push('schemaVersion должен быть 1');
  if (!Number.isSafeInteger(c?.catalogVersion) || c!.catalogVersion! < 1) errors.push('catalogVersion должен быть целым числом от 1');
  if (!Array.isArray(c?.games) || c.games.length === 0) return [...errors, 'нет ни одной игры'];
  const ids = new Set<string>();
  for (const g of c.games) {
    const bad = (what: string) => errors.push(`${g?.gameId ?? '?'}: ${what}`);
    if (!/^g\d{3}$/.test(g?.gameId ?? '')) { bad('неверный gameId'); continue; }
    if (ids.has(g.gameId)) bad('номер повторяется');
    ids.add(g.gameId);
    for (const field of ['title', 'description'] as const) {
      for (const language of ['ru', 'en'] as const) if (!g[field]?.[language]?.trim()) bad(`нет ${field}.${language}`);
    }
    if (!Array.isArray(g.categories) || g.categories.length === 0) bad('нет categories');
    for (const field of ['icon', 'screenshot'] as const) if (!/^[\w-]+\.webp$/.test(g[field] ?? '')) bad(`${field}: нужен локальный файл .webp`);
    const stores = Object.entries(g.stores ?? {});
    for (const [store, url] of stores) {
      if (!STORES.includes(store as Store) || !isStoreUrl(store as Store, url)) bad(`${store}: не страница официального магазина`);
    }
    if (g.trial !== undefined && !isTrialUrl(g.trial)) bad('trial: нужна папка Google Диска');
    if (g.status === 'published') {
      if (g.trial) bad('игра вышла: пробную ссылку надо убрать');
      if (stores.length === 0) bad('игра вышла, но ссылки нет');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(g.publishedAt ?? '')) bad('нет дня выхода publishedAt');
    } else if (g.status === 'coming_soon') {
      if (stores.length > 0 || g.publishedAt) bad('игра не вышла: ссылки и даты быть не должно');
    } else bad('неизвестный status');
  }
  return errors;
}

export interface Card {
  game: CatalogGame;
  state: 'here' | 'soon' | 'store' | 'trial';
  /** Есть только у state: 'store' и 'trial'. */
  url?: string;
}

/**
 * Что стоит на полке. Своя игра видна всегда. Ещё не вышедшие показывает только пробная сборка:
 * с кнопкой скачивания, если сборка есть на Диске, иначе «Скоро».
 * Вышедшие — только там, где для этого магазина есть проверенная ссылка.
 */
export function shelf(catalog: Catalog, current: string, store: Store, testBuild: boolean): Card[] {
  const cards: Card[] = [];
  for (const game of catalog.games) {
    const url = game.stores[store];
    if (game.gameId === current) cards.push({ game, state: 'here' });
    else if (game.status === 'published' && isStoreUrl(store, url)) cards.push({ game, state: 'store', url });
    else if (game.status === 'coming_soon' && testBuild) {
      // Сборки на Диске — для Android. В магазинную сборку пробные ссылки не попадают никогда.
      cards.push(store === 'android' && isTrialUrl(game.trial) ? { game, state: 'trial', url: game.trial } : { game, state: 'soon' });
    }
  }
  return cards;
}
