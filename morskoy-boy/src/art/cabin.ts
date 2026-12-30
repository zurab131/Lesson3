import type { EffectTheme } from '../state/settings';
import { Clay, type Tone } from './clay';
import { Paint } from './paint';

/** Каюта: иллюминатор с морем, морская карта на подставке, радиоприёмник и деревянный кораблик на полке. */
export const PIXEL = 3;

interface SoftLook {
  wall: readonly string[];
  shelf: Tone;
  front: readonly string[];
  brass: Tone;
  sky: readonly string[];
  water: readonly string[];
  moon: Tone;
  paper: Tone;
  chart: string;
  grid: string;
  ink: string;
  red: string;
  wood: Tone;
  radio: Tone;
  cloth: Tone;
  light: string;
  glow: number;
  shadow: string;
  night: boolean;
}

const LOOKS: Record<'dark' | 'soft', SoftLook> = {
  dark: {
    wall: ['#0d2029', '#17353f', '#25494f'],
    shelf: ['#9b6a42', '#7a4d30', '#523221'],
    front: ['#3f2a20', '#1a2c32', '#10262f'],
    brass: ['#ffe0a0', '#c9954b', '#7e5727'],
    sky: ['#0f2740', '#2d5570', '#d99a70'],
    water: ['#2c6a7c', '#123949'],
    moon: ['#fffbe8', '#ffeebc', '#f4d58e'],
    paper: ['#fbf1d8', '#efdfbb', '#d8c293'],
    chart: '#9cc4c2',
    grid: '#8b7a55',
    ink: '#29414a',
    red: '#c94f33',
    wood: ['#c28a56', '#94603a', '#5f3b23'],
    radio: ['#b5623f', '#8c4429', '#5b2a19'],
    cloth: ['#f3dfb6', '#d9bd86', '#a98a55'],
    light: '#ffcf8a',
    glow: 0.42,
    shadow: 'rgba(3, 10, 14, 0.55)',
    night: true,
  },
  soft: {
    wall: ['#d4ecef', '#e3f3f3', '#f2f8f4'],
    shelf: ['#f0d9ba', '#dfbf98', '#c49f76'],
    front: ['#e9dcc6', '#e6efe9', '#eaf4f4'],
    brass: ['#fff3cf', '#ecc887', '#c29a55'],
    sky: ['#a9dcf0', '#d6eff5', '#fff0d2'],
    water: ['#79c4cf', '#4ea3b2'],
    moon: ['#fffdf0', '#fff0b8', '#ffdf8e'],
    paper: ['#fffdf5', '#fbf3df', '#e8dabb'],
    chart: '#b7dfe0',
    grid: '#c0b18c',
    ink: '#3d6470',
    red: '#e0705a',
    wood: ['#e8bd8f', '#d09a69', '#a8744a'],
    radio: ['#f6b79c', '#e6937a', '#c06c56'],
    cloth: ['#ffffff', '#f3ead8', '#d9c9ab'],
    light: '#fff2c4',
    glow: 0.7,
    shadow: 'rgba(60, 110, 115, 0.28)',
    night: false,
  },
};

/** Рисунок на карте: корабли и отметки на поле 7×6. */
const CHART_SHIPS = [[1, 1, 3], [5, 3, 1], [2, 4, 2]] as const;
const CHART_HITS = [[1, 1], [2, 1], [3, 1], [5, 3]] as const;
const CHART_MISSES = [[4, 2], [0, 3], [6, 0], [4, 5], [1, 5]] as const;

