import type { EffectTheme } from '../state/settings';
import { Clay, type Tone } from './clay';
import { Paint } from './paint';

/** Часовая мастерская: стена с окном и часами, лампа, верстак и настольные часы с маятником. */
export const PIXEL = 3;

interface SoftLook {
  wall: readonly string[];
  bench: Tone;
  front: readonly string[];
  dusk: readonly string[];
  frame: Tone;
  wood: Tone;
  face: Tone;
  brass: Tone;
  steel: Tone;
  ink: string;
  shade: Tone;
  light: string;
  glow: number;
  shadow: string;
  stars: boolean;
}

const LOOKS: Record<'dark' | 'soft', SoftLook> = {
  dark: {
    wall: ['#0f2a29', '#17403c', '#225650'],
    bench: ['#a9744c', '#7d4f33', '#573424'],
    front: ['#4a2f24', '#2c2420', '#1a2423'],
    dusk: ['#1e2650', '#5a4a80', '#c97f68', '#f0b878'],
    frame: ['#8d6244', '#6a452f', '#4b2f21'],
    wood: ['#b87a4d', '#8c5535', '#5d3523'],
    face: ['#fff7e2', '#f6e6c2', '#d9bd8c'],
    brass: ['#ffe9b0', '#e3b25e', '#a87732'],
    steel: ['#e4eeee', '#a9bcbc', '#6f8686'],
    ink: '#3a2a20',
    shade: ['#e0895a', '#b35a35', '#7e3a22'],
    light: '#ffd58a',
    glow: 0.62,
    shadow: 'rgba(4, 14, 14, 0.5)',
    stars: true,
  },
  soft: {
    wall: ['#d6ece0', '#e3f2ea', '#f2f7ec'],
    bench: ['#f3dfc8', '#e2c4a6', '#c9a585'],
    front: ['#efdcc8', '#ece3d2', '#e8f3ec'],
    dusk: ['#cfe3f7', '#f7dfe6', '#ffe9cf'],
    frame: ['#ffffff', '#f3ece0', '#d9cdbb'],
    wood: ['#bfe3d1', '#8cc7ae', '#639f86'],
    face: ['#ffffff', '#fffaf0', '#e8dcc6'],
    brass: ['#fff0c4', '#ecc479', '#c2934a'],
    steel: ['#ffffff', '#d5e0dc', '#a8bab4'],
    ink: '#26423b',
    shade: ['#ffc9c0', '#f0a19a', '#d17e7c'],
    light: '#fff0bf',
    glow: 0.7,
    shadow: 'rgba(60, 90, 78, 0.24)',
    stars: false,
  },
};

/** Насколько сцена уменьшена, чтобы часы помещались между заголовком и кнопками. */
const fit = (top: number, bench: number) => Math.min(1.25, Math.max(0.4, (bench - top) / 190));

/** Главный экран. top — низ заголовка, bench — край верстака, где начинаются кнопки, pictures — сколько картин собрано. */
export function homeScene(theme: EffectTheme, width: number, height: number, top: number, bench: number, pictures: number): HTMLElement {
  const scale = fit(top, bench);
  const scene = document.createElement('div');
  scene.className = 'backdrop';
  scene.setAttribute('aria-hidden', 'true');
  scene.style.height = `${height}px`;
  scene.append(theme === 'light' ? pixelHome(width, height, bench, scale) : softHome(theme, width, height, bench, scale));
  const pendulum = document.createElement('i');
  pendulum.className = 'pendulum';
  pendulum.style.left = `${width / 2}px`;
  pendulum.style.top = `${bench - 58 * scale}px`;
  pendulum.style.height = `${42 * scale}px`;
  pendulum.style.setProperty('--bob', `${15 * scale}px`);
  // Чем больше собрано картин, тем живее ход часов.
  pendulum.style.animationDuration = `${2.4 - pictures * 0.05}s`;
  scene.append(pendulum);
  return scene;
}

