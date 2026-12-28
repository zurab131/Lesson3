import type { EffectTheme } from '../state/settings';
import { Clay, type Tone } from './clay';
import { yardBoard } from './gallows';
import { Paint } from './paint';

/** Летний двор: дом с горящими окнами, старая липа, лавочка с котом, самовар на столе и доска для рисования мелом. */
export const PIXEL = 3;

interface Look {
  sky: readonly string[];
  far: Tone;
  grass: Tone;
  front: readonly string[];
  house: Tone;
  roof: Tone;
  frame: Tone;
  glass: readonly string[];
  bark: Tone;
  leaves: readonly Tone[];
  bench: Tone;
  metal: Tone;
  cat: Tone;
  light: string;
  glow: number;
  shadow: string;
  night: boolean;
}

const LOOKS: Record<'dark' | 'soft', Look> = {
  dark: {
    sky: ['#232c1c', '#4b4c2e', '#a8703f', '#f0b670'],
    far: ['#6b6237', '#4f4c2c', '#373821'],
    grass: ['#6f7f3c', '#4f612f', '#364522'],
    front: ['#33421f', '#253119', '#1f2918'],
    house: ['#a9805a', '#7f5a40', '#553a2c'],
    roof: ['#a5533c', '#7c3b30', '#532722'],
    frame: ['#f1d9ae', '#cfae7c', '#9a7a53'],
    glass: ['#fff0b8', '#ffc861', '#f0953f'],
    bark: ['#7d5a3c', '#5b3f2b', '#3c291e'],
    leaves: [['#7d8d45', '#566a33', '#364622'], ['#94a052', '#66783a', '#405128'], ['#687a3b', '#48592b', '#2f3d1e']],
    bench: ['#d59a5f', '#a86d42', '#73472e'],
    metal: ['#ffe0a0', '#dda04c', '#94602a'],
    cat: ['#57473d', '#3a2f2a', '#241d1b'],
    light: '#ffc873',
    glow: 0.55,
    shadow: 'rgba(16, 18, 6, 0.45)',
    night: true,
  },
  soft: {
    sky: ['#e3dcf6', '#f3e4f2', '#fdeee2'],
    far: ['#dbe8cf', '#c5dab9', '#a9c4a0'],
    grass: ['#cfe3b4', '#aecd94', '#8bb07a'],
    front: ['#dcebcb', '#ebf0e2', '#f5f0fa'],
    house: ['#fff6ea', '#f3dfc9', '#d9bfa5'],
    roof: ['#e9b3bb', '#d3909c', '#b06f7e'],
    frame: ['#ffffff', '#f3ebf5', '#d2c3d8'],
    glass: ['#fff8d8', '#ffe39a', '#f6c67a'],
    bark: ['#c7a386', '#a88268', '#83624d'],
    leaves: [['#d9c2ee', '#b99adb', '#9474bb'], ['#ead6f6', '#cdb0e6', '#a585c8'], ['#cfe3b4', '#aecd94', '#86a975']],
    bench: ['#f4d3ae', '#dcaf84', '#b98a62'],
    metal: ['#fff0c9', '#f0cb84', '#c99a50'],
    cat: ['#fff7ec', '#ecd9c4', '#c9ae95'],
    light: '#fff0c0',
    glow: 0.7,
    shadow: 'rgba(90, 60, 110, 0.2)',
    night: false,
  },
};

/** Насколько сцена уменьшена, чтобы двор помещался между заголовком и кнопками. */
const fit = (top: number, ground: number) => Math.min(1.2, Math.max(0.6, (ground - top) / 200));

/** Главный экран. top — низ заголовка, ground — трава, где начинаются кнопки. */
export function homeScene(theme: EffectTheme, width: number, height: number, top: number, ground: number): HTMLElement {
  const scale = fit(top, ground);
  const scene = document.createElement('div');
  scene.className = 'backdrop';
  scene.setAttribute('aria-hidden', 'true');
  scene.style.height = `${height}px`;
  scene.append(theme === 'light' ? pixelHome(width, height, ground) : softHome(theme, width, height, ground, scale));
  // Доска стоит на треноге за лавочкой и столом, на ней машет нарисованный человечек.
  const board = yardBoard();
  board.style.left = `${width / 2 - 50 * scale}px`;
  board.style.top = `${ground - 172 * scale}px`;
  board.style.width = `${100 * scale}px`;
  board.style.height = `${112 * scale}px`;
  scene.append(board);
  return scene;
}

