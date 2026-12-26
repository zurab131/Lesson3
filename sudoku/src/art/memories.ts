import { DAY, house, NIGHT, openCapsule, tree } from './nature';
import type { Paint } from './paint';

/** Картины 7–20. Размер и порядок после выпуска не менять: игроки их собирают. */

/** Прямая из пикселей толщиной w. */
function line(p: Paint, x0: number, y0: number, x1: number, y1: number, color: string, w = 1): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) p.rect(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, w, w, color);
}

function ring(p: Paint, cx: number, cy: number, r: number, color: string): void {
  const steps = Math.ceil(r * 8);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    p.rect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1, 1, color);
  }
}

/** Двор с качелями и песочницей. */
function yard(p: Paint): void {
  p.sky(40, DAY.sky);
  p.cloud(8, 7, 13, '#fff6e0');
  // Дом с балконами
  p.rect(30, 3, 54, 37, '#e2c9a4');
  p.rect(80, 3, 4, 37, '#c4a67e');
  p.rect(30, 3, 54, 2, '#b98f66');
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 6; x++) {
      const lit = (x * 3 + y) % 5 === 0;
      p.rect(33 + x * 8, 8 + y * 8, 5, 5, lit ? '#ffd98a' : '#5a8791');
      p.rect(33 + x * 8, 8 + y * 8, 5, 1, lit ? '#fff0bd' : '#8fc0c0');
      if (x % 3 === 1) {
        p.rect(32 + x * 8, 12 + y * 8, 7, 3, ['#b8482c', '#4f918c', '#d9a441', '#7a5c8e'][y]!);
        p.rect(32 + x * 8, 12 + y * 8, 7, 1, '#f3e2c0');
      }
    }
  }
  // Мама машет из окна
  p.rect(66, 18, 3, 3, '#6d3f2e');
  p.rect(67, 19, 2, 2, '#f1cfa0');
  p.rect(66, 21, 4, 1, '#d9583b');
  p.rect(70, 17, 1, 3, '#f1cfa0');
  p.rect(0, 40, 84, 23, '#7fae58');
  p.rect(0, 40, 84, 1, '#97c46c');
  for (let i = 0; i < 40; i++) p.rect(p.pick(0, 84), p.pick(42, 63), 2, 1, '#6d9a4a');
  p.rect(0, 44, 84, 3, '#d8c08f');
  tree(p, 10, 42, 10, DAY);
  // Качели
  line(p, 22, 57, 27, 31, '#b8482c');
  line(p, 32, 57, 27, 31, '#b8482c');
  line(p, 46, 57, 51, 31, '#8f3420');
  line(p, 56, 57, 51, 31, '#8f3420');
  p.rect(27, 30, 25, 2, '#d9583b');
  line(p, 35, 32, 32, 48, '#4b3a30');
  line(p, 42, 32, 39, 48, '#4b3a30');
  p.rect(31, 48, 10, 2, '#a8663f');
  // Девочка
  p.disc(36, 38, 2, '#6d3f2e');
  p.rect(36, 38, 3, 3, '#f1cfa0');
  p.rect(33, 41, 5, 7, '#f0b64a');
  p.rect(37, 47, 6, 2, '#f1cfa0');
  p.rect(43, 47, 2, 2, '#b8482c');
  // Песочница
  p.rect(60, 53, 22, 8, '#a8663f');
  p.rect(62, 54, 18, 5, '#f2d79a');
  p.rect(66, 51, 6, 3, '#e6c47e');
  p.rect(67, 50, 4, 1, '#f2d79a');
  p.rect(74, 51, 4, 4, '#2f6f89');
  p.rect(74, 50, 4, 1, '#8fc0c0');
  // Мяч
  p.disc(12, 56, 3, '#d9583b');
  p.rect(9, 56, 7, 1, '#fbf0d6');
}

/** Велосипед у забора. */
function bicycle(p: Paint): void {
  p.sky(34, ['#f6c98b', '#f9d9a2', '#fbe7bd', '#fdf2d6']);
  p.disc(16, 14, 7, '#fff6cf');
  p.hills(27, 3, 10, 1, '#c5c98a');
  p.hills(32, 2, 14, 3, '#9db56a');
  // Забор
  for (let x = 0; x < 84; x += 7) {
    p.rect(x, 20, 6, 28, '#7fa9a3');
    p.rect(x + 1, 18, 4, 2, '#7fa9a3');
    p.rect(x, 20, 1, 28, '#a3c8bf');
    p.rect(x + 5, 20, 1, 28, '#5d8782');
  }
  p.rect(0, 25, 84, 2, '#5d8782');
  p.rect(0, 40, 84, 2, '#5d8782');
  // Подсолнухи
  for (const [x, y] of [[6, 13], [75, 11], [66, 17]] as const) {
    p.rect(x, y, 1, 36, '#4c7f3c');
    p.rect(x - 3, y + 12, 3, 2, '#5f9a48');
    p.rect(x + 1, y + 17, 3, 2, '#5f9a48');
    p.disc(x, y, 4, '#f0b030');
    p.disc(x, y, 2, '#6d4326');
  }
  p.rect(0, 48, 84, 15, '#cfa56b');
  p.rect(0, 47, 84, 2, '#8fae57');
  for (let i = 0; i < 26; i++) p.rect(p.pick(0, 84), p.pick(50, 63), p.pick(1, 4), 1, '#b98d55');
  // Тень и велосипед
  p.rect(16, 57, 54, 2, '#a87c48');
  for (const x of [25, 60]) {
    ring(p, x, 46, 11, '#33271f');
    ring(p, x, 46, 10, '#33271f');
    for (const a of [0, 0.79, 1.57, 2.36]) {
      line(p, x - Math.cos(a) * 9, 46 - Math.sin(a) * 9, x + Math.cos(a) * 9, 46 + Math.sin(a) * 9, '#d9cdb8');
    }
    p.disc(x, 46, 1, '#33271f');
  }
  const frame = '#c23f2a';
  line(p, 25, 46, 34, 31, frame, 2);
  line(p, 25, 46, 41, 46, frame, 2);
  line(p, 33, 29, 41, 46, frame, 2);
  line(p, 34, 32, 53, 31, frame, 2);
  line(p, 41, 46, 54, 32, frame, 2);
  line(p, 53, 26, 60, 46, frame, 2);
  p.rect(28, 27, 11, 3, '#5a3520');
  p.rect(26, 27, 4, 2, '#5a3520');
  line(p, 53, 26, 58, 23, '#33271f', 2);
  p.rect(57, 22, 5, 2, '#33271f');
  p.disc(41, 46, 3, '#33271f');
  p.disc(41, 46, 1, '#d9cdb8');
  p.rect(42, 51, 5, 2, '#33271f');
  // Корзинка с яблоками
  p.disc(63, 27, 1, '#c23f2a');
  p.disc(67, 27, 1, '#8fae57');
  p.rect(60, 28, 11, 8, '#d9a55a');
  for (let x = 60; x < 71; x += 2) p.rect(x, 29, 1, 7, '#b27f3b');
  p.rect(59, 28, 13, 1, '#f0c888');
}

