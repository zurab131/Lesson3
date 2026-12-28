import { Paint } from './paint';

/** Двадцать картин альбома: летний двор. Порядок и размер не менять, игроки их собирают. */
export const PICTURE_WIDTH = 84;
export const PICTURE_HEIGHT = 63;

const W = PICTURE_WIDTH;
const H = PICTURE_HEIGHT;
const DUSK = ['#4a4f7c', '#7d6a93', '#c98a8a', '#f2b57a'];
const DAY = ['#9fd3ea', '#b7dff0', '#cfeaf2', '#e4f3ee'];
const WOOD = { b: '#b87b48', l: '#d9a068', d: '#85532f' };

function grass(p: Paint, top: number, base = '#8fbf5a', light = '#aed477', dark = '#6e9f45'): void {
  p.rect(0, top, W, H - top, base);
  for (let i = 0; i < 46; i++) p.rect(p.pick(0, W), p.pick(top + 1, H), p.pick(1, 4), 1, i % 2 ? light : dark);
  for (let x = 0; x < W; x += 2) p.rect(x, top - p.pick(0, 2), 1, 2, base);
}

function tree(p: Paint, x: number, y: number, r: number, [light, base, dark]: readonly [string, string, string]): void {
  p.rect(x - 1, y - r, 3, r + 2, '#7a5236');
  p.disc(x, y - r - 3, r, dark);
  p.disc(x - 1, y - r - 4, r - 1, base);
  p.disc(x - 2, y - r - 6, Math.max(1, r - 4), light);
}
const GREEN = ['#a5d077', '#79b45a', '#578e48'] as const;
const NIGHT = ['#6f8a4c', '#4f6b3c', '#374d30'] as const;

function cloud(p: Paint, x: number, y: number): void {
  p.disc(x, y, 3, '#ffffff');
  p.disc(x + 5, y - 1, 4, '#ffffff');
  p.disc(x + 10, y, 3, '#ffffff');
  p.rect(x - 2, y + 1, 15, 3, '#ffffff');
}

function lamp(p: Paint, x: number, y: number, color: string): void {
  p.disc(x, y + 4, 5, '#f7d58a55');
  p.rect(x - 1, y, 3, 1, WOOD.d);
  p.rect(x - 2, y + 1, 5, 6, color);
  p.rect(x - 3, y + 2, 7, 4, color);
  p.rect(x - 1, y + 2, 2, 3, '#fff3c8');
  p.rect(x - 1, y + 7, 3, 1, WOOD.d);
}
const PAPER = ['#f7bd4c', '#ee8a58', '#e2718c'];
function garland(p: Paint, y: number, sag: number, count: number): void {
  for (let x = 0; x < W; x++) p.rect(x, y + Math.sin((x / W) * Math.PI) * sag, 1, 1, '#3f342c');
  for (let i = 0; i < count; i++) {
    const x = Math.round((W * (i + 0.5)) / count);
    lamp(p, x, Math.round(y + Math.sin((x / W) * Math.PI) * sag) + 1, PAPER[i % 3]!);
  }
}

/** Кирпичный дом с окнами. */
function house(p: Paint, x: number, y: number, w: number, tall: number, glass: string, wallColor = '#d9a878'): void {
  p.rect(x, y - tall, w, tall, wallColor);
  p.rect(x - 1, y - tall - 3, w + 2, 3, '#8f4a3a');
  p.rect(x - 1, y - tall - 3, w + 2, 1, '#b5644c');
  for (let wy = y - tall + 4; wy < y - 8; wy += 11) for (let wx = x + 4; wx < x + w - 6; wx += 10) {
    p.rect(wx - 1, wy - 1, 7, 8, '#fff1d6');
    p.rect(wx, wy, 5, 6, (wx * 7 + wy) % 5 ? glass : '#6f86a0');
    p.rect(wx + 2, wy, 1, 6, '#fff1d6');
  }
}
function child(p: Paint, x: number, y: number, top: string, hair: string): void {
  p.disc(x, y - 9, 2, '#f1cfa8');
  p.rect(x - 2, y - 12, 5, 2, hair);
  p.rect(x - 2, y - 6, 5, 4, top);
  p.rect(x - 1, y - 2, 1, 3, '#4a4258');
  p.rect(x + 1, y - 2, 1, 3, '#4a4258');
}
function fence(p: Paint, y: number, tall: number, base = '#d8b07a', dark = '#a87a48'): void {
  p.rect(0, y + 4, W, 2, dark);
  p.rect(0, y + tall - 6, W, 2, dark);
  for (let x = 1; x < W; x += 7) {
    p.rect(x, y + 1, 5, tall - 1, base);
    p.rect(x + 1, y, 3, 1, base);
    p.rect(x + 4, y + 1, 1, tall - 1, dark);
  }
}
const oval = (p: Paint, cx: number, cy: number, rx: number, ry: number, color: string) => {
  for (let y = -ry; y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry + 0.5)));
    p.rect(cx - w, cy + y, 2 * w + 1, 1, color);
  }
};