/** Сцена главного экрана между top и bottom. Полка стоит на bottom. */
export function homeScene(theme: EffectTheme, width: number, height: number, top: number, bottom: number): HTMLElement {
  const scene = document.createElement('div');
  scene.className = 'backdrop';
  scene.setAttribute('aria-hidden', 'true');
  scene.style.height = `${height}px`;
  const scale = Math.min(1.25, Math.max(0.6, (bottom - top) / 210), width / 330);
  scene.append(theme === 'light' ? pixelHome(width, height, top, bottom, scale) : softHome(theme, width, height, bottom, scale));
  const boat = document.createElement('div');
  boat.className = 'talisman';
  boat.innerHTML = boatSvg(theme);
  const size = 84 * scale;
  boat.style.left = `${width / 2 + 24 * scale}px`;
  boat.style.top = `${bottom - size + 3 * scale}px`;
  boat.style.width = boat.style.height = `${size}px`;
  scene.append(boat);
  return scene;
}

/** Деревянный кораблик на подставке. Строка целиком наша. */
function boatSvg(theme: EffectTheme): string {
  const [sail, shade] = theme === 'dark' ? ['#f7e8c6', '#dcc391'] : ['#fffaf0', '#eadcc0'];
  return (
    `<svg viewBox="0 0 84 84" stroke-linejoin="${theme === 'light' ? 'miter' : 'round'}"><path d="M41 6H45V58H41Z" fill="#7a4d30"/>` +
    `<path d="M47 10Q74 30 74 52H47Z" fill="${sail}"/><path d="M47 40Q62 44 74 52H47Z" fill="${shade}"/>` +
    '<path d="M39 18V52H14Q20 34 39 18Z" fill="#d9614a"/><path d="M39 42V52H14Q15 48 17 44Z" fill="#b04531"/>' +
    '<path d="M45 6L58 10L45 14Z" fill="#f0c173"/>' +
    '<path d="M6 56H78Q74 74 62 77H24Q12 74 6 56Z" fill="#b57a48"/><path d="M6 56H78L76.500 61H7.800Z" fill="#e0ab74"/><path d="M11 67H73Q69 75.500 62 77H24Q15 75.500 11 67Z" fill="#8a5630"/></svg>'
  );
}

function softHome(theme: 'dark' | 'soft', width: number, height: number, shelf: number, s: number): HTMLCanvasElement {
  const p = new Clay(width, height, 'scene');
  const look = LOOKS[theme];
  const c = p.context;
  const middle = width / 2;
  const spread = Math.min(width / 2 - 48 * s, 126 * s);
  p.fill(look.wall, shelf);
  // Обшивка стен.
  c.strokeStyle = look.shadow;
  c.globalAlpha = 0.28;
  c.lineWidth = 1.5;
  for (let y = shelf - 34 * s; y > 0; y -= 34 * s) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(width, y);
    c.stroke();
  }
  c.globalAlpha = 1;
  p.glow(middle + 30 * s, shelf - 110 * s, 180 * s, look.light, look.glow);

  // Иллюминатор.
  const [px, py, r] = [Math.max(62 * s, middle - spread + 8 * s), shelf - 128 * s, 44 * s];
  p.shaded(look.shadow, 6 * s, () => p.ball(px, py, r + 10 * s, look.brass));
  c.save();
  c.beginPath();
  c.arc(px, py, r, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = p.vertical(py - r, py + r * 0.35, look.sky);
  c.fillRect(px - r, py - r, r * 2, r * 2);
  if (look.night) for (let i = 0; i < 10; i++) p.ball(px + p.pick(-r, r), py - p.pick(r * 0.3, r), p.pick(0.7, 1.3), ['#ffffff', '#fff3cf', '#fff3cf']);
  p.ball(px + r * 0.3, py - r * 0.35, 8 * s, look.moon);
  c.fillStyle = p.vertical(py + r * 0.2, py + r, look.water);
  c.fillRect(px - r, py + r * 0.24, r * 2, r);
  c.strokeStyle = look.moon[1];
  c.lineWidth = 1.6 * s;
  c.lineCap = 'round';
  for (const [dx, dy, w] of [[0.3, 0.36, 0.34], [0.26, 0.52, 0.22], [0.34, 0.68, 0.14]] as const) {
    c.globalAlpha = 0.55;
    c.beginPath();
    c.moveTo(px + (dx - w) * r, py + dy * r);
    c.lineTo(px + (dx + w) * r, py + dy * r);
    c.stroke();
  }
  c.globalAlpha = 1;
  c.restore();
  for (let i = 0; i < 6; i++) p.ball(px + Math.cos((i * Math.PI) / 3 + 0.5) * (r + 5 * s), py + Math.sin((i * Math.PI) / 3 + 0.5) * (r + 5 * s), 2 * s, look.brass);

  // Полка.
  p.shaded(look.shadow, 8, () => p.slab(-20, shelf, width + 40, 20, 8, look.shelf));
  c.fillStyle = p.vertical(shelf + 20, height, look.front);
  c.fillRect(0, shelf + 19, width, height - shelf);
  c.fillStyle = look.shadow;
  c.fillRect(0, shelf + 19, width, 5);

  radio(p, middle + spread - 2 * s, shelf, s, look);
  // Кружка-подставка с циркулем слева.
  const mx = middle - spread + 2 * s;
  p.shaded(look.shadow, 4, () => p.slab(mx - 17 * s, shelf - 32 * s, 32 * s, 33 * s, 7 * s, look.cloth));
  c.strokeStyle = look.cloth[2];
  c.lineWidth = 5 * s;
  c.beginPath();
  c.arc(mx + 15 * s, shelf - 17 * s, 9 * s, -1.4, 1.4);
  c.stroke();
  p.slab(mx - 17 * s, shelf - 22 * s, 32 * s, 5 * s, 1, look.radio);

  chart(p, middle - 14 * s, shelf, s, look);
  return p.canvas;
}

