import { Paint } from './paint';

/** Двадцать картин альбома: школьные годы. Порядок и размер не менять, игроки их собирают. */
export const PICTURE_WIDTH = 84;
export const PICTURE_HEIGHT = 63;

const W = PICTURE_WIDTH;
const H = PICTURE_HEIGHT;
const PAPER = '#fffaf0';
const INK = '#2e3350';

/** Цифры 3×5. */
const SMALL: Record<string, readonly string[]> = {
  0: ['###', '#.#', '#.#', '#.#', '###'],
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['##.', '..#', '.##', '#..', '###'],
  3: ['##.', '..#', '.#.', '..#', '##.'],
  4: ['#.#', '#.#', '###', '..#', '..#'],
  5: ['###', '#..', '##.', '..#', '##.'],
  6: ['.##', '#..', '###', '#.#', '###'],
  7: ['###', '..#', '.#.', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'],
  9: ['###', '#.#', '###', '..#', '##.'],
  '+': ['...', '.#.', '###', '.#.', '...'],
  '=': ['...', '###', '...', '###', '...'],
};
const write = (p: Paint, x: number, y: number, text: string, color: string) =>
  [...text].forEach((c, i) => SMALL[c] && p.sprite(x + i * 4, y, SMALL[c], { '#': color }));

function planks(p: Paint, top: number, base: string, light: string, dark: string): void {
  p.rect(0, top, W, H - top, base);
  for (let y = top; y < H; y += 7) {
    p.rect(0, y, W, 1, light);
    for (let i = 0; i < 5; i++) p.rect(p.pick(0, W), y + p.pick(2, 6), p.pick(5, 14), 1, dark);
  }
}

function tree(p: Paint, x: number, y: number, r: number, [light, base, dark]: readonly [string, string, string]): void {
  p.rect(x - 1, y - r, 2, r + 2, '#7a5236');
  p.disc(x, y - r - 3, r, dark);
  p.disc(x - 1, y - r - 4, r - 1, base);
  p.disc(x - 2, y - r - 6, Math.max(1, r - 4), light);
}
const GREEN = ['#a5d077', '#79b45a', '#578e48'] as const;

/** Школа с колоннами и часами. */
function school(p: Paint, x: number, y: number): void {
  p.rect(x, y, 40, 20, '#f0cf9a');
  p.rect(x, y, 40, 1, '#fbe6bd');
  p.rect(x - 1, y - 3, 42, 3, '#b0573f');
  for (let i = 0; i < 6; i++) p.rect(x + 14 + i, y - 4 - i, 12 - i * 2, 1, '#c96a4c');
  for (let row = 0; row < 2; row++) for (const dx of [2, 8, 28, 34]) {
    p.rect(x + dx, y + 3 + row * 8, 4, 5, '#5d93a8');
    p.rect(x + dx, y + 3 + row * 8, 4, 1, '#a9d4dd');
  }
  p.rect(x + 14, y + 1, 12, 19, '#fbe9c8');
  for (const dx of [14, 18, 22, 25]) p.rect(x + dx, y + 1, 1, 19, '#d9b27d');
  p.rect(x + 18, y + 11, 5, 9, '#7d4a32');
}

function boat(p: Paint): void {
  p.rect(0, 0, W, H, '#b9d58d');
  for (let i = 0; i < 70; i++) p.rect(p.pick(0, W), p.pick(0, H), 2, 1, i % 3 ? '#a4c578' : '#cfe3a4');
  // Последний снег и подснежники
  for (const [x, y, r] of [[8, 6, 7], [76, 4, 8], [79, 56, 6]] as const) {
    p.disc(x, y, r, '#dbe9f0');
    p.disc(x - 1, y - 1, r - 2, '#ffffff');
  }
  for (const [x, y] of [[22, 8], [28, 5], [55, 7], [12, 55], [64, 57]] as const) {
    p.rect(x, y, 1, 5, '#4f8a45');
    p.sprite(x - 1, y - 2, ['#.#', '###', '.#.'], { '#': '#ffffff' });
  }
  // Ручей
  for (let x = 0; x < W; x++) {
    const y = Math.round(20 + Math.sin(x / 11) * 5 + x * 0.09);
    p.rect(x, y - 1, 1, 27, '#8b7a56');
    p.rect(x, y, 1, 25, '#6fb4cf');
    p.rect(x, y, 1, 2, '#5a9cb9');
  }
  for (let i = 0; i < 34; i++) {
    const x = p.pick(0, 76);
    p.rect(x, 25 + Math.sin(x / 11) * 5 + x * 0.09 + p.pick(0, 18), p.pick(3, 9), 1, i % 2 ? '#a9dcea' : '#8cc9de');
  }
  // Кораблик из тетрадного листа
  p.rect(20, 45, 42, 2, '#4f8ca8');
  for (let i = 0; i < 15; i++) p.rect(27 + i, 44 - i * 1.7, 30 - i * 2, 2, i % 5 === 2 ? '#c6dcee' : PAPER);
  for (let i = 0; i < 10; i++) p.rect(17 + i, 35 + i, 50 - i * 2, 1, i % 4 === 2 ? '#c6dcee' : PAPER);
  for (let i = 0; i < 10; i++) p.rect(42, 35 + i, 25 - i, 1, i % 4 === 2 ? '#aec6dc' : '#ebe3d4');
  for (let i = 0; i < 13; i++) p.rect(42, 21 + i, 1 + i * 0.6, 1, '#ebe3d4');
  p.line(17, 35, 26, 44, '#d6cbb8');
  write(p, 26, 37, '37', '#5d79a8');
}

function blackboard(p: Paint): void {
  p.rect(0, 0, W, H, '#f3dcb0');
  p.rect(0, 44, W, 1, '#d8b985');
  p.rect(0, 45, W, 18, '#c98d5a');
  p.rect(7, 4, 70, 35, '#8a5a38');
  p.rect(7, 4, 70, 1, '#b98256');
  p.rect(10, 7, 64, 29, '#2f5d50');
  for (let i = 0; i < 18; i++) p.rect(p.pick(10, 62), p.pick(8, 35), p.pick(4, 12), 1, '#38695b');
  // 3 + 7 = 10 крупно
  const big = (x: number, rows: readonly string[]) => rows.forEach((row, y) => [...row].forEach((c, i) => c === '#' && p.rect(x + i * 2, 13 + y * 2, 2, 2, '#f7f4e6')));
  [...'3+7=10'].forEach((c, i) => big(17 + i * 9 - (i > 4 ? 1 : 0), SMALL[c]!));
  p.line(16, 28, 66, 27, '#f2b0a0');
  p.rect(10, 39, 64, 2, '#a87148');
  p.rect(18, 38, 5, 1, '#ffffff');
  p.rect(26, 38, 4, 1, '#f2b0a0');
  p.rect(60, 36, 8, 3, '#d9a441');
  // Стол учителя
  p.rect(8, 50, 68, 3, '#8a4f32');
  p.rect(8, 50, 68, 1, '#b5744c');
  p.rect(12, 53, 60, 10, '#733f28');
  // Букет, книги, яблоко
  p.rect(18, 43, 7, 7, '#7fb3c9');
  p.rect(18, 43, 2, 7, '#b5dbe6');
  for (const [x, y, c] of [[16, 38, '#e0607a'], [21, 35, '#f0a23c'], [26, 38, '#b05aa0'], [19, 40, '#f4d35e'], [24, 41, '#e0607a']] as const) {
    p.disc(x, y, 2, c);
    p.rect(x, y, 1, 1, '#fff0b8');
  }
  p.rect(44, 47, 20, 3, '#3f6f96');
  p.rect(46, 44, 17, 3, '#c0473d');
  p.rect(46, 45, 14, 1, PAPER);
  p.disc(54, 40, 3, '#d8493c');
  p.rect(53, 38, 1, 1, '#f7a893');
  p.rect(54, 35, 1, 2, '#6b4526');
  p.rect(55, 35, 2, 1, '#6aa04c');
}

function globe(p: Paint): void {
  p.rect(0, 0, W, H, '#5c4468');
  // Полка с книгами
  p.rect(0, 25, W, 3, '#8a5a45');
  for (let x = 1, i = 0; x < W - 4; i++) {
    const w = 3 + (i * 7) % 4;
    const tall = 14 + (i * 5) % 8;
    const c = ['#b8504a', '#d79a4a', '#5f8f8a', '#8a6aa8', '#c97a5a', '#55749c'][i % 6]!;
    p.rect(x, 25 - tall, w, tall, c);
    p.rect(x + 1, 28 - tall, w - 2, 1, '#f0dcb8');
    x += w + 1;
  }
  p.rect(0, 50, W, 13, '#a8683f');
  p.rect(0, 50, W, 1, '#d2935f');
  // Подставка
  p.rect(28, 50, 28, 3, '#6d3f26');
  p.rect(32, 48, 20, 2, '#8a5432');
  p.rect(41, 43, 3, 6, '#c9973f');
  p.ring(42, 26, 21, '#c9973f');
  p.ring(42, 26, 20, '#e8c06a');
  // Шар
  p.disc(42, 26, 18, '#3f86ad');
  p.disc(39, 23, 13, '#58a3c6');
  p.disc(36, 19, 6, '#79bdd8');
  for (const [x, y, w, h] of [[31, 13, 10, 4], [29, 17, 9, 4], [33, 21, 5, 3], [35, 24, 3, 4], [36, 29, 8, 5], [38, 34, 5, 5], [47, 14, 9, 5], [46, 19, 12, 4], [49, 23, 8, 6], [51, 29, 4, 4]] as const) {
    p.rect(x, y, w, h, '#7fb560');
    p.rect(x, y, w - 1, 1, '#a9d17f');
  }
  p.rect(48, 21, 3, 2, '#e2c073');
  p.rect(37, 9, 9, 1, '#ffffff');
  p.rect(38, 43, 8, 1, '#ffffff');
  // Карандаш и записка
  p.rect(60, 53, 18, 8, PAPER);
  p.rect(62, 55, 12, 1, '#8fa3bd');
  p.rect(62, 57, 9, 1, '#8fa3bd');
  p.line(6, 60, 22, 55, '#e0a93c', 2);
  p.rect(4, 60, 2, 2, '#f3d9ae');
}

function satchel(p: Paint): void {
  p.sky(40, ['#8fc3df', '#a9d4e6', '#c9e5ec', '#e6f2ec']);
  p.disc(70, 10, 5, '#fff0b0');
  p.hills(36, 2, 9, 1, '#8fbd74');
  school(p, 4, 21);
  tree(p, 76, 41, 7, ['#f5c764', '#e09a3e', '#b86f2e']);
  p.rect(0, 42, W, 21, '#d9b98c');
  for (let y = 44; y < H; y += 5) p.rect(0, y, W, 1, '#c7a476');
  // Скамейка
  p.rect(10, 47, 66, 4, '#a8653c');
  p.rect(10, 47, 66, 1, '#d08d58');
  p.rect(16, 51, 3, 10, '#6d3f28');
  p.rect(66, 51, 3, 10, '#6d3f28');
  // Портфель
  p.rect(33, 16, 12, 2, '#6d2f28');
  p.rect(32, 17, 2, 4, '#6d2f28');
  p.rect(44, 17, 2, 4, '#6d2f28');
  p.rect(20, 21, 38, 26, '#a83f36');
  p.rect(21, 20, 36, 28, '#a83f36');
  p.rect(21, 20, 36, 14, '#c9574a');
  p.rect(21, 20, 36, 1, '#e88a78');
  p.rect(20, 34, 38, 1, '#7d2a26');
  for (const x of [27, 47]) {
    p.rect(x, 20, 4, 19, '#7d2a26');
    p.rect(x - 1, 33, 6, 5, '#e6bd5c');
    p.rect(x + 1, 35, 2, 2, '#7d2a26');
  }
  p.disc(39, 41, 3, '#f2d06a');
  // Тетрадь выглядывает, листья на скамейке
  p.rect(50, 13, 8, 8, '#5f9ab0');
  p.rect(51, 14, 6, 7, '#86bccd');
  for (const [x, y, c] of [[13, 45, '#e0843a'], [63, 45, '#d8553a'], [70, 58, '#e8b04a'], [28, 57, '#d8553a'], [48, 59, '#e8b04a']] as const) p.sprite(x, y, ['.#.', '###', '.#.'], { '#': c });
}

function abacus(p: Paint): void {
  planks(p, 0, '#7fa49a', '#93b8ad', '#739a8f');
  p.rect(11, 9, 66, 50, '#557a72');
  p.rect(8, 6, 66, 50, '#8a4f2c');
  p.rect(8, 6, 66, 1, '#c48250');
  p.rect(12, 10, 58, 42, '#f0d9a8');
  const counts = [3, 7, 0, 5, 10, 2];
  counts.forEach((left, row) => {
    const y = 13 + row * 7;
    p.rect(12, y + 1, 58, 1, '#8b939c');
    for (let i = 0; i < 10; i++) {
      const x = i < left ? 13 + i * 4 : 30 + i * 4;
      const dark = i === 4 || i === 5;
      p.rect(x, y - 1, 3, 5, dark ? '#4a332a' : '#d0793c');
      p.rect(x, y - 1, 1, 3, dark ? '#7a5a4a' : '#f0ab6c');
    }
  });
  p.rect(8, 52, 66, 1, '#6d3a20');
  // Клочок с примером
  p.rect(58, 47, 22, 13, PAPER);
  p.rect(58, 51, 22, 1, '#cfe0ee');
  p.rect(58, 56, 22, 1, '#cfe0ee');
  write(p, 60, 50, '3+7=', INK);
  p.line(56, 61, 44, 57, '#4f7fae', 2);
}

function hopscotch(p: Paint): void {
  p.rect(0, 0, W, H, '#8f94a2');
  for (let i = 0; i < 160; i++) p.rect(p.pick(0, W), p.pick(0, H), 1, 1, i % 2 ? '#9ca1ae' : '#838897');
  p.rect(0, 0, W, 6, '#7fb066');
  p.rect(0, 6, W, 2, '#c9c4b8');
  for (let i = 0; i < 18; i++) p.rect(p.pick(0, W), p.pick(0, 5), 2, 1, '#9cc77f');
  const box = (x: number, y: number, n: string, c: string) => {
    p.rect(x, y, 15, 1, c);
    p.rect(x, y + 11, 15, 1, c);
    p.rect(x, y, 1, 12, c);
    p.rect(x + 14, y, 1, 12, c);
    write(p, x + (n.length > 1 ? 4 : 6), y + 4, n, c);
  };
  // Дорожка слева направо
  box(3, 26, '1', '#ffffff');
  box(17, 26, '2', '#fff3a8');
  box(31, 20, '3', '#ffc4b8');
  box(31, 31, '7', '#bfe6f2');
  box(45, 26, '10', '#ffffff');
  p.ring(72, 31, 6, '#fff3a8');
  p.disc(72, 31, 4, '#fff3a8');
  p.rect(70, 30, 1, 1, INK);
  p.rect(74, 30, 1, 1, INK);
  p.rect(71, 33, 3, 1, INK);
  for (let a = 0; a < 8; a++) p.line(72 + Math.cos(a * 0.785) * 8, 31 + Math.sin(a * 0.785) * 8, 72 + Math.cos(a * 0.785) * 10, 31 + Math.sin(a * 0.785) * 10, '#fff3a8');
  // Мелки, камешек, сандалии
  p.rect(12, 50, 8, 2, '#ffc4b8');
  p.rect(23, 53, 7, 2, '#bfe6f2');
  p.rect(16, 55, 6, 2, '#ffffff');
  p.disc(28, 42, 1, '#4a4d5c');
  for (const x of [44, 53]) {
    p.rect(x, 46, 6, 12, '#a83f36');
    p.rect(x + 1, 47, 4, 10, '#d8705c');
    p.rect(x, 50, 6, 2, '#8a2f2a');
    p.rect(x + 1, 55, 4, 1, '#8a2f2a');
  }
  p.rect(66, 50, 12, 8, '#e8b04a');
  p.disc(72, 54, 3, '#f7d27a');
}

function plane(p: Paint): void {
  p.sky(63, ['#7fb8e0', '#94c6e6', '#abd4ea', '#c4e1ee', '#dcecee']);
  for (const [x, y, w] of [[6, 9, 17], [57, 6, 14], [66, 24, 13]] as const) {
    p.rect(x, y, w, 4, '#ffffff');
    p.rect(x + 3, y - 2, w - 7, 2, '#ffffff');
    p.rect(x + 1, y + 4, w - 2, 1, '#d3e6f0');
  }
  // Крыши
  for (const [x, w, y, wall, roof] of [[0, 18, 46, '#e8c69a', '#b5553f'], [18, 15, 50, '#d9a98a', '#8f4a44'], [33, 20, 44, '#f0d9ae', '#c26a48'], [53, 14, 51, '#cfa98f', '#94504a'], [67, 17, 47, '#ecc9a0', '#b0573f']] as const) {
    p.rect(x, y, w, H - y, wall);
    for (let i = 0; i < 5; i++) p.rect(x + i, y - i - 1, w - i * 2, 1, roof);
    p.rect(x + 3, y - 8, 2, 5, '#7a4438');
    for (let dx = 3; dx < w - 3; dx += 5) p.rect(x + dx, y + 4, 3, 4, dx % 2 ? '#6f97ad' : '#ffe09a');
  }
  // Пунктир полёта
  for (let i = 0; i < 13; i++) p.rect(3 + i * 2.6, 38 - Math.sin(i / 4) * 9, 1, 1, '#ffffff');
  // Самолётик
  for (let i = 0; i < 34; i++) {
    const x = 70 - i;
    p.rect(x, 15 + i * 0.32, 1, 1 + i * 0.34, PAPER);
    p.rect(x, 15 + i * 0.66, 1, 1 + i * 0.16, '#c9d6e2');
  }
  for (let i = 0; i < 26; i++) p.rect(70 - i, 16 + i * 0.7, 1, i * 0.3, '#e6eaf0');
  p.line(70, 15, 37, 26, '#ffffff');
  p.line(68, 16, 40, 30, '#9fb4c8');
  for (let i = 0; i < 4; i++) p.rect(45 + i * 5, 21 + (3 - i) * 1.2, 3, 1, '#8fb3d4');
}

function herbarium(p: Paint): void {
  planks(p, 0, '#b9794b', '#cf9161', '#ab6c40');
  p.rect(9, 7, 70, 52, '#8f5832');
  p.rect(6, 4, 35, 52, PAPER);
  p.rect(42, 4, 35, 52, '#fdf3e0');
  p.rect(40, 4, 3, 52, '#dccbb0');
  const maple = ['......#......', '..#..###..#..', '..#######.#..', '#..#######..#', '#############', '.###########.', '..#########..', '.###########.', '..##..#..##..', '......#......', '......#......', '......#......'];
  p.sprite(13, 9, maple, { '#': '#d8512f' });
  p.line(19, 12, 19, 19, '#f29a5c');
  p.line(19, 17, 14, 14, '#f29a5c');
  p.line(19, 17, 24, 14, '#f29a5c');
  // Берёза
  for (let i = 0; i < 12; i++) p.rect(29 - Math.sin((i / 12) * 3.1) * 4, 33 + i, Math.sin((i / 12) * 3.1) * 8 + 1, 1, '#eab63e');
  p.line(29, 33, 29, 49, '#a8782a');
  // Рябина
  p.line(56, 9, 60, 27, '#7a5236');
  for (let i = 0; i < 5; i++) {
    p.rect(50 + i * 0.6, 11 + i * 3, 6, 2, i % 2 ? '#c9502f' : '#e07a3a');
    p.rect(58 + i * 0.8, 10 + i * 3, 6, 2, i % 2 ? '#e07a3a' : '#c9502f');
  }
  for (const [x, y] of [[58, 27], [62, 28], [60, 31], [56, 30]] as const) p.disc(x, y, 1, '#d8322f');
  // Дуб
  for (let i = 0; i < 13; i++) p.rect(20 - (i % 4 > 1 ? 5 : 3), 34 + i, i % 4 > 1 ? 10 : 6, 1, '#a8763c');
  p.line(20, 34, 20, 51, '#7d5228');
  // Подписи и клейкие полоски
  for (const [x, y] of [[13, 26], [48, 40], [48, 44], [14, 53]] as const) p.rect(x, y, 14, 1, '#8fa3bd');
  p.rect(17, 22, 5, 1, '#bcd6e2');
  p.rect(54, 20, 6, 1, '#bcd6e2');
  p.disc(68, 48, 4, '#e8b04a');
  p.rect(68, 45, 1, 8, '#a8782a');
}

function lotto(p: Paint): void {
  p.rect(0, 0, W, H, '#3f6b62');
  for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < W; x += 8) p.rect(x, y, 4, 4, '#477468');
  // Карточка
  p.rect(5, 6, 56, 31, '#2f524b');
  p.rect(3, 4, 56, 31, PAPER);
  p.rect(3, 4, 56, 2, '#c0473d');
  const numbers = ['3', '', '17', '', '46', '', '9', '28', '', '55', '7', '', '37', '', '64'];
  numbers.forEach((n, i) => {
    const [x, y] = [4 + (i % 5) * 11, 7 + Math.floor(i / 5) * 9];
    p.rect(x, y, 10, 8, n ? '#f3e3bf' : '#e8b7a4');
    if (n) write(p, x + (n.length > 1 ? 1 : 3), y + 2, n, INK);
  });
  // Мешочек
  p.disc(72, 26, 11, '#8a3f4a');
  p.disc(70, 24, 8, '#a8505a');
  p.rect(66, 9, 12, 7, '#a8505a');
  p.rect(64, 7, 16, 3, '#c26a70');
  p.rect(65, 15, 14, 2, '#e6bd5c');
  // Бочонки
  for (const [x, y, n] of [[9, 43, '10'], [27, 47, '3'], [43, 42, '7'], [62, 46, '22']] as const) {
    p.rect(x, y + 3, 14, 12, '#c98b4c');
    p.rect(x, y + 3, 2, 12, '#e8b577');
    p.rect(x + 11, y + 3, 3, 12, '#a56c36');
    p.rect(x, y + 8, 14, 1, '#a56c36');
    p.rect(x + 1, y - 1, 12, 8, '#f5dcae');
    p.rect(x, y, 14, 6, '#f5dcae');
    write(p, x + (n.length > 1 ? 4 : 6), y + 1, n, '#b8323c');
  }
}

