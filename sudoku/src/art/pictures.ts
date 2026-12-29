import { Paint } from './paint';

/** Двадцать картин мастерской. Размер и порядок после выпуска не менять: игроки их собирают. */
export const PICTURE_WIDTH = 84;
export const PICTURE_HEIGHT = 63;

const INK = '#33271f';
const BRASS = '#d9a441';
const BRASS_DARK = '#a8742a';
const CREAM = '#fbf3e2';
const SKIN = '#f1cfa0';

interface Face { rim?: string; edge?: string; face?: string; ink?: string; marks?: number }

/** Циферблат со стрелками. */
function dial(p: Paint, x: number, y: number, r: number, hour: number, minute: number, look: Face = {}): void {
  const { rim = BRASS, edge = BRASS_DARK, face = CREAM, ink = INK, marks = r > 6 ? 12 : 4 } = look;
  p.disc(x, y, r + 2, edge);
  p.disc(x, y, r + 1, rim);
  p.disc(x, y, r, face);
  for (let i = 0; i < marks; i++) {
    const a = (i / marks) * Math.PI * 2;
    const big = i % (marks / 4) === 0 && r > 8 ? 2 : 1;
    p.rect(x + Math.cos(a) * (r - 1.5) - (big - 1) / 2, y + Math.sin(a) * (r - 1.5) - (big - 1) / 2, big, big, ink);
  }
  const hand = (turn: number, length: number, w: number) => {
    const a = turn * Math.PI * 2 - Math.PI / 2;
    p.line(x, y, x + Math.cos(a) * length, y + Math.sin(a) * length, ink, w);
  };
  hand((hour + minute / 60) / 12, r * 0.5, r > 10 ? 2 : 1);
  hand(minute / 60, r * 0.78, 1);
  p.rect(x, y, 1, 1, rim);
}

/** Обои в полоску с цветочками. */
function wallpaper(p: Paint, height: number, base: string, stripe: string, flower: string): void {
  p.rect(0, 0, p.width, height, base);
  for (let x = 3; x < p.width; x += 12) {
    p.rect(x, 0, 3, height, stripe);
    for (let y = 5 + ((x / 12) % 2) * 5; y < height; y += 11) {
      p.rect(x + 7, y, 3, 1, flower);
      p.rect(x + 8, y - 1, 1, 3, flower);
    }
  }
}

function table(p: Paint, y: number, top: string, light: string, front: string): void {
  p.rect(0, y, p.width, p.height - y, top);
  p.rect(0, y, p.width, 1, light);
  for (let i = 0; i < 14; i++) p.rect(p.pick(0, 78), p.pick(y + 3, p.height), p.pick(5, 15), 1, front);
}

function pine(p: Paint, x: number, ground: number, tall: number, color: string): void {
  p.rect(x, ground - 3, 1, 3, '#4b3528');
  for (let i = 0; i < tall; i++) p.rect(x - i * 0.36, ground - 3 - tall + i, i * 0.72 + 1, 1, color);
}

function leafy(p: Paint, x: number, ground: number, r: number, leaf: string, light: string): void {
  p.rect(x - 1, ground - r - 3, 2, r + 3, '#6d4a32');
  p.disc(x, ground - r - 5, r, leaf);
  p.disc(x - Math.round(r * 0.3), ground - r - 5 - Math.round(r * 0.35), Math.round(r * 0.5), light);
}

function starsOver(p: Paint, count: number, height: number): void {
  for (let i = 0; i < count; i++) p.rect(p.pick(0, p.width), p.pick(1, height), 1, 1, i % 3 ? '#b9c3f2' : '#fff3cf');
}

/** 1. Ходики с кукушкой. */
function cuckoo(p: Paint): void {
  wallpaper(p, 63, '#dfe5c4', '#d3dbb3', '#c98a72');
  p.rect(0, 57, 84, 6, '#a8663f');
  p.rect(0, 57, 84, 1, '#c98655');
  // Домик
  for (let i = 0; i < 17; i++) p.rect(42 - i * 1.15, 4 + i * 0.7, i * 2.3 + 1, 2, '#7a4527');
  p.rect(28, 15, 28, 25, '#9a5f38');
  p.rect(28, 15, 2, 25, '#b87d4e');
  p.rect(54, 15, 2, 25, '#7a4527');
  p.rect(26, 39, 32, 3, '#7a4527');
  for (const [x, y] of [[24, 17], [57, 17], [23, 38], [58, 38]] as const) {
    p.rect(x, y, 4, 2, '#5f8f4a');
    p.rect(x + 1, y + 2, 2, 1, '#4a7a3a');
  }
  dial(p, 42, 30, 8, 3, 0, { rim: '#e6c47e', edge: '#7a4527' });
  // Окошко и кукушка
  p.rect(38, 10, 9, 8, '#4b2f1c');
  p.rect(35, 10, 3, 8, '#c98655');
  p.rect(47, 10, 3, 8, '#c98655');
  p.disc(43, 14, 2, '#5a9ab0');
  p.rect(41, 15, 5, 3, '#4a86a0');
  p.rect(44, 13, 1, 1, INK);
  p.rect(46, 14, 2, 1, '#f0b030');
  // Гири-шишки и маятник
  for (const [x, y] of [[34, 53], [50, 48]] as const) {
    p.rect(x, 42, 1, y - 42, BRASS_DARK);
    for (let i = 0; i < 7; i++) p.rect(x - 1.5 + (i > 4 ? 0.5 : 0), y + i, i > 5 ? 2 : 4, 1, i % 2 ? '#6d4326' : '#8a5a34');
  }
  p.line(42, 42, 45, 52, BRASS_DARK);
  p.disc(45, 54, 3, BRASS);
  p.rect(43, 52, 2, 1, '#fff0b0');
  // Котёнок смотрит вверх
  p.rect(9, 47, 9, 10, '#e6a24a');
  p.disc(14, 43, 4, '#f0b768');
  p.sprite(10, 37, ['#.....#', '##...##', '###.###'], { '#': '#e6a24a' });
  p.rect(12, 41, 1, 2, INK);
  p.rect(16, 41, 1, 2, INK);
  p.rect(14, 44, 1, 1, '#b8482c');
  p.line(8, 55, 4, 48, '#e6a24a', 2);
  for (const y of [49, 52, 55]) p.rect(10, y, 4, 1, '#c47f2c');
  // Полка с чашкой
  p.rect(66, 33, 18, 2, '#9a5f38');
  p.rect(70, 27, 8, 6, '#f7f1e5');
  p.rect(78, 28, 2, 3, '#f7f1e5');
  p.rect(70, 29, 8, 1, '#d9583b');
}

