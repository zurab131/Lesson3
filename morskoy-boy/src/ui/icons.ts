/** Значки игры: пиксельные заданы сеткой символов, мягкие — кривыми. */
const SVG = 'http://www.w3.org/2000/svg';

// # основной цвет, o акцент, w блик
export const PICTURES = {
  ship: ['....#.....', '....##....', '....###...', '....####..', '....#####.', '....#.....', '##########', '.########.', '..######..'],
  shuffle: ['.......#..', '##....###.', '.##..#.#..', '..###.....', '...##.....', '..###.....', '.##..#.#..', '##....###.', '.......#..'],
  turn: ['..#####.#', '.##...###', '##....###', '##.......', '##.....##', '##.....##', '.##...##.', '..#####..'],
  menu: ['#########', '#########', '.........', '#########', '#########', '.........', '#########', '#########'],
  share: ['....#....', '...###...', '..#####..', '....#....', '....#....', '##..#..##', '##.....##', '##.....##', '#########'],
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
  ship: [['ink', 'M11 2.600c0-.9 1-1.400 1.700-.8l6.600 7.600c.7.8.1 2-1 2H11zM9 5.200v6.200H5.600c-.9 0-1.500-1-1-1.800L7.300 5c.5-.8 1.700-.6 1.700.2zM3.200 13.800h17.600c1 0 1.600 1 1.200 1.900l-2.200 4.400a2.600 2.600 0 0 1-2.300 1.500h-11a2.600 2.600 0 0 1-2.300-1.500L2 15.700c-.4-.9.2-1.900 1.200-1.900z']],
  shuffle: [['ink', 'M17 3.300l4 3.500a1.300 1.300 0 0 1 0 2l-4 3.500c-.8.7-2 .1-2-1V9.500h-1.200L7.600 17.400a2.500 2.500 0 0 1-2 1.100H3.500a1.700 1.700 0 0 1 0-3.400h1.400l6.200-7.900a2.500 2.500 0 0 1 2-1.100H15V4.300c0-1.100 1.200-1.700 2-1zM3.500 6.100h2.100c.8 0 1.500.4 2 1l1.500 1.900-2.200 2.700-2-2.200H3.500a1.700 1.700 0 0 1 0-3.400zM17 12.500l4 3.500a1.300 1.300 0 0 1 0 2l-4 3.500c-.8.7-2 .1-2-1v-2h-1.900c-.8 0-1.500-.4-2-1l-1.500-1.900 2.100-2.700 2.100 2.200H15v-1.600c0-1.100 1.200-1.700 2-1z']],
  turn: [['ink', 'M12 3.500a8.500 8.500 0 0 1 5.600 2.100V4.700a1.700 1.700 0 0 1 3.400 0v5.200c0 .9-.7 1.600-1.600 1.600h-5.200a1.700 1.700 0 0 1 0-3.400h1.200A5.100 5.100 0 1 0 17 13.300a1.700 1.700 0 0 1 3.300.7A8.500 8.500 0 1 1 12 3.500z']],
  menu: [['ink', 'M4.500 4.500h15a1.800 1.800 0 0 1 0 3.600h-15a1.800 1.800 0 0 1 0-3.600zM4.500 10.200h15a1.800 1.800 0 0 1 0 3.600h-15a1.800 1.800 0 0 1 0-3.600zM4.500 15.900h15a1.800 1.800 0 0 1 0 3.600h-15a1.800 1.800 0 0 1 0-3.600z']],
  share: [['ink', 'M10.800 2.500a1.700 1.700 0 0 1 2.400 0l3.900 3.900a1.700 1.700 0 0 1-2.400 2.400l-1-1v6.700a1.700 1.700 0 0 1-3.400 0V7.800l-1 1a1.700 1.700 0 0 1-2.400-2.400zM4.700 13a1.700 1.700 0 0 1 1.700 1.700v3.400h11.200v-3.400a1.700 1.700 0 0 1 3.400 0V19a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 19v-4.300A1.700 1.700 0 0 1 4.700 13z']],
  pause: [['ink', 'M6 5.2a2.2 2.2 0 0 1 4.4 0v13.6a2.2 2.2 0 0 1-4.4 0zM13.6 5.2a2.2 2.2 0 0 1 4.4 0v13.6a2.2 2.2 0 0 1-4.4 0z']],
  back: [['ink', 'M10.2 4.2a1.9 1.9 0 0 1 2.7 2.7L9.7 10.1H20a1.9 1.9 0 0 1 0 3.8H9.7l3.2 3.2a1.9 1.9 0 0 1-2.7 2.7l-6.5-6.5a1.9 1.9 0 0 1 0-2.7z']],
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

export const icon = (name: IconName): SVGSVGElement =>
  soft ? smooth(name) : draw(PICTURES[name], `icon icon-${name}`);
