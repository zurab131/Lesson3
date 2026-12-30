import type { EffectTheme } from '../state/settings';
import { BOLD } from '../ui/glyphs';
import { Clay, type Tone } from './clay';
import { Paint } from './paint';

/** Письменный стол: раскрытый лист тетради с числами, стакан карандашей, стопка книг и окно. */
export const PIXEL = 3;

interface SoftLook {
  wall: readonly string[];
  desk: Tone;
  front: readonly string[];
  sky: readonly string[];
  frame: Tone;
  paper: Tone;
  grid: string;
  ink: string;
  pencil: string;
  cover: Tone;
  spiral: Tone;
  cup: Tone;
  books: readonly Tone[];
  light: string;
  glow: number;
  shadow: string;
  stars: boolean;
}

const LOOKS: Record<'dark' | 'soft', SoftLook> = {
  dark: {
    wall: ['#2b1a24', '#45293a', '#5c3747'],
    desk: ['#a56a4c', '#7f4a37', '#573026'],
    front: ['#4c2b29', '#33202a', '#2a1a24'],
    sky: ['#2c2440', '#6b3f62', '#d97f68', '#f3b783'],
    frame: ['#96614a', '#744636', '#512f27'],
    paper: ['#fffaf0', '#fbf1df', '#ead9bf'],
    grid: '#d9c3b4',
    ink: '#4a2b38',
    pencil: '#d3543f',
    cover: ['#c65d57', '#9c3f45', '#6f2b36'],
    spiral: ['#fbeee2', '#c9b4ac', '#8b7472'],
    cup: ['#e9a26b', '#c1744a', '#8a4a33'],
    books: [['#d98a5e', '#b0623f', '#7d422e'], ['#8f7fa0', '#6b5b7d', '#4b3f5b'], ['#e6c07a', '#c6974f', '#906a35']],
    light: '#ffcf96',
    glow: 0.5,
    shadow: 'rgba(16, 6, 12, 0.5)',
    stars: true,
  },
  soft: {
    wall: ['#f7dcd6', '#fbe8e1', '#fdf3ec'],
    desk: ['#f4dcc0', '#e5c19b', '#cda27b'],
    front: ['#f2dcc8', '#f6e4d8', '#fbeee8'],
    sky: ['#cfe4f5', '#f6e3ea', '#fff0d6'],
    frame: ['#ffffff', '#f7ede4', '#e0cfc2'],
    paper: ['#ffffff', '#fffcf6', '#efe3d6'],
    grid: '#dbe3ec',
    ink: '#5a3340',
    pencil: '#e0685f',
    cover: ['#f7b3ab', '#ec9189', '#cf6f6c'],
    spiral: ['#ffffff', '#ddd3d2', '#b0a2a2'],
    cup: ['#bfe0dc', '#93c5c0', '#6aa09c'],
    books: [['#ffd9a8', '#f2bb7c', '#d39a5a'], ['#cbbfe6', '#aa9ccd', '#8777ab'], ['#bfe0c8', '#95c6a4', '#6ea07f']],
    light: '#fff2c9',
    glow: 0.7,
    shadow: 'rgba(120, 70, 60, 0.22)',
    stars: false,
  },
};

/** Насколько сцена уменьшена, чтобы тетрадь помещалась между заголовком и кнопками. */
const fit = (top: number, desk: number) => Math.min(1.25, Math.max(0.34, (desk - top) / 190));
/** Числа на нарисованном листе. */
const PAGE = [3, 7, 1, 5, 8, 4, 6, 9, 2, 2, 5, 1, 6, 9, 3, 7] as const;

/** Главный экран. top — низ заголовка, desk — край стола, где начинаются кнопки. */
export function homeScene(theme: EffectTheme, width: number, height: number, top: number, desk: number): HTMLElement {
  const scale = fit(top, desk);
  const scene = document.createElement('div');
  scene.className = 'backdrop';
  scene.setAttribute('aria-hidden', 'true');
  scene.style.height = `${height}px`;
  scene.append(theme === 'light' ? pixelHome(width, height, desk, scale) : softHome(theme, width, height, desk, scale));
  // Талисман: карандаш у листа чуть покачивается.
  const pencil = document.createElement('i');
  pencil.className = 'talisman';
  pencil.innerHTML = pencilSvg(theme === 'light');
  pencil.style.left = `${width / 2 + 20 * scale}px`;
  pencil.style.top = `${desk - 92 * scale}px`;
  pencil.style.width = pencil.style.height = `${74 * scale}px`;
  scene.append(pencil);
  return scene;
}

