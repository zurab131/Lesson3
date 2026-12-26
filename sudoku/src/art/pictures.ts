import { MEMORIES } from './memories';
import { DAY, house, NIGHT, tree } from './nature';
import { Paint } from './paint';

/** Оригинальные картины капсулы. Порядок и размер не менять: игроки уже их собрали. */
export const PICTURE_WIDTH = 84;
export const PICTURE_HEIGHT = 63;

function river(p: Paint): void {
  p.sky(39, DAY.sky);
  p.disc(67, 13, 6, DAY.sun);
  p.cloud(12, 9, 14, '#fff6e0');
  p.cloud(36, 16, 11, '#fff6e0');
  p.hills(32, 3, 9, 0, DAY.far);
  p.hills(37, 2.5, 13, 2, DAY.near);
  p.hills(43, 1, 20, 1, DAY.grass);
  tree(p, 50, 45, 7, DAY);
  tree(p, 8, 46, 6, DAY);
  house(p, 20, 47, DAY);
  for (let i = 0; i < 9; i++) p.rect(47 + i * 3, 42, 1, 4, DAY.wall);
  p.rect(46, 43, 28, 1, DAY.wall);
  p.rect(0, 50, 84, 2, DAY.grassDark);
  p.rect(0, 51, 84, 12, '#5fb0b8');
  for (let i = 0; i < 40; i++) p.rect(p.pick(0, 84), p.pick(52, 63), p.pick(2, 6), 1, '#a6dcd8');
  for (let i = 0; i < 16; i++) p.rect(p.pick(0, 84), p.pick(46, 50), 1, 1, [DAY.roof, DAY.sun, DAY.wall][i % 3]!);
  p.rect(63, 42, 1, 13, DAY.trunk);
  for (let i = 0; i < 11; i++) p.rect(64, 43 + i, Math.ceil(i * 0.65), 1, DAY.wall);
  p.rect(56, 55, 16, 2, DAY.roof);
  p.rect(57, 57, 14, 1, DAY.roofShade);
  p.rect(58, 58, 12, 1, DAY.trunk);
}

function cassette(p: Paint): void {
  p.rect(0, 0, 84, 63, '#d9896a');
  for (let y = 0; y < 63; y += 9) {
    p.rect(0, y, 84, 1, '#c27355');
    for (let i = 0; i < 5; i++) p.rect(p.pick(0, 80), y + p.pick(2, 8), p.pick(5, 14), 1, '#cd7d5e');
  }
  // Свет из окна
  for (let y = 0; y < 63; y++) p.rect(44 - y * 0.5, y, 17, 1, '#e6a07c');
  for (let y = 0; y < 63; y++) p.rect(66 - y * 0.5, y, 12, 1, '#e6a07c');
  // Тень и корпус
  p.rect(15, 17, 58, 36, '#8a4a3c');
  p.rect(12, 14, 58, 36, '#28424f');
  p.rect(13, 13, 56, 38, '#28424f');
  p.rect(13, 14, 56, 1, '#58808c');
  for (const [x, y] of [[14, 15], [66, 15], [14, 47], [66, 47]] as const) p.rect(x, y, 2, 2, '#8fb0b4');
  // Наклейка
  p.rect(17, 17, 48, 24, '#fbf0d6');
  p.rect(20, 20, 42, 1, '#7d8f94');
  p.rect(20, 23, 30, 1, '#7d8f94');
  p.rect(17, 26, 48, 3, '#f0b64a');
  p.rect(17, 29, 48, 3, '#d9583b');
  p.rect(17, 32, 48, 3, '#3f8f8a');
  // Окно с катушками
  p.rect(24, 26, 34, 11, '#1b2d38');
  for (const x of [30, 51]) {
    p.disc(x, 31, 4, '#fbf0d6');
    p.rect(x - 1, 28, 2, 7, '#1b2d38');
    p.rect(x - 3, 31, 7, 1, '#1b2d38');
  }
  p.rect(36, 28, 10, 7, '#6d4a32');
  for (let i = 0; i < 8; i++) p.rect(26 - i * 0.6, 43 + i, 30 + i * 1.2, 1, '#3a5a68');
  for (const x of [29, 40, 51]) p.rect(x, 46, 2, 2, '#1b2d38');
  // Карандаш, которым перематывали плёнку
  for (let i = 0; i < 26; i++) p.rect(52 + i, 60 - i * 0.35, 1, 3, i < 3 ? '#f1cfa0' : i > 22 ? '#d98b9a' : '#f0c23c');
  p.rect(51, 61, 1, 1, '#33271f');
}