/** Бабушкина кухня с самоваром. */
function kitchen(p: Paint): void {
  p.rect(0, 0, 84, 63, '#f0dcb4');
  for (let y = 2; y < 44; y += 6) for (let x = (y % 4) * 2; x < 84; x += 8) p.rect(x, y, 2, 2, '#e3c792');
  // Окно с занавеской
  p.rect(4, 4, 32, 30, '#fffaf0');
  p.rect(7, 7, 26, 24, '#a5dad3');
  p.hills(24, 1, 8, 0, '#77b75f', 31);
  p.rect(4, 31, 32, 3, '#fffaf0');
  p.rect(0, 20, 4, 14, '#f0dcb4');
  p.rect(36, 20, 48, 14, '#f0dcb4');
  p.rect(19, 7, 2, 24, '#fffaf0');
  p.disc(28, 12, 2, '#fff1b8');
  for (let x = 4; x < 36; x += 2) p.rect(x, 4, 1, 7 + (x % 6), '#e58f8a');
  for (let x = 5; x < 36; x += 2) p.rect(x, 4, 1, 6 + (x % 6), '#f3b7ab');
  // Герань
  p.rect(9, 27, 7, 5, '#b8602c');
  p.disc(12, 24, 3, '#4c8a4c');
  for (const [x, y] of [[10, 21], [13, 20], [15, 23]] as const) p.rect(x, y, 2, 2, '#d9483b');
  // Полка с банками
  p.rect(42, 19, 40, 2, '#8a5a35');
  p.rect(44, 21, 2, 3, '#6d4326');
  p.rect(78, 21, 2, 3, '#6d4326');
  [['#b8283a', '#e0596a'], ['#e08a2a', '#f7b95a'], ['#6b2f6b', '#9a5a9a'], ['#c9a02a', '#f2d06a']].forEach(([jam, light], i) => {
    const x = 44 + i * 9;
    p.rect(x, 10, 7, 9, jam!);
    p.rect(x, 10, 2, 9, light!);
    p.rect(x, 8, 7, 2, '#fbf0d6');
    p.rect(x + 1, 13, 5, 3, '#fbf0d6');
  });
  // Стол со скатертью
  p.rect(0, 45, 84, 18, '#fbf4e4');
  p.rect(0, 45, 84, 1, '#ffffff');
  for (let x = 0; x < 84; x += 6) for (let y = 47; y < 63; y += 6) {
    p.rect(x, y, 3, 3, '#dd6a5c');
    p.rect(x + 3, y + 3, 3, 3, '#dd6a5c');
    p.rect(x + 3, y, 3, 3, '#f0b3a5');
    p.rect(x, y + 3, 3, 3, '#f0b3a5');
  }
  // Самовар
  p.rect(48, 47, 16, 4, '#9a6a22');
  p.rect(52, 43, 8, 5, '#b98230');
  p.disc(56, 35, 10, '#d9a441');
  p.rect(46, 29, 21, 5, '#d9a441');
  p.rect(48, 27, 17, 2, '#f6d582');
  p.rect(50, 28, 3, 14, '#fbe9ae');
  p.rect(62, 30, 3, 11, '#b98230');
  p.rect(51, 23, 11, 4, '#b98230');
  p.disc(56, 20, 3, '#f3f6f4');
  p.rect(53, 18, 7, 2, '#5a8fc0');
  p.rect(43, 32, 4, 2, '#6d4326');
  p.rect(66, 32, 4, 2, '#6d4326');
  p.rect(55, 41, 3, 2, '#6d4326');
  p.rect(56, 43, 1, 3, '#d9a441');
  // Чашка, пирожки
  p.rect(70, 47, 9, 6, '#fffdf6');
  p.rect(70, 49, 9, 2, '#5a8fc0');
  p.rect(79, 48, 2, 3, '#fffdf6');
  p.rect(71, 47, 7, 1, '#a8602c');
  p.rect(68, 53, 13, 1, '#d8cdb8');
  for (const [x, y] of [[72, 43], [75, 41]] as const) p.rect(x, y, 1, 3, '#d8bf94');
  p.rect(12, 53, 27, 3, '#5a8fc0');
  p.rect(15, 56, 21, 1, '#3f6f9c');
  for (const [x, y] of [[13, 50], [20, 50], [27, 50], [32, 50], [17, 46], [25, 46]] as const) {
    p.rect(x, y, 7, 4, '#d9953f');
    p.rect(x + 1, y - 1, 5, 1, '#f0ba62');
    p.rect(x + 1, y, 3, 1, '#f7d08a');
  }
}

