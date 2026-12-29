import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PALETTES } from '../../src/ui/palette';

const css = readFileSync('src/ui/styles.css', 'utf8');
const variables = (selector: string) => {
  const start = css.indexOf(`${selector} {`);
  const block = css.slice(start, css.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
};
const base = variables(':root');
const themes = {
  dark: base,
  light: { ...base, ...variables("[data-theme='light']") },
  soft: { ...base, ...variables("[data-theme='soft']") },
  contrast: { ...base, ...variables("[data-theme='contrast']") },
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
    ...['page', 'case-light', 'sheet'].map((back): [string, string] => ['ink', back]),
    ...['page', 'sheet', 'case-light'].map((back): [string, string] => ['ink-soft', back]),
    ['accent', 'page'], ['on-main', 'main'], ['on-amber', 'amber'], ['on-locked', 'locked'], ['on-ready', 'ready'], ['on-done', 'done'],
  ];
  for (const [text, back] of pairs) expect(contrast(color[text]!, color[back]!), `${theme}: ${text} на ${back}`).toBeGreaterThan(4.5);
});

/** Цвет в Oklab: расстояние близко к тому, что видит глаз. */
const linear = (hex: string) => [1, 3, 5].map((i) => {
  const v = parseInt(hex.slice(i, i + 2), 16) / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}) as [number, number, number];
const lab = ([r, g, b]: [number, number, number]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const distance = (a: string, b: string) => {
  const [p, q] = [lab(linear(a)), lab(linear(b))];
  return Math.hypot(...p.map((v, i) => v - q[i]!)) * 100;
};

it.each(Object.entries(PALETTES))('поле %s: линии видны на клетке, знак виден на станции, цвета различимы', (theme, p) => {
  p.lines.forEach((line, i) => {
    expect(contrast(line, p.cell), `${theme}: линия ${i} на клетке`).toBeGreaterThan(3);
    expect(contrast(line, p.sign), `${theme}: знак ${i}`).toBeGreaterThan(4.5);
    // Цвета — только помощь: у каждой станции есть ещё и свой знак. Но и сами по себе они не сливаются.
    p.lines.slice(i + 1).forEach((other, k) => expect(distance(line, other), `${theme}: линии ${i} и ${i + 1 + k}`).toBeGreaterThan(6));
  });
});