function softHome(theme: 'dark' | 'soft', width: number, height: number, ground: number, s: number): HTMLCanvasElement {
  const p = new Clay(width, height, 'scene');
  const look = LOOKS[theme];
  const c = p.context;
  const middle = width / 2;
  const spread = Math.min(width / 2 - 34 * s, 158 * s);
  p.fill(look.sky, ground);
  if (look.night) p.stars(26, ground * 0.5);
  p.glow(middle, ground - 10 * s, 230 * s, look.light, look.glow);
  // Дальние сады
  for (let i = 0; i < 9; i++) p.ball((width * i) / 8, ground + 4 * s, p.pick(26, 44) * s, look.far);

  softHouse(p, middle - spread - 12 * s, ground, s, look);

  // Липа (в пастельном оформлении — сирень)
  const tx = middle + spread + 2 * s;
  p.slab(tx - 8 * s, ground - 100 * s, 16 * s, 106 * s, 6 * s, look.bark);
  p.shaded(look.shadow, 6, () => {
    for (const [dx, dy, r, tone] of [[-34, -122, 30, 2], [34, -126, 32, 2], [-12, -104, 26, 0], [22, -100, 28, 0], [-20, -152, 32, 0], [22, -158, 32, 0], [0, -132, 34, 1], [-4, -176, 24, 1]] as const) {
      p.ball(tx + dx * s, ground + dy * s, r * s, look.leaves[tone]!);
    }
  });

  // Трава
  p.shaded(look.shadow, 5, () => p.slab(-20, ground - 6 * s, width + 40, 30, 10, look.grass));
  c.fillStyle = p.vertical(ground + 16, height, look.front);
  c.fillRect(0, ground + 14, width, height - ground);
  for (let i = 0; i < width / 9; i++) {
    const x = p.pick(0, width);
    c.strokeStyle = look.grass[i % 2 ? 1 : 0];
    c.lineWidth = 1.6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, ground - 3 * s);
    c.lineTo(x + p.pick(-4, 4), ground - p.pick(8, 15) * s);
    c.stroke();
  }

  // Тренога доски
  c.strokeStyle = look.bench[2];
  c.lineWidth = 5 * s;
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(middle + side * 34 * s, ground - 70 * s);
    c.lineTo(middle + side * 46 * s, ground + 6 * s);
    c.stroke();
  }
  softBench(p, middle - 48 * s, ground, s, look);
  softTable(p, middle + 62 * s, ground, s, look);

  // Светлячки
  if (look.night) for (let i = 0; i < 12; i++) p.glow(p.pick(10, width - 10), ground - p.pick(6, 60) * s, p.pick(4, 8), '#f4ffa0', 0.8);
  return p.canvas;
}

function softHouse(p: Clay, x: number, ground: number, s: number, look: Look): void {
  const w = 104 * s;
  const left = x - w / 2;
  p.shaded(look.shadow, 6, () => p.slab(left, ground - 146 * s, w, 152 * s, 6 * s, look.house));
  p.shaded(look.shadow, 4, () => p.slab(left - 8 * s, ground - 162 * s, w + 16 * s, 20 * s, 7 * s, look.roof));
  p.slab(left + 64 * s, ground - 184 * s, 14 * s, 26 * s, 3 * s, look.roof);
  for (const [dx, dy] of [[14, 130], [58, 130], [58, 78]] as const) {
    const [wx, wy] = [left + dx * s, ground - dy * s];
    p.glow(wx + 15 * s, wy + 17 * s, 34 * s, look.light, 0.5);
    p.slab(wx - 3 * s, wy - 3 * s, 36 * s, 42 * s, 4 * s, look.frame);
    p.context.fillStyle = p.vertical(wy, wy + 36 * s, look.glass);
    p.context.fillRect(wx, wy, 30 * s, 36 * s);
    p.slab(wx + 13.5 * s, wy, 3 * s, 36 * s, 1, look.frame);
    p.slab(wx, wy + 11 * s, 30 * s, 3 * s, 1, look.frame);
  }
  // Герань на окне и дверь с крыльцом
  for (const dx of [62, 72, 82]) p.ball(left + dx * s, ground - 42 * s, 5 * s, look.leaves[2]!);
  for (const dx of [66, 78]) p.ball(left + dx * s, ground - 47 * s, 3.4 * s, look.roof);
  p.slab(left + 14 * s, ground - 70 * s, 32 * s, 76 * s, 5 * s, look.roof);
  p.slab(left + 19 * s, ground - 62 * s, 22 * s, 24 * s, 3 * s, look.glass as Tone);
  p.ball(left + 40 * s, ground - 28 * s, 2.4 * s, look.metal);
  p.slab(left + 6 * s, ground - 3 * s, 48 * s, 9 * s, 3 * s, look.frame);
}