/** 2. Бабушкин будильник. */
function alarm(p: Paint): void {
  p.sky(42, ['#8fb7c9', '#c9d9c4', '#f6dda8']);
  p.disc(18, 26, 6, '#fff2b8');
  p.hills(36, 2, 12, 1, '#8fae72', 42);
  // Рама и занавески
  p.rect(0, 0, 84, 3, '#f7f1e5');
  p.rect(41, 0, 2, 42, '#f7f1e5');
  for (const [x, by] of [[0, 1], [84, -1]] as const) {
    for (let y = 3; y < 42; y++) {
      const w = 13 - Math.abs(y - 26) * 0.22;
      p.rect(by > 0 ? x : x - w, y, w, 1, '#e8a59a');
    }
    for (const d of [3, 7]) p.rect(x + by * d - (by < 0 ? 1 : 0), 3, 1, 36, '#d48a80');
  }
  p.rect(0, 42, 84, 21, '#f3ead6');
  for (let y = 44; y < 63; y += 5) for (let x = ((y - 44) / 5) % 2 ? 5 : 0; x < 84; x += 10) p.rect(x, y, 5, 5, '#c9574a');
  p.rect(0, 42, 84, 2, '#d9cdb8');
  // Будильник
  p.rect(28, 57, 32, 2, '#a9473d');
  p.line(33, 50, 29, 58, '#2f6f73', 3);
  p.line(51, 50, 55, 58, '#2f6f73', 3);
  p.disc(33, 16, 6, '#c9d6d6');
  p.disc(53, 16, 6, '#c9d6d6');
  p.rect(30, 13, 3, 2, '#ffffff');
  p.rect(50, 13, 3, 2, '#ffffff');
  p.rect(42, 10, 2, 9, '#6f8686');
  p.rect(40, 9, 6, 3, '#93a0a3');
  dial(p, 43, 36, 16, 7, 0, { rim: '#3f8f8a', edge: '#2f6f73' });
  p.rect(40, 26, 6, 1, '#c9574a');
  // Очки и клубок
  p.ring(68, 53, 3, INK);
  p.ring(76, 53, 3, INK);
  p.rect(71, 52, 2, 1, INK);
  p.disc(13, 53, 6, '#7a8fc4');
  p.line(8, 51, 17, 56, '#a5b6e0');
  p.line(9, 56, 17, 49, '#a5b6e0');
  p.line(18, 57, 27, 60, '#7a8fc4');
}

/** 3. Часы на башне. */
function tower(p: Paint): void {
  p.sky(63, ['#5f86b8', '#8fb0cf', '#c9d3cf', '#f4d9a8', '#f0b98a']);
  p.rect(6, 12, 16, 2, '#f7f1e5');
  p.rect(10, 10, 8, 2, '#f7f1e5');
  p.rect(62, 20, 14, 2, '#f7f1e5');
  // Крыши города
  const roofs = ['#b8593c', '#a34a33', '#c46f4a'];
  for (let i = 0; i < 8; i++) {
    const x = i * 11 - 3;
    const y = 44 + ((i * 5) % 7);
    p.rect(x, y, 11, 19, i % 2 ? '#e2c9a4' : '#d3b48c');
    for (let r = 0; r < 6; r++) p.rect(x - 1 + r, y - r, 13 - r * 2, 1, roofs[i % 3]!);
    p.rect(x + 3, y + 5, 2, 3, i % 3 ? '#5a8791' : '#ffd98a');
    p.rect(x + 7, y + 5, 2, 3, '#5a8791');
  }
  // Башня
  p.rect(30, 18, 24, 45, '#c9a57c');
  p.rect(30, 18, 3, 45, '#dfc09a');
  p.rect(51, 18, 3, 45, '#a8845f');
  for (let y = 22; y < 62; y += 5) for (let x = 34 + (y % 2) * 4; x < 50; x += 8) p.rect(x, y, 4, 1, '#b8936a');
  p.rect(27, 16, 30, 3, '#a8845f');
  p.rect(27, 38, 30, 2, '#a8845f');
  for (let i = 0; i < 13; i++) p.rect(42 - i, 3 + i, i * 2 + 1, 1, i % 4 ? '#3f7a78' : '#58958f');
  p.rect(42, 0, 1, 3, BRASS);
  dial(p, 42, 28, 7, 10, 10);
  p.rect(38, 43, 8, 9, '#5a3b28');
  p.disc(42, 43, 4, '#5a3b28');
  p.disc(42, 45, 3, BRASS);
  p.rect(39, 47, 7, 2, BRASS);
  // Голуби
  for (const [x, y] of [[15, 27], [22, 33], [66, 31], [72, 12]] as const) p.sprite(x, y, ['#...#', '.#.#.', '..#..'], { '#': '#fdf8ee' });
}

/** 4. Дедушкины карманные часы. */
function pocket(p: Paint): void {
  p.rect(0, 0, 84, 63, '#6b4a3a');
  for (let x = 0; x < 84; x += 6) for (let y = 0; y < 63; y += 6) p.rect(x, y, 3, 3, (x + y) % 12 ? '#74513f' : '#624233');
  // Карман жилета
  p.rect(0, 40, 48, 2, '#4f3428');
  p.rect(0, 42, 48, 21, '#5d3f31');
  for (let x = 1; x < 48; x += 4) p.rect(x, 43, 2, 1, '#a08060');
  // Цепочка
  const chain = [[6, 40], [11, 32], [18, 26], [27, 22], [36, 17], [46, 12], [54, 9]] as const;
  chain.slice(1).forEach(([x, y], i) => {
    const [a, b] = chain[i]!;
    for (let s = 0; s <= 4; s++) p.rect(a + ((x - a) * s) / 4, b + ((y - b) * s) / 4, 2, 2, s % 2 ? BRASS : '#ffe39a');
  });
  p.disc(57, 9, 3, BRASS);
  p.disc(57, 9, 1, '#6b4a3a');
  p.rect(55, 12, 5, 4, BRASS_DARK);
  dial(p, 57, 35, 17, 8, 20);
  dial(p, 57, 44, 3, 6, 0, { marks: 4, rim: '#e0cfae', edge: '#e0cfae' });
  p.line(48, 24, 51, 21, '#ffffff');
  // Фотография и пуговицы
  p.rect(6, 5, 22, 15, '#f4e6c8');
  p.rect(8, 7, 18, 11, '#b99a70');
  p.disc(14, 11, 2, '#f1dcb8');
  p.rect(12, 14, 5, 4, '#5a4a3a');
  p.disc(20, 11, 2, '#f1dcb8');
  p.rect(18, 14, 5, 4, '#efe2cc');
  for (const y of [47, 57]) {
    p.disc(74, y, 3, '#c9a57c');
    p.rect(73, y, 1, 1, INK);
    p.rect(75, y, 1, 1, INK);
  }
}

