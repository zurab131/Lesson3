import { BOLD, PLAIN } from './glyphs';

/** Значки игры: пиксельные заданы сеткой символов, мягкие — кривыми. Цифры переведены в кривые из Manrope. */
const SVG = 'http://www.w3.org/2000/svg';

const DIGITS: readonly string[][] = [
  ['..##..', '.###..', '####..', '..##..', '..##..', '..##..', '..##..', '######'],
  ['.####.', '##..##', '....##', '...##.', '..##..', '.##...', '##....', '######'],
  ['.####.', '##..##', '....##', '..###.', '....##', '....##', '##..##', '.####.'],
  ['...##.', '..###.', '.####.', '##.##.', '######', '...##.', '...##.', '...##.'],
  ['######', '##....', '#####.', '....##', '....##', '....##', '##..##', '.####.'],
  ['.####.', '##..##', '##....', '#####.', '##..##', '##..##', '##..##', '.####.'],
  ['######', '....##', '....##', '...##.', '..##..', '..##..', '..##..', '..##..'],
  ['.####.', '##..##', '##..##', '.####.', '##..##', '##..##', '##..##', '.####.'],
  ['.####.', '##..##', '##..##', '##..##', '.#####', '....##', '##..##', '.####.'],
];

// # основной цвет, o акцент, w блик
export const PICTURES = {
  bulb: [
    '..####..',
    '.######.',
    '##ww####',
    '##w#####',
    '########',
    '.######.',
    '..####..',
    '..oooo..',
    '..####..',
    '...##...',
  ],
  undo: [
    '...#......',
    '..##......',
    '.#######..',
    '#########.',
    '.##....###',
    '..#.....##',
    '........##',
    '.......###',
    '..######..',
    '..#####...',
  ],
  erase: [
    '......###.',
    '.....#oo##',
    '....#oooo#',
    '...#ooooo#',
    '..###ooo#.',
    '.#ww##o#..',
    '#wwww##...',
    '#wwww#....',
    '.####.....',
    '..########',
  ],
  pencil: [
    '.......##.',
    '......#oo#',
    '.....#ooo#',
    '....#www#.',
    '...#www#..',
    '..#www#...',
    '.#www#....',
    '.##w#.....',
    '####......',
    '##........',
  ],
  hand: [
    '...##.....',
    '...##.....',
    '...##.....',
    '...####...',
    '...######.',
    '.#.#######',
    '.#########',
    '..########',
    '...######.',
    '...######.',
  ],
  star: [
    '....#....',
    '....#....',
    '...###...',
    '#########',
    '.#######.',
    '..#####..',
    '..#####..',
    '.###.###.',
    '.#.....#.',
  ],
  heart: [
    '.##...##.',
    '#ww#.####',
    '#w#######',
    '#########',
    '.#######.',
    '..#####..',
    '...###...',
    '....#....',
  ],
  check: ['.......##', '......##.', '.....##..', '##..##...', '.####....', '..##.....'],
  lock: ['..####..', '.##..##.', '.##..##.', '########', '########', '###..###', '###..###', '########'],
  play: ['#...', '##..', '###.', '####', '###.', '##..', '#...'],
  pause: ['##..##', '##..##', '##..##', '##..##', '##..##', '##..##'],
  back: ['...##...', '..##....', '.##.....', '########', '########', '.##.....', '..##....', '...##...'],
  cross: ['#.....#', '##...##', '.##.##.', '..###..', '.##.##.', '##...##', '#.....#'],
} as const;

export type IconName = keyof typeof PICTURES;

/** Контур всех пикселей одного символа в виде SVG-пути. */
export function layer(rows: readonly string[], symbol: string): string {
  let d = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== symbol) continue;
      let end = x;
      while (row[end] === symbol) end++;
      // Лёгкое перекрытие рядов убирает щели при дробном масштабе.
      d += `M${x} ${y}h${end - x}v1.04h${x - end}z`;
      x = end;
    }
  });
  return d;
}