/** Лавочка, а на ней кот. */
function softBench(p: Clay, x: number, ground: number, s: number, look: Look): void {
  const slab = (dx: number, dy: number, w: number, h: number, r: number, tone: Tone) => p.slab(x + dx * s, ground + dy * s, w * s, h * s, r * s, tone);
  slab(-26, -20, 5, 28, 2, look.bark);
  slab(21, -20, 5, 28, 2, look.bark);
  p.shaded(look.shadow, 3, () => {
    slab(-32, -42, 64, 7, 3, look.bench);
    slab(-34, -22, 68, 7, 3, look.bench);
  });
  p.ball(x - 6 * s, ground - 32 * s, 11 * s, look.cat);
  p.ball(x + 1 * s, ground - 27 * s, 9 * s, look.cat);
  p.ball(x + 7 * s, ground - 43 * s, 8 * s, look.cat);
  const c = p.context;
  c.fillStyle = look.cat[1];
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + (7 + side * 7.5) * s, ground - 46 * s);
    c.lineTo(x + (7 + side * 6) * s, ground - 55 * s);
    c.lineTo(x + (7 + side * 1.5) * s, ground - 50 * s);
    c.fill();
  }
  c.strokeStyle = look.cat[1];
  c.lineWidth = 5 * s;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - 14 * s, ground - 26 * s);
  c.quadraticCurveTo(x - 26 * s, ground - 18 * s, x - 20 * s, ground - 8 * s);
  c.stroke();
  c.fillStyle = look.night ? '#ffd36a' : '#6a4d3c';
  for (const dx of [4, 10]) {
    c.beginPath();
    c.arc(x + dx * s, ground - 44 * s, 1.5 * s, 0, Math.PI * 2);
    c.fill();
  }
}

/** Стол со скатертью, самовар и чашки. */
function softTable(p: Clay, x: number, ground: number, s: number, look: Look): void {
  const slab = (dx: number, dy: number, w: number, h: number, r: number, tone: Tone) => p.slab(x + dx * s, ground + dy * s, w * s, h * s, r * s, tone);
  slab(-22, -26, 5, 34, 2, look.bark);
  slab(17, -26, 5, 34, 2, look.bark);
  p.shaded(look.shadow, 3, () => slab(-34, -36, 68, 14, 4, look.frame));
  for (let i = 0; i < 6; i++) p.ball(x + (-29 + i * 11.6) * s, ground - 23 * s, 4 * s, look.roof);
  slab(-9, -43, 18, 7, 2, look.metal);
  p.ball(x, ground - 54 * s, 14 * s, look.metal);
  slab(-9, -70, 18, 6, 2, look.metal);
  slab(-4, -78, 8, 9, 3, look.metal);
  slab(-19, -57, 8, 3, 1.5, look.metal);
  slab(11, -57, 8, 3, 1.5, look.metal);
  for (const dx of [-27, 20]) slab(dx, -43, 9, 8, 3, look.house);
}

const INK = { K: '#2c3a22', W: '#fffdf0', R: '#c2503f', D: '#8d352c', B: '#a9713f', M: '#7a4d2b', L: '#d9a566', G: '#7cad4d', F: '#5b8c3a', H: '#a5cf6b', Y: '#f2c14e' };

