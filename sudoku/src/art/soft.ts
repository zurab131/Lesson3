import { createRandom, randomBelow } from '../engine/prng';
import type { Trail } from './scenes';

/** Мягкие объёмные сцены: матовые шары и подушки со светом сверху слева. Рисуются кодом. */
export type SoftTheme = 'dark' | 'soft';
/** Свет, основной цвет, тень. */
type Tone = readonly [string, string, string];

const NIGHT = {
  sky: ['#141a40', '#2a2f72', '#5b4590', '#95609c'],
  far: ['#5c5a9e', '#434589', '#333672'],
  near: ['#4a5796', '#333f7c', '#262f63'],
  grass: ['#3f7a86', '#2a5b70', '#1f4259'],
  soil: ['#2b2f6b', '#222658', '#16244c'],
  leaf: ['#5aa79f', '#35777f', '#214f63'],
  bloom: ['#9a86d8', '#6d5bb4', '#483c86'],
  trunk: ['#8a6a8a', '#654b70', '#463353'],
  wall: ['#c9c0ec', '#a093cf', '#7468a8'],
  roof: ['#c76a93', '#97446f', '#6c2c55'],
  window: ['#fff6cf', '#ffe08a', '#f3b653'],
  sun: ['#fffdf0', '#fff0c2', '#e2c98a'],
  cloud: '#7d78c4',
  walked: ['#fff6d6', '#ffe08f', '#d9a94e'],
  ahead: ['#8b9ae0', '#5c6cb8', '#3e4c92'],
  map: ['#1a2050', '#2a2c6c', '#46387f', '#31306f', '#1b2455'],
  haze: ['#8a62c4', '#4a7ec9', '#c0679f'],
  stars: true,
} as const;

const DAY = {
  sky: ['#cfdcfb', '#e6dcfa', '#fbe1ec', '#fff0e3'],
  far: ['#dfd3f6', '#cbbcec', '#b7a5de'],
  near: ['#c8ecd9', '#a9dcc3', '#8ac8aa'],
  grass: ['#d3f2d6', '#b0e2b9', '#8fcf9f'],
  soil: ['#f7dccb', '#efc9c4', '#d9b9da'],
  leaf: ['#c9f0d2', '#97d9ae', '#6dbd8d'],
  bloom: ['#ffdbe6', '#f8b3ca', '#e18cac'],
  trunk: ['#dcb9a0', '#c2977f', '#a27a66'],
  wall: ['#fffdf8', '#fdeedd', '#e8cdb9'],
  roof: ['#ffb9b0', '#f28d8d', '#d36f7b'],
  window: ['#e8f7ff', '#b9e0f7', '#8fc3e6'],
  sun: ['#fffdf0', '#ffeeb8', '#ffd98a'],
  cloud: '#ffffff',
  walked: ['#fff8e6', '#ffd99a', '#e9b264'],
  ahead: ['#f4ebfb', '#cfbfe6', '#ac98cc'],
  map: ['#fbe9ec', '#efe0fa', '#d9e6fb', '#dcf1e6', '#fbeedd'],
  haze: ['#ffc7d9', '#c4b5f5', '#b4e6cf'],
  stars: false,
} as const;

const GOLD: Tone = ['#fff0bd', '#f6cb6e', '#cf9640'];
const CHEST: Record<SoftTheme, Tone> = {
  dark: ['#a5b4f7', '#6f7fd8', '#4751a3'],
  soft: ['#d9ccff', '#b19ceb', '#8a74c9'],
};

class Clay {
  readonly canvas = document.createElement('canvas');
  readonly context: CanvasRenderingContext2D;
  private readonly random;