function dusk(p: Paint): void {
  p.sky(46, DUSK);
  house(p, 3, 48, 34, 36, '#ffd169');
  house(p, 50, 48, 30, 27, '#ffd169', '#c9977c');
  grass(p, 48, '#5f7a43', '#7a9553', '#48613a');
  tree(p, 43, 49, 9, NIGHT);
  p.rect(22, 40, 7, 8, '#6b4030');
  p.rect(20, 48, 11, 2, '#c9b08e');
  p.rect(58, 54, 14, 2, WOOD.l);
  p.rect(59, 56, 2, 4, WOOD.d);
  p.rect(69, 56, 2, 4, WOOD.d);
  child(p, 38, 59, '#e2718c', '#5a3a2a');
  p.disc(48, 58, 2, '#ee6a4a');
}

function swing(p: Paint): void {
  p.sky(44, DAY);
  cloud(p, 12, 9);
  cloud(p, 60, 14);
  grass(p, 44);
  tree(p, 74, 46, 10, GREEN);
  for (const x of [14, 60]) {
    p.line(x, 10, x - 6, 50, WOOD.d, 2);
    p.line(x, 10, x + 6, 50, WOOD.b, 2);
  }
  p.rect(12, 8, 52, 3, WOOD.l);
  p.line(32, 11, 44, 38, '#6b5a4c');
  p.line(42, 11, 54, 34, '#6b5a4c');
  p.line(44, 39, 55, 35, '#c2503f', 2);
  // Девочка на качелях
  p.rect(47, 28, 6, 7, '#f7bd4c');
  p.disc(51, 24, 3, '#f1cfa8');
  p.rect(48, 20, 7, 3, '#7a4a2b');
  p.rect(45, 22, 3, 7, '#7a4a2b');
  p.line(53, 35, 61, 33, '#f1cfa8', 2);
  p.rect(61, 31, 2, 4, '#c2503f');
  p.line(48, 30, 44, 26, '#f1cfa8');
}

function bench(p: Paint): void {
  p.sky(40, ['#f2d9a0', '#f4e0b4', '#f6e7c6']);
  p.rect(0, 0, W, 40, '#d9a878');
  for (let y = 3; y < 40; y += 5) for (let x = (y % 2) * 5; x < W; x += 11) p.rect(x, y, 9, 1, '#c79366');
  p.rect(8, 6, 18, 20, '#fff1d6');
  p.rect(10, 8, 14, 16, '#7fb6c8');
  p.rect(16, 8, 2, 16, '#fff1d6');
  for (const x of [9, 14, 20]) p.disc(x, 27, 2, '#cf5a6e');
  p.rect(7, 28, 20, 2, '#8f5a3a');
  p.rect(56, 4, 20, 36, '#7a4a35');
  p.rect(59, 8, 14, 12, '#b9dbe2');
  p.disc(71, 28, 1, '#f7bd4c');
  grass(p, 40, '#a7b888', '#bccb9c', '#8f9f72');
  p.rect(14, 36, 50, 3, WOOD.l);
  p.rect(12, 45, 54, 3, WOOD.l);
  p.rect(12, 48, 54, 1, WOOD.d);
  for (const x of [16, 59]) p.rect(x, 36, 3, 20, WOOD.d);
  // Две соседки
  for (const [x, coat, scarf] of [[28, '#7f9fc4', '#fff3dc'], [46, '#c47f8f', '#f7d58a']] as const) {
    p.rect(x - 4, 34, 10, 12, coat);
    p.rect(x - 4, 46, 10, 5, coat);
    p.disc(x + 1, 29, 4, scarf);
    p.disc(x + 1, 30, 2, '#f1cfa8');
    p.rect(x - 2, 51, 2, 5, '#5a463c');
    p.rect(x + 3, 51, 2, 5, '#5a463c');
  }
  p.rect(36, 41, 6, 4, '#f3f0e0');
  p.disc(39, 41, 2, '#9ac46a');
}