/** 5. Солнечные часы в саду. */
function sundial(p: Paint): void {
  p.sky(34, ['#7fb9d6', '#a9d3dc', '#d8ead8']);
  p.disc(12, 10, 6, '#fff2a8');
  p.hills(28, 3, 11, 0, '#8dbf86');
  p.hills(35, 1.5, 17, 2, '#6fae68');
  leafy(p, 72, 42, 11, '#4f8f55', '#74b06e');
  leafy(p, 7, 40, 6, '#5a9a5c', '#83bd78');
  for (let i = 0; i < 12; i++) p.rect(20 + i * 4, 33, 2, 7, '#f7f1e5');
  p.rect(19, 35, 48, 1, '#f7f1e5');
  p.rect(0, 40, 84, 23, '#79b566');
  for (let i = 0; i < 40; i++) p.rect(p.pick(0, 84), p.pick(41, 63), 1, 2, '#5f9e52');
  // Дорожка и постамент
  for (let i = 0; i < 12; i++) p.rect(40 - i, 51 + i, 10 + i * 2, 1, '#e2cfa0');
  p.rect(36, 40, 14, 15, '#c4bda9');
  p.rect(36, 40, 3, 15, '#dcd6c4');
  p.rect(33, 53, 20, 3, '#aaa28e');
  for (let y = -5; y <= 5; y++) {
    const w = Math.round(Math.sqrt(1 - (y / 5.6) ** 2) * 19);
    p.rect(43 - w, 36 + y, w * 2 + 1, 1, y > 3 ? '#aaa28e' : '#e8e1ce');
  }
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.06 + i * 0.11);
    p.rect(43 + Math.cos(a) * 15, 35 + Math.sin(a) * 3.6, 2, 1, '#7a7260');
  }
  for (let i = 0; i < 9; i++) p.rect(43, 26 + i, i * 0.9 + 1, 1, BRASS);
  p.line(44, 35, 57, 37, '#8f8875');
  // Розы, бабочка и ёжик
  for (const [x, y, c] of [[5, 52, '#d9583b'], [13, 57, '#e88fa0'], [21, 50, '#f0c23c'], [66, 53, '#e88fa0'], [77, 57, '#d9583b']] as const) {
    p.rect(x + 1, y + 2, 1, 5, '#3f7a3f');
    p.disc(x + 1, y, 2, c);
    p.rect(x + 1, y, 1, 1, '#fff0c8');
  }
  p.sprite(58, 18, ['##.##', '#####', '.#.#.'], { '#': '#f08a4a' });
  p.disc(60, 58, 3, '#7a5c44');
  p.rect(57, 58, 8, 3, '#7a5c44');
  p.rect(64, 59, 3, 2, '#e2c09a');
  p.rect(66, 59, 1, 1, INK);
}

/** 6. Песочные часы. */
function hourglass(p: Paint): void {
  p.rect(0, 0, 84, 63, '#3c3a5c');
  for (let i = 0; i < 24; i++) p.disc(60, 24, 24 - i, i < 8 ? '#454067' : i < 16 ? '#544a70' : '#6b577a');
  // Книги
  const books = ['#a34a33', '#3f7a78', '#d9a441', '#7a5c8e', '#4f7f4a'];
  p.rect(0, 25, 30, 2, '#6d4a32');
  for (let i = 0; i < 7; i++) {
    const tall = 14 + ((i * 7) % 6);
    p.rect(1 + i * 4, 25 - tall, 3, tall, books[i % 5]!);
    p.rect(1 + i * 4, 28 - tall, 3, 1, '#f2d79a');
  }
  table(p, 50, '#7d5238', '#a9744c', '#6b4330');
  // Часы
  p.rect(28, 8, 28, 4, '#a9744c');
  p.rect(28, 8, 28, 1, '#d7a873');
  p.rect(28, 50, 28, 4, '#a9744c');
  p.rect(28, 50, 28, 1, '#d7a873');
  p.rect(30, 12, 2, 38, '#8a5a34');
  p.rect(52, 12, 2, 38, '#8a5a34');
  for (let i = 0; i < 19; i++) {
    const w = Math.max(1, Math.round(Math.sqrt(1 - (i / 19) ** 2) * 9));
    p.rect(42 - w, 12 + i, w * 2, 1, '#a9c9d4');
    p.rect(42 - w, 49 - i, w * 2, 1, '#a9c9d4');
    if (i > 8) p.rect(42 - w + 1, 12 + i, Math.max(1, w * 2 - 2), 1, '#f0c668');
    if (i < 9) p.rect(33 + i, 49 - i, Math.max(1, (9 - i) * 2), 1, '#f0c668');
  }
  p.rect(41, 30, 1, 14, '#ffe39a');
  p.rect(35, 14, 1, 9, '#e8f6fa');
  p.rect(35, 41, 1, 5, '#e8f6fa');
  // Свеча, перо и письмо
  p.rect(70, 36, 5, 15, '#f7f1e5');
  p.rect(66, 50, 13, 3, BRASS);
  p.rect(72, 34, 1, 2, INK);
  p.sprite(70, 27, ['..#..', '.###.', '.#o#.', '#ooo#', '.#o#.'], { '#': '#ffb648', o: '#fff6cf' });
  p.rect(6, 54, 18, 7, '#f4e6c8');
  for (const y of [56, 58]) p.rect(8, y, 12, 1, '#a08a6a');
  p.line(18, 57, 27, 44, '#f7f1e5', 2);
}

/** 7. Вокзальные часы. */
function station(p: Paint): void {
  p.sky(40, ['#8c93b8', '#c0a9b4', '#f0c4a0']);
  p.rect(0, 0, 84, 5, '#4a5a62');
  for (let x = 0; x < 84; x += 14) p.line(x, 5, x + 7, 9, '#4a5a62', 1);
  p.rect(0, 9, 84, 1, '#4a5a62');
  p.rect(4, 5, 3, 46, '#3a4850');
  p.rect(77, 5, 3, 46, '#3a4850');
  // Поезд
  p.rect(22, 25, 62, 23, '#2f6f5a');
  p.rect(22, 25, 62, 2, '#1f4f40');
  p.rect(22, 41, 62, 2, '#f0c23c');
  for (const x of [27, 39, 51, 63]) {
    p.rect(x, 29, 9, 9, '#ffe3a0');
    p.rect(x, 29, 9, 1, '#fff6d8');
    p.rect(x + 4, 29, 1, 9, '#2f6f5a');
  }
  p.disc(56, 35, 2, '#6d3f2e');
  p.rect(54, 36, 5, 2, '#d9583b');
  p.rect(66, 32, 1, 4, SKIN);
  p.rect(18, 45, 66, 3, '#3a3a40');
  for (const x of [30, 42, 62, 74]) p.disc(x, 48, 3, '#26262c');
  // Перрон
  p.rect(0, 51, 84, 12, '#b9a78f');
  p.rect(0, 51, 84, 1, '#e2d3ba');
  p.rect(0, 54, 84, 1, '#f0e0b0');
  for (let x = 6; x < 84; x += 15) p.rect(x, 55, 1, 8, '#a5937b');
  // Двусторонние часы
  p.rect(20, 9, 2, 5, '#3a4850');
  dial(p, 21, 23, 10, 9, 41, { rim: '#3a4850', edge: '#26323a', face: '#fffdf4' });
  // Провожающий с букетом и чемодан
  p.disc(12, 37, 3, '#4b3528');
  p.rect(11, 37, 4, 3, SKIN);
  p.rect(8, 41, 8, 12, '#4a6fa0');
  p.rect(9, 53, 2, 6, '#33384a');
  p.rect(13, 53, 2, 6, '#33384a');
  p.line(15, 43, 18, 39, '#4a6fa0', 2);
  p.disc(19, 37, 2, '#e88fa0');
  p.rect(18, 39, 2, 3, '#5f9e52');
  p.rect(24, 52, 13, 8, '#9a5f38');
  p.rect(28, 50, 5, 2, '#6d4326');
  p.rect(27, 52, 1, 8, BRASS);
  p.rect(33, 52, 1, 8, BRASS);
}

