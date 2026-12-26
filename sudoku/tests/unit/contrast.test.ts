import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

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
    ...Array.from({ length: 8 }, (_, i): [string, string] => [`n${i + 1}`, 'open']),
    ...['case', 'case-light', 'sheet'].map((back): [string, string] => ['ink', back]),
    ...['case', 'sheet'].map((back): [string, string] => ['ink-soft', back]),
    ['accent', 'case'],
    ['on-terracotta', 'terracotta'],
    ['on-amber', 'amber'],
    ['on-amber', 'amber-light'],
    ['on-terracotta', 'terracotta-deep'],
    ['on-locked', 'locked'],
    ['ink', 'locked'],
    ['on-done', 'done'],
  ];
  for (const [text, back] of pairs) {
    expect(contrast(color[text]!, color[back]!), `${theme}: ${text} на ${back}`).toBeGreaterThan(4.5);
  }
});