function pixelHome(width: number, height: number, groundPx: number): HTMLCanvasElement {
  const p = new Paint(Math.ceil(width / PIXEL), Math.ceil(height / PIXEL), 'yard');
  p.canvas.className = 'scene pixels';
  const middle = Math.round(p.width / 2);
  const y = Math.round(groundPx / PIXEL);
  p.sky(y, ['#bfe3ee', '#cdeaf0', '#dcf0ee', '#ecf4e4']);
  for (const [dx, dy] of [[-0.3, 0.14], [0.32, 0.08], [0.05, 0.3]] as const) {
    const [cx, cy] = [middle + dx * p.width, y * dy + 6];
    p.disc(Math.round(cx), Math.round(cy), 4, INK.W);
    p.disc(Math.round(cx + 6), Math.round(cy + 1), 3, INK.W);
    p.rect(cx - 7, cy + 2, 18, 3, INK.W);
  }
  p.hills(y - 12, 3, 9, 1, '#b7d894');
  const side = Math.min(middle - 14, 50);

  // Дом
  const hx = middle - side - 20;
  p.rect(hx, y - 46, 34, 48, '#f3dcae');
  p.rect(hx, y - 46, 34, 1, '#fff1cd');
  p.rect(hx - 3, y - 51, 40, 6, INK.R);
  p.rect(hx - 3, y - 46, 40, 1, INK.D);
  p.rect(hx + 22, y - 58, 5, 8, INK.D);
  for (const [dx, dy] of [[4, 41], [20, 41], [20, 24]] as const) {
    p.rect(hx + dx - 1, y - dy - 1, 12, 13, INK.W);
    p.rect(hx + dx, y - dy, 10, 11, '#6fb0c6');
    p.rect(hx + dx, y - dy, 10, 3, '#a9d8e2');
    p.rect(hx + dx + 4, y - dy, 2, 11, INK.W);
  }
  p.rect(hx + 4, y - 22, 11, 24, INK.M);
  p.rect(hx + 6, y - 20, 7, 8, '#a9d8e2');
  p.rect(hx + 20, y - 12, 10, 3, INK.F);
  for (const dx of [21, 25, 28]) p.rect(hx + dx, y - 14, 2, 2, INK.R);

  // Липа
  const tx = middle + side + 4;
  p.rect(tx - 2, y - 36, 5, 38, INK.M);
  p.rect(tx - 2, y - 36, 1, 38, INK.B);
  for (const [dx, dy, r] of [[-9, -40, 9], [9, -41, 10], [0, -46, 12], [-4, -55, 8]] as const) p.disc(tx + dx, y + dy, r, INK.F);
  for (const [dx, dy, r] of [[-10, -42, 7], [8, -44, 8], [-1, -50, 9], [-5, -57, 6]] as const) p.disc(tx + dx, y + dy, r, INK.G);
  for (const [dx, dy, r] of [[-12, -45, 3], [5, -48, 3], [-4, -54, 4]] as const) p.disc(tx + dx, y + dy, r, INK.H);

  // Трава до самого низа
  p.rect(0, y, p.width, p.height - y, '#cfe3a2');
  p.rect(0, y, p.width, 3, INK.G);
  for (let i = 0; i < p.width; i += 3) p.rect(i, y - p.pick(1, 3), 1, 3, INK.G);
  for (let i = 0; i < (p.width * (p.height - y)) / 90; i++) p.rect(p.pick(0, p.width), p.pick(y + 6, p.height), 2, 1, i % 3 ? '#bdd58c' : '#e0efbb');
  for (let i = 0; i < 9; i++) p.rect(p.pick(0, p.width), y + p.pick(4, 9), 2, 2, i % 2 ? INK.W : INK.Y);

  // Тренога доски
  for (const side of [-1, 1]) p.line(middle + side * 11, y - 24, middle + side * 15, y + 2, INK.M, 2);

  // Лавочка с котом
  const bx = middle - 16;
  p.rect(bx - 9, y - 13, 20, 2, INK.B);
  p.rect(bx - 10, y - 7, 22, 2, INK.B);
  p.rect(bx - 8, y - 13, 2, 14, INK.M);
  p.rect(bx + 8, y - 13, 2, 14, INK.M);
  p.sprite(bx - 5, y - 16, ['......#.#', '......###', '......#o#', '.########', '########.', '#######..', '#.#...#..', '#........', '##.......'], { '#': '#6b5a4c', o: INK.Y });

  // Стол с самоваром
  const sx = middle + 20;
  p.rect(sx - 10, y - 11, 21, 4, INK.W);
  for (let i = -10; i < 11; i += 4) p.rect(sx + i, y - 7, 2, 1, INK.R);
  p.rect(sx - 8, y - 7, 2, 8, INK.M);
  p.rect(sx + 7, y - 7, 2, 8, INK.M);
  p.sprite(sx - 4, y - 22, ['...##....', '...##....', '..####...', '.######..', '########.', '#o######.', '########.', '.######..', '..####...', '.######..', '.######..'], { '#': '#d99a35', o: '#ffe39a' });
  p.rect(sx - 9, y - 14, 3, 3, INK.R);
  p.rect(sx + 7, y - 14, 3, 3, INK.R);
  return p.canvas;
}

/** Тихий фон за словом: вечернее небо и трава. */
export function wall(theme: EffectTheme, width: number, height: number): HTMLElement {
  if (theme === 'light') {
    const p = new Paint(Math.ceil(width / PIXEL), Math.ceil(height / PIXEL), 'wall');
    p.canvas.className = 'backdrop pixels';
    p.sky(p.height * 0.62, ['#d3ebf0', '#dcf0ee', '#e6f3e6', '#eef3dc']);
    p.hills(p.height * 0.5, 3, 11, 0, '#dbeabb');
    p.hills(p.height * 0.58, 2, 8, 2, '#cfe3a2');
    return p.canvas;
  }
  const p = new Clay(width, height, 'backdrop');
  const look = LOOKS[theme];
  const c = p.context;
  p.fill(theme === 'dark' ? ['#2b331f', '#474729', '#2a3520', '#1f2918'] : ['#e8e2f8', '#f6eaf4', '#eef1e6', '#f5f0fa']);
  p.glow(width / 2, 80, Math.max(220, width * 0.6), look.light, theme === 'dark' ? 0.28 : 0.55);
  const line = height * 0.5;
  c.fillStyle = p.vertical(line, height, theme === 'dark' ? ['#2c3820', '#1f2918'] : ['#e9efdc', '#f5f0fa']);
  c.fillRect(0, line, width, height - line);
  return p.canvas;
}
