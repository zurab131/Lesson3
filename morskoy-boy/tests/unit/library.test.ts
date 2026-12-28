import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MANIFEST } from '../../src/library/manifest';
import { isStorePage, manifestFaults, storeLink, type GameCard } from '../../src/library/schema';

const android = 'https://play.google.com/store/apps/details?id=com.example.game';
const published: GameCard = { ...MANIFEST.games[0]!, status: 'published', stores: { android }, publishedAt: '2027-01-15' };

describe('полка «Библиотека GRIDMORO» (R01)', () => {
  it('список игр верен: пять игр, номера не повторяются, оба языка на месте', () => {
    expect(manifestFaults(MANIFEST)).toEqual([]);
    expect(MANIFEST.games.map((g) => g.gameId)).toEqual(['G001', 'G002', 'G003', 'G004', 'G005']);
    for (const { title, description } of MANIFEST.games) expect(`${title.en} ${description.en}`).not.toMatch(/[а-яё]/i);
  });

  it('ни одна игра ещё не вышла, поэтому кнопок магазина нет', () => {
    for (const game of MANIFEST.games) expect([game.status, storeLink(game, 'android')]).toEqual(['soon', null]);
  });

  it('кнопку получает только вышедшая игра с настоящей страницей магазина', () => {
    expect(storeLink(published, 'android')).toBe(android);
    expect(storeLink(published, 'ios')).toBeNull();
    expect(storeLink({ ...published, status: 'soon' }, 'android')).toBeNull();
    expect(storeLink({ ...published, stores: { android: 'https://evil.example/store' } }, 'android')).toBeNull();
  });

  it('чужие и опасные адреса не проходят', () => {
    expect(isStorePage('ios', 'https://apps.apple.com/app/some-game/id123456')).toBe(true);
    expect(isStorePage('appgallery', 'https://appgallery.huawei.com/app/C123456')).toBe(true);
    for (const url of [
      'http://play.google.com/store/apps/details?id=com.a', 'https://play.google.com.evil.example/store/apps/details?id=com.a',
      'https://user:x@play.google.com/store/apps/details?id=com.a', 'https://play.google.com/store/apps/details', 'https://play.google.com/store/search?q=x',
      'javascript:alert(1)', 'market://details?id=com.a', '', null, 5,
    ]) expect(isStorePage('android', url), String(url)).toBe(false);
  });

  it('ошибки в списке находятся', () => {
    const change = (part: Partial<Record<keyof GameCard, unknown>>) => ({ ...MANIFEST, games: [{ ...published, ...part }] });
    expect(manifestFaults(change({}))).toEqual([]);
    for (const part of [
      { gameId: 'X' }, { title: { ru: 'а' } }, { description: { ru: '', en: 'b' } }, { categories: [] }, { categories: ['x'] }, { icon: 'https://x' },
      { status: 'out' }, { stores: {} }, { stores: { android: 'http://x' } }, { stores: { rustore: android } }, { publishedAt: null }, { status: 'soon' },
    ]) expect(manifestFaults(change(part)), JSON.stringify(part)).not.toEqual([]);
    expect(manifestFaults({ ...MANIFEST, schemaVersion: 2 })).toEqual(['schemaVersion']);
    expect(manifestFaults({ ...MANIFEST, games: [published, published] })).toEqual(['duplicate gameId']);
    expect(manifestFaults(null)).toEqual(['schemaVersion']);
  });

  it('полка не зависит от правил и сохранений игры и не ходит в сеть', () => {
    for (const file of readdirSync('src/library')) {
      const code = readFileSync(`src/library/${file}`, 'utf8');
      expect(code, file).not.toMatch(/from '\.\.\/(engine|state|net|platform)/);
      expect(code, file).not.toMatch(/fetch\(|XMLHttpRequest|WebSocket/);
    }
  });
});