function rink(p: Paint): void {
  p.sky(36, ['#232a52', '#343b69', '#4d4f80', '#6d6592']);
  for (let i = 0; i < 26; i++) p.rect(p.pick(0, W), p.pick(0, 24), 1, 1, '#dfe6fa');
  p.disc(14, 9, 4, '#fbf3cf');
  p.hills(29, 2, 8, 0, '#cfd9ee');
  for (const x of [6, 26, 60, 78]) {
    for (let i = 0; i < 14; i++) p.rect(x - i * 0.35, 18 + i, i * 0.7 + 1, 1, i % 4 === 3 ? '#e6eefa' : '#3f6a62');
  }
  p.rect(0, 34, W, 29, '#a9c8e4');
  p.rect(0, 34, W, 2, '#f2f7ff');
  for (let i = 0; i < 26; i++) {
    const [x, y] = [p.pick(0, 74), p.pick(38, 62)];
    p.line(x, y, x + p.pick(5, 13), y + p.pick(0, 3), '#c9dff2');
  }
  // Гирлянда фонариков
  for (const x of [2, 42, 81]) p.rect(x, 12, 1, 24, '#4a3a4a');
  for (let i = 0; i < 20; i++) {
    const x = 3 + i * 4;
    const y = 13 + Math.sin(((i % 10) / 10) * Math.PI) * 6;
    p.rect(x, y, 4, 1, '#4a3a4a');
    if (i % 2) {
      p.rect(x + 1, y + 1, 2, 2, ['#ffd36b', '#ff9a7a', '#a8e0d0'][i % 3]!);
      p.rect(x, 38 + (i % 5) * 4, 4, 1, '#f7e6c0');
    }
  }
  const skater = (x: number, y: number, coat: string, hat: string, flip: number) => {
    p.disc(x, y, 2, '#f1cfa8');
    p.rect(x - 2, y - 4, 5, 3, hat);
    p.rect(x, y - 5, 1, 1, '#ffffff');
    p.rect(x - 3, y + 3, 7, 8, coat);
    p.rect(x - 3, y + 3, 7, 1, '#fff3dc');
    p.line(x + 3 * flip, y + 4, x + 8 * flip, y + 7, coat, 2);
    p.line(x, y + 11, x + 2 * flip, y + 17, '#3a3550', 2);
    p.line(x, y + 11, x - 5 * flip, y + 15, '#3a3550', 2);
    p.rect(x + 1 * flip - 1, y + 19, 5, 1, '#eef4ff');
    p.rect(x - 7 * flip - 1, y + 17, 4, 1, '#eef4ff');
    p.rect(x - 6 * flip, y + 2, 5, 2, hat);
  };
  skater(30, 35, '#c9473f', '#f0b64a', 1);
  skater(52, 37, '#3f7a96', '#e8788a', -1);
  p.rect(46, 43, 3, 2, '#f1cfa8');
}