/** Рыбалка на рассвете. */
function fishing(p: Paint): void {
  p.sky(32, ['#8fa3c8', '#c7b3c6', '#f2c3ab', '#fbe0b2']);
  p.disc(56, 27, 7, '#fff3c0');
  p.hills(27, 3, 9, 2, '#8d9bb0', 36);
  p.hills(31, 2, 7, 5, '#6c8391', 36);
  p.rect(0, 35, 84, 28, '#8fb0c0');
  p.rect(0, 35, 84, 1, '#e8d7bd');
  for (let i = 0; i < 44; i++) {
    const y = p.pick(37, 62);
    p.rect(p.pick(0, 82), y, p.pick(3, 9), 1, i % 3 ? '#a9c4cd' : '#789db0');
  }
  for (let y = 36; y < 56; y += 2) p.rect(56 - 4 + (y % 5), y, 10 - (y % 4), 1, '#fbe3b4');
  // Туман
  for (let i = 0; i < 9; i++) p.rect(i * 11 - 4, 33 + (i % 3), 9, 1, '#f3e4d4');
  // Мостки
  p.rect(0, 47, 33, 3, '#8a5f40');
  p.rect(0, 47, 33, 1, '#b58560');
  for (let x = 4; x < 33; x += 6) p.rect(x, 47, 1, 3, '#6b462d');
  for (const x of [8, 20, 30]) {
    p.rect(x, 50, 2, 9, '#5a3a26');
    p.rect(x - 1, 58, 4, 1, '#c6d9da');
  }
  // Дедушка и внук
  p.rect(12, 37, 7, 10, '#4c6b52');
  p.disc(15, 33, 2, '#f1cfa0');
  p.rect(13, 34, 5, 2, '#eeeae0');
  p.rect(11, 30, 9, 1, '#8a6a3a');
  p.rect(13, 28, 5, 2, '#a8834a');
  p.rect(18, 44, 6, 3, '#4a4a63');
  p.rect(23, 45, 2, 6, '#4a4a63');
  p.rect(24, 40, 5, 7, '#d9583b');
  p.disc(26, 37, 2, '#f1cfa0');
  p.rect(24, 34, 5, 2, '#6d3f2e');
  p.rect(28, 45, 4, 2, '#3f6f9c');
  p.rect(31, 46, 1, 4, '#3f6f9c');
  // Удочки
  line(p, 18, 41, 44, 21, '#5a3a26');
  line(p, 44, 21, 47, 45, '#dfe6e4');
  p.rect(46, 45, 2, 2, '#d9483b');
  p.rect(43, 47, 8, 1, '#d8e6e6');
  line(p, 28, 42, 55, 31, '#6b462d');
  line(p, 55, 31, 60, 50, '#dfe6e4');
  p.rect(59, 50, 2, 2, '#f0b64a');
  p.rect(56, 52, 8, 1, '#d8e6e6');
  // Ведро
  p.rect(2, 41, 6, 6, '#9fb0b4');
  p.rect(2, 41, 6, 1, '#dfe8e8');
  p.rect(4, 39, 3, 2, '#7a96a8');
  // Камыш
  for (const [x, y] of [[70, 32], [74, 27], [78, 34], [81, 29]] as const) {
    p.rect(x, y, 1, 63 - y, '#5b7a48');
    p.rect(x - 1, y, 2, 6, '#7a4a2c');
  }
  for (let i = 0; i < 7; i++) line(p, 68 + i * 2, 62, 66 + i * 3, 44 + (i % 3) * 3, '#6f9354');
}

/** Семья у телевизора. */
function television(p: Paint): void {
  p.rect(0, 0, 84, 63, '#5f4a5c');
  for (let x = 0; x < 84; x += 6) p.rect(x, 0, 2, 44, '#6a5366');
  // Ковёр на стене и фото
  p.rect(5, 5, 20, 17, '#8f3a34');
  p.rect(7, 7, 16, 13, '#c46a42');
  for (let i = 0; i < 5; i++) p.rect(14 - i, 8 + i, i * 2 + 2, 1, '#f0c878');
  for (let i = 0; i < 5; i++) p.rect(10 + i, 14 + i, 10 - i * 2, 1, '#f0c878');
  p.rect(68, 7, 11, 9, '#d9b06a');
  p.rect(70, 9, 7, 5, '#8fc0c0');
  p.rect(0, 44, 84, 19, '#7a4a34');
  p.rect(0, 44, 84, 1, '#95603f');
  // Свет экрана
  for (let y = 40; y < 63; y++) {
    const half = 12 + (y - 40) * 1.1;
    for (let x = Math.ceil(44 - half); x < 44 + half; x++) if ((x + y) % 2 === 0) p.rect(x, y, 1, 1, '#9fc7c9');
  }
  // Тумба и телевизор
  p.rect(26, 37, 36, 8, '#8a5434');
  p.rect(26, 37, 36, 1, '#b67a4c');
  p.rect(43, 38, 1, 7, '#5f3823');
  p.rect(28, 45, 2, 3, '#5f3823');
  p.rect(58, 45, 2, 3, '#5f3823');
  line(p, 44, 11, 36, 2, '#c9c3b8');
  line(p, 44, 11, 52, 2, '#c9c3b8');
  p.rect(28, 11, 32, 26, '#a8663f');
  p.rect(28, 11, 32, 1, '#d08c5c');
  p.rect(30, 14, 21, 19, '#33271f');
  p.rect(31, 15, 19, 17, '#bfe3df');
  p.rect(31, 27, 19, 5, '#7fb79a');
  p.disc(45, 19, 2, '#fff6cf');
  p.rect(36, 22, 6, 6, '#f7f3ea');
  p.rect(35, 20, 2, 3, '#f7f3ea');
  p.rect(41, 20, 2, 3, '#f7f3ea');
  p.rect(37, 24, 1, 1, '#33271f');
  p.rect(40, 24, 1, 1, '#33271f');
  p.rect(38, 26, 2, 1, '#d9583b');
  for (const y of [16, 21]) {
    p.rect(54, y, 3, 3, '#f3e2c0');
    p.rect(55, y, 1, 2, '#6d3f28');
  }
  for (let y = 26; y < 34; y += 2) p.rect(53, y, 5, 1, '#6d3f28');
  // Семья со спины
  p.rect(8, 50, 64, 13, '#3f6a6a');
  p.rect(8, 50, 64, 2, '#5b8c88');
  p.rect(4, 53, 6, 10, '#345a5c');
  p.rect(70, 53, 6, 10, '#345a5c');
  for (const [x, r, hair, shirt] of [[18, 4, '#3a2d2a', '#c2703c'], [32, 4, '#a8623a', '#d9a441'], [47, 3, '#6d3f2e', '#7aa35a'], [60, 3, '#d9a95a', '#c25a6a']] as const) {
    p.rect(x - r - 1, 49, r * 2 + 3, 3, shirt);
    p.disc(x, 45 + (4 - r), r, hair);
  }
}