/** Остриё в левом нижнем углу: вокруг него карандаш и поворачивается. Строка целиком наша. */
function pencilSvg(sharp: boolean): string {
  const join = sharp ? 'miter' : 'round';
  return (
    `<svg viewBox="0 0 74 74" stroke-linejoin="${join}"><path d="M4 70L10 52L22 64Z" fill="#f6d7ad"/><path d="M4 70L6.500 62.500L11.500 67.500Z" fill="#4a2b38"/>` +
    '<path d="M10 52L50 12L62 24L22 64Z" fill="#f2b23e"/><path d="M10 52L50 12L54 16L14 56Z" fill="#ffd479"/><path d="M18 60L58 20L62 24L22 64Z" fill="#cf8a24"/>' +
    '<path d="M50 12L55 7L67 19L62 24Z" fill="#d8ccd0"/><path d="M55 7L58 4Q62 1 66 5L69 8Q73 12 70 16L67 19Z" fill="#e8747a"/></svg>'
  );
}

function softHome(theme: 'dark' | 'soft', width: number, height: number, desk: number, s: number): HTMLCanvasElement {
  const p = new Clay(width, height, 'scene');
  const look = LOOKS[theme];
  const c = p.context;
  const middle = width / 2;
  p.fill(look.wall, desk);
  const spread = Math.min(width / 2 - 46 * s, 128 * s);

  // Окно слева.
  const [wx, wy, w, h] = [middle - spread - 40 * s, desk - 166 * s, 78 * s, 98 * s];
  p.shaded(look.shadow, 5, () => p.slab(wx - 7 * s, wy - 7 * s, w + 14 * s, h + 14 * s, 12 * s, look.frame));
  c.save();
  p.slab(wx, wy, w, h, 7 * s, ['#000000', '#000000', '#000000']);
  c.clip();
  c.fillStyle = p.vertical(wy, wy + h, look.sky);
  c.fillRect(wx, wy, w, h);
  if (look.stars) for (let i = 0; i < 9; i++) p.ball(wx + p.pick(4, w - 4), wy + p.pick(4, h * 0.4), p.pick(0.7, 1.4), ['#ffffff', '#fff3cf', '#fff3cf']);
  // Холмы за окном.
  p.ball(wx + w * 0.2, wy + h * 1.25, w * 0.6, look.stars ? ['#6d3f55', '#55304a', '#3c2339'] : ['#d3e6c9', '#b8d6b4', '#9cc09c']);
  p.ball(wx + w * 0.95, wy + h * 1.3, w * 0.62, look.stars ? ['#5a344c', '#45283f', '#331d30'] : ['#c2dcbf', '#a5caa8', '#8ab38f']);
  c.restore();
  p.slab(wx + w / 2 - 2 * s, wy, 4 * s, h, 1, look.frame);
  p.slab(wx, wy + h * 0.44, w, 4 * s, 1, look.frame);
  p.shaded(look.shadow, 3, () => p.slab(wx - 13 * s, wy + h + 4 * s, w + 26 * s, 9 * s, 4 * s, look.frame));

  p.glow(middle + 40 * s, desk - 120 * s, 170 * s, look.light, look.glow);

  // Стол.
  p.shaded(look.shadow, 8, () => p.slab(-20, desk, width + 40, 20, 8, look.desk));
  c.fillStyle = p.vertical(desk + 20, height, look.front);
  c.fillRect(0, desk + 19, width, height - desk);
  c.fillStyle = look.shadow;
  c.fillRect(0, desk + 19, width, 5);

  // Книги и яблоко справа.
  const bx = middle + spread - 6 * s;
  look.books.forEach((tone, i) => {
    const [bw, bh] = [(74 - i * 9) * s, 14 * s];
    p.shaded(look.shadow, 3, () => p.slab(bx - bw / 2 + (i % 2 ? 4 : 0) * s, desk - (i + 1) * 14 * s, bw, bh, 4 * s, tone));
    p.slab(bx - bw / 2 + 10 * s, desk - (i + 1) * 14 * s + 4 * s, bw * 0.3, 2.5 * s, 1, look.paper);
  });
  p.ball(bx - 2 * s, desk - 54 * s, 13 * s, look.cover);
  p.slab(bx - 3 * s, desk - 73 * s, 3 * s, 9 * s, 1, look.desk);

  // Стакан с карандашами слева.
  const cx = middle - spread + 6 * s;
  for (const [dx, tall, tone] of [[-9, 58, look.books[2]!], [0, 66, look.cover], [9, 54, look.books[1]!]] as const) {
    p.slab(cx + (dx - 3.5) * s, desk - tall * s, 7 * s, 40 * s, 1, tone);
    c.fillStyle = look.paper[1];
    c.beginPath();
    c.moveTo(cx + (dx - 3.5) * s, desk - tall * s);
    c.lineTo(cx + dx * s, desk - (tall + 9) * s);
    c.lineTo(cx + (dx + 3.5) * s, desk - tall * s);
    c.fill();
  }
  p.shaded(look.shadow, 5, () => p.slab(cx - 17 * s, desk - 38 * s, 34 * s, 39 * s, 7 * s, look.cup));

  notebook(p, middle - 4 * s, desk, s, look);
  return p.canvas;
}

