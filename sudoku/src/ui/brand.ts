import { BOLD, WORDMARK } from './glyphs';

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

/** Девять плиток значка на холсте 512 и цифры на них. */
export const ICON_TILES: readonly Tile[] = Array.from({ length: 9 }, (_, i) => ({
  x: 130 + 82 * (i % 3),
  y: 108 + 82 * Math.floor(i / 3),
  size: 73,
  round: 13,
  fill: i === 4 ? BRAND.blue : BRAND.paper,
  stroke: i === 4 ? BRAND.paper : undefined,
}));
export const ICON_DIGITS = [[0, 3], [2, 9], [4, 5], [6, 1], [8, 7]] as const;
export const DIGIT_SIZE = 53 * 0.72;
export const ICON_MARK = markTiles(222, 408.13 - 0.25 * 28.512, 28.512, '#FFFFFF', BRAND.peach);

const tileSvg = ({ x, y, size, round, fill, stroke }: Tile, turn = 0) =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${round}" fill="${fill}"` +
  (stroke ? ` stroke="${stroke}" stroke-width="5"` : '') +
  (turn ? ` transform="rotate(${turn} ${x + size / 2} ${y + size / 2})"` : '') +
  '/>';
const tilesSvg = (tiles: readonly Tile[]) => tiles.map((tile, i) => tileSvg(tile, i === 3 ? 12 : 0)).join('');

export function iconSvg(): string {
  const digits = ICON_DIGITS.map(([cell, digit]) => {
    const { x, y, size, stroke } = ICON_TILES[cell]!;
    const scale = DIGIT_SIZE / 20;
    const shift = size / 2 - 12 * scale;
    return `<path transform="translate(${x + shift} ${y + shift}) scale(${scale})" fill="${stroke ? BRAND.paper : BRAND.ink}" d="${BOLD[digit - 1]}"/>`;
  });
  return (
    `<svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" fill="${BRAND.blue}"/>` +
    `${ICON_TILES.map((tile) => tileSvg(tile)).join('')}${digits.join('')}${tilesSvg(ICON_MARK)}</svg>`
  );
}

/** Знак вместе со словом GRIDMORO. На тёмном фоне он светлый. */
export function logoSvg(onDark: boolean): string {
  const color = onDark ? BRAND.paper : BRAND.ink;
  const mark = markTiles(24, 14 + 11.157 - 0.25 * 44.628, 44.628, color, BRAND.coral);
  return `<svg viewBox="0 0 690 145" aria-hidden="true">${tilesSvg(mark)}<path fill="${color}" d="${WORDMARK}"/></svg>`;
}
