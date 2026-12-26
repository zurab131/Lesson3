import { isSoft, type Theme } from '../state/settings';
import { capsule, DAY, house, openCapsule, tree } from './nature';
import { Paint } from './paint';
import { softCapsule, softHome, softJourney, softSkyline } from './soft';

/** Размер одного пикселя рисунка на экране. */
export const PIXEL = 3;
const px = (size: number) => Math.ceil(size / PIXEL);

/** Слои земли: цвет, тёмные крапины, камни. Чем глубже глава, тем холоднее. */
const SOIL = [
  ['#a87447', '#8d5c36', '#c99a68'],
  ['#8f5a3c', '#75452c', '#b58262'],
  ['#6f4a45', '#573834', '#96706a'],
  ['#4f4152', '#3d3141', '#776680'],
  ['#3f4a62', '#303a50', '#66758f'],
  ['#35586a', '#274555', '#5f8796'],
  ['#3a5a56', '#2b4744', '#66877f'],
  ['#5a4a6e', '#463857', '#86739c'],
] as const;

function soil(p: Paint, layer: number, top: number, bottom: number): void {
  const [base, dark, stone] = SOIL[layer]!;
  p.hills(top, 1.5, 11, layer * 2, base);
  const area = p.width * (bottom - top);
  for (let i = 0; i < area / 200; i++) p.rect(p.pick(0, p.width), p.pick(top + 4, bottom), p.pick(1, 4), 1, dark);
  for (let i = 0; i < area / 1100; i++) {
    const x = p.pick(2, p.width - 8);
    const y = p.pick(top + 6, bottom - 2);
    p.rect(x + 1, y, 4, 1, stone);
    p.rect(x, y + 1, 6, 2, stone);
    p.rect(x + 1, y + 3, 4, 1, dark);
  }
}

function backdrop(width: number, height: number, seed: string): Paint {
  const paint = new Paint(px(width), px(height), seed);
  paint.canvas.className = 'backdrop';
  return paint;
}

/** Главный экран. ground — высота земли, menu — где начинаются кнопки. */
export function homeScene(theme: Theme, width: number, height: number, ground: number, menu: number): HTMLCanvasElement {
  if (isSoft(theme)) return softHome(theme, width, height, ground, menu);
  const c = DAY;
  const p = backdrop(width, height, 'home');
  const middle = Math.round(p.width / 2);
  const y = px(ground);
  p.sky(y - 10, c.sky);
  p.disc(middle + 46, 12, 7, c.sun);
  p.cloud(middle - 52, y - 60, 22, '#fff6e0');
  p.cloud(middle + 24, y - 50, 18, '#fff6e0');
  p.hills(y - 26, 5, 14, 0, c.far);
  p.hills(y - 14, 4, 19, 2, c.near);
  p.hills(y - 1, 1, 30, 1, c.grass);
  tree(p, middle - 43, y + 1, 9, c);
  tree(p, middle + 44, y + 2, 11, c);
  if (p.width > 180) {
    tree(p, middle - 78, y + 2, 12, c);
    tree(p, middle + 82, y + 1, 8, c);
  }
  house(p, middle - 13, y + 1, c);
  for (let x = 0; x < p.width; x += 2) p.rect(x, y + 3 + ((x * 7) % 3), 2, 3, c.grassDark);
  const depth = (p.height - y) / 4;
  for (let i = 0; i < 4; i++) soil(p, i, y + 7 + depth * i, y + 7 + depth * (i + 1));
  const chest = Math.round((y + 7 + px(menu)) / 2) - 9;
  capsule(p, middle - 20, chest);
  p.rect(middle - 22, chest + 18, 44, 1, SOIL[1][1]);
  return p.canvas;
}

export interface Trail {
  x: number;
  y: number;
  /** Отрезок до этой точки уже пройден. */
  walked: boolean;
}

/** Карта: путь вниз сквозь слои земли или мягкое небо. */
export function journeyScene(theme: Theme, width: number, height: number, layers: readonly number[], trail: readonly Trail[], scroll: Element): HTMLElement {
  if (isSoft(theme)) return softJourney(theme, width, height, trail, scroll);
  const p = backdrop(width, height, 'journey');
  layers.forEach((top, i) => soil(p, i, px(top) - (i ? 0 : 4), px(layers[i + 1] ?? height)));
  for (let i = 1; i < trail.length; i++) {
    const [from, to] = [trail[i - 1]!, trail[i]!];
    const [dx, dy] = [(to.x - from.x) / PIXEL, (to.y - from.y) / PIXEL];
    const length = Math.hypot(dx, dy);
    for (let d = 0; d < length; d += 5) {
      const x = from.x / PIXEL + (dx * d) / length;
      const y = from.y / PIXEL + (dy * d) / length;
      p.rect(x - 2, y - 2, 4, 4, to.walked ? '#f0d9a8' : '#4c332c');
    }
  }
  return p.canvas;
}

/** Полоска неба над полем. */
export function skyline(theme: Theme, width: number, height: number): HTMLCanvasElement {
  if (isSoft(theme)) return softSkyline(theme, width, height);
  const p = backdrop(width, height, 'skyline');
  p.sky(p.height, DAY.sky.slice(0, 3));
  p.hills(p.height - 10, 3, 14, 0, '#b7d8b4');
  p.hills(p.height - 3, 1, 20, 0, '#efe4c9');
  return p.canvas;
}

/** Открытая капсула со светом. */
export function capsuleArt(theme: Theme): HTMLCanvasElement {
  if (isSoft(theme)) return softCapsule(theme);
  const p = new Paint(72, 56, 'capsule');
  if (theme !== 'contrast') {
    for (let y = 0; y < 38; y++) {
      const half = 16 + (38 - y) * 0.5;
      for (let x = Math.ceil(36 - half); x < 36 + half; x++) if ((x + y) % 2 === 0) p.rect(x, y, 1, 1, '#e9b45a');
    }
  }
  openCapsule(p, 16, 25);
  p.canvas.className = 'capsule-art';
  return p.canvas;
}