function feeder(p: Paint): void {
  p.sky(63, ['#a8bfda', '#bccfe3', '#d2dfeb', '#e3eaf0']);
  p.hills(46, 2, 13, 1, '#f3f7fb');
  for (let i = 0; i < 44; i++) p.rect(p.pick(0, W), p.pick(0, 60), 1, 1, '#ffffff');
  // Ветка
  p.line(0, 6, 84, 11, '#6d4c3a', 3);
  p.line(0, 5, 84, 10, '#ffffff', 1);
  p.line(62, 10, 80, 2, '#6d4c3a', 2);
  p.line(12, 8, 24, 1, '#6d4c3a', 2);
  p.line(33, 9, 33, 18, '#8a7a6a');
  p.line(51, 10, 51, 18, '#8a7a6a');
  // Домик
  for (let i = 0; i < 9; i++) p.rect(42 - i * 2.2, 15 + i, i * 4.4 + 1, 1, i < 3 ? '#ffffff' : '#b0573f');
  p.rect(22, 24, 41, 2, '#ffffff');
  p.rect(27, 26, 3, 17, '#c98b4c');
  p.rect(55, 26, 3, 17, '#c98b4c');
  p.rect(22, 43, 41, 4, '#a8693a');
  p.rect(22, 43, 41, 1, '#d99c60');
  for (let i = 0; i < 16; i++) p.rect(32 + p.pick(0, 21), 42, 1, 1, i % 2 ? '#e8c06a' : '#5a4030');
  // Снегири и синица
  const bird = (x: number, y: number, breast: string, back: string, head: string) => {
    p.disc(x, y, 4, back);
    p.disc(x + 1, y + 1, 3, breast);
    p.disc(x + 2, y - 4, 2, head);
    p.rect(x + 5, y - 4, 1, 1, '#4a4038');
    p.rect(x + 3, y - 5, 1, 1, '#ffffff');
    p.rect(x - 8, y + 1, 5, 2, back);
    p.rect(x, y + 5, 1, 1, '#4a4038');
  };
  bird(38, 37, '#e2604a', '#7d8a9c', '#2f3342');
  bird(49, 37, '#f2cf4a', '#6f9a5c', '#2b3340');
  // Подоконник и кружка
  p.rect(0, 55, W, 8, '#fffaf0');
  p.rect(0, 55, W, 1, '#d8cbb4');
  p.rect(10, 47, 10, 10, '#c9574a');
  p.rect(10, 50, 10, 2, PAPER);
  p.rect(20, 49, 3, 5, '#c9574a');
  p.rect(20, 50, 2, 3, '#e3eaf0');
  p.rect(13, 42, 1, 3, '#ffffff');
  p.rect(16, 41, 1, 4, '#ffffff');
}

