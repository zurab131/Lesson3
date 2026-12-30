import { WORDMARK } from './glyphs';

/** Фирменный знак GRIDMORO и значок игры по канону студии. Геометрию и цвета не менять. */
export const BRAND = { ink: '#183630', paper: '#F7F1E5', coral: '#F38465', blue: '#376A9B', peach: '#FFD1A4' } as const;

export interface Tile {
  x: number;
  y: number;
  size: number;
  round: number;
  fill: string;
  stroke?: string;
}

/** Четыре плитки знака. Последняя приподнята и повёрнута на 12° вокруг своей середины. */
export function markTiles(x: number, y: number, size: number, color: string, raised: string): Tile[] {
  // Доли сняты с исходного brandmark.svg: плитка 176,033 при шаге 216,521.
  const at = (dx: number, dy: number, fill: string): Tile => ({
    x: x + dx * size,
    y: y + dy * size,
    size,
    round: size * 0.22,
    fill,
  });
  return [at(0, 0.25, color), at(0, 1.48, color), at(1.23, 1.48, color), at(1.28, -0.04, raised)];
}

/** Значок игры на холсте 512: рисунок мелом на цвете игры из брендбука. Каждая линия — путь, толщина и цвет. */
export const ICON_BACK = '#A25575';
export const ICON_LINES: readonly { readonly d: string; readonly width: number; readonly color: string }[] = [
  { d: 'M152 366Q148 220 151 76M104 367Q160 362 226 367M138 80Q230 75 322 79M152 138Q180 108 208 82', width: 20, color: '#F7F1E5' },
  { d: 'M316 80Q318 100 316 122', width: 12, color: '#FFD1A4' },
  { d: 'M316 124A33 33 0 1 0 316.100 124ZM316 190Q319 236 316 276M316 276Q304 306 286 336M316 276Q330 306 348 335M317 212Q298 232 276 254M317 212Q336 232 358 252', width: 17, color: '#FFC65C' },
];
export const ICON_MARK = markTiles(222, 414 - 0.25 * 28.512, 28.512, '#FFFFFF', BRAND.peach);

const tileSvg = ({ x, y, size, round, fill, stroke }: Tile, turn = 0) =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${round}" fill="${fill}"` +
  (stroke ? ` stroke="${stroke}" stroke-width="5"` : '') +
  (turn ? ` transform="rotate(${turn} ${x + size / 2} ${y + size / 2})"` : '') +
  '/>';
const tilesSvg = (tiles: readonly Tile[]) => tiles.map((tile, i) => tileSvg(tile, i === 3 ? 12 : 0)).join('');

export function iconSvg(): string {
  const lines = ICON_LINES.map(
    ({ d, width, color }) => `<path fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`,
  ).join('');
  return `<svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" fill="${ICON_BACK}"/>${lines}${tilesSvg(ICON_MARK)}</svg>`;
}

/** Знак вместе со словом GRIDMORO. На тёмном фоне он светлый. */
export function logoSvg(onDark: boolean): string {
  const color = onDark ? BRAND.paper : BRAND.ink;
  const mark = markTiles(24, 14 + 11.157 - 0.25 * 44.628, 44.628, color, BRAND.coral);
  return `<svg viewBox="0 0 690 145" aria-hidden="true"><title>GRIDMORO</title>${tilesSvg(mark)}<path fill="${color}" d="${WORDMARK}"/></svg>`;
}