function sandpit(p: Paint): void {
  grass(p, 0);
  p.rect(6, 14, 72, 42, WOOD.d);
  p.rect(6, 14, 72, 3, WOOD.l);
  p.rect(9, 17, 66, 35, '#f0d394');
  for (let i = 0; i < 60; i++) p.rect(p.pick(9, 74), p.pick(18, 51), 2, 1, i % 2 ? '#e2c07c' : '#fbe5b4');
  p.rect(6, 52, 72, 4, WOOD.b);
  // Замок
  for (const [x, y, w, h] of [[28, 30, 26, 16], [25, 24, 8, 22], [49, 24, 8, 22], [37, 20, 8, 14]] as const) {
    p.rect(x, y, w, h, '#d9b268');
    p.rect(x, y, 2, h, '#ecc985');
    for (let i = 0; i < w; i += 3) p.rect(x + i, y - 2, 2, 2, '#d9b268');
  }
  p.rect(38, 38, 6, 8, '#a87f42');
  p.rect(41, 9, 1, 9, '#6b5a4c');
  p.rect(42, 9, 6, 4, '#e0584a');
  // Ведёрко, совок, формочка
  p.rect(12, 38, 9, 9, '#4f9fc4');
  p.rect(11, 37, 11, 2, '#7fc0dc');
  p.ring(16, 36, 4, '#dfe9ee');
  p.line(62, 46, 70, 36, '#e0584a', 2);
  p.rect(59, 45, 5, 4, '#e0584a');
  p.disc(66, 26, 3, '#f7bd4c');
  p.disc(66, 26, 1, '#d99a35');
}

function dovecote(p: Paint): void {
  p.sky(50, DAY);
  cloud(p, 50, 10);
  grass(p, 50);
  for (const x of [14, 35]) p.rect(x, 30, 3, 26, WOOD.d);
  p.line(16, 54, 36, 34, WOOD.b);
  p.rect(9, 14, 34, 19, '#7fb0a0');
  p.rect(9, 14, 34, 1, '#a8d0c0');
  for (let x = 12; x < 43; x += 5) p.rect(x, 15, 1, 18, '#669685');
  for (let i = 0; i < 7; i++) p.rect(7 + i * 2.7, 13 - i, 38 - i * 5.4, 1, '#c2503f');
  for (const x of [14, 23, 32]) {
    p.disc(x + 2, 21, 3, '#3f4a40');
    p.rect(x - 1, 24, 7, 2, WOOD.l);
  }
  const bird = (x: number, y: number, c: string) => p.sprite(x, y, ['#.....#', '##...##', '.#####.', '..###..', '...#...'], { '#': c });
  bird(54, 24, '#ffffff');
  bird(66, 16, '#8f9fb4');
  bird(62, 33, '#ffffff');
  bird(73, 27, '#ffffff');
  bird(48, 36, '#8f9fb4');
  p.sprite(23, 19, ['.##.', '####', '.##.'], { '#': '#ffffff' });
  child(p, 60, 57, '#4f8fc4', '#7a4a2b');
  p.line(62, 50, 66, 45, '#f1cfa8');
}

function washing(p: Paint): void {
  p.sky(46, DAY);
  cloud(p, 8, 8);
  p.hills(40, 3, 9, 0, '#9ccb78');
  grass(p, 46);
  p.rect(4, 12, 3, 40, WOOD.d);
  p.rect(77, 12, 3, 40, WOOD.d);
  for (let x = 6; x < 78; x++) p.rect(x, 15 + Math.sin(((x - 6) / 72) * Math.PI) * 4, 1, 1, '#5a4a40');
  const cloth = (x: number, y: number, w: number, h: number, c: string, shade: string) => {
    for (let i = 0; i < h; i++) p.rect(x + Math.sin(i / 4) * 1.6, y + i, w, 1, c);
    for (let i = 0; i < h; i++) p.rect(x + w - 2 + Math.sin(i / 4) * 1.6, y + i, 2, 1, shade);
    p.rect(x + 1, y - 2, 1, 4, WOOD.b);
    p.rect(x + w - 2, y - 2, 1, 4, WOOD.b);
  };
  cloth(10, 17, 17, 23, '#ffffff', '#dfe9ee');
  cloth(31, 19, 11, 14, '#f2a0a8', '#d9808c');
  p.rect(28, 19, 17, 4, '#f2a0a8');
  cloth(48, 19, 14, 20, '#a9d0ea', '#86b4d4');
  for (let y = 22; y < 38; y += 4) p.rect(49, y, 12, 1, '#ffffff');
  p.rect(66, 17, 3, 9, '#f7bd4c');
  p.rect(66, 25, 5, 2, '#f7bd4c');
  p.rect(72, 17, 3, 9, '#f7bd4c');
  p.rect(72, 25, 5, 2, '#f7bd4c');
  p.rect(32, 50, 18, 8, '#c98d5a');
  for (let x = 32; x < 50; x += 3) p.rect(x, 51, 1, 7, '#a06a3e');
  p.disc(38, 49, 3, '#ffffff');
  p.disc(44, 49, 3, '#f2a0a8');
}