/** 8. Часы к выпускному. */
function graduation(p: Paint): void {
  p.rect(0, 0, 84, 63, '#7f3f55');
  for (let x = 0; x < 84; x += 9) p.rect(x, 0, 4, 63, '#8a4a60');
  // Подарочная коробка
  p.rect(10, 26, 46, 32, '#f3e8d6');
  p.rect(10, 26, 46, 3, '#ffffff');
  p.rect(13, 30, 40, 26, '#4a6fa0');
  p.rect(13, 30, 40, 2, '#36557f');
  p.disc(33, 43, 13, '#5f86b8');
  // Наручные часы
  p.rect(28, 28, 10, 6, '#7a4527');
  p.rect(28, 52, 10, 6, '#7a4527');
  for (const y of [30, 54, 56]) p.rect(32, y, 2, 1, '#4b2f1c');
  dial(p, 33, 43, 9, 5, 5, { face: '#fffdf4' });
  p.rect(44, 42, 2, 3, BRASS_DARK);
  // Лента
  p.rect(10, 20, 46, 3, '#f0c23c');
  p.disc(27, 18, 4, '#f0c23c');
  p.disc(39, 18, 4, '#f0c23c');
  p.disc(27, 18, 2, '#c9983c');
  p.disc(39, 18, 2, '#c9983c');
  p.disc(33, 20, 2, '#ffe39a');
  // Диплом и шапочка
  p.rect(60, 46, 20, 6, '#fbf3e2');
  p.rect(60, 51, 20, 1, '#d9cdb8');
  p.rect(68, 45, 4, 8, '#c9574a');
  p.rect(65, 25, 12, 6, '#2b3350');
  for (let i = 0; i < 5; i++) {
    p.rect(71 - i * 2.4, 17 + i, i * 4.8 + 1, 1, '#3a4568');
    p.rect(71 - (4 - i) * 2.4, 22 + i, (4 - i) * 4.8 + 1, 1, '#2b3350');
  }
  p.line(80, 21, 80, 31, '#f0c23c');
  p.rect(79, 31, 3, 4, '#f0c23c');
  const paper = ['#f0c23c', '#8fd6e0', '#e88fa0', '#fbf3e2'];
  for (let i = 0; i < 34; i++) p.rect(p.pick(1, 82), p.pick(1, 15), p.pick(1, 3), 1, paper[i % 4]!);
}

/** 9. Кухонные часы. */
function kitchen(p: Paint): void {
  p.rect(0, 0, 84, 44, '#d8ebe4');
  for (let y = 0; y < 44; y += 8) p.rect(0, y, 84, 1, '#bcd8ce');
  for (let x = 0; x < 84; x += 8) p.rect(x, 0, 1, 44, '#bcd8ce');
  // Часы-тарелка
  dial(p, 24, 20, 13, 12, 30, { rim: '#d9583b', edge: '#a8402a', face: '#fffdf4' });
  p.rect(17, 15, 1, 3, '#d9583b');
  p.rect(30, 24, 1, 3, '#5f9e52');
  // Полка с банками
  p.rect(46, 20, 36, 2, '#b9824f');
  for (const [x, c] of [[48, '#c23f2a'], [57, '#e6a24a'], [66, '#7a5c8e']] as const) {
    p.rect(x, 10, 7, 10, '#e8f3f0');
    p.rect(x + 1, 12, 5, 7, c);
    p.rect(x, 8, 7, 2, '#f7f1e5');
    p.rect(x + 2, 14, 3, 2, '#fbf3e2');
  }
  p.rect(75, 14, 6, 6, '#c46f4a');
  p.disc(78, 11, 4, '#5f9e52');
  // Стол, пирог и чайник
  table(p, 44, '#d7a873', '#f0c99a', '#c4925c');
  p.rect(4, 53, 32, 3, '#f7f1e5');
  p.rect(6, 45, 28, 8, '#d9954a');
  p.rect(6, 45, 28, 2, '#f0bd70');
  for (let x = 9; x < 33; x += 5) p.rect(x, 47, 2, 5, '#b8482c');
  for (const x of [12, 20, 28]) for (let i = 0; i < 6; i++) p.rect(x + (i % 4 < 2 ? 0 : 1), 38 + i, 1, 1, '#ffffff');
  p.disc(60, 45, 9, '#4a86a0');
  p.rect(51, 45, 19, 9, '#4a86a0');
  p.rect(53, 40, 3, 6, '#8fc0d0');
  p.rect(56, 34, 9, 2, '#36687f');
  p.rect(59, 32, 3, 2, '#f0c23c');
  p.line(69, 48, 76, 40, '#4a86a0', 3);
  p.ring(49, 46, 4, '#36687f');
  for (const x of [56, 60, 64]) p.disc(x, 48, 1, '#fbf3e2');
  p.rect(72, 53, 8, 6, '#fbf3e2');
  p.rect(80, 54, 2, 3, '#fbf3e2');
  p.rect(73, 53, 6, 1, '#a8663f');
}

/** 10. Каминные часы. */
function mantel(p: Paint): void {
  p.rect(0, 0, 84, 63, '#5a3f4e');
  for (let y = 3; y < 26; y += 7) for (let x = (y % 2) * 5; x < 84; x += 10) p.rect(x, y, 2, 2, '#6b4d5c');
  // Портрет-пейзаж
  p.rect(4, 3, 20, 15, BRASS_DARK);
  p.rect(6, 5, 16, 11, '#a9c9d4');
  p.rect(6, 11, 16, 5, '#6fa068');
  p.disc(17, 8, 1, '#fff2a8');
  // Полка и топка
  p.rect(6, 26, 72, 4, '#efe6d6');
  p.rect(6, 29, 72, 1, '#c4b8a2');
  p.rect(10, 30, 64, 33, '#dcd0ba');
  p.rect(10, 30, 3, 33, '#efe6d6');
  p.rect(20, 36, 44, 27, '#2b1f22');
  p.rect(20, 35, 44, 1, '#c4b8a2');
  p.disc(42, 58, 12, '#5a2a1e');
  p.disc(42, 58, 9, '#8f3a1e');
  // Огонь
  const flames = [[30, 9], [34, 14], [38, 11], [42, 17], [46, 12], [50, 14], [54, 8]] as const;
  for (const [x, tall] of flames) {
    for (let i = 0; i < tall; i++) p.rect(x - (tall - i) * 0.02, 58 - i, i < tall * 0.6 ? 3 : 1.5, 1, i < tall * 0.35 ? '#fff0b0' : i < tall * 0.7 ? '#ffb648' : '#ee6b34');
  }
  p.rect(26, 57, 33, 3, '#7a4a2c');
  p.rect(28, 60, 30, 3, '#5f3820');
  p.rect(26, 57, 2, 3, '#d7a873');
  // Часы
  p.rect(30, 23, 24, 3, '#3a2a30');
  p.rect(33, 8, 18, 15, '#4f7f7a');
  p.disc(42, 9, 9, '#4f7f7a');
  p.rect(33, 9, 1, 14, '#74a59d');
  dial(p, 42, 12, 7, 6, 55);
  p.disc(42, 0, 1, BRASS);
  for (const x of [31, 52]) p.rect(x, 10, 2, 13, BRASS);
  // Подсвечники и кресло
  for (const x of [17, 66]) {
    p.rect(x - 2, 25, 6, 1, BRASS);
    p.rect(x, 15, 2, 10, '#fbf3e2');
    p.rect(x, 12, 1, 3, '#ffcf4d');
  }
  p.rect(70, 44, 14, 19, '#a34a3f');
  p.disc(80, 44, 9, '#a34a3f');
  p.rect(66, 52, 6, 11, '#8a3a32');
  p.disc(68, 52, 3, '#b85a4c');
}

