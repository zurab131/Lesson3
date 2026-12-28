import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { dictionaries, fill } from '../../src/i18n';
import { CHAPTERS, TIER_COUNT } from '../../src/levels';

const css = readFileSync('src/ui/styles.css', 'utf8');
const variables = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
};
const light = variables(':root');
const themes = {
  light,
  dark: { ...light, ...variables("[data-theme='dark']") },
  soft: { ...light, ...variables("[data-theme='soft']") },
  contrast: { ...light, ...variables("[data-theme='contrast']") },
};
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

it.each(Object.entries(themes))('оформление %s: цифры и тексты контрастны не ниже 4,5:1', (theme, color) => {
  const pairs: [string, string][] = [
    ...['cell-bg', 'mate'].map((back): [string, string] => ['digit', back]),
    ...['wall', 'panel', 'cell-bg'].map((back): [string, string] => ['ink', back]),
    ...['wall', 'panel'].map((back): [string, string] => ['quiet', back]),
    ['quiet', 'cell-bg'],
    ['panel', 'ink'],
    ['ink', 'sheet'],
    ['accent', 'cell-bg'],
    ['accent', 'wall'],
    ['accent', 'panel'],
    ['on-primary', 'primary'],
    ['on-primary', 'primary-deep'],
    ['on-amber', 'amber'],
    ['on-amber', 'selected'],
    ['on-locked', 'locked'],
  ];
  for (const [text, back] of pairs) {
    expect(contrast(color[text]!, color[back]!), `${theme}: ${text} на ${back}`).toBeGreaterThan(4.5);
  }
});

it('тексты двух языков совпадают по составу, каждая глава и трудность названы', () => {
  const { ru, en } = dictionaries;
  expect(Object.keys(en)).toEqual(Object.keys(ru));
  expect(JSON.stringify(en)).not.toMatch(/[а-яё]/i);
  const marks = (text: string) => text.split('%').length;
  for (const key of ['whyEqual', 'whyTen', 'added'] as const) expect(marks(en[key])).toBe(marks(ru[key]));
  for (const t of [ru, en]) {
    expect(t.pictureNote.split('%')).toHaveLength(3);
    expect(t.chapters).toHaveLength(CHAPTERS.length);
    expect([t.tiers.length, t.tierHints.length]).toEqual([TIER_COUNT, TIER_COUNT]);
  }
  expect([fill(ru.whyTen, 3, 7), fill(ru.whyEqual, 4)]).toEqual(['3 и 7 вместе дают 10.', '4 и 4 — одинаковые.']);
});

it('в стилях нет того, чего не знает Chrome 80', () => {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  expect(plain).not.toMatch(/(^|[\s;{])(inset|gap|aspect-ratio)\s*:|\d(dvh|svh|lvh)|:has\(|color-mix|@layer/);
});