function bicycle(p: Paint): void {
  p.rect(0, 0, W, 44, '#e9c98f');
  for (let y = 4; y < 44; y += 6) p.rect(0, y, W, 1, '#d6b174');
  p.rect(54, 4, 22, 22, '#fff1d6');
  p.rect(57, 7, 16, 16, '#7fb6c8');
  p.rect(64, 7, 2, 16, '#fff1d6');
  grass(p, 46);
  p.rect(0, 44, W, 3, '#c9b08e');
  for (const x of [22, 60]) {
    p.ring(x, 45, 12, '#3a3a40');
    p.ring(x, 45, 11, '#5a5a62');
    for (let i = 0; i < 6; i++) p.line(x, 45, x + Math.cos((i * Math.PI) / 3) * 10, 45 + Math.sin((i * Math.PI) / 3) * 10, '#b9bec6');
    p.disc(x, 45, 1, '#3a3a40');
  }
  for (const [a, b, c, d] of [[22, 45, 32, 26], [32, 26, 54, 26], [32, 26, 40, 46], [40, 46, 54, 26], [22, 45, 40, 46], [54, 22, 60, 45]] as const) p.line(a, b, c, d, '#c2503f', 2);
  p.rect(27, 22, 10, 3, '#4a3226');
  p.line(54, 22, 50, 18, '#8a8f98', 2);
  p.line(54, 21, 60, 18, '#8a8f98', 2);
  p.disc(40, 46, 3, '#8a8f98');
  p.rect(36, 52, 6, 2, '#3a3a40');
  // Корзина с цветами
  p.rect(60, 24, 13, 9, '#b87b48');
  for (let x = 61; x < 73; x += 3) p.rect(x, 25, 1, 8, '#8f5a30');
  for (const [x, y, c] of [[62, 21, '#ffffff'], [66, 19, '#f7bd4c'], [70, 21, '#e2718c'], [68, 23, '#ffffff']] as const) p.disc(x, y, 2, c);
}

function cat(p: Paint): void {
  p.sky(40, ['#f0a878', '#f6c08a', '#fad5a0', '#fce6bc']);
  p.disc(16, 24, 8, '#fff0c0');
  tree(p, 72, 38, 12, GREEN);
  fence(p, 34, 30);
  // Кот лежит на заборе
  oval(p, 42, 29, 16, 6, '#e08a42');
  p.disc(27, 25, 6, '#e08a42');
  p.sprite(21, 16, ['#.........#', '##.......##', '###.....###'], { '#': '#e08a42' });
  for (const x of [35, 41, 47, 53]) p.rect(x, 24, 2, 5, '#b96428');
  p.rect(24, 25, 2, 1, '#5a3018');
  p.rect(29, 25, 2, 1, '#5a3018');
  p.rect(27, 27, 1, 1, '#8a3a3a');
  p.rect(20, 28, 4, 1, '#fff3dc');
  p.rect(31, 28, 4, 1, '#fff3dc');
  p.line(57, 31, 61, 44, '#e08a42', 3);
  p.rect(60, 44, 5, 3, '#b96428');
  p.rect(30, 33, 4, 5, '#fff3dc');
}

function hammock(p: Paint): void {
  p.sky(44, DAY);
  p.hills(36, 3, 10, 2, '#a9d488');
  grass(p, 46);
  tree(p, 9, 50, 14, GREEN);
  tree(p, 76, 50, 14, GREEN);
  p.rect(8, 28, 4, 22, '#7a5236');
  p.rect(74, 28, 4, 22, '#7a5236');
  p.line(11, 30, 22, 36, '#6b5a4c');
  p.line(75, 30, 63, 36, '#6b5a4c');
  for (let x = 20; x < 66; x++) {
    const y = 35 + Math.sin(((x - 20) / 46) * Math.PI) * 11;
    p.rect(x, y, 1, 6, Math.floor(x / 4) % 2 ? '#e0584a' : '#fff1d6');
  }
  // Тот, кто читает
  p.disc(28, 36, 3, '#f1cfa8');
  p.rect(25, 32, 6, 2, '#7a4a2b');
  p.line(31, 39, 48, 43, '#4f8fc4', 4);
  p.line(48, 43, 60, 38, '#5a6b8c', 3);
  p.rect(34, 30, 8, 6, '#c2503f');
  p.rect(37, 30, 1, 6, '#fff1d6');
  p.rect(38, 55, 8, 3, '#f7f0dc');
  p.disc(56, 56, 2, '#e0584a');
}