/** Тетрадь на пружине стоит на столе: числа, зачёркнутые пары. */
function notebook(p: Clay, x: number, desk: number, s: number, look: SoftLook): void {
  const c = p.context;
  const [w, h] = [112 * s, 124 * s];
  const [left, top] = [x - w / 2, desk - h];
  c.save();
  c.translate(x, desk);
  c.rotate(-0.035);
  c.translate(-x, -desk);
  p.shaded(look.shadow, 8 * s, () => p.slab(left - 5 * s, top - 4 * s, w + 10 * s, h + 5 * s, 10 * s, look.cover));
  p.slab(left, top + 2 * s, w, h - 5 * s, 6 * s, look.paper);
  const step = 23 * s;
  const [gx, gy] = [x - step * 2, top + 21 * s];
  c.strokeStyle = look.grid;
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i <= 4; i++) {
    c.moveTo(gx + i * step, gy);
    c.lineTo(gx + i * step, gy + step * 4);
    c.moveTo(gx, gy + i * step);
    c.lineTo(gx + step * 4, gy + i * step);
  }
  c.stroke();
  c.fillStyle = look.ink;
  PAGE.forEach((n, i) => {
    const scale = (step * 0.72) / 24;
    c.save();
    c.translate(gx + ((i % 4) + 0.14) * step, gy + (Math.floor(i / 4) + 0.14) * step);
    c.scale(scale, scale);
    c.fill(new Path2D(BOLD[n - 1]));
    c.restore();
  });
  // Карандаш уже соединил 3 и 7, 4 и 6.
  c.strokeStyle = look.pencil;
  c.lineWidth = 3.4 * s;
  c.lineCap = 'round';
  for (const [from, to, row] of [[0.3, 1.7, 0.5], [1.3, 2.7, 1.5]] as const) {
    c.beginPath();
    c.moveTo(gx + from * step, gy + row * step);
    c.lineTo(gx + to * step, gy + row * step);
    c.stroke();
  }
  // Пружина.
  for (let i = 0; i < 7; i++) p.slab(left + (10 + i * 14.4) * s, top - 9 * s, 5 * s, 18 * s, 2.5 * s, look.spiral);
  c.restore();
}

const INK = { K: '#2b3350', R: '#b8323c', D: '#8a2430', W: '#fffdf5', B: '#4d79a8', L: '#c08a56', M: '#8f5f36', Y: '#e8b04a', G: '#8b93a3' };