function canteen(p: Paint): void {
  p.rect(0, 0, W, H, '#bfe0d8');
  for (let y = 0; y < 30; y += 6) for (let x = 0; x < W; x += 6) p.rect(x, y, 5, 5, '#cfe9e2');
  p.rect(0, 30, W, 33, '#f0c98f');
  p.rect(0, 30, W, 1, '#fbe3b8');
  for (let x = 0; x < W; x += 12) for (let y = 31; y < H; y += 12) {
    p.rect(x, y, 6, 6, '#e8b777');
    p.rect(x + 6, y + 6, 6, 6, '#e8b777');
  }
  // Поднос
  p.rect(5, 49, 74, 10, '#a86a48');
  p.rect(6, 48, 72, 9, '#d39a6c');
  // Стакан компота в подстаканнике
  p.rect(14, 14, 18, 37, '#e9f6f4');
  p.rect(16, 20, 14, 28, '#c8503c');
  p.rect(16, 20, 14, 2, '#e8806a');
  p.rect(16, 20, 3, 28, '#dd7058');
  for (const [x, y, c] of [[20, 41, '#7d2f3a'], [25, 43, '#e8a04a'], [21, 34, '#e8a04a'], [26, 30, '#7d2f3a']] as const) p.disc(x, y, 2, c);
  p.rect(13, 36, 20, 13, '#a9b2bd');
  p.rect(13, 36, 20, 1, '#e6ebf0');
  for (let x = 15; x < 32; x += 4) p.sprite(x, 40, ['.#.', '###', '.#.'], { '#': '#7d8894' });
  p.rect(33, 38, 4, 8, '#a9b2bd');
  p.rect(33, 40, 2, 4, '#f0c98f');
  // Булочка
  p.rect(41, 50, 36, 3, '#fffdf6');
  p.rect(44, 53, 30, 1, '#cbbfa8');
  p.disc(59, 41, 10, '#b8722f');
  p.rect(46, 41, 27, 9, '#b8722f');
  p.disc(58, 39, 9, '#dc9a45');
  p.rect(47, 40, 23, 8, '#dc9a45');
  p.disc(55, 35, 4, '#f2bf6c');
  for (const [x, y] of [[53, 33], [58, 32], [62, 36], [56, 38], [65, 40], [50, 39]] as const) p.rect(x, y, 2, 1, '#4a3024');
  for (const x of [54, 60]) p.line(x, 24, x + 2, 18, '#e6f5f1');
}