function watermelon(p: Paint): void {
  p.rect(0, 0, W, H, '#fff6e6');
  for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) {
    if ((x + y) % 16 === 0) p.rect(x, y, 8, 8, '#e88a86');
    else if (x % 16 === 0 || y % 16 === 0) p.rect(x, y, 8, 8, '#f6c4bd');
  }
  oval(p, 30, 28, 24, 18, '#3f7a42');
  for (const dx of [-14, -5, 4, 13]) for (let y = -16; y <= 16; y++) {
    const w = Math.round(24 * Math.sqrt(1 - (y * y) / 325));
    if (Math.abs(dx) < w - 2) p.rect(30 + dx * (w / 24) + (y % 3 ? 0 : 1), 28 + y, 3, 1, '#8fc46a');
  }
  oval(p, 24, 19, 8, 3, '#6aa65a');
  p.line(30, 10, 34, 5, '#7a8a42', 2);
  // Ломоть
  for (let i = 0; i < 19; i++) p.rect(46 + i * 0.7, 36 + i, 34 - i * 1.4, 1, i < 0 ? '' : '#e8505a');
  p.rect(44, 33, 38, 2, '#3f7a42');
  p.rect(45, 35, 36, 2, '#dff0c0');
  for (const [x, y] of [[53, 40], [61, 42], [70, 40], [57, 46], [66, 47], [62, 51]] as const) p.rect(x, y, 1, 2, '#3a2a26');
  p.rect(6, 52, 26, 3, '#c9ced6');
  p.rect(6, 52, 26, 1, '#eef1f5');
  p.rect(32, 51, 12, 5, WOOD.d);
}

function rain(p: Paint): void {
  p.sky(46, ['#9fb8c4', '#b4c8cc', '#c9d8cc', '#e2e6c4']);
  const RAINBOW = ['#e88a86', '#f2b57a', '#f6dc8a', '#a9d08a', '#8fc0dc'];
  RAINBOW.forEach((c, i) => p.ring(42, 50, 40 - i, c));
  p.hills(42, 2, 9, 1, '#93b872');
  grass(p, 46, '#7fae58', '#9cc872', '#638f45');
  oval(p, 24, 56, 16, 4, '#9cc4d4');
  oval(p, 22, 55, 10, 1, '#c9e2ea');
  for (let i = 0; i < 38; i++) {
    const [x, y] = [p.pick(0, W), p.pick(0, 52)];
    p.rect(x, y, 1, 3, '#dfeef4');
  }
  // Зонтик на двоих
  for (let i = 0; i < 11; i++) p.rect(52 - Math.sqrt(i) * 5.4, 17 + i, Math.sqrt(i) * 10.8, 1, '#d8553a');
  for (let i = 2; i < 11; i++) p.rect(52 - Math.sqrt(i) * 1.8, 17 + i, Math.sqrt(i) * 3.6, 1, '#f7bd4c');
  p.rect(52, 14, 1, 38, '#5a463c');
  child(p, 46, 55, '#4f8fc4', '#7a4a2b');
  child(p, 58, 55, '#f2a0a8', '#4a3226');
  for (const x of [45, 47, 57, 59]) p.rect(x, 54, 2, 4, '#e8b04a');
}

function sunflowers(p: Paint): void {
  p.sky(40, ['#e88a5c', '#f2a868', '#f7c47c', '#fbdc9c']);
  p.disc(68, 34, 8, '#fff0c0');
  p.hills(40, 2, 8, 0, '#8fa552');
  p.rect(0, 46, W, 17, '#6e8a42');
  const flower = (x: number, y: number, r: number) => {
    p.rect(x, y, 2, H - y, '#5a7a38');
    p.disc(x - 5, y + r + 9, 3, '#7a9a48');
    p.disc(x + 6, y + r + 14, 3, '#7a9a48');
    for (let i = 0; i < 14; i++) p.disc(Math.round(x + Math.cos((i / 14) * 6.283) * r), Math.round(y + Math.sin((i / 14) * 6.283) * r), 2, i % 2 ? '#f7bd2c' : '#e89a1c');
    p.disc(x, y, r - 2, '#6b4226');
    p.disc(x - 1, y - 1, Math.max(1, r - 5), '#8f5e36');
  };
  flower(58, 30, 7);
  flower(16, 20, 9);
  flower(38, 28, 11);
  flower(75, 44, 6);
  flower(4, 44, 6);
}