function pixelHome(width: number, height: number, desk: number, scale: number): HTMLCanvasElement {
  const p = new Paint(Math.ceil(width / PIXEL), Math.ceil(height / PIXEL), 'desk');
  p.canvas.className = 'scene pixels';
  const middle = Math.round(p.width / 2);
  const y = Math.round(desk / PIXEL);
  squared(p, y);
  const side = Math.min(middle - 16, 43);

  // Окно. На невысоком экране ему нет места под заголовком.
  if (scale > 0.85) {
    const [wx, wy] = [middle - side - 13, y - 52];
    p.rect(wx - 2, wy - 2, 30, 38, INK.M);
    p.rect(wx, wy, 26, 34, '#a9cfe6');
    p.rect(wx, wy + 14, 26, 10, '#cbe2ee');
    p.disc(wx + 19, wy + 8, 4, '#ffe9a0');
    p.rect(wx + 3, wy + 9, 8, 3, '#ffffff');
    p.rect(wx + 5, wy + 7, 4, 2, '#ffffff');
    p.rect(wx, wy + 24, 26, 10, '#86b27a');
    p.rect(wx + 8, wy + 21, 12, 4, '#86b27a');
    p.rect(wx + 12, wy, 2, 34, INK.L);
    p.rect(wx, wy + 15, 26, 2, INK.L);
    p.rect(wx - 4, wy + 36, 34, 3, INK.L);
    p.rect(wx - 4, wy + 39, 34, 1, INK.M);
  }

  // Стол.
  p.rect(0, y, p.width, 5, INK.L);
  p.rect(0, y, p.width, 1, '#dcae7c');
  p.rect(0, y + 5, p.width, 2, INK.M);
  p.rect(0, y + 7, p.width, p.height - y, '#e6d3b0');
  for (let i = 0; i < (p.width * (p.height - y)) / 130; i++) p.rect(p.pick(0, p.width), p.pick(y + 10, p.height), p.pick(3, 11), 1, '#d9c39b');

  // Книги и яблоко.
  const bx = middle + side;
  p.rect(bx - 13, y - 5, 26, 5, INK.B);
  p.rect(bx - 11, y - 10, 23, 5, INK.R);
  p.rect(bx - 12, y - 15, 21, 5, INK.Y);
  for (const [dx, dy] of [[-9, -3], [-7, -8], [-8, -13]] as const) p.rect(bx + dx, y + dy, 7, 1, INK.W);
  p.disc(bx - 1, y - 20, 4, INK.R);
  p.rect(bx - 3, y - 22, 2, 2, '#e58a86');
  p.rect(bx - 1, y - 26, 1, 3, INK.M);

  // Стакан с карандашами.
  const cx = middle - side;
  for (const [dx, tall, color] of [[-4, 20, INK.Y], [0, 23, INK.R], [4, 18, INK.B]] as const) {
    p.rect(cx + dx - 1, y - tall, 3, tall, color);
    p.rect(cx + dx, y - tall - 2, 1, 2, INK.K);
  }
  p.rect(cx - 6, y - 13, 13, 13, INK.G);
  p.rect(cx - 6, y - 13, 13, 2, '#c3c9d4');

  // Тетрадь.
  const [half, tall] = [Math.round(19 * scale), Math.round(41 * scale)];
  p.rect(middle - half - 2, y - tall - 1, half * 2 + 5, tall + 1, INK.D);
  p.rect(middle - half - 1, y - tall, half * 2 + 3, tall - 1, INK.R);
  p.rect(middle - half, y - tall + 1, half * 2 + 1, tall - 3, INK.W);
  for (let i = 2; i < half * 2; i += 5) p.rect(middle - half + i, y - tall - 3, 2, 5, INK.G);
  for (let row = y - tall + 7; row < y - 9; row += 8) p.rect(middle - half, row + 6, half * 2 + 1, 1, '#c4d8ea');
  const small = [['.#.', '##.', '.#.', '.#.', '###'], ['##.', '..#', '.##', '#..', '###'], ['##.', '..#', '.#.', '..#', '##.'], ['#.#', '#.#', '###', '..#', '..#'], ['###', '#..', '##.', '..#', '##.'], ['.##', '#..', '###', '#.#', '###'], ['###', '..#', '.#.', '.#.', '.#.'], ['###', '#.#', '###', '#.#', '###'], ['###', '#.#', '###', '..#', '##.']];
  const columns = Math.floor((half * 2 - 2) / 6);
  for (let row = 0; y - tall + 7 + row * 8 < y - 7; row++) {
    for (let i = 0; i < columns; i++) p.sprite(middle - half + 3 + i * 6, y - tall + 7 + row * 8, small[PAGE[(row * 4 + i) % 16]! - 1]!, { '#': INK.K });
  }
  p.rect(middle - half + 3, y - tall + 9, 9, 1, INK.R);
  return p.canvas;
}

/** Лист в клетку с красным полем слева. */
function squared(p: Paint, height: number): void {
  p.rect(0, 0, p.width, height, '#f5f1e4');
  for (let x = 6; x < p.width; x += 8) p.rect(x, 0, 1, height, '#dce5ea');
  for (let y = 5; y < height; y += 8) p.rect(0, y, p.width, 1, '#dce5ea');
}

/** Тихий фон за полем. */
export function wall(theme: EffectTheme, width: number, height: number): HTMLElement {
  if (theme === 'light') {
    const p = new Paint(Math.ceil(width / PIXEL), Math.ceil(height / PIXEL), 'wall');
    p.canvas.className = 'backdrop pixels';
    squared(p, p.height);
    return p.canvas;
  }
  const p = new Clay(width, height, 'backdrop');
  const look = LOOKS[theme];
  p.fill(theme === 'dark' ? ['#4a2d3d', '#2f1d28'] : ['#fbe6de', '#fdf3ec']);
  p.glow(width * 0.82, -10, Math.max(170, width * 0.4), look.light, theme === 'dark' ? 0.26 : 0.6);
  return p.canvas;
}