function radio(p: Clay, x: number, shelf: number, s: number, look: SoftLook): void {
  const c = p.context;
  const [w, h] = [72 * s, 56 * s];
  c.strokeStyle = look.brass[1];
  c.lineWidth = 2.4 * s;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x + 20 * s, shelf - h);
  c.lineTo(x + 32 * s, shelf - h - 52 * s);
  c.stroke();
  p.ball(x + 32 * s, shelf - h - 53 * s, 3 * s, look.brass);
  p.shaded(look.shadow, 6 * s, () => p.slab(x - w / 2, shelf - h, w, h - 2 * s, 11 * s, look.radio));
  // Шкала светится.
  p.slab(x - 28 * s, shelf - h + 8 * s, 56 * s, 13 * s, 4 * s, look.paper);
  c.fillStyle = look.ink;
  for (let i = 0; i < 9; i++) c.fillRect(x - 24 * s + i * 6 * s, shelf - h + 12 * s, 1, (i % 2 ? 4 : 6) * s);
  c.fillStyle = look.red;
  c.fillRect(x + 6 * s, shelf - h + 9 * s, 2 * s, 11 * s);
  if (look.night) p.glow(x, shelf - h + 14 * s, 34 * s, look.light, 0.5);
  // Динамик и ручки.
  for (let i = 0; i < 4; i++) p.slab(x - 26 * s, shelf - h + (27 + i * 6) * s, 30 * s, 3 * s, 1.5 * s, look.cloth);
  p.ball(x + 18 * s, shelf - h + 37 * s, 9 * s, look.brass);
  c.fillStyle = look.ink;
  c.fillRect(x + 17.400 * s, shelf - h + 29 * s, 1.500 * s, 6 * s);
}