function samovar(p: Paint): void {
  p.sky(36, ['#4f5a3c', '#7f7a48', '#c99a58', '#f0c480']);
  tree(p, 10, 38, 11, NIGHT);
  tree(p, 76, 38, 11, NIGHT);
  garland(p, 2, 5, 5);
  p.rect(0, 40, W, 23, '#fff6e6');
  p.rect(0, 40, W, 1, '#e2cfae');
  for (let x = 3; x < W; x += 9) {
    p.rect(x, 58, 5, 1, '#d8553a');
    p.rect(x + 2, 56, 1, 5, '#d8553a');
  }
  const [b, l, d] = ['#d99a35', '#ffdf8f', '#a06a1e'];
  p.rect(35, 48, 16, 3, d);
  p.rect(38, 45, 10, 3, b);
  p.disc(43, 34, 11, d);
  p.disc(42, 33, 10, b);
  p.rect(36, 26, 3, 12, l);
  p.rect(35, 21, 17, 3, d);
  p.rect(39, 17, 9, 4, b);
  p.rect(41, 13, 5, 4, d);
  p.rect(41, 37, 4, 2, d);
  p.rect(42, 39, 2, 3, d);
  p.line(43, 12, 47, 4, '#e8e2d0');
  p.line(47, 6, 44, 0, '#e8e2d0');
  for (const x of [14, 64]) {
    p.rect(x, 44, 11, 7, '#ffffff');
    p.rect(x, 46, 11, 1, '#4f8fc4');
    p.rect(x + 1, 43, 9, 2, '#a8562a');
    p.rect(x - 3, 51, 17, 2, '#cfdce6');
  }
  for (const [x, y] of [[29, 54], [36, 56], [33, 53]] as const) p.ring(x, y, 3, '#c98a42');
}

function kite(p: Paint): void {
  p.sky(48, DAY);
  cloud(p, 8, 14);
  cloud(p, 56, 30);
  p.hills(46, 4, 14, 0.5, '#9ccb68');
  p.hills(52, 2, 9, 2, '#7fb552');
  for (let i = 0; i < 11; i++) {
    p.rect(52 - i, 5 + i, i, 1, '#e0584a');
    p.rect(52, 5 + i, i, 1, '#f7bd4c');
  }
  for (let i = 0; i < 15; i++) {
    p.rect(42 + i * 0.7, 16 + i, 10 - i * 0.7, 1, '#4f8fc4');
    p.rect(52, 16 + i, 10 - i * 0.7, 1, '#7fc08a');
  }
  p.rect(52, 5, 1, 26, WOOD.d);
  p.rect(42, 16, 20, 1, WOOD.d);
  let [x, y] = [52, 31];
  for (let i = 0; i < 16; i++) {
    const nx = 52 - i * 1.9;
    const ny = 31 + i * 1.2 + Math.sin(i / 2) * 2;
    p.line(x, y, nx, ny, '#5a6b8c');
    if (i % 4 === 3) p.sprite(Math.round(nx) - 2, Math.round(ny) - 1, ['#.#', '###', '#.#'], { '#': '#e0584a' });
    [x, y] = [nx, ny];
  }
  child(p, 20, 57, '#f7bd4c', '#7a4a2b');
  p.line(22, 51, 24, 49, '#f1cfa8');
}

function radiola(p: Paint): void {
  p.rect(0, 0, W, 44, '#7f8f5c');
  for (let x = 4; x < W; x += 8) for (let y = (x % 16) / 2; y < 44; y += 8) p.rect(x, y, 2, 2, '#99a872');
  p.rect(6, 3, 24, 30, '#fff1d6');
  p.rect(9, 6, 18, 24, '#4a4f7c');
  p.rect(9, 20, 18, 10, '#c98a6a');
  p.rect(17, 6, 2, 24, '#fff1d6');
  p.rect(0, 44, W, 19, '#a5683f');
  p.rect(0, 44, W, 1, '#cf9464');
  p.rect(34, 18, 42, 28, '#7a4628');
  p.rect(34, 18, 42, 2, '#a86a40');
  p.rect(37, 34, 36, 9, '#e6cf9a');
  for (let x = 38; x < 72; x += 2) p.rect(x, 35, 1, 7, '#b9995f');
  p.rect(37, 46, 4, 3, '#4a2a18');
  p.rect(69, 46, 4, 3, '#4a2a18');
  oval(p, 52, 25, 14, 6, '#2c2a30');
  oval(p, 52, 25, 10, 4, '#45424c');
  oval(p, 52, 25, 4, 2, '#e0584a');
  p.line(70, 20, 62, 26, '#d9dde4', 2);
  p.disc(70, 21, 2, '#b9bec6');
  // Конверт и ноты
  p.rect(8, 48, 18, 13, '#e2718c');
  p.disc(17, 54, 4, '#fff1d6');
  for (const [x, y] of [[42, 9], [56, 5], [68, 11]] as const) p.sprite(x, y, ['..##', '..##', '..#.', '..#.', '###.', '##..'], { '#': '#fff1d6' });
}