function draw(rows: readonly string[], className: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${rows[0]!.length} ${rows.length}`);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  for (const [symbol, name] of [['#', 'ink'], ['o', 'accent'], ['w', 'shine']] as const) {
    const d = layer(rows, symbol);
    if (!d) continue;
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', name);
    svg.append(path);
  }
  return svg;
}

/** Мягкие значки 24×24: тот же смысл, но округлые. Порядок слоёв снизу вверх. */
const SOFT: Record<IconName, readonly (readonly [string, string])[]> = {
  bulb: [
    ['ink', 'M12 1.8a7.3 7.3 0 0 0-4.3 13.2c.8.6 1.2 1.3 1.2 2.2h6.2c0-.9.4-1.6 1.2-2.2A7.3 7.3 0 0 0 12 1.8zM9.2 18.6h5.6v1.3a2.8 2.8 0 0 1-5.6 0z'],
    ['shine', 'M9.2 5.8c1-.9 2.4-1.1 2.7-.6.3.6-.4 1-1.2 1.5-.9.5-1.2 1.4-1.5 2.3-.4.9-1.7.7-1.7-.6 0-1 .6-1.9 1.7-2.6z'],
  ],
  undo: [['ink', 'M9.3 3.2a1.7 1.7 0 0 1 0 2.4L7.700 7.200h6.500a6.900 6.900 0 0 1 0 13.800H8a1.700 1.700 0 0 1 0-3.400h6.200a3.500 3.500 0 0 0 0-7H7.700l1.600 1.600a1.700 1.700 0 0 1-2.400 2.400L2.400 10.100a1.700 1.700 0 0 1 0-2.400l4.500-4.500a1.700 1.700 0 0 1 2.400 0z']],
  erase: [
    ['ink', 'M13.200 3.300a2.800 2.800 0 0 1 4 0l3.700 3.700a2.800 2.800 0 0 1 0 4L13 18.900h6.600a1.400 1.400 0 0 1 0 2.800H7.900a2.800 2.800 0 0 1-2-.8l-2.800-2.800a2.800 2.800 0 0 1 0-4z'],
    ['shine', 'M9.300 10.900l4 4-3.200 3.200a1.400 1.400 0 0 1-1 .4h-.6a1.400 1.400 0 0 1-1-.4l-2-2a1.400 1.400 0 0 1 0-2z'],
  ],
  pencil: [
    ['ink', 'M16.200 2.900a2.600 2.600 0 0 1 3.700 0l1.200 1.200a2.600 2.600 0 0 1 0 3.700L9.200 19.700a2.600 2.600 0 0 1-1.200.7l-4 1.100a1.200 1.200 0 0 1-1.500-1.500l1.100-4a2.600 2.600 0 0 1 .7-1.200z'],
    ['shine', 'M14.800 6.900l2.300 2.300-8.600 8.600-2.300-2.300z'],
  ],
  hand: [
    ['ink', 'M9 3.6a1.9 1.9 0 0 1 3.8 0v6l5 1.1c1.6.4 2.5 1.7 2.3 3.3l-.6 4.2c-.4 2.4-2.3 3.9-4.7 3.9h-2c-1.7 0-3.2-.8-4.2-2.2l-4-5.6c-.7-1-.4-2.2.5-2.8.9-.5 1.9-.3 2.6.4L9 13.2z'],
  ],
  star: [
    ['ink', 'M10.6 2.9a1.6 1.6 0 0 1 2.8 0l2.2 4.3 4.8.7a1.6 1.6 0 0 1 .9 2.7l-3.4 3.4.8 4.7a1.6 1.6 0 0 1-2.3 1.7L12 18.2l-4.4 2.2a1.6 1.6 0 0 1-2.3-1.7l.8-4.7-3.4-3.4a1.6 1.6 0 0 1 .9-2.7l4.8-.7z'],
  ],
  heart: [
    ['ink', 'M12 21.2c-.7 0-1.3-.3-1.9-.7C5.4 17 2 13.600 2 9.200 2 5.800 4.500 3.400 7.500 3.400c1.800 0 3.400.8 4.500 2.200 1.100-1.400 2.700-2.200 4.500-2.200 3 0 5.500 2.400 5.500 5.800 0 4.400-3.400 7.800-8.100 11.300-.6.4-1.200.7-1.900.7z'],
    ['gleam', 'M5 8.200c.2-1.500 1.300-2.300 2.400-2.300.9 0 .9 1.100.1 1.400-.9.300-1.200.900-1.400 1.600-.3.900-1.300.500-1.100-.700z'],
  ],
  check: [['ink', 'M3.2 12.6a2 2 0 0 1 2.9-2.8l3.3 3.3 8.4-8.6a2 2 0 0 1 2.9 2.8L10.9 17.4a2 2 0 0 1-2.9 0z']],
  lock: [['ink', 'M12 2a5.5 5.5 0 0 0-5.5 5.5V10A2.5 2.5 0 0 0 4 12.5v6A3.5 3.5 0 0 0 7.5 22h9a3.5 3.5 0 0 0 3.5-3.5v-6a2.5 2.5 0 0 0-2.5-2.5V7.5A5.5 5.5 0 0 0 12 2zm-2.7 8V7.5a2.7 2.7 0 0 1 5.4 0V10z']],
  play: [['ink', 'M6.500 5.600a2 2 0 0 1 3-1.700l10 6.400a2 2 0 0 1 0 3.400l-10 6.400a2 2 0 0 1-3-1.700z']],
  pause: [['ink', 'M6 5.2a2.2 2.2 0 0 1 4.4 0v13.6a2.2 2.2 0 0 1-4.4 0zM13.6 5.2a2.2 2.2 0 0 1 4.4 0v13.6a2.2 2.2 0 0 1-4.4 0z']],
  back: [['ink', 'M10.2 4.2a1.9 1.9 0 0 1 2.7 2.7L9.7 10.1H20a1.9 1.9 0 0 1 0 3.8H9.7l3.2 3.2a1.9 1.9 0 0 1-2.7 2.7l-6.5-6.5a1.9 1.9 0 0 1 0-2.7z']],
  cross: [['ink', 'M4.2 6.9a1.9 1.9 0 0 1 2.7-2.7L12 9.3l5.1-5.1a1.9 1.9 0 0 1 2.7 2.7L14.7 12l5.1 5.1a1.9 1.9 0 0 1-2.7 2.7L12 14.7l-5.1 5.1a1.9 1.9 0 0 1-2.7-2.7L9.3 12z']],
};

let soft = false;
/** Мягкие оформления рисуют округлые значки и цифры, классические — пиксельные. */
export function useSoftIcons(on: boolean): void {
  soft = on;
}

function smooth(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon icon-${name}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const [className, d] of SOFT[name]) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', d);
    path.setAttribute('class', className);
    svg.append(path);
  }
  return svg;
}

function drawn(viewBox: string, className: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

function shape(d: string, transform = ''): SVGPathElement {
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', d);
  if (transform) path.setAttribute('transform', transform);
  return path;
}

export const icon = (name: IconName): SVGSVGElement =>
  soft ? smooth(name) : draw(PICTURES[name], `icon icon-${name}`);

/** Данные цифры жирнее цифр игрока: их видно не только по цвету. */
export function digit(n: number, given: boolean): SVGSVGElement {
  if (!soft && given) return draw(DIGITS[n - 1]!, 'digit pixel');
  const svg = drawn('0 0 24 24', 'digit');
  svg.append(shape((given ? BOLD : PLAIN)[n - 1]!));
  return svg;
}

/** Заметки: каждая цифра на своём постоянном месте. */
export function notes(mask: number, size: number): SVGSVGElement {
  const columns = size === 4 ? 2 : 3;
  const rows = Math.ceil(size / columns);
  const step = 36 / Math.max(columns, rows);
  // Высота цифры. На поле 9×9 и экране 360 px это шрифт около 13 px.
  const tall = size === 9 ? 9.6 : 11;
  const top = (36 - rows * step) / 2;
  const svg = drawn('0 0 36 36', 'notes');
  for (let n = 1; n <= size; n++) {
    if (!(mask & (1 << n))) continue;
    const x = ((n - 1) % columns) * step + step / 2;
    const y = top + Math.floor((n - 1) / columns) * step + step / 2;
    const scale = tall / 20;
    svg.append(shape(PLAIN[n - 1]!, `translate(${x - 12 * scale} ${y - 12 * scale}) scale(${scale})`));
  }
  return svg;
}