function tram(p: Paint): void {
  p.sky(44, ['#7a7fb0', '#b58fa8', '#eab091', '#f8d9a0']);
  p.disc(60, 27, 7, '#fff0b0');
  // Дома вдали
  const tall = [20, 14, 24, 17, 27, 21, 15, 23];
  tall.forEach((h, i) => {
    const x = i * 11 - 2;
    if (i === 5) return;
    p.rect(x, 45 - h, 10, h, i % 2 ? '#8a6a86' : '#775a7c');
    p.rect(x, 45 - h, 10, 1, '#a07f94');
    for (let wy = 48 - h; wy < 42; wy += 4) {
      for (let wx = x + 2; wx < x + 9; wx += 3) p.rect(wx, wy, 1, 2, p.pick(0, 3) ? '#5f476a' : '#ffd98a');
    }
  });
  p.rect(0, 45, 84, 18, '#7b6d76');
  p.rect(0, 45, 84, 2, '#9b8a88');
  // Провода
  p.rect(0, 11, 84, 1, '#4b3a55');
  p.rect(6, 8, 1, 38, '#4b3a55');
  p.rect(6, 8, 9, 1, '#4b3a55');
  // Трамвай
  p.rect(36, 12, 1, 7, '#33271f');
  p.rect(32, 12, 9, 1, '#33271f');
  p.rect(19, 19, 46, 3, '#8f3420');
  p.rect(17, 21, 50, 31, '#b8482c');
  p.rect(17, 24, 50, 14, '#f7e6c4');
  p.rect(17, 41, 50, 2, '#f0b64a');
  for (const x of [20, 28, 46, 54]) {
    p.rect(x, 26, 7, 9, '#5a8791');
    p.rect(x, 26, 7, 2, '#8fc0c0');
    p.rect(x + 1, 29, 1, 4, '#b9dcd6');
  }
  p.rect(37, 25, 7, 26, '#7b2c1b');
  p.rect(38, 26, 5, 14, '#5a8791');
  p.rect(38, 26, 2, 14, '#8fc0c0');
  p.rect(63, 26, 4, 9, '#5a8791');
  p.rect(65, 45, 3, 3, '#fff0b0');
  p.rect(16, 45, 2, 3, '#ff9a6b');
  // Пассажир с шарфом
  p.disc(57, 31, 2, '#3a2d3a');
  p.rect(55, 33, 5, 2, '#d9583b');
  for (const x of [26, 57]) {
    p.disc(x, 53, 3, '#33271f');
    p.rect(x - 1, 52, 2, 2, '#a9937c');
  }
  p.rect(0, 57, 84, 1, '#d8c3a5');
  p.rect(0, 61, 84, 1, '#d8c3a5');
  for (let x = 2; x < 84; x += 8) p.rect(x, 58, 3, 3, '#5f535f');
  tree(p, 77, 48, 6, { ...DAY, leaves: ['#8a5a35', '#c27a3a', '#e6a24a'] });
}