function strawberries(p: Paint): void {
  p.rect(0, 0, W, H, '#a9c98a');
  for (let i = 0; i < 24; i++) {
    const [x, y] = [p.pick(0, W), p.pick(0, H)];
    p.disc(x, y, 4, i % 2 ? '#8fb46e' : '#7fa55e');
    p.rect(x - 3, y, 7, 1, '#bcd89c');
  }
  oval(p, 42, 38, 32, 16, '#3f6f9c');
  oval(p, 42, 35, 32, 14, '#ffffff');
  oval(p, 42, 35, 28, 11, '#e2ecf2');
  const berry = (x: number, y: number) => {
    p.disc(x, y, 5, '#c9303a');
    p.disc(x - 1, y - 1, 4, '#e8505a');
    p.rect(x - 2, y + 5, 5, 1, '#c9303a');
    p.rect(x - 1, y + 6, 3, 1, '#c9303a');
    for (const [dx, dy] of [[-3, 0], [0, 2], [2, -1], [-1, -2], [2, 3]] as const) p.rect(x + dx, y + dy, 1, 1, '#ffe39a');
    p.sprite(x - 3, y - 7, ['#..#..#', '.#####.', '..###..'], { '#': '#4f8a45' });
  };
  for (const [x, y] of [[26, 32], [38, 28], [51, 29], [60, 35], [32, 39], [45, 38], [54, 42]] as const) berry(x, y);
  berry(74, 54);
  p.sprite(8, 50, ['..###..', '.#####.', '###o###', '.#####.', '..###..'], { '#': '#ffffff', o: '#f7bd2c' });
}

function fireflies(p: Paint): void {
  p.sky(46, ['#2c3a3c', '#38493f', '#4b5f45', '#66784c']);
  tree(p, 12, 48, 13, ['#4f6b45', '#3f5839', '#2f4430']);
  p.hills(44, 2, 8, 0, '#31462f');
  grass(p, 48, '#3f5a38', '#557245', '#2f452c');
  const fly = (x: number, y: number) => {
    p.disc(x, y, 3, '#e8f08a33');
    p.disc(x, y, 1, '#eef59a');
    p.rect(x, y, 1, 1, '#ffffff');
  };
  // Банка
  p.disc(48, 38, 19, '#e8f08a22');
  p.rect(37, 22, 23, 32, '#b9d4c4');
  p.rect(39, 24, 19, 28, '#7f9f82');
  p.rect(39, 24, 3, 26, '#dff0e2');
  p.rect(37, 17, 23, 5, '#c9a05a');
  p.rect(37, 17, 23, 1, '#e8c888');
  for (const [x, y] of [[46, 30], [53, 36], [47, 43], [54, 47], [50, 27]] as const) fly(x, y);
  for (const [x, y] of [[26, 14], [70, 12], [74, 32], [22, 34], [66, 50], [30, 54], [10, 24], [60, 8]] as const) fly(x, y);
  for (let i = 0; i < 9; i++) p.rect(38 + i * 2.5, 50 - (i % 3), 1, 4, '#5f8a4f');
}

function rowing(p: Paint): void {
  p.sky(28, ['#e8a07c', '#f2b98c', '#f8d2a0', '#fbe6bc']);
  p.disc(60, 24, 6, '#fff3c8');
  p.hills(25, 3, 9, 0, '#7f9a5c');
  p.rect(0, 30, W, 33, '#6aa3a8');
  for (let y = 31; y < H; y += 2) p.rect(60 - 7 + p.pick(-3, 3), y, p.pick(7, 15), 1, '#f8d9a8');
  for (let i = 0; i < 40; i++) p.rect(p.pick(0, W), p.pick(32, H), p.pick(3, 10), 1, i % 2 ? '#8abdc0' : '#558c94');
  for (let i = 0; i < 8; i++) p.rect(15 + i, 42 + i, 46 - i * 2, 1, i < 2 ? WOOD.l : WOOD.b);
  p.rect(12, 41, 52, 1, WOOD.d);
  p.rect(22, 50, 32, 1, '#4a7a82');
  p.line(20, 44, 6, 54, WOOD.l);
  p.rect(3, 53, 5, 3, WOOD.l);
  // Рыбак в соломенной шляпе
  p.rect(32, 32, 7, 10, '#4f6f9c');
  p.disc(35, 28, 3, '#f1cfa8');
  p.rect(30, 25, 11, 2, '#f0cf7a');
  p.rect(32, 23, 7, 2, '#f0cf7a');
  p.line(38, 34, 70, 18, '#6b4a30');
  p.rect(70, 18, 1, 28, '#eef3f0');
  p.disc(70, 46, 1, '#e0584a');
  for (const x of [2, 5, 79, 82]) {
    p.rect(x, 40, 1, 23, '#4f7a42');
    p.rect(x - 1, 38, 3, 6, '#7a4a2b');
  }
}

