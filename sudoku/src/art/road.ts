import type { Theme } from '../state/settings';
import { Clay, type Tone } from './clay';

/** Точка дороги: место уровня на карте. */
export interface Stop { x: number; y: number; walked: boolean }
export interface Shelves {
  /** Полки под рядами уровней. */
  rows: readonly number[];
  /** Полки с часами над названиями глав. shift уводит часы с пути дороги. */
  clocks: readonly { y: number; shift: number }[];
}

interface Look { wall: readonly string[]; board: Tone; brass: Tone; walked: Tone; ahead: Tone; face: string; ink: string; bodies: readonly Tone[]; glow: string }
const LOOKS: Record<Exclude<Theme, 'contrast'>, Look> = {
  dark: {
    wall: ['#1b4a45', '#163c39', '#123230', '#1a3a44', '#1d3148'],
    board: ['#a9744c', '#7d4f33', '#573424'], brass: ['#ffe9b0', '#e3b25e', '#a87732'],
    walked: ['#ffe9b0', '#f2c46a', '#c9923f'], ahead: ['#5f8f86', '#47756d', '#355a54'], face: '#fff4d8', ink: '#3a2a20',
    bodies: [['#e0895a', '#b35a35', '#7e3a22'], ['#7fb0a8', '#4f857d', '#356059'], ['#c98a9a', '#9a5a70', '#6d3b50'], ['#b87a4d', '#8c5535', '#5d3523']],
    glow: '#ffd58a',
  },
  soft: {
    wall: ['#f2f7ec', '#e3f2ea', '#d9eee3', '#e6eef7', '#f5e9ef'],
    board: ['#f3dfc8', '#e2c4a6', '#c9a585'], brass: ['#fff0c4', '#ecc479', '#c2934a'],
    walked: ['#ffe9b8', '#eebf6c', '#cf9742'], ahead: ['#ffffff', '#cfe0d6', '#aac6b8'], face: '#fffdf6', ink: '#26423b',
    bodies: [['#ffc9c0', '#f0a19a', '#d17e7c'], ['#bfe3d1', '#8cc7ae', '#639f86'], ['#d9d0f2', '#b3a5dc', '#8b7cbb'], ['#ffe6b3', '#f3c77f', '#d29f55']],
    glow: '#ffffff',
  },
  light: {
    wall: ['#f5ead2', '#f0e4cb', '#ece0c6', '#e6dfc4', '#efe0c8'],
    board: ['#d7a873', '#b9824f', '#8a5a34'], brass: ['#f2cd7c', '#d9a441', '#a8742a'],
    walked: ['#d9a441', '#c9862f', '#a8742a'], ahead: ['#d6c193', '#c9b07c', '#b89d68'], face: '#fbf3e2', ink: '#2f2a24',
    bodies: [['#c46f4a', '#b5562f', '#8a3f20'], ['#5f9a94', '#3f7a78', '#2f5f5e'], ['#8f7aa0', '#75608a', '#594870'], ['#a8663f', '#8a5a34', '#6d4326']],
    glow: '#fff6d8',
  },
};

const BAND = 800;

/**
 * Карта на сто уровней очень длинная. Нарисованы только полосы рядом с экраном,
 * поэтому рисунок чёткий, а память телефона не тратится.
 */
export function roadScene(theme: Theme, width: number, height: number, stops: readonly Stop[], shelves: Shelves, scroll: Element): HTMLElement {
  const map = document.createElement('div');
  map.className = 'backdrop road';
  map.setAttribute('aria-hidden', 'true');
  map.style.height = `${height}px`;
  if (theme !== 'contrast') map.style.background = `linear-gradient(${LOOKS[theme].wall.join(', ')})`;
  const watcher = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        target.firstChild?.remove();
        if (isIntersecting) target.append(band(theme, width, height, stops, shelves, (target as HTMLElement).offsetTop));
      }
    },
    { root: scroll, rootMargin: '600px 0px' },
  );
  for (let top = 0; top < height; top += BAND) {
    const part = document.createElement('div');
    part.className = 'band';
    part.style.top = `${top}px`;
    part.style.height = `${Math.min(BAND, height - top)}px`;
    map.append(part);
    watcher.observe(part);
  }
  return map;
}