function computer(p: Paint): void {
  p.rect(0, 0, 84, 63, '#4a3f66');
  for (let x = 0; x < 84; x += 8) p.rect(x, 0, 3, 45, '#51456f');
  // Окно со снегом
  p.rect(4, 4, 27, 29, '#e4d3b8');
  p.rect(6, 6, 23, 25, '#1f335f');
  p.disc(23, 12, 3, '#fbf0c8');
  for (let i = 0; i < 20; i++) p.rect(p.pick(6, 29), p.pick(7, 28), 1, 1, '#dfe8f7');
  for (let x = 6; x < 29; x++) p.rect(x, 28 - (x % 7 > 3 ? 1 : 0), 1, 4, '#dfe8f7');
  p.rect(17, 6, 1, 25, '#e4d3b8');
  p.rect(6, 18, 23, 1, '#e4d3b8');
  // Стол
  p.rect(0, 46, 84, 17, '#a8663f');
  p.rect(0, 46, 84, 2, '#c98655');
  // Свет лампы
  for (let i = 0; i < 17; i++) for (let x = 73 - i * 0.6; x < 78 + i * 0.6; x++) if ((Math.round(x) + i) % 2) p.rect(x, 29 + i, 1, 1, '#ffd98a');
  p.rect(70, 23, 11, 2, '#d9583b');
  p.rect(68, 25, 15, 4, '#d9583b');
  p.rect(82, 25, 1, 21, '#33271f');
  p.rect(77, 45, 7, 2, '#33271f');
  // Системный блок и монитор
  p.rect(32, 38, 36, 9, '#d8c8a8');
  p.rect(32, 45, 36, 2, '#a8977a');
  p.rect(53, 41, 12, 1, '#5f5548');
  p.rect(35, 41, 2, 2, '#77b75f');
  p.rect(43, 35, 14, 3, '#a8977a');
  p.rect(35, 9, 30, 27, '#efe3c8');
  p.rect(35, 34, 30, 2, '#b8a888');
  p.rect(38, 12, 24, 18, '#12343b');
  p.rect(60, 32, 2, 1, '#77b75f');
  // На экране — поле
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) p.rect(39 + x * 4 - (x > 5 ? 1 : 0), 13 + y * 4, 3, 3, (x + y * 2) % 5 < 2 ? '#f7ead0' : '#72a653');
  p.rect(48, 18, 1, 1, '#b8482c');
  p.rect(56, 22, 1, 1, '#0f6b5c');
  // Клавиатура, дискеты, кружка
  p.rect(33, 51, 32, 8, '#efe3c8');
  p.rect(33, 58, 32, 2, '#a8977a');
  for (let y = 0; y < 3; y++) for (let x = 0; x < 14; x++) p.rect(35 + x * 2, 52 + y * 2, 1, 1, '#7d7262');
  p.rect(9, 51, 12, 11, '#2f6f89');
  p.rect(12, 51, 6, 4, '#c9d3d6');
  p.rect(15, 52, 2, 2, '#2f6f89');
  p.rect(11, 57, 8, 5, '#fbf0d6');
  p.rect(18, 55, 10, 8, '#b8482c');
  p.rect(20, 55, 5, 3, '#c9d3d6');
  p.rect(71, 50, 7, 8, '#4f918c');
  p.rect(78, 52, 2, 4, '#4f918c');
  p.rect(72, 50, 5, 1, '#5a3520');
  p.rect(73, 46, 1, 3, '#d8cbe0');
  p.rect(75, 45, 1, 3, '#d8cbe0');
}

function lighthouse(p: Paint): void {
  p.sky(40, ['#3c3f73', '#7a5688', '#c97a7c', '#f2b07a']);
  p.disc(22, 35, 8, '#ffe2a0');
  p.cloud(6, 12, 16, '#a3708f');
  p.cloud(38, 20, 12, '#d9908a');
  // Луч
  for (let x = 0; x < 58; x++) {
    const half = (58 - x) * 0.13;
    for (let y = -half; y < half; y++) if ((x + Math.round(y)) % 2 === 0) p.rect(x, 13 + y, 1, 1, '#ffe9a6');
  }
  p.rect(0, 40, 84, 23, '#5d5f93');
  p.rect(0, 40, 84, 1, '#f2b98a');
  for (let i = 0; i < 46; i++) {
    const y = p.pick(42, 63);
    p.rect(p.pick(0, 80), y, p.pick(2, 7), 1, i % 3 ? '#7f78a8' : '#a98bb0');
  }
  for (let y = 41; y < 58; y += 2) p.rect(22 - (y % 5), y, 10 - (y % 4), 1, '#ffd39a');
  // Берег
  for (let y = 44; y < 63; y++) p.rect(50 - (y - 44) * 0.8 + (y % 3), y, 40, 1, y < 47 ? '#4b6a55' : y % 4 ? '#5a4452' : '#6d5462');
  // Башня
  for (let y = 18; y < 45; y++) {
    const half = 5 + (y - 18) * 0.11;
    p.rect(64 - half, y, half * 2, 1, Math.floor((y - 18) / 6) % 2 ? '#c4512d' : '#f7e6c4');
    p.rect(64 + half - 3, y, 3, 1, Math.floor((y - 18) / 6) % 2 ? '#8f3420' : '#d3b48e');
  }
  p.rect(57, 17, 15, 2, '#33271f');
  p.rect(60, 10, 9, 7, '#ffe27a');
  p.rect(64, 10, 1, 7, '#fff8dc');
  p.rect(58, 8, 13, 2, '#8f3420');
  p.rect(60, 6, 9, 2, '#b8482c');
  p.rect(64, 3, 1, 3, '#33271f');
  p.rect(62, 38, 4, 7, '#33271f');
  p.rect(63, 28, 2, 3, '#33271f');
  // Домик смотрителя
  p.rect(71, 37, 11, 8, '#e3bf9c');
  p.rect(70, 34, 13, 3, '#8c3a3f');
  p.rect(75, 39, 3, 3, '#ffd36b');
  // Чайки
  for (const [x, y] of [[36, 25], [46, 29], [30, 30]] as const) p.sprite(x, y, ['#...#', '.#.#.', '..#..'], { '#': '#fff3df' });
  // Лодка
  p.rect(9, 52, 13, 2, '#33271f');
  p.rect(11, 54, 9, 1, '#33271f');
  p.rect(15, 44, 1, 8, '#33271f');
  for (let i = 0; i < 7; i++) p.rect(16, 45 + i, i * 0.7 + 1, 1, '#fff3df');
}

