import { iconSvg } from '../ui/brand';
import { BOLD } from '../ui/glyphs';
import type { GameIcon } from './schema';

/** Значки полки нарисованы кодом и лежат внутри игры: сеть для них не нужна. */
const svg = (back: string, body: string) => `<svg viewBox="0 0 96 96" aria-hidden="true"><rect width="96" height="96" fill="${back}"/>${body}</svg>`;
const digit = (n: number, x: number, y: number, size: number, color: string) =>
  `<path transform="translate(${x} ${y}) scale(${size / 24})" fill="${color}" d="${BOLD[n - 1]}"/>`;

const PICTURES: Record<GameIcon, () => string> = {
  mines: () =>
    svg('#4A4F96', '<rect x="20" y="20" width="56" height="56" rx="12" fill="#F7F1E5"/><path d="M42 66V32" stroke="#183630" stroke-width="5" stroke-linecap="round"/><path d="M44 31L64 40L44 49Z" fill="#F38465"/><path d="M34 67H54" stroke="#183630" stroke-width="5" stroke-linecap="round"/>'),
  balls: () => svg('#2F6F73', '<circle cx="28" cy="66" r="13" fill="#F38465"/><circle cx="48" cy="48" r="13" fill="#FFD1A4"/><circle cx="68" cy="30" r="13" fill="#F7F1E5"/>'),
  sudoku: () => {
    const tiles = Array.from({ length: 9 }, (_, i) => `<rect x="${17 + (i % 3) * 21.5}" y="${17 + Math.floor(i / 3) * 21.5}" width="19" height="19" rx="4" fill="#F7F1E5"/>`);
    return svg('#376A9B', `${tiles.join('')}${digit(3, 19.5, 19.5, 14, '#183630')}${digit(5, 41, 41, 14, '#183630')}${digit(7, 62.5, 62.5, 14, '#183630')}`);
  },
  ten: () =>
    svg('#8E3A50', `<rect x="20" y="20" width="56" height="56" rx="12" fill="#F7F1E5"/>${digit(3, 27, 37, 20, '#8E3A50')}${digit(7, 48, 38, 20, '#8E3A50')}<path d="M26 50Q48 26 70 46Q72 66 48 66Q26 66 26 50Z" fill="none" stroke="#F38465" stroke-width="4"/>`),
  sea: iconSvg,
};

export function gameIcon(name: GameIcon): HTMLElement {
  const box = document.createElement('div');
  box.className = 'shelf-icon';
  // Строка собрана нашим кодом из постоянных чисел, чужого текста в ней нет.
  box.innerHTML = PICTURES[name]();
  return box;
}
