import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { dictionaries } from '../../src/i18n';
import { CHAPTERS } from '../../src/levels';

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
  const cells = ['cell-bg', 'near', 'same', 'selected'];
  const pairs: [string, string][] = [
    ...['given', 'own', 'wrong'].flatMap((text) => cells.map((back): [string, string] => [text, back])),
    // Заметки бывают в любой клетке, кроме подсвеченных как «такая же цифра».
    ...['cell-bg', 'near', 'selected'].map((back): [string, string] => ['marks', back]),
    ...['wall', 'panel', 'cell-bg'].map((back): [string, string] => ['ink', back]),
    ...['wall', 'panel'].map((back): [string, string] => ['quiet', back]),
    ['accent', 'wall'],
    ['on-primary', 'primary'],
    ['on-primary', 'primary-deep'],
    ['on-amber', 'amber'],
    ['on-locked', 'locked'],
  ];
  for (const [text, back] of pairs) {
    expect(contrast(color[text]!, color[back]!), `${theme}: ${text} на ${back}`).toBeGreaterThan(4.5);
  }
});

it('тексты двух языков совпадают по составу, каждая глава названа', () => {
  const { ru, en } = dictionaries;
  expect(Object.keys(en)).toEqual(Object.keys(ru));
  expect(JSON.stringify(en)).not.toMatch(/[а-яё]/i);
  for (const t of [ru, en]) {
    expect(t.chapters).toHaveLength(CHAPTERS.length);
    for (const key of ['hintSingle', 'hintBox', 'hintRow', 'hintColumn'] as const) expect(t[key]).toContain('%');
  }
});