  constructor(readonly width: number, readonly height: number, className: string) {
    // Очень большой холст рисуем чуть грубее, чтобы беречь память телефона.
    const scale = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4_000_000 / (width * height)));
    this.canvas.width = Math.ceil(width * scale);
    this.canvas.height = Math.ceil(height * scale);
    this.canvas.className = `${className} clay`;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.context = this.canvas.getContext('2d')!;
    this.context.scale(this.canvas.width / width, this.canvas.height / height);
    this.random = createRandom(className);
  }

  pick(from: number, to: number): number {
    return from + (randomBelow(this.random, 1000) / 1000) * (to - from);
  }

  /** Мягкая тень под тем, что нарисует draw. */
  shaded(color: string, blur: number, draw: () => void): void {
    const c = this.context;
    c.save();
    c.shadowColor = color;
    c.shadowBlur = blur * 2;
    c.shadowOffsetY = blur;
    draw();
    c.restore();
  }

  vertical(top: number, bottom: number, colors: readonly string[]): CanvasGradient {
    const gradient = this.context.createLinearGradient(0, top, 0, bottom);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
  }

  fill(colors: readonly string[], bottom = this.height): void {
    this.context.fillStyle = this.vertical(0, bottom, colors);
    this.context.fillRect(0, 0, this.width, this.height);
  }

  ball(x: number, y: number, r: number, [light, base, dark]: Tone): void {
    const c = this.context;
    const gradient = c.createRadialGradient(x - r * 0.35, y - r * 0.45, 0, x, y, r * 1.1);
    gradient.addColorStop(0, light);
    gradient.addColorStop(0.55, base);
    gradient.addColorStop(1, dark);
    c.fillStyle = gradient;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  /** Сияние без края. */
  glow(x: number, y: number, r: number, color: string, alpha: number): void {
    const c = this.context;
    const gradient = c.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, `${color}00`);
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = gradient;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }

  slab(x: number, y: number, w: number, h: number, r: number, tone: Tone): void {
    const c = this.context;
    c.fillStyle = this.vertical(y, y + h, tone);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.fill();
  }

  hill(y: number, swell: number, period: number, phase: number, tone: Tone, depth: number): void {
    const c = this.context;
    c.beginPath();
    for (let x = -10; x <= this.width + 10; x += 4) c.lineTo(x, y + Math.sin(x / period + phase) * swell);
    c.lineTo(this.width + 10, this.height);
    c.lineTo(-10, this.height);
    c.fillStyle = this.vertical(y - swell, y + depth, tone);
    c.fill();
  }

  cloud(x: number, y: number, size: number, color: string, alpha: number): void {
    const c = this.context;
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.beginPath();
    for (const [dx, dy, r] of [[-1.1, 0.1, 0.55], [-0.35, -0.3, 0.8], [0.5, -0.1, 0.65], [1.15, 0.15, 0.48]] as const) {
      c.moveTo(x + (dx + r) * size, y + dy * size);
      c.arc(x + dx * size, y + dy * size, r * size, 0, Math.PI * 2);
    }
    c.fill();
    c.restore();
  }

  stars(count: number, height: number): void {
    for (let i = 0; i < count; i++) {
      const [x, y] = [this.pick(0, this.width), this.pick(0, height)];
      const r = this.pick(0.7, 1.7);
      if (i % 5 === 0) this.glow(x, y, r * 6, '#ffe9b8', 0.5);
      this.context.fillStyle = i % 3 ? '#b9c3f2' : '#fff3cf';
      this.context.beginPath();
      this.context.arc(x, y, r, 0, Math.PI * 2);
      this.context.fill();
    }
  }
}

function tree(p: Clay, x: number, ground: number, size: number, leaf: Tone, trunk: Tone): void {
  p.slab(x - size * 0.14, ground - size, size * 0.28, size, size * 0.12, trunk);
  p.shaded('rgba(40, 20, 70, 0.22)', 4, () => p.ball(x, ground - size * 1.45, size * 0.8, leaf));
  p.ball(x + size * 0.5, ground - size * 1.1, size * 0.48, leaf);
  p.ball(x - size * 0.45, ground - size * 1.05, size * 0.42, leaf);
}