/** 11. Шахматные часы. */
function chess(p: Paint): void {
  leafyPark(p);
  p.rect(0, 46, 84, 17, '#8fae72');
  p.rect(0, 46, 84, 1, '#a9c28a');
  // Доска на столе
  p.rect(4, 44, 76, 19, '#b9824f');
  p.rect(4, 44, 76, 1, '#dcae7a');
  for (let y = 0; y < 3; y++) for (let x = 0; x < 8; x++) p.rect(10 + x * 8, 48 + y * 5, 8, 5, (x + y) % 2 ? '#6d4326' : '#f3e2c0');
  // Двойные часы
  p.rect(16, 17, 52, 25, '#7a4527');
  p.rect(16, 17, 52, 2, '#a8663f');
  p.rect(16, 40, 52, 3, '#5a3018');
  p.rect(24, 13, 7, 4, BRASS);
  p.rect(53, 15, 7, 2, BRASS);
  dial(p, 29, 30, 9, 11, 58, { face: '#fffdf4' });
  dial(p, 55, 30, 9, 11, 40, { face: '#fffdf4' });
  p.rect(29, 20, 1, 3, '#c23f2a');
  // Фигуры
  const king = ['..#..', '.###.', '..#..', '.###.', '#####', '.###.', '.###.', '.###.', '#####'];
  const horse = ['..##.', '.####', '####.', '.###.', '..###', '.####', '#####'];
  const pawn = ['.##.', '####', '.##.', '.##.', '####'];
  p.sprite(4, 42, king, { '#': '#fbf3e2' });
  p.sprite(74, 42, king, { '#': '#33271f' });
  p.sprite(27, 48, horse, { '#': '#fbf3e2' });
  p.sprite(51, 47, horse, { '#': '#33271f' });
  p.sprite(40, 54, pawn, { '#': '#fbf3e2' });
  p.sprite(62, 53, pawn, { '#': '#33271f' });
  p.sprite(14, 55, pawn, { '#': '#fbf3e2' });
}

function leafyPark(p: Paint): void {
  p.sky(46, ['#f3d79a', '#f6e2b4', '#f8edcf']);
  for (const [x, r, a, b] of [[8, 10, '#d98a3a', '#eeae5a'], [77, 11, '#c96a34', '#e6924e'], [42, 8, '#d9a441', '#f0c668']] as const) leafy(p, x, 44, r, a, b);
  for (let i = 0; i < 14; i++) p.rect(p.pick(0, 82), p.pick(2, 40), 2, 1, ['#d9583b', '#e6a24a', '#b8702c'][i % 3]!);
}

/** 12. Метроном у пианино. */
function metronome(p: Paint): void {
  wallpaper(p, 40, '#cfd9e6', '#c2cedf', '#e8b8a8');
  // Ноты
  p.rect(6, 8, 34, 24, '#fbf3e2');
  p.rect(23, 8, 1, 24, '#d9cdb8');
  for (const y of [12, 20]) for (let i = 0; i < 4; i++) p.rect(8, y + i * 2, 30, 1, '#b9ad98');
  for (const [x, y] of [[10, 15], [14, 13], [18, 17], [27, 14], [32, 16], [11, 22], [17, 25], [28, 23], [34, 21]] as const) {
    p.rect(x, y, 2, 2, INK);
    p.rect(x + 1, y - 4, 1, 4, INK);
  }
  // Пианино
  p.rect(0, 33, 84, 8, '#4b2f2a');
  p.rect(0, 33, 84, 1, '#7a5248');
  p.rect(0, 41, 84, 5, '#3a221e');
  p.rect(0, 46, 84, 12, '#fffaf0');
  for (let x = 0; x < 84; x += 6) p.rect(x, 46, 1, 12, '#c4b8a2');
  for (let i = 0; i < 14; i++) if (![2, 6, 9, 13].includes(i)) p.rect(4 + i * 6, 46, 4, 7, '#2b1f22');
  p.rect(0, 58, 84, 5, '#4b2f2a');
  // Метроном
  for (let i = 0; i < 29; i++) p.rect(62 - 4 - i * 0.28, 4 + i, 8 + i * 0.56, 1, i < 2 ? '#7a4527' : '#a8663f');
  for (let i = 3; i < 26; i++) p.rect(62 - 2 - i * 0.18, 4 + i, 4 + i * 0.36, 1, '#f3e2c0');
  for (let y = 9; y < 27; y += 3) p.rect(63, y, 2, 1, '#a08a6a');
  p.rect(52, 31, 21, 3, '#7a4527');
  p.line(62, 29, 70, 5, '#6f8686');
  p.rect(66, 11, 4, 4, BRASS);
  p.disc(62, 29, 1, BRASS);
  // Дуги движения
  for (const [x, y] of [[74, 7], [76, 10], [50, 7], [48, 10]] as const) p.rect(x, y, 2, 1, '#7a8fc4');
  // Кошачий хвост и лапа на клавишах
  p.rect(8, 52, 8, 11, '#6f6a72');
  p.rect(9, 52, 2, 3, '#fbf3e2');
  p.rect(13, 52, 2, 3, '#fbf3e2');
}

