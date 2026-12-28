/** Значки игры: пиксельные заданы сеткой символов, мягкие — кривыми. */
const SVG = 'http://www.w3.org/2000/svg';

// # основной цвет, o акцент, w блик
export const PICTURES = {
  heart: ['.##...##.', '#ww#.####', '#w#######', '#########', '.#######.', '..#####..', '...###...', '....#....'],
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
  check: ['.......##', '......##.', '.....##..', '##..##...', '.####....', '..##.....'],
  lock: ['..####..', '.##..##.', '.##..##.', '########', '########', '###..###', '###..###', '########'],
  play: ['#...', '##..', '###.', '####', '###.', '##..', '#...'],
  pause: ['##..##', '##..##', '##..##', '##..##', '##..##', '##..##'],
  back: ['...##...', '..##....', '.##.....', '########', '########', '.##.....', '..##....', '...##...'],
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
  heart: [
    ['ink', 'M12 21.500C5 16.800 1.500 12.900 1.500 8.400 1.500 5.200 4 2.800 7 2.800c2 0 3.900 1 5 2.700 1.100-1.700 3-2.700 5-2.700 3 0 5.500 2.400 5.500 5.600 0 4.500-3.500 8.400-10.500 13.100z'],
    ['shine', 'M6.300 5.500c1-.3 1.500.9.600 1.400-1.200.6-1.700 1.500-1.700 2.700 0 1-1.500 1.100-1.600 0-.2-1.900.9-3.600 2.700-4.100z'],
  ],
  bulb: [
    ['ink', 'M12 1.8a7.3 7.3 0 0 0-4.3 13.2c.8.6 1.2 1.3 1.2 2.2h6.2c0-.9.4-1.6 1.2-2.2A7.3 7.3 0 0 0 12 1.8zM9.2 18.6h5.6v1.3a2.8 2.8 0 0 1-5.6 0z'],
    ['shine', 'M9.2 5.8c1-.9 2.4-1.1 2.7-.6.3.6-.4 1-1.2 1.5-.9.5-1.2 1.4-1.5 2.3-.4.9-1.7.7-1.7-.6 0-1 .6-1.9 1.7-2.6z'],
  ],
  star: [
    ['ink', 'M10.6 2.9a1.6 1.6 0 0 1 2.8 0l2.2 4.3 4.8.7a1.6 1.6 0 0 1 .9 2.7l-3.4 3.4.8 4.7a1.6 1.6 0 0 1-2.3 1.7L12 18.2l-4.4 2.2a1.6 1.6 0 0 1-2.3-1.7l.8-4.7-3.4-3.4a1.6 1.6 0 0 1 .9-2.7l4.8-.7z'],
  ],
  check: [['ink', 'M3.2 12.6a2 2 0 0 1 2.9-2.8l3.3 3.3 8.4-8.6a2 2 0 0 1 2.9 2.8L10.9 17.4a2 2 0 0 1-2.9 0z']],
  lock: [['ink', 'M12 2a5.5 5.5 0 0 0-5.5 5.5V10A2.5 2.5 0 0 0 4 12.5v6A3.5 3.5 0 0 0 7.5 22h9a3.5 3.5 0 0 0 3.5-3.5v-6a2.5 2.5 0 0 0-2.5-2.5V7.5A5.5 5.5 0 0 0 12 2zm-2.7 8V7.5a2.7 2.7 0 0 1 5.4 0V10z']],
  play: [['ink', 'M6.500 5.600a2 2 0 0 1 3-1.700l10 6.400a2 2 0 0 1 0 3.400l-10 6.400a2 2 0 0 1-3-1.700z']],
  pause: [['ink', 'M6 5.2a2.2 2.2 0 0 1 4.4 0v13.6a2.2 2.2 0 0 1-4.4 0zM13.6 5.2a2.2 2.2 0 0 1 4.4 0v13.6a2.2 2.2 0 0 1-4.4 0z']],
  back: [['ink', 'M10.2 4.2a1.9 1.9 0 0 1 2.7 2.7L9.7 10.1H20a1.9 1.9 0 0 1 0 3.8H9.7l3.2 3.2a1.9 1.9 0 0 1-2.7 2.7l-6.5-6.5a1.9 1.9 0 0 1 0-2.7z']],
};

let soft = false;
/** Мягкие оформления рисуют округлые значки, классические — пиксельные. */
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

export const icon = (name: IconName): SVGSVGElement =>
  soft ? smooth(name) : draw(PICTURES[name], `icon icon-${name}`);