function newYear(p: Paint): void {
  p.rect(0, 0, 84, 63, '#8c4a45');
  for (let y = 0; y < 44; y += 7) for (let x = (y % 2) * 4 + 2; x < 84; x += 8) p.rect(x, y + 2, 2, 2, '#9c5850');
  // Окно с ночной деревней
  p.rect(43, 5, 34, 28, '#f3e2c0');
  p.rect(45, 7, 30, 24, NIGHT.sky[1]!);
  p.disc(69, 12, 3, '#fbf0c8');
  for (let i = 0; i < 18; i++) p.rect(p.pick(45, 75), p.pick(8, 24), 1, 1, '#dfe8f7');
  p.rect(45, 26, 30, 5, '#dfe8f7');
  p.rect(50, 21, 8, 6, '#6b6985');
  for (let i = 0; i < 4; i++) p.rect(48 + i, 21 - i, 12 - i * 2, 1, '#dfe8f7');
  p.rect(53, 23, 2, 2, '#ffcf62');
  p.rect(59, 7, 1, 24, '#f3e2c0');
  p.rect(41, 33, 38, 2, '#fbf0d6');
  // Шторы
  for (const x of [37, 76]) {
    p.rect(x, 3, 8, 32, '#3f7a6a');
    p.rect(x + 2, 3, 1, 32, '#5b9a86');
    p.rect(x + 5, 3, 1, 32, '#2e5f52');
  }
  // Пол и ковёр
  p.rect(0, 46, 84, 17, '#a8663f');
  p.rect(0, 46, 84, 1, '#c98655');
  p.rect(34, 53, 46, 7, '#d9a441');
  p.rect(36, 54, 42, 5, '#b8482c');
  for (let x = 38; x < 77; x += 5) p.rect(x, 56, 2, 1, '#f6d582');
  // Ёлка
  p.rect(17, 46, 4, 6, '#6d4a32');
  for (const [top, rows] of [[8, 13], [16, 16], [26, 21]] as const) {
    for (let i = 0; i < rows; i++) {
      p.rect(19 - i * 0.8, top + i, i * 1.6 + 1, 1, i > rows - 3 ? '#2a5a42' : i % 4 === 3 ? '#4a8a5c' : '#38734d');
    }
  }
  p.sprite(15, 1, ['....#....', '...###...', '#########', '..#####..', '.##...##.'], { '#': '#ffcf4d' });
  const lights = [[17, 14], [21, 18], [14, 24], [20, 25], [25, 29], [10, 33], [16, 33], [22, 36], [28, 41], [8, 43], [14, 42], [21, 44]];
  lights.forEach(([x, y], i) => {
    p.rect(x!, y!, 2, 2, ['#ff7a5a', '#ffd36b', '#8fd6e0', '#e8a0c8'][i % 4]!);
    p.rect(x!, y!, 1, 1, '#fff8e8');
  });
  // Подарки
  p.rect(3, 50, 11, 9, '#4f918c');
  p.rect(8, 50, 2, 9, '#f6d582');
  p.rect(6, 48, 6, 2, '#f6d582');
  p.rect(22, 52, 9, 7, '#6a3d9a');
  p.rect(26, 52, 2, 7, '#f7ead0');
  // Спящий кот
  p.disc(58, 53, 5, '#e6a24a');
  p.rect(50, 52, 15, 6, '#e6a24a');
  p.disc(50, 53, 3, '#f0b768');
  p.sprite(47, 48, ['#....#', '##..##'], { '#': '#e6a24a' });
  p.rect(48, 53, 2, 1, '#5a3520');
  p.rect(51, 53, 1, 1, '#5a3520');
  for (const x of [55, 58, 61]) p.rect(x, 49, 1, 3, '#b8702c');
  p.rect(57, 58, 9, 2, '#e6a24a');
  p.rect(64, 58, 2, 2, '#b8702c');
}

const PICTURES = [river, cassette, tram, computer, lighthouse, newYear, ...MEMORIES];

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
