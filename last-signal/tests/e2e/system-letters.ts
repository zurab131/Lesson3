import type { Page } from '@playwright/test';

/**
 * Крупный системный шрифт, как в WebView на Android: растут только буквы, в том числе ограниченные
 * шириной экрана, а ширины и отступы в rem остаются прежними. Увеличение корня такое не показывает.
 */
export const letters = (page: Page, zoom: number) => page.evaluate((k) => {
  const known = window as unknown as { sizes?: [CSSStyleDeclaration, string][]; base?: HTMLStyleElement };
  if (!known.sizes) {
    const sizes: [CSSStyleDeclaration, string][] = [];
    const walk = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule && /\d/.test(rule.style.fontSize)) sizes.push([rule.style, rule.style.fontSize]);
        if ('cssRules' in rule) walk(rule.cssRules as CSSRuleList);
      }
    };
    for (const sheet of document.styleSheets) walk(sheet.cssRules);
    known.sizes = sizes;
    known.base = document.head.appendChild(document.createElement('style'));
  }
  for (const [style, size] of known.sizes) {
    style.fontSize = size.replace(/(\d*\.?\d+)(px|vw|rem)/g, (_, n: string, unit: string) => `${Number(n) * k}${unit}`);
  }
  known.base!.textContent = `body { font-size: ${k}rem }`;
  dispatchEvent(new Event('resize'));
  return known.sizes.length;
}, zoom);
