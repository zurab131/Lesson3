import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cellName, dictionaries, fill } from '../../src/i18n';
import { LEVELS } from '../../src/engine/robot';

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

it.each(Object.entries(themes))('оформление %s: тексты контрастны не ниже 4,5:1', (theme, color) => {
  const pairs: [string, string][] = [
    ...['wall', 'panel', 'cell-bg'].map((back): [string, string] => ['ink', back]),
    ...['wall', 'panel'].map((back): [string, string] => ['quiet', back]),
    ['accent', 'wall'],
    ['accent', 'panel'],
    ['on-primary', 'primary'],
    ['on-primary', 'primary-deep'],
    ['on-amber', 'amber'],
    ['on-locked', 'locked'],
    ['bad', 'wall'],
  ];
  for (const [text, back] of pairs) {
    expect(contrast(color[text]!, color[back]!), `${theme}: ${text} на ${back}`).toBeGreaterThan(4.5);
  }
});

it.each(Object.entries(themes))('оформление %s: корабли, отметки и попадания видны на воде не хуже 3:1', (theme, color) => {
  const pairs = [['drop', 'sea'], ['drop', 'known'], ['fire', 'sea'], ['on-fire', 'fire']];
  // Корабль отделяет от воды либо корпус, либо его край.
  expect(Math.max(contrast(color.hull!, color.sea!), contrast(color['hull-edge']!, color.sea!)), theme).toBeGreaterThan(3);
  for (const [mark, back] of pairs) expect(contrast(color[mark!]!, color[back!]!), `${theme}: ${mark} на ${back}`).toBeGreaterThan(3);
});

/** Все тексты словаря с их местом. */
const lines = (value: unknown, path = ''): [string, string][] =>
  typeof value === 'string' ? [[path, value]] : Object.entries(value as object).flatMap(([key, v]) => lines(v, `${path}/${key}`));

it('тексты двух языков совпадают по составу и пропускам', () => {
  const [ru, en] = [lines(dictionaries.ru), lines(dictionaries.en)];
  expect(en.map(([path]) => path)).toEqual(ru.map(([path]) => path));
  expect(JSON.stringify(en)).not.toMatch(/[а-яё]/i);
  ru.forEach(([path, text], i) => {
    expect(text, path).not.toBe('');
    expect(en[i]![1].split('%').length, path).toBe(text.split('%').length);
  });
  for (const t of [dictionaries.ru, dictionaries.en]) {
    expect([t.tiers.length, t.tierHints.length, t.letters.length]).toEqual([LEVELS.length, LEVELS.length, 10]);
    expect([cellName(t, 0), cellName(t, 99)]).toEqual([`${t.letters[0]}‑1`, `${t.letters[9]}‑10`]);
    expect(fill(t.invite, '123456')).toContain('123456');
  }
});

it('в стилях нет того, чего не знает Chrome 80', () => {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
  expect(plain).not.toMatch(/(^|[\s;{])(inset|gap|aspect-ratio)\s*:|\d(dvh|svh|lvh)|:has\(|color-mix|@layer/);
});
