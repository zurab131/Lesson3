import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { catalogErrors, isStoreUrl, isTrialUrl, shelf, type Catalog } from '../../src/library/catalog';
import raw from '../../src/library/catalog.json';

const catalog = raw as Catalog;
const PLAY = 'https://play.google.com/store/apps/details?id=com.gridmoro.lines';
const copy = (): Catalog => JSON.parse(JSON.stringify(catalog));
/** Каталог, в котором «Шарики» уже вышли. */
const released = () => {
  const c = copy();
  Object.assign(c.games[1]!, { status: 'published', publishedAt: '2027-01-01', stores: { android: PLAY } });
  delete c.games[1]!.trial;
  return c;
};

test('каталог верен, все игры на месте, картинки лежат рядом', () => {
  expect(catalogErrors(catalog)).toEqual([]);
  expect(catalog.games.map((g) => g.gameId)).toEqual(['g001', 'g002', 'g003', 'g004', 'g005', 'g006', 'g007', 'g008', 'g009']);
  for (const g of catalog.games) for (const f of [g.icon, g.screenshot]) expect(existsSync(`src/library/assets/${f}`), f).toBe(true);
});

test('ни одна игра не выдаётся за вышедшую, пока ссылки нет', () => {
  expect(catalog.games.every((g) => g.status === 'coming_soon' && Object.keys(g.stores).length === 0)).toBe(true);
});

test('пробная сборка даёт скачать невышедшие, обычная показывает только себя и вышедшие', () => {
  expect(shelf(catalog, 'g001', 'android', true).map((c) => c.state)).toEqual(['here', 'trial', 'trial', 'trial', 'trial', 'trial', 'trial', 'trial', 'trial']);
  expect(shelf(catalog, 'g005', 'android', true).map((c) => c.state)).toEqual(['trial', 'trial', 'trial', 'trial', 'here', 'trial', 'trial', 'trial', 'trial']);
  expect(shelf(catalog, 'g006', 'android', true).map((c) => c.state)).toEqual(['trial', 'trial', 'trial', 'trial', 'trial', 'here', 'trial', 'trial', 'trial']);
  expect(shelf(released(), 'g001', 'android', false).map((c) => [c.game.gameId, c.state, c.url])).toEqual([
    ['g001', 'here', undefined], ['g002', 'store', PLAY],
  ]);
  expect(shelf(released(), 'g001', 'android', true)[1]!.state).toBe('store');
  // APK не ставится на iPhone, а в магазинной сборке пробных ссылок не бывает.
  expect(shelf(catalog, 'g001', 'ios', true).map((c) => c.state)).toEqual(['here', 'soon', 'soon', 'soon', 'soon', 'soon', 'soon', 'soon', 'soon']);
  expect(shelf(catalog, 'g001', 'android', false).map((c) => c.state)).toEqual(['here']);
  const without = copy();
  delete without.games[3]!.trial;
  expect(shelf(without, 'g001', 'android', true)[3]!.state).toBe('soon');
});

test('пробная ссылка — только папка Google Диска, у каждой игры своя', () => {
  const links = catalog.games.map((g) => g.trial);
  expect(links.every(isTrialUrl)).toBe(true);
  expect(new Set(links).size).toBe(links.length);
  const id = '14ywQPylJ0TQC9og_Vks9CQ5ZRHQ0Cm_D';
  for (const bad of [
    `http://drive.google.com/drive/folders/${id}`, `https://drive.google.com.evil.example/drive/folders/${id}`, `https://drive.google.com/drive/folders/${id}?x=1`,
    `https://drive.google.com/drive/folders/${id}\n`, 'https://evil.example/game.apk', '', null,
  ]) expect(isTrialUrl(bad), String(bad)).toBe(false);
});

test('пропускаются только страницы официальных магазинов', () => {
  expect(isStoreUrl('android', PLAY)).toBe(true);
  expect(isStoreUrl('ios', 'https://apps.apple.com/us/app/color-lines/id123456')).toBe(true);
  expect(isStoreUrl('appgallery', 'https://appgallery.huawei.com/app/C100200')).toBe(true);
  for (const bad of [
    `${PLAY}.dev`, `${PLAY}&url=https://evil.example`, `${PLAY}\n`, 'http://play.google.com/store/apps/details?id=com.a.b', 'https://play.google.com.evil.example/store/apps/details?id=com.a.b',
    'javascript:alert(1)', 'file:///sdcard/a.apk', 'https://evil.example/game.apk', '', null, undefined,
  ]) expect(isStoreUrl('android', bad), String(bad)).toBe(false);
});

test('проверка ловит испорченный каталог', () => {
  const broken = (change: (c: Catalog) => void) => { const c = copy(); change(c); return catalogErrors(c).length; };
  expect(catalogErrors(released())).toEqual([]);
  expect(broken((c) => { c.games[1]!.gameId = 'g001'; })).toBeGreaterThan(0);
  expect(broken((c) => { c.games[1]!.title.en = ' '; })).toBeGreaterThan(0);
  expect(broken((c) => { c.games[1]!.status = 'published'; })).toBeGreaterThan(0);
  expect(broken((c) => { c.games[1]!.stores.android = PLAY; })).toBeGreaterThan(0);
  expect(broken((c) => { c.games[1]!.icon = 'https://evil.example/a.webp'; })).toBeGreaterThan(0);
  expect(broken((c) => { c.games[1]!.trial = 'https://evil.example/a.apk'; })).toBeGreaterThan(0);
  expect(catalogErrors({ ...released(), games: released().games.map((g) => ({ ...g, trial: catalog.games[0]!.trial })) }).length).toBeGreaterThan(0);
  expect(broken((c) => { c.catalogVersion = 0; })).toBeGreaterThan(0);
  for (const junk of [null, 1, {}, { games: [null] }]) expect(catalogErrors(junk).length).toBeGreaterThan(0);
});