/** Воздушный змей над полем. */
function kite(p: Paint): void {
  p.sky(46, ['#6fb7dc', '#8fcbe4', '#b4dfe8', '#d9efe6']);
  p.cloud(4, 10, 17, '#ffffff');
  p.cloud(28, 22, 13, '#ffffff');
  p.cloud(62, 33, 17, '#ffffff');
  p.hills(42, 3, 12, 1, '#9cc56a');
  p.hills(48, 3, 17, 4, '#7fb055');
  p.hills(55, 2, 13, 2, '#639645');
  for (let i = 0; i < 34; i++) p.rect(p.pick(0, 84), p.pick(50, 63), 1, 1, ['#fff6cf', '#e8705a', '#f0c23c', '#c89ae0'][i % 4]!);
  // Змей
  for (let i = 0; i < 10; i++) {
    p.rect(61 - i * 0.8, 4 + i, i * 0.8 + 1, 1, '#e0503c');
    p.rect(61, 4 + i, i * 0.8 + 1, 1, '#f0b030');
  }
  for (let i = 0; i < 13; i++) {
    const w = 8 - i * 0.6;
    p.rect(61 - w, 14 + i, w + 1, 1, '#3f8fb0');
    p.rect(61, 14 + i, w + 1, 1, '#e0503c');
  }
  p.rect(61, 4, 1, 23, '#fff6e0');
  p.rect(53, 14, 17, 1, '#fff6e0');
  // Хвост
  [[62, 28], [65, 31], [64, 35], [68, 38], [67, 42]].forEach(([x, y], i, all) => {
    if (i) line(p, all[i - 1]![0]!, all[i - 1]![1]!, x!, y!, '#7a5a48');
    p.rect(x! - 2, y! - 1, 5, 2, i % 2 ? '#f0b030' : '#e0503c');
  });
  line(p, 60, 16, 27, 40, '#f7f1e2');
  // Дети бегут
  p.disc(23, 37, 2, '#6d3f2e');
  p.rect(23, 37, 3, 3, '#f1cfa0');
  p.rect(20, 40, 5, 7, '#e0503c');
  line(p, 24, 41, 27, 40, '#f1cfa0');
  line(p, 21, 47, 17, 52, '#2f5f7c', 2);
  line(p, 23, 47, 27, 52, '#2f5f7c', 2);
  p.disc(11, 42, 2, '#d9a95a');
  p.rect(11, 42, 3, 3, '#f1cfa0');
  p.rect(9, 45, 5, 5, '#f0c23c');
  p.rect(8, 49, 7, 2, '#f0c23c');
  line(p, 13, 46, 17, 43, '#f1cfa0');
  line(p, 10, 51, 7, 55, '#f1cfa0');
  line(p, 12, 51, 15, 55, '#f1cfa0');
}

/** Поезд к морю. */
function train(p: Paint): void {
  p.sky(30, ['#5fb4d0', '#84c9d6', '#b2dfd9', '#e4f0d6']);
  p.disc(14, 9, 5, '#fff6c8');
  p.cloud(50, 8, 16, '#ffffff');
  p.rect(0, 25, 84, 14, '#2f8fb0');
  p.rect(0, 25, 84, 1, '#a8e0e4');
  for (let i = 0; i < 26; i++) p.rect(p.pick(0, 84), p.pick(27, 38), p.pick(2, 6), 1, '#5fb4c8');
  p.rect(60, 28, 9, 1, '#7a4a34');
  p.rect(61, 29, 7, 1, '#7a4a34');
  p.rect(64, 20, 1, 8, '#7a4a34');
  for (let i = 0; i < 7; i++) p.rect(65, 21 + i, i * 0.7 + 1, 1, '#ffffff');
  p.hills(23, 6, 12, 4.2, '#6fa58a', 27);
  // Берег и пальмы
  p.hills(39, 1, 15, 0, '#f0d79a');
  p.rect(0, 43, 84, 20, '#c9a86a');
  for (const [x, y, lean] of [[8, 20, 3], [76, 15, -3]] as const) {
    line(p, x + lean, 44, x, y, '#8a5f40', 2);
    for (const [dx, dy] of [[-9, 3], [-7, -3], [0, -5], [8, -3], [10, 3]] as const) {
      line(p, x + 1, y, x + dx, y + dy, '#3f8a55', 2);
      p.rect(x + dx, y + dy + 1, 1, 3, '#2f7046');
    }
    p.rect(x, y + 1, 2, 2, '#7a4326');
  }
  // Насыпь и рельсы
  p.rect(0, 54, 84, 9, '#8f7f74');
  for (let i = 0; i < 40; i++) p.rect(p.pick(0, 84), p.pick(57, 63), 2, 1, i % 2 ? '#a99a8c' : '#75675e');
  for (let x = 1; x < 84; x += 6) p.rect(x, 55, 3, 2, '#5a4032');
  p.rect(0, 54, 84, 1, '#d8d8d4');
  // Вагоны
  for (const x of [-14, 25]) {
    p.rect(x, 33, 37, 18, '#2f7a5c');
    p.rect(x, 32, 37, 2, '#d8d8d4');
    p.rect(x, 45, 37, 1, '#f0c23c');
    p.rect(x, 49, 37, 2, '#235c46');
    for (let i = 0; i < 4; i++) {
      p.rect(x + 3 + i * 8, 37, 6, 6, '#fff0c0');
      p.rect(x + 3 + i * 8, 37, 2, 6, '#f7d98c');
    }
    for (const dx of [5, 10, 26, 31]) p.rect(x + dx - 1, 51, 4, 3, '#33271f');
  }
  p.rect(23, 45, 2, 3, '#33271f');
  p.rect(38, 39, 2, 2, '#a8623a');
  p.rect(37, 41, 4, 2, '#d9483b');
  p.rect(46, 39, 2, 2, '#3a2d2a');
  p.rect(45, 41, 4, 2, '#3f6f9c');
  // Тепловоз
  p.rect(62, 45, 2, 3, '#33271f');
  p.rect(64, 30, 22, 21, '#c23f2a');
  p.rect(64, 29, 20, 2, '#e8785a');
  p.rect(75, 33, 9, 7, '#8fd0e0');
  p.rect(75, 33, 9, 2, '#d5f0f2');
  p.rect(66, 33, 6, 7, '#8f2c1d');
  p.rect(64, 43, 20, 3, '#f0c23c');
  p.rect(81, 47, 3, 2, '#fff6c8');
  for (const x of [68, 74, 80]) p.rect(x - 1, 51, 4, 3, '#33271f');
}