function telephone(p: Paint): void {
  p.rect(0, 0, W, H, '#d8a07a');
  for (let x = 0; x < W; x += 12) {
    p.rect(x, 0, 1, 46, '#c98d66');
    for (let y = 5; y < 44; y += 12) p.sprite(x + 4, y, ['.#.', '###', '.#.'], { '#': '#e6b592' });
  }
  p.rect(0, 46, W, 17, '#7a4a34');
  p.rect(0, 46, W, 2, '#a56a4a');
  // Салфетка
  p.rect(9, 50, 66, 8, PAPER);
  for (let x = 9; x < 75; x += 4) p.rect(x, 58, 2, 2, PAPER);
  // Корпус
  for (let i = 0; i < 28; i++) p.rect(26 - i * 0.45, 25 + i, 32 + i * 0.9, 1, i < 2 ? '#5fae9c' : '#2f7a6c');
  p.rect(13, 52, 58, 2, '#1f5a50');
  p.rect(27, 26, 4, 18, '#4a9a8a');
  // Трубка
  p.rect(16, 12, 52, 7, '#256358');
  p.rect(18, 11, 48, 2, '#5fae9c');
  p.rect(13, 14, 14, 9, '#256358');
  p.rect(57, 14, 14, 9, '#256358');
  p.rect(30, 19, 4, 6, '#256358');
  p.rect(50, 19, 4, 6, '#256358');
  // Диск
  p.disc(42, 38, 12, '#f5ead0');
  p.ring(42, 38, 12, '#c9b48c');
  for (let i = 0; i < 10; i++) {
    const a = 0.9 - i * 0.56;
    p.disc(42 + Math.cos(a) * 8.5, 38 + Math.sin(a) * 8.5, 1, i === 3 || i === 6 ? '#c9473f' : '#2e3350');
  }
  p.disc(42, 38, 4, '#2f7a6c');
  p.rect(41, 36, 2, 4, '#f5ead0');
  // Шнур
  for (let i = 0; i < 11; i++) p.rect(68 + (i % 2) * 2 + i * 0.6, 24 + i * 2.6, 3, 2, '#256358');
  // Записка с номером
  p.rect(2, 40, 13, 9, '#f7e08a');
  write(p, 3, 42, '373', INK);
}

