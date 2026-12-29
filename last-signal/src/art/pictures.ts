import { Paint } from './paint';

/** Двадцать находок. Каждую рисует код крупными пикселями на поле 84×63. */
const W = 84;
const H = 63;
const NIGHT = ['#101d2b', '#162a3a', '#1f3d4d', '#2f5560', '#4a6d6c'];
const DUSK = ['#1b2b3f', '#33435a', '#6a5a68', '#a9736a', '#dc9c74'];
const INK = '#0f1a22';
const LAMP = '#ffc06a';
const HOT = '#fff0c2';
const BRASS = '#c98f45';
const BRASS_DARK = '#8a5c2a';
const WOOD = '#7a4b2e';
const WOOD_LIGHT = '#9a6440';
const WOOD_DARK = '#4e2e1e';
const PAPER = '#efe0bd';
const PAPER_DARK = '#c9b488';
const TEAL = '#3f7f80';
const STEEL = '#8fa3a8';
const STEEL_DARK = '#5a6f78';

const stars = (p: Paint, count: number, bottom: number) => {
  for (let i = 0; i < count; i++) p.rect(p.pick(1, W - 1), p.pick(1, bottom), 1, 1, i % 3 ? '#8fb0b8' : '#f4ecd4');
};
/** Комната смотрителя: стена, стол, круг света от лампы. */
const room = (p: Paint, table = 47) => {
  p.rect(0, 0, W, H, '#22323d');
  for (let x = 0; x < W; x += 12) p.rect(x, 0, 1, table, '#1b2933');
  p.disc(42, 26, 30, '#2b3f4b');
  p.disc(42, 26, 21, '#38505a');
  p.rect(0, table, W, H - table, WOOD);
  p.rect(0, table, W, 2, WOOD_LIGHT);
  for (let y = table + 5; y < H; y += 5) p.rect(0, y, W, 1, WOOD_DARK);
};
const sea = (p: Paint, y: number, colors: readonly string[] = NIGHT) => {
  p.sky(y, colors);
  p.rect(0, y, W, H - y, '#17394a');
  for (let i = 0; i < 26; i++) p.rect(p.pick(0, W - 6), p.pick(y + 1, H), p.pick(3, 9), 1, i % 2 ? '#235066' : '#122f3e');
};
const glow = (p: Paint, x: number, y: number, r: number) => {
  p.disc(x, y, r, '#7a5c3c');
  p.disc(x, y, Math.round(r * 0.65), '#c48a4a');
  p.disc(x, y, Math.round(r * 0.35), LAMP);
};
const mast = (p: Paint, x: number, y: number, height: number, color = STEEL) => {
  for (let i = 0; i < height; i++) {
    const half = Math.round((i / height) * height * 0.14);
    p.rect(x - half, y - height + i, 1, 1, color);
    p.rect(x + half, y - height + i, 1, 1, color);
    if (i % 5 === 4) p.rect(x - half, y - height + i, half * 2 + 1, 1, color);
  }
  p.disc(x, y - height - 1, 1, LAMP);
};