function starfall(p: Paint): void {
  p.sky(48, ['#27304f', '#343f66', '#4c5480', '#7a6f92']);
  for (let i = 0; i < 46; i++) p.rect(p.pick(0, W), p.pick(0, 42), 1, 1, i % 4 ? '#c9d0ea' : '#fff3c8');
  for (const [x, y, n] of [[64, 5, 16], [30, 9, 11], [76, 22, 9]] as const) {
    p.line(x, y, x - n, y + n * 0.7, '#8f9ac4');
    p.line(x - n * 0.5, y + n * 0.35, x - n, y + n * 0.7, '#fff3c8');
    p.disc(Math.round(x - n), Math.round(y + n * 0.7), 1, '#ffffff');
  }
  house(p, 2, 50, 22, 16, '#ffd169', '#5a4a5c');
  tree(p, 76, 50, 10, ['#4a5f4c', '#394c3f', '#2a3a33']);
  p.hills(48, 2, 10, 0, '#33473a');
  p.rect(0, 53, W, 10, '#2c3e33');
  // Двое на крыше сарая
  p.rect(34, 46, 30, 12, '#5f4636');
  for (let x = 36; x < 64; x += 5) p.rect(x, 47, 1, 11, '#4a3529');
  p.rect(32, 44, 34, 3, '#7f5a42');
  for (const [x, c] of [[44, '#c9705a'], [53, '#7fa0c4']] as const) {
    p.rect(x - 2, 37, 6, 7, c);
    p.disc(x + 1, 34, 2, '#e8c4a0');
    p.rect(x - 1, 31, 5, 2, '#4a3226');
  }
  p.line(56, 38, 60, 33, '#7fa0c4');
}

function party(p: Paint): void {
  p.sky(42, ['#4a4a6c', '#80628a', '#c98480', '#f4b878']);
  house(p, 1, 46, 24, 30, '#ffd97a');
  house(p, 60, 46, 23, 34, '#ffd97a', '#c9977c');
  tree(p, 43, 46, 11, NIGHT);
  grass(p, 46, '#6f8a4a', '#8ba65c', '#566f3c');
  garland(p, 3, 9, 7);
  p.rect(22, 50, 42, 5, '#fff6e6');
  p.rect(22, 55, 42, 1, '#e0cda8');
  for (let x = 24; x < 64; x += 5) p.rect(x, 53, 2, 1, '#d8553a');
  p.rect(25, 56, 2, 6, WOOD.d);
  p.rect(59, 56, 2, 6, WOOD.d);
  p.disc(43, 47, 3, '#d99a35');
  p.rect(42, 42, 3, 3, '#d99a35');
  p.disc(33, 49, 2, '#4f8a45');
  p.disc(53, 48, 2, '#e8505a');
  for (const [x, c, hair] of [[10, '#e2718c', '#5a3a2a'], [17, '#4f8fc4', '#c98b3c'], [69, '#f7bd4c', '#3a2c26'], [76, '#7fc08a', '#8a5a38']] as const) child(p, x, 60, c, hair);
  for (const [x, c] of [[31, '#7f9fc4'], [55, '#c47f8f']] as const) {
    p.disc(x, 42, 2, '#f1cfa8');
    p.rect(x - 2, 45, 5, 5, c);
    p.rect(x - 2, 39, 5, 2, '#e8e2d8');
  }
}

const PICTURES: readonly ((p: Paint) => void)[] = [
  dusk, swing, bench, sandpit, dovecote, washing, bicycle, cat, hammock, watermelon,
  rain, sunflowers, samovar, kite, radiola, strawberries, fireflies, rowing, starfall, party,
];
export const PICTURES_DRAWN = PICTURES.length;

/** Части картины: три сверху и две снизу. */
const PARTS = [[0, 0, 28, 32], [28, 0, 28, 32], [56, 0, 28, 32], [0, 32, 42, 31], [42, 32, 42, 31]] as const;

/** Картина; закрытые части остаются прозрачными, под ними фон рамки. */
export function pictureArt(index: number, parts?: readonly boolean[]): HTMLCanvasElement {
  const paint = new Paint(PICTURE_WIDTH, PICTURE_HEIGHT, `picture-${index}`);
  PICTURES[index]!(paint);
  parts?.forEach((open, i) => {
    const [x, y, w, h] = PARTS[i]!;
    if (!open) paint.cutOut(x, y, w, h);
  });
  paint.canvas.className = 'picture';
  return paint.canvas;
}