function house(p: Clay, x: number, ground: number, theme: SoftTheme): void {
  const look = theme === 'dark' ? NIGHT : DAY;
  const c = p.context;
  p.slab(x + 17, ground - 88, 13, 30, 5, look.roof);
  p.shaded('rgba(40, 20, 70, 0.3)', 6, () => p.slab(x - 36, ground - 52, 72, 54, 12, look.wall));
  // Крыша-подушка: толстая круглая обводка скругляет углы.
  c.save();
  c.lineJoin = 'round';
  c.lineWidth = 14;
  const roof = p.vertical(ground - 90, ground - 42, look.roof);
  c.fillStyle = roof;
  c.strokeStyle = roof;
  c.beginPath();
  c.moveTo(x, ground - 80);
  c.lineTo(x + 41, ground - 52);
  c.lineTo(x - 41, ground - 52);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
  p.slab(x + 7, ground - 31, 18, 33, 8, look.trunk);
  p.ball(x + 21, ground - 14, 2, GOLD);
  if (theme === 'dark') p.glow(x - 14, ground - 22, 42, '#ffdf8f', 0.55);
  p.slab(x - 26, ground - 33, 23, 22, 7, look.window);
  c.fillStyle = look.wall[1];
  c.fillRect(x - 15.5, ground - 33, 2.5, 22);
}

function chest(p: Clay, x: number, y: number, theme: SoftTheme): void {
  p.shaded('rgba(30, 15, 60, 0.35)', 8, () => p.slab(x - 58, y, 116, 54, 22, CHEST[theme]));
  p.slab(x - 50, y + 5, 100, 12, 6, ['rgba(255,255,255,0.5)', 'rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']);
  for (const dx of [-38, 26]) p.slab(x + dx, y - 1, 12, 56, 5, GOLD);
  p.shaded('rgba(30, 15, 60, 0.3)', 3, () => p.slab(x - 12, y + 17, 24, 22, 8, GOLD));
  p.ball(x, y + 27, 4, ['#8a5a4a', '#6d4038', '#4f2b2a']);
}

export function softHome(theme: SoftTheme, width: number, height: number, ground: number, menu: number): HTMLCanvasElement {
  const p = new Clay(width, height, 'backdrop');
  const look = theme === 'dark' ? NIGHT : DAY;
  const middle = width / 2;
  p.fill(look.sky, ground);
  if (look.stars) p.stars(width / 6, ground - 70);
  const [sunX, sunY] = theme === 'dark' ? [middle + 118, ground - 150] : [middle + 128, ground - 142];
  p.glow(sunX, sunY, 90, look.sun[1], 0.55);
  p.ball(sunX, sunY, 24, look.sun);
  if (theme === 'dark') {
    p.ball(sunX - 7, sunY - 4, 5, ['#efdca8', '#ecd9a6', '#dcc78f']);
    p.ball(sunX + 9, sunY + 7, 3.5, ['#efdca8', '#ecd9a6', '#dcc78f']);
  }
  p.cloud(middle - 118, ground - 128, 20, look.cloud, theme === 'dark' ? 0.4 : 0.85);
  p.cloud(middle + 62, ground - 106, 14, look.cloud, theme === 'dark' ? 0.32 : 0.75);
  p.hill(ground - 60, 18, 62, 0.4, look.far, 60);
  p.hill(ground - 30, 13, 48, 2.2, look.near, 50);
  p.hill(ground, 4, 90, 1, look.grass, 34);
  tree(p, middle - 118, ground + 4, 34, look.leaf, look.trunk);
  tree(p, middle + 112, ground + 5, 38, look.bloom, look.trunk);
  if (width > 520) {
    tree(p, middle - 215, ground + 5, 40, look.bloom, look.trunk);
    tree(p, middle + 215, ground + 4, 32, look.leaf, look.trunk);
  }
  house(p, middle, ground + 3, theme);
  p.shaded('rgba(40, 20, 70, 0.25)', 6, () => p.hill(ground + 24, 4, 70, 0, look.soil, height - ground));
  for (let i = 0; i < 26; i++) {
    const y = p.pick(ground + 44, height);
    const tone: Tone = [look.soil[0], look.soil[1], look.soil[2]];
    p.shaded('rgba(40, 20, 70, 0.18)', 2, () => p.ball(p.pick(0, width), y, p.pick(4, 10), tone));
  }
  chest(p, middle, Math.round((ground + 26 + menu) / 2) - 30, theme);
  return p.canvas;
}

/** Высота одной полосы карты. */
const BAND = 900;

/**
 * Карта на сто уровней очень длинная. Она собрана из полос: нарисованы только те,
 * что рядом с экраном, поэтому картинка чёткая, а память телефона не тратится.
 */