function domino(p: Paint): void {
  p.rect(0, 0, W, H, '#6f9d62');
  for (let i = 0; i < 80; i++) p.rect(p.pick(0, W), p.pick(0, 20), 2, 1, i % 2 ? '#82b072' : '#5f8c55');
  for (let i = 0; i < 15; i++) p.disc(p.pick(0, W), p.pick(0, 14), 1, ['#f2d06a', '#ffffff', '#e8788a'][i % 3]!);
  planks(p, 14, '#c58d58', '#dcaa76', '#b67d4a');
  p.rect(0, 14, W, 2, '#e8bd8c');
  const pips: Record<number, readonly (readonly [number, number])[]> = {
    0: [], 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]],
    5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
  };
  const half = (x: number, y: number, n: number) => pips[n]!.forEach(([i, j]) => p.rect(x + 2 + i * 3, y + 2 + j * 3, 2, 2, '#2e3350'));
  const across = (x: number, y: number, a: number, b: number) => {
    p.rect(x + 1, y + 2, 25, 12, '#8a5a38');
    p.rect(x, y, 25, 12, '#fff6e2');
    p.rect(x, y + 11, 25, 1, '#d8c39a');
    p.rect(x + 12, y + 1, 1, 10, '#b8a27a');
    half(x, y, a);
    half(x + 13, y, b);
  };
  const down = (x: number, y: number, a: number, b: number) => {
    p.rect(x + 2, y + 1, 12, 25, '#8a5a38');
    p.rect(x, y, 12, 25, '#fff6e2');
    p.rect(x, y + 24, 12, 1, '#d8c39a');
    p.rect(x + 1, y + 12, 10, 1, '#b8a27a');
    half(x, y, a);
    half(x, y + 13, b);
  };
  across(3, 20, 6, 4);
  across(29, 20, 4, 4);
  down(55, 20, 4, 3);
  across(42, 46, 5, 3);
  across(8, 40, 2, 1);
  p.disc(74, 26, 6, '#b98a5a');
  p.disc(74, 26, 4, '#7a4a2a');
  p.rect(71, 23, 2, 1, '#c98d66');
}

function aquarium(p: Paint): void {
  p.rect(0, 0, W, H, '#f2dfb8');
  p.rect(0, 53, W, 10, '#9a6240');
  p.rect(0, 53, W, 1, '#c98d5f');
  p.rect(5, 6, 74, 48, '#54808a');
  p.rect(7, 8, 70, 44, '#5fb7c9');
  p.rect(7, 8, 70, 2, '#d9f2f2');
  for (let y = 10; y < 44; y++) p.rect(7, y, 70, 1, y < 20 ? '#76c8d6' : y < 32 ? '#5fb7c9' : '#4aa2b8');
  for (let x = 12; x < 72; x += 14) for (let y = 10; y < 40; y += 2) p.rect(Math.min(72, x + y * 0.3), y, 5, 1, '#8ad4de');
  p.rect(7, 45, 70, 7, '#e6c88a');
  for (let i = 0; i < 40; i++) p.rect(p.pick(7, 76), p.pick(45, 52), 1, 1, i % 2 ? '#c9a45f' : '#fbe6b8');
  for (const [x, tall, c] of [[12, 26, '#3f8a5a'], [16, 18, '#5faa6a'], [68, 29, '#3f8a5a'], [72, 20, '#5faa6a'], [40, 12, '#5faa6a']] as const) {
    for (let i = 0; i < tall; i++) p.rect(x + Math.sin(i / 3) * 2, 45 - i, 2, 1, c);
  }
  // Замок
  p.rect(48, 36, 13, 10, '#b98aa0');
  p.rect(47, 33, 4, 13, '#cfa3b6');
  p.rect(58, 33, 4, 13, '#cfa3b6');
  p.disc(54, 45, 2, '#5a4058');
  const fish = (x: number, y: number, c: string, light: string, dir: number) => {
    p.disc(x, y, 4, c);
    p.rect(x - 5, y - 2, 11, 5, c);
    p.rect(x - 3, y - 3, 6, 1, light);
    for (let i = 0; i < 4; i++) p.rect(x - dir * (6 + i) , y - i, 1, i * 2 + 1, light);
    p.rect(x + dir * 3, y - 1, 1, 1, INK);
    p.rect(x, y + 4, 3, 1, light);
  };
  fish(32, 19, '#ee7f35', '#ffb866', 1);
  fish(56, 25, '#f0c23c', '#fff0a0', -1);
  fish(29, 34, '#d8493c', '#f79a80', 1);
  for (const [x, y] of [[40, 15], [42, 12], [38, 30], [40, 26], [48, 20]] as const) p.ring(x, y, 1, '#e8fafa');
  p.rect(9, 11, 2, 26, '#bfe9ee');
  p.rect(3, 4, 78, 3, '#3d5f68');
}