/** 13. Маятник в коридоре. */
function hallway(p: Paint): void {
  p.rect(0, 0, 84, 63, '#40566a');
  p.rect(0, 34, 84, 2, '#5f7a90');
  p.rect(0, 36, 84, 18, '#354a5c');
  for (let x = 3; x < 84; x += 12) p.rect(x, 39, 8, 12, '#40566a');
  // Окно и лунный свет
  p.rect(4, 5, 20, 26, '#f3e8d6');
  p.rect(6, 7, 16, 22, '#1f2c4a');
  p.disc(16, 13, 4, '#fff3cf');
  p.rect(9, 20, 1, 1, '#fff3cf');
  p.rect(9, 10, 1, 1, '#b9c3f2');
  p.rect(13, 7, 2, 22, '#f3e8d6');
  p.rect(6, 17, 16, 1, '#f3e8d6');
  p.rect(0, 54, 84, 9, '#8a5a3c');
  for (let i = 0; i < 9; i++) p.rect(8 + i * 1.6, 54 + i, 24, 1, '#b3a08e');
  // Напольные часы
  p.rect(35, 2, 24, 4, '#8a5230');
  p.disc(47, 4, 5, '#8a5230');
  p.rect(37, 5, 20, 19, '#a8663f');
  p.rect(38, 24, 18, 29, '#8a5230');
  p.rect(35, 52, 24, 7, '#a8663f');
  p.rect(35, 52, 24, 1, '#d09a6a');
  p.rect(37, 5, 1, 19, '#d09a6a');
  dial(p, 47, 15, 7, 11, 5);
  p.rect(41, 27, 12, 23, '#2b1f22');
  p.rect(41, 27, 12, 1, BRASS);
  p.line(47, 28, 44, 42, BRASS);
  p.disc(44, 44, 3, BRASS);
  p.rect(42, 42, 2, 1, '#fff0b0');
  p.rect(51, 28, 1, 9, '#c4b8a2');
  p.rect(50, 37, 3, 6, BRASS_DARK);
  // Вешалка и тапочки
  p.rect(66, 13, 16, 2, '#8a5230');
  for (const x of [68, 74, 80]) p.rect(x, 15, 1, 3, BRASS);
  p.rect(66, 18, 7, 24, '#b8593c');
  p.rect(68, 18, 1, 24, '#d57a5a');
  p.rect(75, 18, 5, 17, '#e6c47e');
  p.disc(78, 12, 3, '#4f6a4a');
  p.rect(74, 13, 9, 1, '#4f6a4a');
  for (const x of [66, 73]) {
    p.rect(x, 57, 5, 3, '#c9574a');
    p.rect(x + 1, 57, 2, 1, '#fbf3e2');
  }
}

/** 14. Школьный звонок. */
function school(p: Paint): void {
  p.rect(0, 0, 84, 63, '#f0dfb0');
  p.rect(0, 40, 84, 14, '#7fae9a');
  p.rect(0, 40, 84, 1, '#5f8f7c');
  // Доска
  p.rect(3, 6, 42, 28, '#a8663f');
  p.rect(5, 8, 38, 24, '#2f5a4a');
  p.sprite(9, 11, ['###...#...###', '..#..##.....#', '.##.#.#...##.', '..#...#..#...', '###...#..####'], { '#': '#e8f3ec' });
  p.rect(9, 20, 18, 1, '#a9c9b8');
  p.rect(9, 23, 26, 1, '#a9c9b8');
  p.disc(35, 14, 4, '#e6c47e');
  p.rect(33, 13, 1, 1, INK);
  p.rect(37, 13, 1, 1, INK);
  p.rect(34, 16, 3, 1, INK);
  p.rect(5, 33, 8, 1, '#ffffff');
  // Часы и звонок
  dial(p, 57, 17, 9, 8, 30, { rim: '#4a6fa0', edge: '#36557f', face: '#fffdf4' });
  p.rect(70, 9, 12, 14, '#c9d6d6');
  p.disc(76, 16, 6, '#c23f2a');
  p.disc(74, 14, 2, '#ee8a70');
  p.rect(75, 24, 2, 4, '#6f8686');
  for (const [x, y] of [[69, 6], [82, 6], [68, 26], [82, 27]] as const) p.rect(x, y, 1, 2, '#c23f2a');
  // Ребята бегут
  p.rect(0, 54, 84, 9, '#c4925c');
  p.rect(0, 54, 84, 1, '#e2b884');
  const kids = [[14, '#6d3f2e', '#d9583b', '#36557f'], [38, '#e6b45a', '#4a86a0', '#33384a'], [63, '#33271f', '#7a5c8e', '#4a6fa0']] as const;
  for (const [x, hair, shirt, legs] of kids) {
    p.disc(x, 38, 3, hair);
    p.rect(x, 38, 4, 3, SKIN);
    p.rect(x - 2, 42, 6, 9, shirt);
    p.rect(x - 5, 42, 4, 7, '#e6a24a');
    p.line(x + 3, 44, x + 7, 41, SKIN, 2);
    p.line(x - 1, 51, x - 4, 57, legs, 2);
    p.line(x + 2, 51, x + 5, 57, legs, 2);
  }
}

/** 15. Новогодняя полночь. */
function midnight(p: Paint): void {
  p.sky(63, ['#182044', '#232c5a', '#343a70', '#4a4a80']);
  starsOver(p, 30, 26);
  // Салют
  for (const [x, y, c] of [[16, 13, '#ffcf6a'], [68, 11, '#ff9a8a'], [57, 22, '#9ae0d8']] as const) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      for (const d of [3, 5, 8]) p.rect(x + Math.cos(a) * d, y + Math.sin(a) * d, 1, 1, d === 8 ? '#fff6d8' : c);
    }
  }
  // Часы на площади
  p.rect(34, 30, 16, 25, '#8a6a86');
  p.rect(34, 30, 2, 25, '#a88aa0');
  p.rect(31, 27, 22, 4, '#6b4d6c');
  for (let i = 0; i < 9; i++) p.rect(42 - i, 4 + i * 0.8, i * 2 + 1, 1, '#6b4d6c');
  p.rect(32, 10, 20, 18, '#8a6a86');
  dial(p, 42, 19, 8, 12, 0, { face: '#fff6cf' });
  p.rect(39, 44, 6, 11, '#ffd98a');
  p.rect(39, 44, 6, 1, '#fff6d8');
  // Снег и ёлки
  p.hills(54, 1.2, 9, 0, '#dfe6f7');
  for (const [x, tall] of [[8, 25], [75, 27], [22, 16], [62, 15]] as const) {
    pine(p, x, 57, tall, '#2f6a58');
    for (let i = 5; i < tall; i += 4) p.rect(x + ((i % 8) - 4) * 0.4, 54 - tall + i, 2, 1, ['#ffcf4d', '#ff7a5a', '#8fd6e0'][i % 3]!);
    p.rect(x - 1, 52 - tall, 3, 2, '#ffcf4d');
  }
  // Компания
  for (const [x, c, hat] of [[29, '#c23f2a', '#fbf3e2'], [34, '#3f8f8a', '#f0c23c'], [51, '#7a5c8e', '#d9583b'], [56, '#d9a441', '#4a6fa0']] as const) {
    p.disc(x, 51, 2, SKIN);
    p.rect(x - 2, 48, 5, 2, hat);
    p.rect(x - 2, 54, 5, 6, c);
  }
  for (let i = 0; i < 45; i++) p.rect(p.pick(0, 84), p.pick(0, 60), 1, 1, '#ffffff');
}

