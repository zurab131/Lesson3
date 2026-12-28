import { iconSvg, logoSvg } from './brand';
import { h } from './dom';

/** Сколько стоит заставка: правило владельца для всех игр серии, примерно 2 секунды. */
const TOTAL_MS = 2000;

function drawing(className: string, svg: string): HTMLElement {
  const box = h('div', { class: className });
  // Строка собрана нашим кодом из постоянных чисел, чужого текста в ней нет.
  box.innerHTML = svg;
  return box;
}

/**
 * Заставка по канону GRIDMORO: знак студии уступает место значку и имени игры.
 * Касание убирает её сразу и до игры под ней не доходит. При «Меньше движения» знак просто показан и убран.
 */
export function showSplash(name: string, onDark: boolean, calm: boolean): void {
  const splash = h(
    'div',
    { class: `splash ${onDark ? 'on-dark' : 'on-light'}${calm ? ' still' : ''}`, 'aria-hidden': 'true' },
    h('div', { class: 'splash-game' }, drawing('splash-icon', iconSvg()), h('strong', {}, name)),
    drawing('splash-logo', logoSvg(onDark)),
  );
  document.body.append(splash);
  window.setTimeout(() => splash.remove(), TOTAL_MS);
  // Именно click: он достаётся заставке целиком и до кнопки под ней не доходит.
  splash.addEventListener('click', () => splash.remove());
}