/** Костёр и палатка. */
function campfire(p: Paint): void {
  p.sky(44, NIGHT.sky);
  for (let i = 0; i < 46; i++) p.rect(p.pick(0, 84), p.pick(0, 32), 1, 1, i % 4 ? '#c9d3f0' : '#fff3cf');
  p.disc(70, 9, 5, '#fbf0c8');
  p.disc(68, 8, 4, '#101a3a');
  // Лес
  for (let i = 0; i < 12; i++) {
    const x = i * 8 - 2;
    const top = 16 + ((i * 5) % 11);
    for (let y = top; y < 44; y++) {
      const half = 1 + ((y - top) % 7) * 0.45 + (y - top) * 0.09;
      p.rect(x - half, y, half * 2 + 1, 1, i % 2 ? '#1c3340' : '#172a38');
    }
  }
  p.rect(0, 43, 84, 20, '#24483f');
  p.rect(0, 43, 84, 1, '#2f5a4c');
  for (let i = 0; i < 40; i++) p.rect(p.pick(0, 84), p.pick(45, 63), 2, 1, '#1d3c36');
  // Отсвет огня
  for (let y = -11; y <= 11; y++) {
    const half = Math.sqrt(1 - (y / 11.5) ** 2) * 27;
    for (let x = Math.ceil(-half); x < half; x++) if ((x + y) % 2 === 0) p.rect(47 + x, 54 + y, 1, 1, '#7a6a3c');
  }
  // Палатка
  for (let i = 0; i < 24; i++) {
    p.rect(18 - i * 0.75, 28 + i, i * 0.75 + 1, 1, '#c2703c');
    p.rect(18, 28 + i, i * 0.75 + 1, 1, '#e09a4c');
  }
  for (let i = 0; i < 16; i++) p.rect(19 - i * 0.1, 36 + i, i * 0.5 + 1, 1, '#4a2f34');
  line(p, 18, 28, 18, 25, '#8a6a4a');
  p.rect(18, 24, 5, 2, '#d9483b');
  // Огонь
  line(p, 40, 57, 53, 53, '#5a3a26', 2);
  line(p, 41, 53, 54, 57, '#7a4f33', 2);
  for (let i = 0; i < 15; i++) {
    const w = Math.sin(((i + 2) / 17) * Math.PI) * 5;
    p.rect(47 - w + (i % 3 ? 0 : 1), 40 + i, w * 2, 1, '#e8642c');
  }
  for (let i = 0; i < 10; i++) {
    const w = Math.sin(((i + 2) / 12) * Math.PI) * 3.2;
    p.rect(47 - w, 45 + i, w * 2, 1, '#ffb63c');
  }
  p.rect(45, 50, 4, 4, '#fff0a8');
  for (const [x, y] of [[43, 36], [50, 33], [46, 28], [53, 38], [41, 30], [49, 23]] as const) p.rect(x, y, 1, 1, '#ffb63c');
  // Друзья и гитара
  p.disc(64, 42, 2, '#8a5a35');
  p.rect(62, 42, 3, 3, '#f0c08a');
  p.rect(61, 46, 8, 9, '#3f6f9c');
  p.rect(58, 54, 10, 3, '#33415f');
  p.disc(60, 51, 3, '#c98644');
  p.rect(60, 51, 1, 1, '#33271f');
  line(p, 63, 49, 71, 43, '#7a4f33');
  p.disc(77, 45, 2, '#33271f');
  p.rect(75, 45, 3, 3, '#f0c08a');
  p.rect(74, 48, 7, 8, '#c25a6a');
  p.rect(71, 55, 9, 3, '#4a3a5a');
}