function hands(p: Clay, x: number, y: number, r: number, hour: number, minute: number, color: string): void {
  const c = p.context;
  c.save();
  c.strokeStyle = color;
  c.lineCap = 'round';
  for (const [turn, length, wide] of [[(hour + minute / 60) / 12, 0.48, 0.11], [minute / 60, 0.72, 0.075]] as const) {
    const angle = turn * Math.PI * 2 - Math.PI / 2;
    c.lineWidth = Math.max(1.5, r * wide);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + Math.cos(angle) * r * length, y + Math.sin(angle) * r * length);
    c.stroke();
  }
  c.restore();
}

function dial(p: Clay, x: number, y: number, r: number, look: SoftLook, hour: number, minute: number): void {
  p.shaded(look.shadow, r * 0.12, () => p.ball(x, y, r * 1.16, look.brass));
  p.ball(x, y, r, look.face);
  const c = p.context;
  c.fillStyle = look.ink;
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    c.beginPath();
    c.arc(x + Math.cos(angle) * r * 0.82, y + Math.sin(angle) * r * 0.82, r * (i % 3 ? 0.035 : 0.075), 0, Math.PI * 2);
    c.fill();
  }
  hands(p, x, y, r, hour, minute, look.ink);
  p.ball(x, y, r * 0.09, look.brass);
}

function gear(p: Clay, x: number, y: number, r: number, teeth: number, tone: Tone, hole: string): void {
  const c = p.context;
  c.beginPath();
  for (let i = 0; i < teeth * 4; i++) {
    const angle = ((i + 0.5) / (teeth * 4)) * Math.PI * 2;
    const far = i % 4 < 2 ? r : r * 0.78;
    c.lineTo(x + Math.cos(angle) * far, y + Math.sin(angle) * far);
  }
  c.closePath();
  c.fillStyle = p.vertical(y - r, y + r, tone);
  c.fill();
  c.fillStyle = hole;
  c.beginPath();
  c.arc(x, y, r * 0.3, 0, Math.PI * 2);
  c.fill();
}