/** Рисует только то, что попадает в полосу; на стыках всё совпадает. */
function band(theme: Theme, width: number, height: number, stops: readonly Stop[], shelves: Shelves, top: number): HTMLCanvasElement {
  const p = new Clay(width, Math.min(BAND, height - top), 'scene');
  p.context.translate(0, -top);
  const near = (y: number, reach: number) => y > top - reach && y < top + BAND + reach;
  if (theme !== 'contrast') {
    const look = LOOKS[theme];
    p.context.fillStyle = p.vertical(0, height, look.wall);
    p.context.fillRect(0, top, width, BAND);
    shelves.clocks.forEach(({ y, shift }, i) => {
      if (!near(y, 220)) return;
      p.glow(width / 2, y - 24, 150, look.glow, theme === 'dark' ? 0.3 : 0.5);
      clocks(p, width / 2 + shift, y, i, shift ? 4 : 5, look);
      board(p, width / 2 - Math.min(width / 2 - 10, 150), y, Math.min(width - 20, 300), look);
    });
    for (const y of shelves.rows) if (near(y, 40)) board(p, Math.max(8, width / 2 - 224), y, Math.min(width - 16, 448), look);
  }
  const look: Pick<Look, 'walked' | 'ahead'> =
    theme === 'contrast' ? { walked: ['#8a1f08', '#8a1f08', '#8a1f08'], ahead: ['#6a6a6a', '#6a6a6a', '#6a6a6a'] } : LOOKS[theme];
  for (let i = 1; i < stops.length; i++) {
    const [from, to] = [stops[i - 1]!, stops[i]!];
    if (!near(from.y, 200) && !near(to.y, 200)) continue;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const steps = Math.max(2, Math.round(Math.hypot(dx, dy) / 13));
    for (let s = 1; s < steps; s++) p.ball(from.x + (dx * s) / steps, from.y + (dy * s) / steps, to.walked ? 4.5 : 3.5, to.walked ? look.walked : look.ahead);
  }
  return p.canvas;
}

function board(p: Clay, x: number, y: number, w: number, look: Look): void {
  p.shaded('rgba(20, 20, 10, 0.25)', 4, () => p.slab(x, y, w, 9, 3, look.board));
  for (const dx of [18, w - 24]) p.slab(x + dx, y + 8, 6, 9, 2, look.brass);
}

/** Ряд разных часов: у каждой главы свой порядок. */
function clocks(p: Clay, middle: number, y: number, seed: number, count: number, look: Look): void {
  const c = p.context;
  for (let i = 0; i < count; i++) {
    const kind = (i * 2 + seed) % 5;
    const body = look.bodies[(i + seed) % 4]!;
    const x = middle + (i - (count - 1) / 2) * 50;
    const r = kind === 1 ? 11 : 13;
    const cy = kind === 2 ? y - 40 : y - r - 4;
    if (kind === 0) p.slab(x - 17, y - 40, 34, 40, 14, body);
    else if (kind === 2) p.slab(x - 15, y - 58, 30, 58, 8, body);
    else if (kind === 3) p.slab(x - 21, y - 31, 42, 31, 6, body);
    else {
      p.ball(x, cy, r + 4, body);
      if (kind === 1) for (const dx of [-8, 8]) p.ball(x + dx, cy - 14, 4.5, look.brass);
      p.slab(x - 9, y - 4, 18, 4, 2, look.brass);
    }
    const at = kind === 0 ? y - 22 : kind === 3 ? y - 16 : cy;
    c.fillStyle = look.brass[1];
    c.beginPath();
    c.arc(x, at, r - 1, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = look.face;
    c.beginPath();
    c.arc(x, at, r - 3, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = look.ink;
    c.lineWidth = 1.6;
    c.lineCap = 'round';
    const turn = (i * 1.7 + seed) % 6.28;
    c.beginPath();
    c.moveTo(x + Math.cos(turn) * (r - 7), at + Math.sin(turn) * (r - 7));
    c.lineTo(x, at);
    c.lineTo(x + Math.cos(turn * 2 + 1) * (r - 5), at + Math.sin(turn * 2 + 1) * (r - 5));
    c.stroke();
    if (kind === 2) p.ball(x + 3, y - 12, 4.5, look.brass);
  }
}
