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

/** Значок «Десятки» на холсте 512: на листке 3 и 7, обведённые карандашом как пара. */
export const ICON_BACK = '#8E3A50';
export const ICON_TILES: readonly Tile[] = [{ x: 118, y: 92, size: 276, round: 54, fill: BRAND.paper }];
/** Цифра, середина и высота. */
export const ICON_DIGITS = [[3, 208, 228], [7, 306, 236]] as const;
export const DIGIT_SIZE = 98;
/** Карандашный овал: начало и конец чуть расходятся, как от руки. */
export const ICON_LINE = {
  path: 'M250 142C176 132 142 172 142 230S184 324 262 320S372 288 370 226S326 142 236 156',
  width: 20,
  color: BRAND.coral,
} as const;
export const ICON_MARK = markTiles(222, 408.13 - 0.25 * 28.512, 28.512, '#FFFFFF', BRAND.peach);

const tileSvg = ({ x, y, size, round, fill, stroke }: Tile, turn = 0) =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${round}" fill="${fill}"` +
  (stroke ? ` stroke="${stroke}" stroke-width="5"` : '') +
  (turn ? ` transform="rotate(${turn} ${x + size / 2} ${y + size / 2})"` : '') +
  '/>';
const tilesSvg = (tiles: readonly Tile[]) => tiles.map((tile, i) => tileSvg(tile, i === 3 ? 12 : 0)).join('');

export function iconSvg(): string {
  const scale = DIGIT_SIZE / 20;
  const digits = ICON_DIGITS.map(
    ([digit, x, y]) => `<path transform="translate(${x - 12 * scale} ${y - 12 * scale}) scale(${scale})" fill="${ICON_BACK}" d="${BOLD[digit - 1]}"/>`,
  );
  return (
    `<svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" fill="${ICON_BACK}"/>${tilesSvg(ICON_TILES)}` +
    `<path d="${ICON_LINE.path}" fill="none" stroke="${ICON_LINE.color}" stroke-width="${ICON_LINE.width}" stroke-linecap="round"/>` +
    `${digits.join('')}${tilesSvg(ICON_MARK)}</svg>`
  );
}

/** Знак вместе со словом GRIDMORO. На тёмном фоне он светлый. */
export function logoSvg(onDark: boolean): string {
  const color = onDark ? BRAND.paper : BRAND.ink;
  const mark = markTiles(24, 14 + 11.157 - 0.25 * 44.628, 44.628, color, BRAND.coral);
  return `<svg viewBox="0 0 690 145" aria-hidden="true"><title>GRIDMORO</title>${tilesSvg(mark)}<path fill="${color}" d="${WORDMARK}"/></svg>`;
}