function softHome(theme: 'dark' | 'soft', width: number, height: number, bench: number, s: number): HTMLCanvasElement {
  const p = new Clay(width, height, 'scene');
  const look = LOOKS[theme];
  const c = p.context;
  const middle = width / 2;
  p.fill(look.wall, bench);
  const spread = Math.min(width / 2 - 52 * s, 134 * s);

  // Окно слева: сумерки за стеклом.
  const [windowX, windowY, w, h] = [middle - spread - 42 * s, bench - 168 * s, 84 * s, 104 * s];
  p.shaded(look.shadow, 5, () => p.slab(windowX - 7 * s, windowY - 7 * s, w + 14 * s, h + 14 * s, 12 * s, look.frame));
  c.save();
  p.slab(windowX, windowY, w, h, 7 * s, ['#000000', '#000000', '#000000']);
  c.clip();
  c.fillStyle = p.vertical(windowY, windowY + h, look.dusk);
  c.fillRect(windowX, windowY, w, h);
  if (look.stars) for (let i = 0; i < 9; i++) p.ball(windowX + p.pick(4, w - 4), windowY + p.pick(4, h * 0.45), p.pick(0.7, 1.4), ['#ffffff', '#fff3cf', '#fff3cf']);
  // Крыши напротив.
  c.fillStyle = look.stars ? '#2c2f4c' : '#c9d9d6';
  c.beginPath();
  c.moveTo(windowX, windowY + h);
  for (const [dx, dy] of [[0, 0.76], [0.2, 0.62], [0.4, 0.76], [0.5, 0.76], [0.5, 0.55], [0.62, 0.42], [0.74, 0.55], [0.74, 0.8], [1, 0.72], [1, 1]] as const) {
    c.lineTo(windowX + w * dx, windowY + h * dy);
  }
  c.fill();
  if (look.stars) for (const [dx, dy] of [[0.17, 0.82], [0.59, 0.66], [0.86, 0.86]] as const) p.slab(windowX + w * dx, windowY + h * dy, 6 * s, 8 * s, 1.5, ['#ffe9a6', '#ffd57c', '#f4b95c']);
  c.restore();
  p.slab(windowX + w / 2 - 2 * s, windowY, 4 * s, h, 1, look.frame);
  p.slab(windowX, windowY + h * 0.44, w, 4 * s, 1, look.frame);
  p.shaded(look.shadow, 3, () => p.slab(windowX - 13 * s, windowY + h + 4 * s, w + 26 * s, 9 * s, 4 * s, look.frame));

  // Часы на стене справа и полка под ними.
  const wallX = middle + spread + 4 * s;
  dial(p, wallX, bench - 138 * s, 27 * s, look, 7, 24);
  const shelfY = bench - 78 * s;
  p.shaded(look.shadow, 4, () => p.slab(wallX - 44 * s, shelfY, 88 * s, 8 * s, 4 * s, look.frame));
  p.slab(wallX - 30 * s, shelfY - 17 * s, 13 * s, 17 * s, 4 * s, look.wood);
  p.ball(wallX - 23.5 * s, shelfY - 9 * s, 4.5 * s, look.face);
  p.slab(wallX - 4 * s, shelfY - 13 * s, 10 * s, 13 * s, 3 * s, look.shade);
  p.ball(wallX + 24 * s, shelfY - 8.5 * s, 8 * s, look.brass);
  p.ball(wallX + 24 * s, shelfY - 8.5 * s, 6 * s, look.face);

  // Верстак.
  p.shaded(look.shadow, 8, () => p.slab(-20, bench, width + 40, 20, 8, look.bench));
  c.fillStyle = p.vertical(bench + 20, height, look.front);
  c.fillRect(0, bench + 19, width, height - bench);
  c.fillStyle = look.shadow;
  c.fillRect(0, bench + 19, width, 5);

  // Лампа на гибкой ноге освещает стол.
  const lampX = middle + 78 * s;
  c.save();
  c.lineCap = 'round';
  c.lineWidth = 5 * s;
  c.strokeStyle = look.brass[2];
  c.beginPath();
  c.moveTo(lampX + 8 * s, bench - 3);
  c.quadraticCurveTo(lampX + 34 * s, bench - 66 * s, lampX - 4 * s, bench - 92 * s);
  c.stroke();
  c.restore();
  p.slab(lampX - 10 * s, bench - 7 * s, 36 * s, 8 * s, 4 * s, look.brass);
  p.glow(lampX - 22 * s, bench - 62 * s, 150 * s, look.light, look.glow);
  c.save();
  c.translate(lampX - 14 * s, bench - 88 * s);
  c.rotate(0.5);
  p.ball(0, 14 * s, 8 * s, ['#fffdf0', look.light, look.light]);
  c.fillStyle = p.vertical(-14 * s, 14 * s, look.shade);
  c.beginPath();
  c.moveTo(-8 * s, -13 * s);
  c.quadraticCurveTo(0, -20 * s, 8 * s, -13 * s);
  c.quadraticCurveTo(21 * s, -2 * s, 23 * s, 13 * s);
  c.quadraticCurveTo(0, 20 * s, -23 * s, 13 * s);
  c.quadraticCurveTo(-21 * s, -2 * s, -8 * s, -13 * s);
  c.fill();
  c.restore();

  // Мелочи мастера.
  gear(p, middle - 66 * s, bench - 13 * s, 15 * s, 10, look.brass, look.wall[1]!);
  gear(p, middle - 88 * s, bench - 8 * s, 9.5 * s, 8, look.steel, look.wall[1]!);
  p.slab(middle - 128 * s, bench - 5 * s, 24 * s, 6 * s, 3 * s, look.shade);
  p.slab(middle - 106 * s, bench - 3.5 * s, 13 * s, 3 * s, 1, look.steel);

  mantel(p, middle, bench, s, look);
  return p.canvas;
}