/** Школьная библиотека. */
function library(p: Paint): void {
  p.rect(0, 0, 84, 63, '#5a3a2c');
  const covers = ['#b8482c', '#d9a441', '#4f918c', '#7a5c8e', '#e2c9a4', '#5f8a4a', '#2f6f89', '#c2703c', '#8f3a50'];
  for (const [y, height] of [[3, 13], [19, 13], [35, 12]] as const) {
    p.rect(2, y - 1, 80, height + 1, '#3a251d');
    for (let x = 3; x < 80; ) {
      const w = p.pick(2, 5);
      const h = p.pick(height - 4, height);
      const color = covers[p.pick(0, covers.length)]!;
      if (p.pick(0, 11) === 0) {
        x += 3;
        continue;
      }
      p.rect(x, y + height - h, Math.min(w, 81 - x), h, color);
      p.rect(x, y + height - h + 2, Math.min(w, 81 - x), 1, '#f3e2c0');
      x += w;
    }
    p.rect(0, y + height, 84, 2, '#8a5f40');
    p.rect(0, y + height, 84, 1, '#ab7a54');
  }
  for (const x of [0, 82]) p.rect(x, 0, 2, 50, '#7a4f38');
  // Стол
  p.rect(0, 50, 84, 13, '#a8663f');
  p.rect(0, 50, 84, 1, '#d08c5c');
  // Лампа и круг света
  for (let y = 27; y < 50; y++) {
    const half = (y - 23) * 0.75;
    for (let x = Math.ceil(63 - half); x < 63 + half; x++) if (y % 2 && (x + (y >> 1)) % 2) p.rect(x, y, 1, 1, '#f2cf86');
  }
  p.rect(56, 23, 15, 3, '#2f7a5c');
  p.rect(58, 21, 11, 2, '#46a07a');
  p.rect(56, 26, 15, 1, '#fff0b0');
  p.rect(63, 27, 1, 21, '#d9a441');
  p.rect(58, 48, 11, 3, '#d9a441');
  // Раскрытая книга
  p.rect(23, 52, 31, 8, '#8f3a34');
  p.rect(24, 50, 14, 9, '#fbf4e0');
  p.rect(39, 50, 14, 9, '#fffaf0');
  p.rect(38, 50, 1, 9, '#cbb992');
  for (let y = 52; y < 58; y += 2) p.rect(26, y, 10, 1, '#b3a58a');
  // На странице карта клада
  line(p, 41, 57, 45, 53, '#b8482c');
  line(p, 45, 53, 48, 55, '#b8482c');
  p.sprite(48, 53, ['#.#', '.#.', '#.#'], { '#': '#b8482c' });
  // Очки, стопка книг
  for (const x of [9, 16]) {
    p.rect(x, 55, 5, 4, '#33271f');
    p.rect(x + 1, 56, 3, 2, '#cfe6ea');
  }
  p.rect(14, 56, 2, 1, '#33271f');
  p.rect(72, 56, 11, 3, '#4f918c');
  p.rect(71, 53, 11, 3, '#d9a441');
  p.rect(73, 50, 9, 3, '#8f3a50');
  p.disc(77, 47, 2, '#c23f2a');
  p.rect(77, 44, 1, 2, '#4c7f3c');
}

/** Первый снег и снеговик. */
function snowman(p: Paint): void {
  p.sky(42, ['#a9b9d8', '#c2cde4', '#dbe1ee', '#f1ece8']);
  p.hills(33, 3, 11, 0, '#c9d5e6');
  house(p, 54, 43, { ...DAY, roof: '#f7f9fc', roofShade: '#dfe6f0', window: '#ffd36b', wall: '#b9734c', wallShade: '#98593a' });
  for (const [x, y, r] of [[8, 42, 8], [44, 41, 6]] as const) {
    tree(p, x, y, r, { ...DAY, leaves: ['#b7c7dc', '#dbe5f0', '#ffffff'], trunk: '#6d5a5a' });
  }
  for (let y = 25, i = 0; y > 10; y -= 3, i++) p.rect(74 + Math.sin(i) * 2, y - 6, 4, 2, '#ece9ee');
  p.hills(43, 1.5, 19, 1, '#f4f7fb');
  p.hills(52, 1.5, 13, 3, '#e2eaf4');
  for (let i = 0; i < 9; i++) p.rect(66 - i * 2.5, 45 + i * 2, 3, 1, '#c3d0e2');
  // Снеговик
  p.disc(27, 52, 8, '#d3deec');
  p.disc(26, 51, 8, '#ffffff');
  p.disc(27, 39, 6, '#d3deec');
  p.disc(26, 38, 6, '#ffffff');
  p.disc(26, 28, 5, '#ffffff');
  p.rect(21, 20, 11, 4, '#3f6f9c');
  p.rect(19, 23, 15, 2, '#2f567c');
  p.rect(22, 16, 9, 5, '#3f6f9c');
  p.rect(24, 27, 1, 2, '#33271f');
  p.rect(28, 27, 1, 2, '#33271f');
  p.rect(26, 29, 5, 1, '#f08a2c');
  p.rect(24, 31, 4, 1, '#33271f');
  p.rect(20, 32, 13, 3, '#d9483b');
  p.rect(30, 35, 3, 7, '#d9483b');
  for (const y of [38, 41]) p.rect(26, y, 1, 1, '#33271f');
  line(p, 20, 37, 12, 31, '#6d4a32');
  line(p, 32, 38, 40, 33, '#6d4a32');
  // Санки и малыш
  p.disc(63, 49, 2, '#f1cfa0');
  p.rect(60, 45, 6, 3, '#d9a441');
  p.rect(62, 44, 2, 1, '#fff6e0');
  p.rect(60, 51, 7, 6, '#4f918c');
  p.rect(67, 55, 5, 2, '#33415f');
  p.rect(57, 57, 17, 2, '#c2703c');
  p.rect(56, 60, 20, 1, '#7a4f33');
  p.rect(59, 59, 1, 1, '#7a4f33');
  p.rect(71, 59, 1, 1, '#7a4f33');
  for (let i = 0; i < 60; i++) p.rect(p.pick(0, 84), p.pick(0, 60), 1, 1, '#ffffff');
}