function birdhouse(p: Paint): void {
  p.sky(63, ['#8cc4e6', '#a2d0ea', '#badded', '#d5eaee', '#eaf3e6']);
  p.disc(12, 11, 6, '#fff2b0');
  p.hills(52, 2, 12, 2, '#8fc26a');
  p.hills(57, 1, 9, 0, '#76ad58');
  // Берёза
  p.rect(50, 0, 11, H, '#f7f4ec');
  p.rect(58, 0, 3, H, '#d5d2cc');
  for (const [x, y, w] of [[50, 5, 5], [55, 12, 5], [50, 47, 6], [54, 54, 6], [50, 60, 4]] as const) p.rect(x, y, w, 2, '#3f3d46');
  p.line(61, 14, 83, 3, '#e3dfd6', 2);
  p.line(50, 9, 30, 0, '#e3dfd6', 2);
  for (const [x, y] of [[66, 12], [72, 8], [78, 6], [81, 2], [70, 13], [76, 10], [40, 5], [36, 2], [44, 8], [33, 4], [64, 6], [83, 8]] as const) {
    p.sprite(x - 1, y, ['.#.', '##.', '.#.'], { '#': '#8fcf5a' });
  }
  // Скворечник
  p.rect(38, 21, 32, 27, '#8a5230');
  p.rect(39, 21, 27, 26, '#d1945a');
  for (let x = 45; x < 66; x += 7) p.rect(x, 21, 1, 26, '#b97a44');
  for (let i = 0; i < 6; i++) p.rect(41 - i * 1.6, 15 + i, 23 + i * 3.4, 1, i ? '#b0523c' : '#d8755a');
  p.disc(52, 31, 5, '#8a5230');
  p.disc(52, 31, 4, '#3d2a24');
  p.rect(47, 40, 11, 2, '#8a5230');
  p.rect(40, 24, 1, 1, '#6d4a35');
  p.rect(64, 44, 1, 1, '#6d4a35');
  // Птенец и скворец
  p.disc(52, 32, 2, '#6d5a52');
  p.rect(51, 33, 3, 2, '#f2b03c');
  p.rect(51, 31, 1, 1, '#ffffff');
  p.disc(24, 29, 5, '#33304a');
  p.disc(30, 25, 3, '#443f63');
  p.rect(33, 25, 5, 1, '#f2b03c');
  p.rect(31, 24, 1, 1, '#ffffff');
  p.line(20, 30, 10, 36, '#33304a', 3);
  for (let i = 0; i < 9; i++) p.rect(17 + i, 27 - i * 1.3, 5, 2, '#5a5480');
  for (const [x, y] of [[22, 30], [25, 32], [27, 28]] as const) p.rect(x, y, 1, 1, '#d9d4ee');
  p.line(36, 25, 39, 28, '#7a9a4a');
  for (const [x, y] of [[8, 57], [20, 60], [33, 56], [72, 58], [79, 55]] as const) p.sprite(x, y, ['#.#', '.o.', '#.#'], { '#': '#ffffff', o: '#f2c43c' });
}

function lilac(p: Paint): void {
  p.rect(0, 0, W, H, '#f6e6c8');
  // Окно
  p.rect(8, 0, 68, 49, '#ffffff');
  p.rect(11, 0, 62, 46, '#bfe2f0');
  p.hills(33, 3, 8, 0, '#a7d08a');
  p.rect(0, 46, W, 17, '#f6e6c8');
  p.rect(0, 0, 8, 47, '#f6e6c8');
  p.rect(76, 0, 8, 47, '#f6e6c8');
  p.rect(8, 0, 3, 47, '#ffffff');
  p.rect(73, 0, 3, 47, '#ffffff');
  p.rect(41, 0, 2, 46, '#ffffff');
  p.disc(63, 9, 5, '#fff3b8');
  p.rect(2, 46, 80, 4, '#ffffff');
  p.rect(2, 50, 80, 1, '#d3c3a0');
  // Занавески
  for (const x of [4, 70]) for (let i = 0; i < 10; i++) p.rect(x + i, 0, 1, 38 - Math.abs(i - 5), i % 3 ? '#fbf3e4' : '#ead9ba');
  // Ваза
  p.disc(42, 46, 8, '#4f86a6');
  p.rect(37, 33, 11, 8, '#4f86a6');
  p.rect(35, 32, 15, 2, '#79acc6');
  p.rect(37, 41, 2, 8, '#8fc0d6');
  p.rect(36, 53, 13, 2, '#3c6a86');
  // Ветки
  for (const [x, y] of [[24, 24], [33, 12], [45, 9], [56, 16], [62, 27]] as const) p.line(42, 34, x, y, '#6d8a4a');
  for (const [x, y] of [[22, 33], [31, 27], [52, 28], [66, 34], [39, 22]] as const) {
    p.disc(x, y, 3, '#5f9a55');
    p.rect(x - 1, y - 2, 1, 4, '#88bd72');
  }
  const cluster = (cx: number, cy: number, tones: readonly string[]) => {
    for (let i = 0; i < 30; i++) {
      const down = p.pick(0, 14);
      const side = 5 - down * 0.32;
      const [x, y] = [cx + p.pick(-side * 10, side * 10 + 1) / 10, cy - down];
      p.rect(x - 1, y, 3, 1, tones[i % 3]!);
      p.rect(x, y - 1, 1, 3, tones[i % 3]!);
      if (i % 4 === 0) p.rect(x, y, 1, 1, '#fff6d8');
    }
  };
  const violet = ['#a678c9', '#c39be0', '#8c5fb3'];
  const pale = ['#e3c9ef', '#f3e4f8', '#cfaee0'];
  cluster(23, 27, violet);
  cluster(62, 30, pale);
  cluster(33, 17, pale);
  cluster(56, 19, violet);
  cluster(45, 16, violet);
  for (const [x, y] of [[18, 57], [30, 59], [58, 57], [66, 60]] as const) p.sprite(x, y, ['.#.', '###', '.#.'], { '#': '#b78ad6' });
}