/** 16. Корабельный хронометр. */
function ship(p: Paint): void {
  p.rect(0, 0, 84, 63, '#8a5a3c');
  for (let y = 0; y < 44; y += 8) {
    p.rect(0, y, 84, 1, '#6d4326');
    for (let i = 0; i < 4; i++) p.rect(p.pick(0, 78), y + p.pick(2, 7), p.pick(5, 13), 1, '#7d4f33');
  }
  // Иллюминатор
  p.disc(20, 20, 16, BRASS_DARK);
  p.disc(20, 20, 15, BRASS);
  p.disc(20, 20, 12, '#a9d3dc');
  for (let y = 23; y <= 32; y++) {
    const w = Math.floor(Math.sqrt(150 - (y - 20) ** 2));
    p.rect(20 - w, y, w * 2 + 1, 1, y % 3 ? '#3f7f96' : '#5f9fb4');
  }
  p.rect(17, 21, 9, 2, '#7a4527');
  p.rect(21, 12, 1, 9, '#5a3018');
  for (let i = 0; i < 7; i++) p.rect(22, 13 + i, i * 0.7 + 1, 1, '#fdf8ee');
  p.sprite(10, 13, ['#.#', '.#.'], { '#': '#fdf8ee' });
  for (let i = 0; i < 6; i++) p.rect(20 + Math.cos(i * 1.047) * 14, 20 + Math.sin(i * 1.047) * 14, 1, 1, '#6d4326');
  // Карта
  p.rect(0, 44, 84, 19, '#5f3a24');
  p.rect(2, 46, 40, 16, '#f0dcae');
  p.rect(6, 49, 12, 6, '#a9c28a');
  p.rect(26, 53, 10, 5, '#a9c28a');
  for (let i = 0; i < 6; i++) p.rect(16 + i * 2, 57 - i, 1, 1, '#c23f2a');
  p.sprite(27, 48, ['#.#', '.#.', '#.#'], { '#': '#c23f2a' });
  // Хронометр в ящике
  p.rect(43, 34, 38, 27, '#7a4527');
  p.rect(43, 34, 38, 2, '#b87d4e');
  p.rect(43, 6, 38, 27, '#8f5530');
  p.rect(46, 9, 32, 22, '#2f5a5a');
  p.rect(43, 31, 38, 3, BRASS_DARK);
  p.rect(46, 37, 32, 21, '#2f5a5a');
  dial(p, 62, 47, 10, 4, 12, { face: '#fffdf4' });
  dial(p, 62, 52, 2, 3, 0, { marks: 4, rim: '#d9cdb8', edge: '#d9cdb8' });
  p.rect(60, 17, 4, 7, BRASS);
  p.disc(62, 15, 3, BRASS);
  p.disc(62, 15, 1, '#2f5a5a');
}

const SEGMENTS: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '8': 'abcdefg', '9': 'abcdfg' };

function segment(p: Paint, x: number, y: number, digit: string, color: string): void {
  const on = SEGMENTS[digit]!;
  const bars = { a: [1, 0, 5, 1], g: [1, 6, 5, 1], d: [1, 12, 5, 1], f: [0, 1, 1, 5], b: [6, 1, 1, 5], e: [0, 7, 1, 5], c: [6, 7, 1, 5] } as const;
  for (const [name, [dx, dy, w, h]] of Object.entries(bars)) if (on.includes(name)) p.rect(x + dx, y + dy, w, h, color);
}

/** 17. Первые электронные. */
function digital(p: Paint): void {
  p.rect(0, 0, 84, 63, '#2c2a48');
  // Плакат с ракетой и окно
  p.rect(5, 4, 20, 27, '#e6dcc4');
  p.rect(7, 6, 16, 23, '#36557f');
  p.sprite(12, 9, ['..#..', '.###.', '.#o#.', '.###.', '.###.', '#####', '#.#.#'], { '#': '#fbf3e2', o: '#d9583b' });
  p.rect(14, 17, 2, 5, '#ffb648');
  p.rect(9, 9, 1, 1, '#fff3cf');
  p.rect(20, 21, 1, 1, '#fff3cf');
  p.rect(58, 4, 22, 20, '#e6dcc4');
  p.rect(60, 6, 18, 16, '#4a4a80');
  p.disc(72, 11, 3, '#fff3cf');
  p.rect(62, 15, 5, 7, '#2c2a48');
  p.rect(69, 17, 8, 5, '#2c2a48');
  p.rect(63, 17, 1, 1, '#ffd98a');
  p.rect(71, 19, 1, 1, '#ffd98a');
  // Часы
  for (let i = 0; i < 14; i++) p.rect(10 - i * 0.4, 44 - i, 64 + i * 0.8, 1, '#241c30');
  p.rect(11, 29, 62, 23, '#7a4527');
  p.rect(11, 29, 62, 2, '#a8663f');
  p.rect(14, 33, 56, 16, '#15131f');
  segment(p, 18, 35, '2', '#6cf0b8');
  segment(p, 28, 35, '1', '#6cf0b8');
  segment(p, 45, 35, '3', '#6cf0b8');
  segment(p, 55, 35, '0', '#6cf0b8');
  p.rect(40, 38, 2, 2, '#6cf0b8');
  p.rect(40, 44, 2, 2, '#6cf0b8');
  p.rect(65, 36, 3, 2, '#ff7a5a');
  for (const x of [20, 28, 36]) p.rect(x, 27, 5, 2, '#c9d6d6');
  // Стол: батарейка, книга, стакан с карандашами
  table(p, 52, '#5a4058', '#7a5a74', '#4b3449');
  p.rect(8, 56, 14, 4, '#d9a441');
  p.rect(18, 56, 4, 4, '#33384a');
  p.rect(22, 57, 1, 2, '#c9d6d6');
  p.rect(58, 55, 20, 5, '#4a86a0');
  p.rect(58, 59, 20, 1, '#fbf3e2');
  p.rect(76, 40, 7, 12, '#c23f2a');
  p.rect(77, 34, 1, 6, '#f0c23c');
  p.rect(80, 32, 1, 8, '#8fd6e0');
}