/** Карта в рамке: море в клетку, корабли и отметки. */
function chart(p: Clay, x: number, shelf: number, s: number, look: SoftLook): void {
  const c = p.context;
  const [w, h] = [128 * s, 116 * s];
  const [left, top] = [x - w / 2, shelf - h];
  c.save();
  c.translate(x, shelf);
  c.rotate(-0.03);
  c.translate(-x, -shelf);
  p.shaded(look.shadow, 8 * s, () => p.slab(left - 6 * s, top - 6 * s, w + 12 * s, h + 6 * s, 9 * s, look.wood));
  p.slab(left, top, w, h - 7 * s, 4 * s, look.paper);
  const step = 15.500 * s;
  const [gx, gy] = [x - step * 3.500, top + 8 * s];
  c.fillStyle = look.chart;
  c.fillRect(gx, gy, step * 7, step * 6);
  c.strokeStyle = look.grid;
  c.globalAlpha = 0.55;
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i <= 7; i++) {
    c.moveTo(gx + i * step, gy);
    c.lineTo(gx + i * step, gy + step * 6);
    if (i === 7) continue;
    c.moveTo(gx, gy + i * step);
    c.lineTo(gx + step * 7, gy + i * step);
  }
  c.stroke();
  c.globalAlpha = 1;
  for (const [cx, cy, size] of CHART_SHIPS) p.slab(gx + (cx + 0.12) * step, gy + (cy + 0.16) * step, (size - 0.24) * step, 0.68 * step, 0.32 * step, look.wood);
  c.strokeStyle = look.red;
  c.lineWidth = 2.600 * s;
  c.lineCap = 'round';
  c.beginPath();
  for (const [cx, cy] of CHART_HITS) {
    c.moveTo(gx + (cx + 0.3) * step, gy + (cy + 0.3) * step);
    c.lineTo(gx + (cx + 0.7) * step, gy + (cy + 0.7) * step);
    c.moveTo(gx + (cx + 0.7) * step, gy + (cy + 0.3) * step);
    c.lineTo(gx + (cx + 0.3) * step, gy + (cy + 0.7) * step);
  }
  c.stroke();
  c.fillStyle = look.ink;
  for (const [cx, cy] of CHART_MISSES) {
    c.beginPath();
    c.arc(gx + (cx + 0.5) * step, gy + (cy + 0.5) * step, 2.200 * s, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

const INK = { K: '#23384a', S: '#cfe3e4', G: '#a3c3c6', P: '#fbf5e6', B: '#b98a4a', L: '#c08a56', M: '#7d5230', R: '#b5452f', D: '#7f2d1e', Y: '#f2c766', W: '#fffaf0' };

function pixelHome(width: number, height: number, free: number, shelf: number, scale: number): HTMLCanvasElement {
  const p = new Paint(Math.ceil(width / PIXEL), Math.ceil(height / PIXEL), 'cabin');
  p.canvas.className = 'scene pixels';
  const middle = Math.round(p.width / 2);
  const y = Math.round(shelf / PIXEL);
  paper(p, y);
  const side = Math.min(middle - 15, 43);

  // Иллюминатор: на низком экране опускается, чтобы не лезть под название.
  const [px, py] = [Math.max(20, middle - side + 1), Math.min(y - 30, Math.max(y - 42, Math.ceil(free / PIXEL) + 18))];
  p.disc(px, py, 17, INK.M);
  p.disc(px, py, 16, INK.B);
  p.disc(px, py, 13, '#a9cfe6');
  p.disc(px + 4, py - 5, 3, '#ffe9a0');
  for (let row = 2; row <= 13; row++) {
    const half = Math.floor(Math.sqrt(13 * 13 + 13 * 0.6 - row * row));
    p.rect(px - half, py + row, half * 2 + 1, 1, row % 4 === 2 ? '#8fbcc8' : '#5f9dad');
  }

  // Полка.
  p.rect(0, y, p.width, 5, INK.L);
  p.rect(0, y, p.width, 1, '#dcae7c');
  p.rect(0, y + 5, p.width, 2, INK.M);
  p.rect(0, y + 7, p.width, p.height - y, '#e3d3ae');
  for (let i = 0; i < (p.width * (p.height - y)) / 130; i++) p.rect(p.pick(0, p.width), p.pick(y + 10, p.height), p.pick(3, 11), 1, '#d6c398');

  // Приёмник.
  const rx = middle + side - 1;
  p.rect(rx + 7, y - 36, 1, 18, INK.K);
  p.rect(rx + 6, y - 38, 3, 2, INK.B);
  p.rect(rx - 12, y - 19, 25, 19, INK.D);
  p.rect(rx - 11, y - 18, 23, 17, INK.R);
  p.rect(rx - 9, y - 16, 19, 4, INK.P);
  for (let i = 0; i < 6; i++) p.rect(rx - 7 + i * 3, y - 15, 1, 2, INK.K);
  p.rect(rx + 3, y - 16, 1, 4, INK.R);
  for (let i = 0; i < 3; i++) p.rect(rx - 9, y - 10 + i * 3, 10, 1, INK.Y);
  p.disc(rx + 6, y - 7, 3, INK.B);

  // Кружка.
  const mx = middle - side;
  p.rect(mx - 6, y - 11, 11, 11, INK.W);
  p.rect(mx - 6, y - 8, 11, 2, INK.R);
  p.rect(mx + 5, y - 9, 3, 1, INK.W);
  p.rect(mx + 7, y - 9, 1, 6, INK.W);
  p.rect(mx + 5, y - 4, 3, 1, INK.W);

  // Карта.
  const step = Math.max(4, Math.round(5.200 * scale));
  const [w, h] = [step * 7 + 1, step * 6 + 1];
  const [left, top] = [middle - 5 - Math.floor(w / 2), y - h - 4];
  p.rect(left - 4, top - 4, w + 8, h + 8, INK.M);
  p.rect(left - 3, top - 3, w + 6, h + 6, INK.L);
  p.rect(left - 1, top - 1, w + 2, h + 2, INK.P);
  p.rect(left, top, w, h, INK.S);
  for (let i = 0; i <= 7; i++) p.rect(left + i * step, top, 1, h, INK.G);
  for (let i = 0; i <= 6; i++) p.rect(left, top + i * step, w, 1, INK.G);
  for (const [cx, cy, size] of CHART_SHIPS) p.rect(left + cx * step + 1, top + cy * step + 1, size * step - 1, step - 1, INK.L);
  const dot = Math.floor(step / 2);
  for (const [cx, cy] of CHART_HITS) p.rect(left + cx * step + dot, top + cy * step + dot, 2, 2, INK.R);
  for (const [cx, cy] of CHART_MISSES) p.rect(left + cx * step + dot, top + cy * step + dot, 1, 1, INK.K);
  return p.canvas;
}

/** Старая карта: бумага, сетка координат и тонкие линии глубин. */
function paper(p: Paint, height: number): void {
  p.rect(0, 0, p.width, height, '#efe5cd');
  for (let x = 12; x < p.width; x += 24) p.rect(x, 0, 1, height, '#e0d3b2');
  for (let y = 10; y < height; y += 24) p.rect(0, y, p.width, 1, '#e0d3b2');
  for (let i = 0; i < (p.width * height) / 900; i++) p.rect(p.pick(0, p.width), p.pick(0, height), p.pick(2, 7), 1, '#d8c9a4');
}

/** Тихий фон за полем. */
export function wall(theme: EffectTheme, width: number, height: number): HTMLElement {
  if (theme === 'light') {
    const p = new Paint(Math.ceil(width / PIXEL), Math.ceil(height / PIXEL), 'wall');
    p.canvas.className = 'backdrop pixels';
    paper(p, p.height);
    return p.canvas;
  }
  const p = new Clay(width, height, 'backdrop');
  const look = LOOKS[theme];
  p.fill(theme === 'dark' ? ['#1b3f4b', '#10262f'] : ['#dcf0f1', '#eef7f4']);
  p.glow(width * 0.82, -10, Math.max(170, width * 0.4), look.light, theme === 'dark' ? 0.2 : 0.6);
  return p.canvas;
}