function watercolour(p: Paint): void {
  planks(p, 0, '#9fb3c9', '#b3c5d7', '#93a8c0');
  // Лист с радугой
  p.rect(5, 4, 44, 34, '#7f94ae');
  p.rect(3, 2, 44, 34, PAPER);
  const colours = ['#e2574c', '#f2963c', '#f4d048', '#6fb35c', '#4f9ac9', '#7d66b8'];
  colours.forEach((c, i) => {
    for (let x = -17 + i * 2; x <= 17 - i * 2; x++) {
      const r = 17 - i * 2;
      const y = Math.sqrt(r * r - x * x);
      p.rect(25 + x, 27 - y, 1, Math.min(3, y + 1), c);
    }
  });
  p.rect(7, 27, 36, 5, '#9ccb74');
  p.disc(40, 8, 3, '#f7d85c');
  p.disc(8, 25, 3, '#dfeefa');
  // Коробка красок
  p.rect(8, 43, 58, 18, '#5c6f88');
  p.rect(6, 41, 58, 18, '#ffffff');
  p.rect(6, 58, 58, 1, '#c9d3de');
  [...colours, '#8a5a3c', '#2e3350', '#e88aa8', '#a9d8d0', '#f7f0e0', '#c04a78'].forEach((c, i) => {
    const [x, y] = [9 + (i % 6) * 9, 43 + Math.floor(i / 6) * 8];
    p.rect(x, y, 7, 6, '#d5dde6');
    p.rect(x + 1, y + 1, 5, 4, c);
    p.rect(x + 1, y + 1, 2, 1, '#ffffff');
  });
  // Баночка с водой и кисти
  p.rect(58, 12, 18, 24, '#e6f3f7');
  p.rect(60, 18, 14, 16, '#a9b8dd');
  p.rect(60, 18, 14, 1, '#cbd6ee');
  p.disc(66, 27, 3, '#9086c4');
  p.rect(59, 13, 2, 21, '#ffffff');
  p.line(70, 28, 80, 2, '#c98b4c', 2);
  p.line(64, 28, 60, 4, '#a83f36', 2);
  p.line(68, 58, 80, 40, '#d99c4c', 2);
  p.rect(66, 57, 3, 4, '#4f9ac9');
}

function graduation(p: Paint): void {
  p.sky(50, ['#7d86c4', '#a792c6', '#d8a3ba', '#f4bfa4', '#fbdcae']);
  p.hills(44, 2, 10, 1, '#8fae72');
  school(p, 22, 29);
  p.rect(0, 49, W, 14, '#c9b494');
  p.rect(0, 49, W, 1, '#e6d5b4');
  tree(p, 10, 49, 8, GREEN);
  tree(p, 74, 49, 9, GREEN);
  // Шарики улетают
  const balloons = [[14, 14, '#e2574c'], [24, 6, '#f4d048'], [34, 14, '#5fae9c'], [45, 5, '#f7f0ff'], [55, 13, '#e88aa8'], [66, 7, '#4f9ac9'], [73, 18, '#f2963c'], [6, 5, '#b98ad6']] as const;
  for (const [x, y, c] of balloons) {
    p.disc(x, y, 4, c);
    p.rect(x - 2, y - 3, 2, 2, '#ffffff');
    p.rect(x, y + 5, 1, 1, c);
    for (let i = 0; i < 7; i++) p.rect(x + (i % 4 > 1 ? 1 : 0), y + 6 + i, 1, 1, '#fff6e6');
  }
  // Выпускники
  const pupil = (x: number, top: string, hair: string, skirt: boolean) => {
    p.disc(x, 47, 2, '#f1cfa8');
    p.rect(x - 2, 44, 5, 2, hair);
    if (skirt) for (const dx of [-3, 3]) p.rect(x + dx, 46, 1, 3, hair);
    p.rect(x - 2, 50, 5, 5, top);
    p.line(x - 1, 49, x + 2, 54, '#c9372f');
    if (skirt) p.rect(x - 3, 54, 7, 4, top);
    p.rect(x - 1, 55 + (skirt ? 3 : 0), 1, 6 - (skirt ? 3 : 0), '#4a4258');
    p.rect(x + 1, 55 + (skirt ? 3 : 0), 1, 6 - (skirt ? 3 : 0), '#4a4258');
    p.line(x + 3, 50, x + 5, 45, '#f1cfa8');
  };
  pupil(24, '#ffffff', '#6d4530', true);
  pupil(35, '#3f5278', '#3a2c30', false);
  pupil(47, '#ffffff', '#c98b3c', true);
  pupil(58, '#3f5278', '#8a5a38', false);
}

function notebook(p: Paint): void {
  // Рассвет за окном, раскрытая тетрадь
  p.sky(30, ['#6d7fc0', '#a68fc0', '#e8a79a', '#fbd29a']);
  p.disc(42, 26, 9, '#fff0b8');
  p.disc(42, 26, 6, '#fffbe0');
  p.hills(27, 2, 10, 1, '#7a6a9a');
  p.rect(20, 0, 2, 32, '#fff6e6');
  p.rect(62, 0, 2, 32, '#fff6e6');
  p.rect(0, 31, W, 3, '#fff6e6');
  p.rect(0, 34, W, 29, '#a5684a');
  p.rect(0, 34, W, 1, '#d8986c');
  // Дорожка света
  for (let y = 35; y < H; y++) p.rect(34 - (y - 35) * 0.5, y, 17 + (y - 35), 1, '#c5875f');
  p.rect(12, 38, 62, 24, '#7a4634');
  p.rect(10, 36, 31, 24, PAPER);
  p.rect(43, 36, 31, 24, '#fff4de');
  p.rect(41, 36, 2, 24, '#d9c6a8');
  for (let y = 40; y < 60; y += 5) {
    p.rect(10, y, 31, 1, '#cfe0ee');
    p.rect(43, y, 31, 1, '#cfe0ee');
  }
  for (let x = 15; x < 74; x += 5) if (x < 40 || x > 44) p.rect(x, 36, 1, 24, '#dfeaf2');
  p.rect(13, 36, 1, 24, '#e8a0a0');
  // Решённые примеры и крупная десятка
  write(p, 16, 39, '3+7', '#5d79a8');
  write(p, 16, 46, '4+6', '#5d79a8');
  write(p, 16, 53, '1+9', '#5d79a8');
  for (const y of [41, 48, 55]) p.line(15, y, 28, y, '#d8553a');
  [...'10'].forEach((c, i) => SMALL[c]!.forEach((row, y) => [...row].forEach((dot, x) => dot === '#' && p.rect(47 + i * 12 + x * 3, 40 + y * 3, 3, 3, '#c9473f'))));
  p.line(72, 60, 81, 41, '#f0b03c', 2);
  p.rect(71, 60, 2, 2, '#f7dfb8');
}

const PICTURES: readonly ((p: Paint) => void)[] = [
  boat, blackboard, globe, satchel, abacus, hopscotch, plane, herbarium, lotto, rink,
  feeder, canteen, telephone, domino, aquarium, birdhouse, lilac, watercolour, graduation, notebook,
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