export function softJourney(theme: SoftTheme, width: number, height: number, trail: readonly Trail[], scroll: Element): HTMLElement {
  const map = document.createElement('div');
  map.className = 'backdrop';
  map.setAttribute('aria-hidden', 'true');
  map.style.height = `${height}px`;
  map.style.background = `linear-gradient(${(theme === 'dark' ? NIGHT : DAY).map.join(', ')})`;
  const watcher = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        target.firstChild?.remove();
        if (isIntersecting) target.append(journeyBand(theme, width, height, trail, (target as HTMLElement).offsetTop));
      }
    },
    { root: scroll, rootMargin: '700px 0px' },
  );
  for (let top = 0; top < height; top += BAND) {
    const band = document.createElement('div');
    band.className = 'band';
    band.style.top = `${top}px`;
    band.style.height = `${Math.min(BAND, height - top)}px`;
    map.append(band);
    watcher.observe(band);
  }
  return map;
}

/** Рисует всю карту, но на холст попадает только своя полоса: на стыках всё совпадает. */
function journeyBand(theme: SoftTheme, width: number, height: number, trail: readonly Trail[], top: number): HTMLCanvasElement {
  const p = new Clay(width, Math.min(BAND, height - top), 'backdrop');
  const look = theme === 'dark' ? NIGHT : DAY;
  p.context.translate(0, -top);
  p.context.fillStyle = p.vertical(0, height, look.map);
  p.context.fillRect(0, top, width, BAND);
  for (let y = 60, i = 0; y < height; y += 190, i++) {
    p.glow(p.pick(0, width), y, 210, look.haze[i % 3]!, theme === 'dark' ? 0.3 : 0.5);
    p.cloud(i % 2 ? width * 0.12 : width * 0.9, y + 70, p.pick(18, 30), look.cloud, theme === 'dark' ? 0.16 : 0.6);
  }
  if (look.stars) p.stars((width * height) / 5000, height);
  for (let i = 1; i < trail.length; i++) {
    const [from, to] = [trail[i - 1]!, trail[i]!];
    if (Math.max(from.y, to.y) < top - 20 || Math.min(from.y, to.y) > top + BAND + 20) continue;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const steps = Math.round(Math.hypot(dx, dy) / 15);
    for (let s = 1; s < steps; s++) {
      p.ball(from.x + (dx * s) / steps, from.y + (dy * s) / steps, to.walked ? 5 : 4, to.walked ? look.walked : look.ahead);
    }
  }
  return p.canvas;
}

export function softSkyline(theme: SoftTheme, width: number, height: number): HTMLCanvasElement {
  const p = new Clay(width, height, 'backdrop');
  if (theme === 'dark') {
    p.fill(['#232a66', '#16244c']);
    p.stars(width / 11, height);
    p.glow(width * 0.8, 0, 130, '#8a62c4', 0.45);
  } else {
    p.fill(['#dcd8fa', '#f3e3f6', '#f6edf7']);
    p.cloud(width * 0.2, height * 0.55, 20, '#ffffff', 0.55);
    p.cloud(width * 0.78, height * 0.4, 24, '#ffffff', 0.55);
  }
  return p.canvas;
}

export function softCapsule(theme: SoftTheme): HTMLCanvasElement {
  const p = new Clay(216, 168, 'capsule-art');
  p.glow(108, 78, 92, '#ffe3a0', 0.95);
  const tone = CHEST[theme];
  p.slab(56, 74, 104, 34, 15, [tone[1], tone[2], tone[2]]);
  for (const x of [70, 134]) p.slab(x, 74, 12, 34, 5, GOLD);
  p.slab(56, 98, 104, 12, 6, ['#fffbe2', '#ffedae', '#ffdf86']);
  p.shaded('rgba(30, 15, 60, 0.35)', 6, () => p.slab(50, 104, 116, 50, 18, tone));
  for (const x of [70, 134]) p.slab(x, 103, 12, 52, 5, GOLD);
  p.slab(96, 114, 24, 22, 8, GOLD);
  p.ball(108, 124, 4, ['#8a5a4a', '#6d4038', '#4f2b2a']);
  return p.canvas;
}