/** Талисман: настольные часы. Маятник качается отдельно, поверх рисунка. */
function mantel(p: Clay, x: number, bench: number, s: number, look: SoftLook): void {
  const c = p.context;
  p.shaded(look.shadow, 7 * s, () => p.slab(x - 45 * s, bench - 11 * s, 90 * s, 13 * s, 5 * s, look.wood));
  const body = () => {
    c.beginPath();
    c.moveTo(x - 38 * s, bench - 9 * s);
    c.lineTo(x - 38 * s, bench - 88 * s);
    c.arc(x, bench - 88 * s, 38 * s, Math.PI, 0);
    c.lineTo(x + 38 * s, bench - 9 * s);
    c.closePath();
  };
  c.fillStyle = p.vertical(bench - 126 * s, bench - 9 * s, look.wood);
  p.shaded(look.shadow, 8 * s, () => {
    body();
    c.fill();
  });
  c.save();
  c.globalAlpha = 0.35;
  c.lineWidth = 2.5 * s;
  c.strokeStyle = look.wood[0];
  c.beginPath();
  c.arc(x, bench - 88 * s, 34 * s, Math.PI * 1.05, Math.PI * 1.7);
  c.stroke();
  c.restore();
  dial(p, x, bench - 88 * s, 25 * s, look, 10, 9);
  // Окошко маятника.
  p.slab(x - 20 * s, bench - 59 * s, 40 * s, 47 * s, 8 * s, look.brass);
  p.slab(x - 17.5 * s, bench - 56.5 * s, 35 * s, 42 * s, 6 * s, [look.ink, look.ink, look.ink]);
  for (const dx of [-36, 36]) p.ball(x + dx * s, bench + 1, 4.5 * s, look.brass);
}

const WOOD = { K: '#4b2f1c', B: '#8a5a34', L: '#b9824f', F: '#fbf3e2', I: '#2f2a24', G: '#d9a441', D: '#a8742a', R: '#b5562f', S: '#93a0a3' };

function pixelHome(width: number, height: number, bench: number, scale: number): HTMLCanvasElement {
  const p = new Paint(Math.ceil(width / PIXEL), Math.ceil(height / PIXEL), 'workshop');
  p.canvas.className = 'scene pixels';
  const middle = Math.round(p.width / 2);
  const y = Math.round(bench / PIXEL);
  const roomy = scale > 0.8;
  /** Окну и часам на стене нужна высота. На низком экране их нет, чтобы не залезли на заголовок. */
  const high = scale > 0.88;
  p.sky(y, ['#f6ecd6', '#f3e6cb', '#ecdcbc']);
  // Обои в тонкую полоску.
  for (let x = middle % 9; x < p.width; x += 9) for (let row = 0; row < y; row += 3) p.rect(x, row, 1, 1, '#e2cfa8');
  p.rect(0, y - 9, p.width, 1, '#cbb187');

  // Утреннее окно.
  const side = Math.min(middle - 16, 46);
  const [wx, wy] = [middle - side - 13, y - 52];
  if (high) {
    p.rect(wx - 2, wy - 2, 30, 38, WOOD.B);
    p.rect(wx, wy, 26, 34, '#a9d3dc');
    p.rect(wx, wy + 12, 26, 12, '#c6e2de');
    p.rect(wx, wy + 22, 26, 12, '#f3e2b8');
    p.disc(wx + 19, wy + 9, 4, '#fff0b0');
    p.rect(wx, wy + 27, 9, 7, '#c58b62');
    p.rect(wx + 9, wy + 24, 8, 10, '#a9714d');
    p.rect(wx + 17, wy + 28, 9, 6, '#d09b6f');
    p.rect(wx + 12, wy, 2, 34, WOOD.L);
    p.rect(wx, wy + 15, 26, 2, WOOD.L);
    p.rect(wx - 4, wy + 36, 34, 3, WOOD.L);
    p.rect(wx - 4, wy + 39, 34, 1, WOOD.K);

    // Часы на стене и полка.
    const cx = middle + side + 1;
    clockFace(p, cx, y - 43, 9);
    p.rect(cx - 14, y - 26, 28, 2, WOOD.L);
    p.rect(cx - 14, y - 24, 28, 1, WOOD.K);
    p.rect(cx - 10, y - 32, 5, 6, WOOD.R);
    p.rect(cx - 9, y - 31, 3, 3, WOOD.F);
    p.disc(cx + 6, y - 30, 3, WOOD.G);
    p.disc(cx + 6, y - 30, 1, WOOD.F);
  }

  // Верстак.
  p.rect(0, y, p.width, 5, WOOD.L);
  p.rect(0, y, p.width, 1, '#d7a873');
  p.rect(0, y + 5, p.width, 2, WOOD.K);
  p.rect(0, y + 7, p.width, p.height - y, '#dcc59a');
  for (let i = 0; i < (p.width * (p.height - y)) / 130; i++) {
    p.rect(p.pick(0, p.width), p.pick(y + 10, p.height), p.pick(3, 11), 1, '#d0b684');
  }

  // Лампа.
  if (roomy || side > 40 || (!high && scale > 0.42)) {
    const lx = middle + 24;
    p.rect(lx - 1, y - 2, 12, 2, WOOD.D);
    p.rect(lx + 5, y - 22, 2, 20, WOOD.D);
    p.rect(lx - 1, y - 24, 8, 2, WOOD.D);
    p.sprite(lx - 8, y - 29, ['....RRRR....', '...RRRRRR...', '..RRRRRRRR..', '.RRRRRRRRRR.', 'RRRRRRRRRRRR', '....GGGG....'], WOOD);
  }
  // Шестерёнки и отвёртка.
  p.sprite(middle - 29, y - 10, ['...GG..GG..', '..GGGGGGGG.', 'GGGGGGGGGGG', 'GGGD..DGGGG', '.GG....GGG.', '.GG....GGG.', 'GGGD..DGGGG', 'GGGGGGGGGGG', '..GGGGGGGG.', '...GG..GG..'], WOOD);
  p.sprite(middle - 37, y - 6, ['..S.S..', '.SSSSS.', 'SS...SS', 'SS...SS', '.SSSSS.', '..S.S..'], WOOD);

  // Настольные часы.
  const tall = Math.round((42 * scale * 3) / PIXEL);
  const half = Math.round(12.6 * scale);
  p.rect(middle - half - 2, y - 4, half * 2 + 5, 4, WOOD.K);
  p.rect(middle - half - 1, y - 4, half * 2 + 3, 1, WOOD.L);
  p.disc(middle, y - tall + half, half, WOOD.K);
  p.disc(middle, y - tall + half, half - 1, WOOD.B);
  p.rect(middle - half, y - tall + half, half * 2 + 1, tall - half - 4, WOOD.K);
  p.rect(middle - half + 1, y - tall + half, half * 2 - 1, tall - half - 4, WOOD.B);
  p.rect(middle - half + 1, y - tall + half, 1, tall - half - 4, WOOD.L);
  clockFace(p, middle, Math.round(y - 29.4 * scale), Math.round(8.4 * scale));
  const [gw, gh] = [Math.round(6 * scale), Math.round(15 * scale)];
  p.rect(middle - gw - 1, y - 5 - gh, gw * 2 + 3, gh + 1, WOOD.G);
  p.rect(middle - gw, y - 4 - gh, gw * 2 + 1, gh - 1, WOOD.I);
  return p.canvas;
}