/** Воздушный шар над долиной. */
function balloon(p: Paint): void {
  p.sky(46, ['#8f8fd0', '#c39ac6', '#f0b0a8', '#fbdca8']);
  p.cloud(4, 14, 15, '#f7d9d6');
  p.cloud(62, 24, 18, '#fbe6d4');
  p.hills(36, 5, 10, 1, '#a07aa0');
  p.hills(43, 4, 13, 4, '#7a7a98');
  p.hills(50, 2, 18, 2, '#6f9a78');
  // Река внизу
  for (let y = 51; y < 63; y++) p.rect(20 + Math.sin(y / 3) * 5 + (y - 51), y, 5 + (y - 51) * 0.9, 1, '#f3cfb2');
  for (const x of [6, 12, 60, 66, 73]) p.disc(x, 54 + (x % 5), 2, '#4f7f62');
  p.rect(48, 53, 5, 4, '#f3e2c0');
  p.rect(47, 51, 7, 2, '#b8482c');
  // Дальний шар
  p.disc(70, 12, 4, '#6fb0a8');
  p.rect(69, 8, 3, 9, '#f6d582');
  p.rect(69, 19, 3, 2, '#7a4f33');
  // Большой шар
  const stripes = ['#c23f2a', '#f0b64a', '#fbf0d6', '#3f8f8a', '#fbf0d6', '#f0b64a', '#c23f2a'];
  for (let y = 0; y < 31; y++) {
    const half = y < 16 ? Math.sqrt(1 - ((y - 15) / 16) ** 2) * 16 : 16 * Math.cos(((y - 15) / 16) * 1.25);
    stripes.forEach((color, i) => {
      const [a, b] = [-1 + (i * 2) / 7, -1 + ((i + 1) * 2) / 7];
      p.rect(38 + Math.round(a * half), 2 + y, Math.round(b * half) - Math.round(a * half), 1, color);
    });
    if (y > 3 && y < 15) p.rect(38 - half * 0.6, 2 + y, 2, 1, '#fff8e8');
  }
  line(p, 34, 33, 35, 40, '#6d4a32');
  line(p, 42, 33, 41, 40, '#6d4a32');
  p.rect(37, 35, 2, 3, '#ffcf62');
  p.rect(34, 40, 9, 6, '#a8703c');
  p.rect(34, 40, 9, 1, '#d9a55a');
  for (let x = 35; x < 43; x += 2) p.rect(x, 42, 1, 4, '#8a5530');
  p.rect(35, 37, 3, 3, '#6d3f2e');
  p.rect(36, 38, 2, 2, '#f1cfa0');
  p.rect(39, 37, 3, 3, '#d9a95a');
  p.rect(39, 38, 2, 2, '#f1cfa0');
  for (const [x, y] of [[14, 28], [20, 24], [9, 33]] as const) p.sprite(x, y, ['#...#', '.#.#.', '..#..'], { '#': '#5f4a72' });
}

/** Телефонная будка под дождём. */
function phone(p: Paint): void {
  p.sky(50, ['#28304e', '#343d60', '#454c72', '#5c5a80']);
  // Улица
  [[0, 12, 15], [15, 18, 12], [58, 10, 14], [72, 16, 12]].forEach(([x, top, w], i) => {
    p.rect(x!, top!, w!, 50 - top!, i % 2 ? '#33385a' : '#2c3150');
    for (let y = top! + 4; y < 44; y += 7) for (let wx = x! + 2; wx < x! + w! - 2; wx += 4) p.rect(wx, y, 2, 3, (wx + y) % 3 ? '#454c72' : '#ffcf62');
  });
  p.rect(0, 50, 84, 13, '#3a4060');
  p.rect(0, 50, 84, 1, '#596088');
  // Будка
  for (let y = 51; y < 63; y++) p.rect(28 - (y - 51) * 0.5, y, 28 + (y - 51), 1, y % 2 ? '#8a7a68' : '#6d6470');
  p.rect(27, 8, 30, 45, '#b8382c');
  p.rect(27, 8, 30, 1, '#e8705a');
  p.rect(54, 9, 3, 44, '#8a2820');
  p.rect(25, 6, 34, 3, '#d9483b');
  p.rect(30, 10, 24, 5, '#fff3d0');
  p.sprite(37, 11, ['.#######.', '##.....##', '##.....##'], { '#': '#b8382c' });
  p.rect(30, 17, 24, 33, '#ffe9a6');
  p.rect(30, 17, 24, 6, '#fff6d0');
  // Аппарат и человек
  p.rect(46, 23, 7, 13, '#4a4f63');
  p.rect(47, 25, 5, 3, '#9fb0b4');
  p.rect(48, 30, 3, 3, '#d8d8d4');
  p.rect(49, 31, 1, 1, '#4a4f63');
  p.rect(34, 30, 9, 20, '#3f6a5a');
  p.rect(41, 31, 2, 19, '#2f5246');
  p.disc(38, 26, 3, '#f1cfa0');
  p.rect(34, 21, 8, 3, '#5a3a2c');
  p.rect(33, 24, 10, 1, '#5a3a2c');
  p.rect(41, 24, 2, 6, '#33271f');
  line(p, 42, 30, 47, 36, '#33271f');
  p.rect(35, 48, 3, 4, '#33271f');
  p.rect(40, 48, 3, 4, '#33271f');
  p.rect(41, 17, 1, 33, '#b8382c');
  p.rect(30, 38, 4, 1, '#b8382c');
  p.rect(43, 38, 11, 1, '#b8382c');
  // Фонарь
  p.rect(70, 18, 1, 38, '#1f2438');
  p.rect(66, 17, 5, 1, '#1f2438');
  p.disc(65, 19, 2, '#ffe9a6');
  for (let i = 0; i < 70; i++) {
    const [x, y] = [p.pick(0, 84), p.pick(0, 58)];
    if (x > 24 && x < 59 && y > 4) continue;
    line(p, x, y, x - 1, y + 3, '#8a96c0');
  }
  for (const [x, y, w] of [[4, 57, 14], [62, 59, 16]] as const) {
    p.rect(x, y, w, 2, '#5f6a98');
    p.rect(x + 3, y, w - 7, 1, '#ffdf9a');
  }
}