const DRAW: readonly ((p: Paint) => void)[] = [
  // Ламповый приёмник
  (p) => {
    room(p);
    p.rect(17, 17, 50, 33, WOOD_DARK);
    p.rect(18, 15, 48, 33, WOOD);
    p.rect(19, 14, 46, 2, WOOD_LIGHT);
    p.disc(32, 30, 11, WOOD_DARK);
    p.disc(32, 30, 9, PAPER_DARK);
    for (let y = 22; y < 40; y += 3) p.rect(23, y, 19, 1, WOOD_DARK);
    p.rect(47, 20, 15, 10, INK);
    p.rect(48, 21, 13, 8, LAMP);
    p.rect(48, 21, 13, 2, HOT);
    p.rect(55, 21, 1, 8, '#a8392b');
    for (let x = 49; x < 61; x += 3) p.rect(x, 26, 1, 2, BRASS_DARK);
    p.disc(50, 38, 3, BRASS); p.disc(59, 38, 3, BRASS);
    p.rect(50, 35, 1, 3, HOT); p.rect(59, 35, 1, 3, HOT);
    p.rect(20, 48, 5, 2, INK); p.rect(59, 48, 5, 2, INK);
  },
  // Вахтенный журнал
  (p) => {
    room(p, 30);
    p.rect(13, 21, 58, 34, '#5a2f2a');
    p.rect(15, 18, 27, 34, PAPER); p.rect(43, 18, 26, 34, PAPER);
    p.rect(41, 18, 3, 35, PAPER_DARK);
    for (let y = 24; y < 48; y += 4) { p.rect(18, y, p.pick(13, 21), 1, '#6d7f86'); if (y < 38) p.rect(47, y, p.pick(12, 19), 1, '#6d7f86'); }
    p.rect(47, 40, 16, 1, '#a8392b');
    p.rect(62, 12, 2, 20, BRASS); p.rect(61, 32, 4, 2, BRASS_DARK); p.rect(62, 34, 2, 5, INK);
    p.disc(66, 47, 3, '#d9a95c');
  },
  // Фонарь
  (p) => {
    room(p);
    p.disc(42, 32, 24, '#5c5a4a'); p.disc(42, 32, 17, '#8f7448');
    p.rect(38, 8, 8, 2, BRASS_DARK); p.rect(36, 10, 2, 6, BRASS_DARK); p.rect(46, 10, 2, 6, BRASS_DARK);
    p.rect(35, 16, 14, 4, BRASS); p.rect(32, 20, 20, 3, BRASS_DARK);
    p.rect(33, 23, 18, 21, '#d9a95c'); p.rect(35, 24, 14, 19, LAMP);
    p.disc(42, 35, 4, HOT); p.rect(41, 28, 3, 6, HOT);
    p.rect(33, 23, 1, 21, INK); p.rect(50, 23, 1, 21, INK); p.rect(41, 23, 1, 4, INK);
    p.rect(31, 44, 22, 3, BRASS); p.rect(29, 47, 26, 4, BRASS_DARK);
  },
  // Кабельный колодец
  (p) => {
    p.rect(0, 0, W, H, '#1b2831');
    for (let y = 0; y < H; y += 8) for (let x = (y / 8) % 2 ? -6 : 0; x < W; x += 13) p.rect(x, y, 12, 7, (x + y) % 3 ? '#2b3d47' : '#33474f');
    p.rect(24, 0, 36, H, INK);
    ['#c9564a', BRASS, TEAL, '#7fa86a', '#d9a95c', '#6a6fa8', '#b5788c'].forEach((color, i) => {
      const x = 27 + i * 4;
      p.rect(x, 0, 3, H, color); p.rect(x, 0, 1, H, '#ffffff22');
      p.rect(x - 1, 14 + ((i * 11) % 34), 5, 4, PAPER); p.rect(x, 15 + ((i * 11) % 34), 3, 1, '#6d7f86');
    });
    for (let y = 6; y < H; y += 9) { p.rect(63, y, 13, 2, STEEL); p.rect(63, y + 2, 13, 1, STEEL_DARK); }
    p.rect(62, 0, 2, H, STEEL_DARK); p.rect(76, 0, 2, H, STEEL_DARK);
    glow(p, 11, 12, 6); p.disc(11, 12, 2, HOT);
  },
  // Коммутатор
  (p) => {
    room(p, 52);
    p.rect(12, 5, 60, 49, WOOD_DARK); p.rect(14, 7, 56, 30, '#2a3a42');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) { p.rect(17 + x * 6, 10 + y * 7, 3, 3, BRASS); p.rect(18 + x * 6, 11 + y * 7, 1, 1, INK); }
    p.rect(46, 23, 5, 5, LAMP); p.rect(47, 24, 3, 3, HOT);
    p.rect(14, 38, 56, 9, WOOD); p.rect(14, 38, 56, 1, WOOD_LIGHT);
    for (let i = 0; i < 8; i++) { p.rect(18 + i * 6, 40, 2, 4, i % 2 ? '#c9564a' : TEAL); p.rect(18 + i * 6, 39, 2, 1, BRASS); }
    for (let i = 0; i < 17; i++) p.rect(48 + Math.round(Math.sin(i / 5) * 6), 28 + i * 0.7, 2, 1, '#c9564a');
  },
  // Линза
  (p) => {
    p.rect(0, 0, W, H, '#1c2d38');
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; for (let r = 20; r < 52; r++) p.rect(42 + Math.cos(a) * r, 29 + Math.sin(a) * r, 2, 2, r < 32 ? '#6f6044' : '#3d4a4b'); }
    p.disc(42, 29, 23, BRASS_DARK); p.disc(42, 29, 21, '#7fb0ad'); p.disc(42, 29, 17, BRASS); p.disc(42, 29, 16, '#a8d0c6');
    p.disc(42, 29, 11, BRASS); p.disc(42, 29, 10, '#d9ecd9'); p.disc(42, 29, 5, LAMP); p.disc(42, 29, 3, HOT);
    p.rect(33, 16, 6, 2, '#ffffff'); p.rect(31, 18, 3, 4, '#ffffff');
    p.rect(30, 53, 24, 4, BRASS); p.rect(26, 57, 32, 6, BRASS_DARK);
  },
  // Маяк
  (p) => {
    sea(p, 44, DUSK); stars(p, 14, 20);
    for (let x = 0; x < 44; x++) p.rect(x, 15 - (44 - x) * 0.14, 1, 5 + (44 - x) * 0.3, x > 22 ? '#e8b678' : '#c89a70');
    p.hills(48, 3, 9, 1, '#24323a'); p.rect(0, 44, 28, 6, '#17394a');
    p.disc(54, 53, 16, '#24323a');
    for (let y = 21; y < 48; y++) { const half = 5 + (y - 21) * 0.14; p.rect(54 - half, y, half * 2, 1, Math.floor(y / 6) % 2 ? '#e9dfc9' : '#b8473c'); p.rect(54, y, half, 1, '#00000026'); }
    p.rect(46, 19, 16, 2, INK); p.rect(49, 12, 10, 7, LAMP); p.rect(52, 13, 4, 5, HOT); p.rect(48, 10, 12, 2, INK); p.rect(51, 8, 6, 2, INK);
    p.rect(52, 42, 4, 6, INK); p.rect(52, 30, 3, 3, LAMP);
  },
  // Туманный колокол
  (p) => {
    sea(p, 40, ['#5f7680', '#7b9096', '#9aabac', '#b7c1bb']);
    for (let i = 0; i < 9; i++) p.cloud(p.pick(-8, 70), p.pick(12, 44), p.pick(20, 40), i % 2 ? '#aab8b8' : '#8fa2a6');
    p.rect(16, 12, 4, 46, WOOD_DARK); p.rect(64, 12, 4, 46, WOOD_DARK); p.rect(12, 9, 60, 5, WOOD); p.rect(12, 9, 60, 1, WOOD_LIGHT);
    p.rect(40, 14, 4, 4, INK);
    for (let y = 18; y < 42; y++) { const half = 6 + (y - 18) ** 2 * 0.019; p.rect(42 - half, y, half * 2, 1, BRASS); p.rect(42 - half, y, 3, 1, '#e6b86c'); p.rect(42 + half - 4, y, 4, 1, BRASS_DARK); }
    p.rect(24, 42, 36, 3, BRASS_DARK); p.disc(42, 47, 2, INK); p.rect(41, 49, 1, 11, PAPER_DARK);
    p.rect(0, 58, W, 5, WOOD_DARK);
  },
  // Корабль
  (p) => {
    sea(p, 40); stars(p, 26, 32);
    p.disc(68, 12, 5, '#f0e2bd'); p.disc(66, 11, 4, '#16293a');
    for (let i = 0; i < 9; i++) p.rect(10 + i, 38 + i, 62 - i * 1.5, 1, i < 2 ? '#c9564a' : '#26323c');
    p.rect(20, 31, 38, 7, '#e2d8c0'); p.rect(27, 25, 18, 6, '#cfc4aa'); p.rect(48, 21, 7, 10, '#b8473c'); p.rect(48, 21, 7, 2, INK);
    for (let x = 23; x < 56; x += 5) p.rect(x, 33, 3, 3, LAMP);
    p.rect(29, 27, 14, 2, LAMP); p.rect(20, 9, 1, 24, STEEL); p.disc(20, 9, 1, HOT);
    for (let i = 0; i < 25; i++) { p.rect(20 + i * 2, 10 + i * 1.1, 1, 1, STEEL_DARK); }
    ['#', '#'].forEach((_, i) => p.rect(14 + i, 41, 9, 1, '#e2d8c0'));
    for (let i = 0; i < 8; i++) p.rect(22 + i * 4, 50 + (i % 4) * 3, 7, 1, '#c48a4a');
  },
  // Судовой передатчик
  (p) => {
    p.rect(0, 0, W, H, '#2a3f49'); for (let x = 5; x < W; x += 10) { p.disc(x, 4, 1, STEEL_DARK); p.disc(x, 58, 1, STEEL_DARK); }
    p.disc(16, 26, 9, BRASS_DARK); p.disc(16, 26, 7, '#17394a'); p.rect(10, 28, 13, 1, '#5b8a94'); p.disc(18, 23, 1, HOT);
    p.rect(30, 9, 47, 45, INK); p.rect(31, 8, 45, 44, STEEL_DARK); p.rect(31, 8, 45, 1, STEEL);
    p.disc(42, 20, 8, INK); p.disc(42, 20, 7, PAPER); p.rect(42, 14, 1, 7, '#a8392b'); p.disc(42, 21, 1, INK);
    p.disc(64, 20, 8, INK); p.disc(64, 20, 7, PAPER);
    for (let i = 0; i < 6; i++) p.rect(64 + i * 0.8, 20 - i, 1, 1, '#a8392b');
    for (let i = 0; i < 5; i++) { p.disc(37 + i * 8, 36, 2, i < 3 ? LAMP : '#3c4c52'); if (i < 3) p.rect(37 + i * 8, 35, 1, 1, HOT); }
    p.disc(41, 45, 4, BRASS); p.disc(66, 45, 4, BRASS); p.rect(41, 42, 1, 3, INK); p.rect(66, 42, 1, 3, INK); p.rect(49, 43, 10, 5, INK);
  },
  // Остров антенн
  (p) => {
    sea(p, 45, DUSK); stars(p, 16, 22);
    p.disc(20, 40, 7, '#f0c48c'); p.rect(8, 45, 26, 8, '#17394a'); p.rect(12, 47, 17, 1, '#dc9c74'); p.rect(15, 50, 11, 1, '#a9736a');
    for (let i = 0; i < 9; i++) p.rect(20 - i * 1.6 + 8, 43 + i, 44 + i * 3.2, 1, i < 2 ? '#3d5148' : '#24323a');
    mast(p, 34, 45, 24); mast(p, 47, 44, 34); mast(p, 60, 45, 27); mast(p, 71, 47, 18);
    p.disc(41, 38, 4, STEEL); p.rect(36, 33, 10, 4, '#a9736a'); p.rect(41, 40, 1, 5, STEEL_DARK); p.disc(41, 35, 0, HOT);
  },
  // Карта созвездий
  (p) => {
    room(p, 0);
    p.rect(9, 7, 66, 49, PAPER_DARK); p.rect(11, 6, 62, 48, '#1d3a50'); p.rect(12, 7, 60, 46, '#24465c');
    p.disc(42, 30, 21, '#2f5a70'); p.disc(42, 30, 20, '#24465c'); p.disc(42, 30, 12, '#2f5a70'); p.disc(42, 30, 11, '#24465c');
    p.rect(42, 9, 1, 43, '#2f5a70'); p.rect(20, 30, 45, 1, '#2f5a70');
    const s = [[22, 18], [31, 15], [39, 20], [47, 26], [57, 24], [61, 35], [50, 38]] as const;
    s.forEach(([x, y], i) => { const n = s[i + 1]; if (n) for (let t = 0; t <= 1; t += 0.06) p.rect(x + (n[0] - x) * t, y + (n[1] - y) * t, 1, 1, '#8fb0b8'); });
    s.forEach(([x, y]) => { p.disc(x, y, 2, '#c9564a'); p.disc(x, y, 1, HOT); });
    for (let i = 0; i < 18; i++) p.rect(p.pick(14, 70), p.pick(9, 51), 1, 1, '#a9c4c8');
    p.disc(9, 7, 2, BRASS); p.disc(74, 7, 2, BRASS); p.disc(9, 55, 2, BRASS); p.disc(74, 55, 2, BRASS);
  },
  // Секстант
  (p) => {
    room(p, 38);
    p.rect(10, 40, 64, 20, PAPER); for (let x = 16; x < 74; x += 9) p.rect(x, 40, 1, 20, PAPER_DARK); for (let y = 45; y < 60; y += 6) p.rect(10, y, 64, 1, PAPER_DARK);
    for (let a = 0.9; a < 2.25; a += 0.02) for (let r = 34; r < 39; r++) p.rect(42 + Math.cos(a) * r, 13 + Math.sin(a) * r, 1, 1, r === 34 ? BRASS_DARK : BRASS);
    for (let r = 0; r < 35; r++) { p.rect(42 + Math.cos(0.9) * r, 13 + Math.sin(0.9) * r, 2, 2, BRASS); p.rect(42 + Math.cos(2.25) * r, 13 + Math.sin(2.25) * r, 2, 2, BRASS_DARK); p.rect(42 + Math.cos(1.4) * r, 13 + Math.sin(1.4) * r, 2, 1, '#e6b86c'); }
    for (let a = 0.95; a < 2.2; a += 0.09) p.rect(42 + Math.cos(a) * 37, 13 + Math.sin(a) * 37, 1, 1, INK);
    p.disc(42, 13, 4, BRASS_DARK); p.disc(42, 13, 2, HOT); p.rect(51, 24, 20, 5, INK); p.rect(69, 23, 4, 7, BRASS); p.rect(29, 24, 4, 9, '#7fb0ad');
  },
  // Северное сияние
  (p) => {
    p.sky(48, NIGHT); stars(p, 40, 40);
    for (let x = 0; x < W; x++) { const y = 26 + Math.sin(x / 11) * 7 + Math.sin(x / 5) * 2; ['#2e6b62', '#4aa587', '#8fe0b4'].forEach((c, i) => p.rect(x, y - 15 + i * 6, 1, 6 + (x % 3), c)); const z = 15 + Math.sin(x / 13 + 2) * 6; p.rect(x, z - 7, 1, 6, '#6a6fa8'); p.rect(x, z - 1, 1, 2, '#b58fd0'); }
    p.hills(43, 5, 10, 0.5, '#5f8390'); p.hills(48, 2, 17, 2, '#cfe0e0');
    for (let i = 0; i < 7; i++) p.rect(0 + i * 13, 55 + (i % 3) * 2, 9, 1, '#a5c0c6');
    p.rect(50, 42, 13, 8, WOOD_DARK); p.rect(48, 40, 17, 3, '#eef4f3'); p.rect(53, 44, 3, 3, LAMP); mast(p, 70, 50, 18);
  },
  // Метеозонд
  (p) => {
    p.sky(52, DUSK); p.cloud(6, 30, 22, '#c99a84'); p.cloud(56, 20, 24, '#a9807c'); p.cloud(40, 44, 30, '#e2b48c');
    p.disc(42, 17, 13, '#e9e2d0'); p.disc(39, 14, 7, '#fffaf0'); p.rect(40, 30, 5, 2, '#c9564a');
    for (let y = 32; y < 44; y++) { p.rect(42 - (y - 32) * 0.35, y, 1, 1, PAPER_DARK); p.rect(42 + (y - 32) * 0.35, y, 1, 1, PAPER_DARK); }
    p.rect(35, 44, 15, 9, STEEL); p.rect(35, 44, 15, 1, '#dfe8e8'); p.disc(42, 48, 2, LAMP); p.rect(50, 46, 6, 1, STEEL_DARK); p.rect(55, 43, 1, 7, STEEL_DARK);
    p.hills(57, 2, 12, 1, '#33435a');
  },
  // Телескоп
  (p) => {
    p.sky(54, NIGHT); stars(p, 46, 46);
    for (let y = -26; y <= 0; y++) { const half = Math.sqrt(26 * 26 - y * y); p.rect(42 - half, 46 + y, half * 2, 1, '#5a6f78'); p.rect(42 - half, 46 + y, half * 0.5, 1, '#7d949c'); }
    for (let y = 18; y < 46; y++) p.rect(41 + (46 - y) * 0.12, y, 13, 1, INK);
    for (let i = 0; i < 28; i++) { p.rect(38 + i * 0.75, 44 - i, 9, 2, i > 21 ? BRASS : '#cfd8d6'); p.rect(38 + i * 0.75, 44 - i, 2, 2, '#f4f7f3'); }
    p.rect(14, 46, 57, 10, '#8fa3a8'); p.rect(14, 46, 57, 2, '#c4d0d0'); for (let x = 20; x < 68; x += 11) p.rect(x, 50, 4, 4, LAMP);
    p.rect(0, 56, W, 7, '#1b2a30'); p.disc(72, 9, 1, HOT); p.rect(72, 5, 1, 9, '#f4ecd4'); p.rect(68, 9, 9, 1, '#f4ecd4');
  },
  // Снимок экспедиции
  (p) => {
    p.rect(0, 0, W, H, WOOD_DARK); p.rect(5, 4, 74, 55, PAPER);
    p.rect(9, 8, 66, 42, '#c7b28c'); p.hills(26, 5, 9, 1, '#a08a66', 50); p.hills(38, 1, 20, 2, '#e4d6b4', 50);
    [['#5b4632', '#8a6d4c'], ['#6d5a42', '#4b3a2a'], ['#4b3a2a', '#9a815c'], ['#7a654a', '#5b4632'], ['#5b4632', '#6d5a42']].forEach(([coat, hat], i) => {
      const [x, y] = [14 + i * 12, i % 2 ? 24 : 21];
      p.rect(x, y + 9, 11, 50 - y - 9, coat!); p.disc(x + 5, y + 4, 4, '#ecd9b4'); p.rect(x + 1, y - 2, 9, 4, hat!); p.rect(x + 3, y + 4, 1, 1, INK); p.rect(x + 7, y + 4, 1, 1, INK); p.rect(x + 4, y + 7, 3, 1, '#7a3f30');
    });
    p.rect(20, 53, 34, 1, '#6d7f86'); p.rect(20, 56, 22, 1, '#6d7f86'); p.rect(2, 2, 12, 5, '#d9c79d'); p.rect(70, 2, 12, 5, '#d9c79d');
  },
  // Катушка
  (p) => {
    room(p, 44);
    p.disc(40, 31, 24, INK); p.disc(40, 31, 23, STEEL); p.disc(40, 31, 21, '#5a3a2c'); p.disc(40, 31, 12, STEEL); p.disc(40, 31, 11, '#aebfc1');
    [0.5, 2.6, 4.7].forEach((a) => p.disc(40 + Math.cos(a) * 16, 31 + Math.sin(a) * 16, 4, '#38505a'));
    p.disc(40, 31, 3, INK); p.disc(40, 31, 1, LAMP); p.rect(30, 14, 7, 1, '#dfe8e8');
    for (let i = 0; i < 20; i++) p.rect(58 + i, 47 + Math.sin(i / 3) * 2, 2, 2, '#5a3a2c');
    p.rect(32, 20, 17, 6, PAPER); p.rect(34, 22, 12, 1, '#a8392b'); p.rect(34, 24, 8, 1, '#6d7f86');
  },
  // Телеграфный ключ
  (p) => {
    room(p, 40); glow(p, 42, 14, 10); p.disc(42, 14, 2, HOT);
    p.rect(12, 47, 60, 8, WOOD_DARK); p.rect(12, 45, 60, 5, WOOD_LIGHT);
    p.rect(20, 41, 44, 4, BRASS_DARK); p.rect(38, 31, 6, 10, BRASS); p.rect(36, 29, 10, 3, BRASS_DARK);
    for (let i = 0; i < 44; i++) p.rect(18 + i, 31 - i * 0.06, 1, 3, i < 4 ? BRASS_DARK : '#e6b86c');
    p.disc(63, 26, 6, INK); p.disc(62, 25, 3, '#38424a'); p.rect(62, 31, 3, 9, BRASS); p.rect(20, 35, 3, 6, STEEL);
    p.disc(17, 45, 2, BRASS); p.disc(67, 45, 2, BRASS);
  },
  // Огни всей сети
  (p) => {
    sea(p, 42); stars(p, 34, 26);
    for (let x = 0; x < W; x++) { const y = 15 + Math.sin(x / 10) * 4; p.rect(x, y - 6, 1, 5, '#2e6b62'); p.rect(x, y - 1, 1, 3, '#4aa587'); }
    p.hills(36, 4, 11, 0.4, '#24424e', 42); p.disc(12, 48, 12, INK); p.disc(74, 49, 12, INK); p.rect(0, 47, 24, 16, INK); p.rect(62, 47, 22, 16, INK);
    p.rect(6, 30, 11, 8, WOOD); p.rect(8, 32, 3, 3, LAMP); mast(p, 19, 38, 15);
    p.rect(71, 21, 5, 17, '#e9dfc9'); p.rect(71, 26, 5, 4, '#b8473c'); p.rect(70, 18, 7, 3, LAMP); p.rect(72, 18, 3, 3, HOT);
    p.rect(35, 44, 17, 3, '#26323c'); p.rect(39, 41, 8, 3, '#e2d8c0'); p.rect(40, 42, 2, 1, LAMP); p.rect(44, 42, 2, 1, LAMP); mast(p, 43, 41, 6);
    const nodes = [[19, 22], [34, 32], [43, 34], [55, 28], [73, 17]] as const;
    nodes.forEach(([x, y], i) => { const n = nodes[i + 1]; if (n) for (let t = 0; t <= 1; t += 0.05) p.rect(x + (n[0] - x) * t, y + (n[1] - y) * t - Math.sin(t * Math.PI) * 7, 1, 1, LAMP); });
    nodes.forEach(([x, y]) => { p.disc(x, y, 1, LAMP); p.rect(x, y, 1, 1, HOT); });
    for (let i = 0; i < 7; i++) p.rect(64 - i * 2, 50 + i * 2, 9 + i, 1, '#c48a4a');
  },
];

/** Пять частей картины: их открывают пять уровней. */
export const PARTS = [[0, 0, 28, 32], [28, 0, 28, 32], [56, 0, 28, 32], [0, 32, 42, 31], [42, 32, 42, 31]] as const;

/** Готовая находка не меняется, поэтому рисуется один раз. */
const drawn = new Map<number, HTMLCanvasElement>();

export function pictureArt(picture: number, parts?: readonly boolean[]): HTMLCanvasElement {
  let whole = drawn.get(picture);
  if (!whole) {
    const p = new Paint(W, H, `find-${picture}`);
    DRAW[picture]!(p);
    drawn.set(picture, (whole = p.canvas));
  }
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [W, H];
  canvas.className = 'picture';
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d')!;
  PARTS.forEach(([x, y, w, hh], i) => { if (!parts || parts[i]) c.drawImage(whole!, x, y, w, hh, x, y, w, hh); });
  return canvas;
}