function clockFace(p: Paint, x: number, y: number, r: number): void {
  p.disc(x, y, r, WOOD.D);
  p.disc(x, y, r - 1, WOOD.F);
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) p.rect(x + dx * (r - 2), y + dy * (r - 2), 1, 1, WOOD.I);
  p.rect(x, y - r + 4, 1, r - 3, WOOD.I);
  p.rect(x, y, r - 4, 1, WOOD.I);
}

/** Тихая стена за полем: сверху чуть светлее от лампы. */
export function wall(theme: EffectTheme, width: number, height: number): HTMLElement {
  if (theme === 'light') {
    const p = new Paint(Math.ceil(width / PIXEL), Math.ceil(height / PIXEL), 'wall');
    p.canvas.className = 'backdrop pixels';
    p.sky(p.height, ['#f5ead2', '#f0e4cb', '#ece0c6']);
    for (let x = 4; x < p.width; x += 9) for (let y = 0; y < p.height; y += 3) p.rect(x, y, 1, 1, '#e4d3b0');
    return p.canvas;
  }
  const p = new Clay(width, height, 'backdrop');
  const look = LOOKS[theme];
  p.fill(theme === 'dark' ? ['#1b4a45', '#123230'] : ['#d9eee3', '#e8f3ec']);
  p.glow(width * 0.82, -10, Math.max(170, width * 0.4), look.light, theme === 'dark' ? 0.3 : 0.6);
  return p.canvas;
}