/** 18. Музыкальная шкатулка. */
function musicBox(p: Paint): void {
  p.rect(0, 0, 84, 63, '#e9c9cf');
  for (let y = 2; y < 48; y += 9) for (let x = (y % 2) * 6; x < 84; x += 12) p.sprite(x, y, ['.#.', '###', '.#.'], { '#': '#e0b6c0' });
  table(p, 48, '#f3e8dc', '#ffffff', '#e2d3c4');
  // Шкатулка
  p.rect(20, 5, 44, 26, '#a34a6a');
  p.rect(23, 8, 38, 21, '#c9e2e8');
  p.line(27, 25, 40, 10, '#e8f6fa', 2);
  p.rect(17, 31, 50, 24, '#8f3a5a');
  p.rect(17, 31, 50, 2, '#c96a8a');
  p.rect(17, 53, 50, 3, BRASS);
  p.rect(21, 34, 42, 6, '#5a2438');
  p.disc(42, 47, 4, BRASS);
  dial(p, 42, 47, 3, 9, 0, { marks: 4 });
  // Валик с шипами
  p.rect(24, 35, 14, 4, BRASS);
  for (let i = 0; i < 7; i++) p.rect(25 + i * 2, 35 + (i % 3), 1, 1, '#fff6d8');
  p.rect(67, 42, 5, 1, BRASS_DARK);
  p.rect(71, 38, 1, 5, BRASS_DARK);
  p.disc(71, 37, 1, BRASS);
  // Балерина
  p.disc(51, 12, 2, '#6d3f2e');
  p.rect(50, 12, 3, 3, SKIN);
  p.rect(50, 15, 3, 6, '#fbf3e2');
  for (let i = 0; i < 4; i++) p.rect(47 - i, 21 + i, 9 + i * 2, 1, i % 2 ? '#fbf3e2' : '#f7d0d8');
  p.rect(51, 25, 1, 10, SKIN);
  p.line(50, 15, 46, 9, SKIN);
  p.line(53, 15, 57, 9, SKIN);
  p.rect(49, 35, 6, 1, BRASS);
  // Ноты и лепестки
  for (const [x, y] of [[8, 12], [74, 9], [12, 27], [72, 24]] as const) {
    p.rect(x, y + 5, 3, 2, '#8f3a5a');
    p.rect(x + 2, y, 1, 6, '#8f3a5a');
    p.rect(x + 3, y, 2, 1, '#8f3a5a');
  }
  for (const [x, y] of [[6, 56], [12, 52], [75, 55], [70, 59]] as const) p.rect(x, y, 3, 2, '#e88fa0');
}

/** 19. Звёзды над обсерваторией. */
function observatory(p: Paint): void {
  p.sky(63, ['#0f1838', '#1a2450', '#2c3468', '#4a4680']);
  starsOver(p, 70, 44);
  // Круги звёзд вокруг Полярной
  for (const r of [9, 16, 23]) {
    for (let i = 0; i < 5; i++) {
      const from = i * 1.26 + r;
      for (let s = 0; s < r * 0.6; s++) p.rect(26 + Math.cos(from + s / r) * r, 20 + Math.sin(from + s / r) * r, 1, 1, '#7f8fd0');
    }
  }
  p.sprite(24, 18, ['..#..', '..#..', '##o##', '..#..', '..#..'], { '#': '#fff3cf', o: '#ffffff' });
  p.hills(49, 4, 16, 1, '#1f2a48');
  p.hills(55, 2, 12, 3, '#162038');
  // Купол
  p.disc(58, 37, 13, '#c9d6e0');
  p.rect(44, 38, 29, 14, '#e8eef2');
  p.rect(44, 37, 29, 2, '#8fa0b0');
  p.disc(52, 32, 4, '#e8f0f4');
  p.rect(54, 24, 6, 14, '#1a2450');
  p.line(57, 35, 47, 20, '#6f8686', 3);
  p.line(47, 20, 45, 17, BRASS, 4);
  p.rect(56, 44, 6, 8, '#7a4527');
  dial(p, 67, 45, 3, 2, 0, { marks: 4 });
  p.rect(47, 43, 5, 4, '#ffd98a');
  pine(p, 34, 57, 13, '#24503f');
  pine(p, 79, 58, 16, '#24503f');
  pine(p, 40, 59, 9, '#1c4034');
  // Двое смотрят вверх
  for (const [x, c, tall] of [[12, '#c9574a', 7], [18, '#4a86a0', 5]] as const) {
    p.disc(x, 56 - tall, 2, SKIN);
    p.rect(x - 2, 53 - tall, 4, 2, '#4b3528');
    p.rect(x - 2, 58 - tall, 5, tall + 1, c);
  }
}

/** 20. Часы, которые идут в завтра. */
function tomorrow(p: Paint): void {
  p.sky(46, ['#3f4f8a', '#7a6aa0', '#d08a90', '#f4b98a', '#ffe0a0']);
  p.disc(60, 42, 13, '#fff0b0');
  p.disc(60, 42, 10, '#fffbe0');
  // Город будущего
  for (const [x, w, tall] of [[36, 5, 16], [43, 4, 24], [70, 5, 21], [77, 6, 14], [64, 4, 13]] as const) {
    p.rect(x, 47 - tall, w, tall, '#a87a98');
    p.rect(x, 47 - tall, 1, tall, '#d6a8b0');
    p.disc(x + w / 2, 47 - tall, Math.floor(w / 2), '#a87a98');
    for (let y = 50 - tall; y < 45; y += 4) p.rect(x + 2, y, 1, 2, '#fff0b0');
  }
  p.rect(0, 46, 84, 17, '#5f8f7a');
  p.rect(0, 46, 84, 1, '#8fbf98');
  // Дорога из шестерёнок к солнцу
  for (let i = 0; i < 17; i++) p.rect(59 - i * 2.4, 46 + i, 3 + i * 1.8, 1, i % 4 === 3 ? '#e2c48a' : '#f3dfae');
  // Большие часы: арка, в которую уходит дорога
  p.rect(4, 57, 36, 4, '#7a4527');
  p.disc(22, 33, 24, '#7a4527');
  p.disc(22, 33, 22, '#a8663f');
  dial(p, 22, 33, 17, 5, 0, { face: '#fff8e0' });
  // Стрелка тянется к рассвету
  p.line(22, 33, 44, 40, '#c23f2a', 2);
  p.sprite(43, 38, ['#...', '###.', '####', '###.', '#...'], { '#': '#c23f2a' });
  // Шестерёнки у подножия
  for (const [x, y, r] of [[8, 57, 4], [36, 58, 3]] as const) {
    p.disc(x, y, r, BRASS);
    for (let i = 0; i < 8; i++) p.rect(x + Math.cos(i * 0.785) * (r + 1), y + Math.sin(i * 0.785) * (r + 1), 1, 1, BRASS_DARK);
    p.disc(x, y, 1, '#7a4527');
  }
  // Дедушка и внучка идут вместе
  p.disc(49, 47, 2, '#e8e2d6');
  p.rect(47, 50, 5, 8, '#4a5a7a');
  p.rect(48, 58, 1, 3, INK);
  p.rect(50, 58, 1, 3, INK);
  p.disc(56, 51, 2, '#6d3f2e');
  p.rect(54, 53, 4, 6, '#d9583b');
  p.rect(55, 59, 1, 2, INK);
  p.rect(57, 59, 1, 2, INK);
  p.rect(52, 53, 2, 1, SKIN);
  for (const [x, y] of [[66, 12], [72, 16], [59, 17]] as const) p.sprite(x, y, ['#...#', '.#.#.', '..#..'], { '#': '#fff6e0' });
}

const PICTURES = [
  cuckoo, alarm, tower, pocket, sundial, hourglass, station, graduation, kitchen, mantel,
  chess, metronome, hallway, school, midnight, ship, digital, musicBox, observatory, tomorrow,
];
export const PICTURE_TOTAL = PICTURES.length;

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