/** Парк с колесом обозрения. */
function park(p: Paint): void {
  p.sky(52, ['#2a2452', '#54346c', '#9a4f78', '#e08a72']);
  for (let i = 0; i < 24; i++) p.rect(p.pick(0, 84), p.pick(0, 22), 1, 1, '#fff3cf');
  p.hills(46, 2, 9, 1, '#3a2a54');
  // Колесо
  line(p, 34, 26, 24, 54, '#d8cbe0', 2);
  line(p, 34, 26, 44, 54, '#d8cbe0', 2);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    line(p, 34, 26, 34 + Math.cos(a) * 20, 26 + Math.sin(a) * 20, '#7a5a90');
  }
  ring(p, 34, 26, 20, '#f6d582');
  ring(p, 34, 26, 18, '#c98bb0');
  p.disc(34, 26, 2, '#ffe9a6');
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const [x, y] = [Math.round(34 + Math.cos(a) * 20), Math.round(26 + Math.sin(a) * 20)];
    p.rect(x - 2, y, 6, 2, ['#e0503c', '#f0b030', '#4fb0a8', '#e07aa0', '#7a9ae0'][i % 5]!);
    p.rect(x - 2, y + 2, 6, 2, '#fff3d0');
    p.rect(x - 1, y + 4, 4, 1, '#5a3a5a');
  }
  // Карусель
  for (let i = 0; i < 9; i++) p.rect(69 - i * 1.4, 28 + i, i * 2.8 + 1, 1, i % 2 ? '#e0503c' : '#fff3d0');
  p.rect(69, 25, 1, 3, '#f6d582');
  p.rect(57, 37, 25, 2, '#f0b030');
  for (let x = 58; x < 82; x += 3) p.rect(x, 39, 1, 1, '#ffe9a6');
  for (const x of [60, 69, 78]) p.rect(x, 39, 1, 13, '#f6d582');
  for (const [x, y] of [[58, 45], [67, 43], [75, 46]] as const) {
    p.sprite(x, y, ['....##', '#####.', '.####.', '.#..#.'], { '#': '#fffaf0' });
  }
  p.rect(56, 52, 27, 3, '#b8482c');
  // Земля, фонарики, гости
  p.rect(0, 54, 84, 9, '#4a3458');
  p.rect(0, 54, 84, 1, '#7a5a80');
  for (let x = 0; x < 84; x += 3) p.rect(x, 5 + Math.sin(x / 13) * 3 - 3, 2, 2, ['#ffcf62', '#ff8a6a', '#8fd6e0'][(x / 3) % 3]!);
  for (const [x, coat, tall] of [[8, '#4fb0a8', 7], [13, '#e07aa0', 5], [48, '#7a9ae0', 7]] as const) {
    p.rect(x, 61 - tall, 4, tall, coat);
    p.rect(x, 57 - tall, 4, 4, '#f1cfa0');
    p.rect(x, 56 - tall, 4, 2, '#5a3a2c');
  }
  p.rect(16, 48, 1, 9, '#d8cbe0');
  p.disc(16, 45, 2, '#e0503c');
}

/** Старая капсула закопана, рядом ждёт новая. */
function buried(p: Paint): void {
  p.sky(34, ['#1f2a5c', '#4a4486', '#94609a', '#f0a888']);
  for (let i = 0; i < 26; i++) p.rect(p.pick(0, 84), p.pick(0, 18), 1, 1, '#fff3cf');
  p.disc(66, 27, 6, '#ffe2a0');
  p.hills(31, 3, 11, 2, '#5a4a78');
  // Большое дерево
  p.rect(12, 14, 6, 22, '#5a3a30');
  p.rect(12, 14, 2, 22, '#7a5040');
  p.disc(14, 10, 12, '#2f5a52');
  p.disc(24, 14, 7, '#2f5a52');
  p.disc(12, 8, 9, '#3f7462');
  p.disc(9, 6, 4, '#5a9474');
  p.sprite(13, 24, ['#.#', '###', '.#.'], { '#': '#f0a888' });
  // Трава и земля в разрезе
  p.rect(0, 35, 84, 28, '#7a4a34');
  p.rect(0, 45, 84, 18, '#5f3a34');
  p.rect(0, 35, 84, 3, '#5f8a4c');
  p.rect(0, 35, 84, 1, '#86ae62');
  for (let i = 0; i < 26; i++) p.rect(p.pick(0, 84), p.pick(40, 63), p.pick(2, 5), 1, i % 2 ? '#8f5c40' : '#4c2e2c');
  line(p, 13, 38, 8, 47, '#5a3a30', 2);
  line(p, 16, 38, 20, 45, '#5a3a30', 2);
  // Свет из капсулы
  for (let y = 38; y < 49; y++) {
    const half = 11 + (49 - y) * 0.8;
    for (let x = Math.ceil(45 - half); x < 45 + half; x++) if ((x + y) % 2 === 0) p.rect(x, y, 1, 1, '#f2c070');
  }
  openCapsule(p, 25, 32);
  // Лопата, фонарь, двое друзей
  line(p, 58, 24, 60, 36, '#a8703c');
  p.rect(56, 23, 5, 1, '#a8703c');
  p.rect(58, 34, 5, 5, '#b8c4c8');
  p.disc(70, 18, 2, '#8a8a90');
  p.rect(69, 19, 3, 2, '#f1cfa0');
  p.rect(67, 21, 7, 9, '#4f6a8a');
  p.rect(68, 30, 2, 5, '#33304a');
  p.rect(72, 30, 2, 5, '#33304a');
  p.disc(78, 25, 2, '#a8623a');
  p.rect(77, 26, 2, 2, '#f1cfa0');
  p.rect(75, 28, 6, 5, '#d9583b');
  p.rect(76, 33, 1, 2, '#33304a');
  p.rect(79, 33, 1, 2, '#33304a');
  line(p, 73, 24, 75, 29, '#f1cfa0');
}

export const MEMORIES = [
  yard, bicycle, kitchen, fishing, television, kite, train,
  campfire, library, snowman, balloon, phone, park, buried,
] as const;
