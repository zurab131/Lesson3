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

/** Значок «Морского боя» на холсте 512: на листе карты кораблик под парусом и волна. */
export const ICON_BACK = '#1F5B70';
export const ICON_TILES: readonly Tile[] = [{ x: 118, y: 92, size: 276, round: 54, fill: BRAND.paper }];
export const ICON_SHAPES: readonly { path: string; fill: string }[] = [
  { path: 'M264 128C264 118 276 114 282 122L346 206C352 214 346 224 336 224H264Z', fill: BRAND.coral },
  { path: 'M246 156V224H196C186 224 180 214 186 206L230 150C236 143 246 146 246 156Z', fill: ICON_BACK },
  { path: 'M172 244H340C352 244 359 256 354 266L336 302C332 310 324 314 316 314H196C188 314 180 310 176 302L158 266C153 256 160 244 172 244Z', fill: BRAND.ink },
];
export const ICON_WAVE = { path: 'M160 344Q184 326 208 344T256 344T304 344T352 344', width: 14, color: '#7FB6BE' } as const;
export const ICON_MARK = markTiles(222, 408.13 - 0.25 * 28.512, 28.512, '#FFFFFF', BRAND.peach);

const tileSvg = ({ x, y, size, round, fill, stroke }: Tile, turn = 0) =>
  `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${round}" fill="${fill}"` +
  (stroke ? ` stroke="${stroke}" stroke-width="5"` : '') +
  (turn ? ` transform="rotate(${turn} ${x + size / 2} ${y + size / 2})"` : '') +
  '/>';
const tilesSvg = (tiles: readonly Tile[]) => tiles.map((tile, i) => tileSvg(tile, i === 3 ? 12 : 0)).join('');

export function iconSvg(): string {
  return (
    `<svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" fill="${ICON_BACK}"/>${tilesSvg(ICON_TILES)}` +
    ICON_SHAPES.map(({ path, fill }) => `<path fill="${fill}" d="${path}"/>`).join('') +
    `<path d="${ICON_WAVE.path}" fill="none" stroke="${ICON_WAVE.color}" stroke-width="${ICON_WAVE.width}" stroke-linecap="round"/>` +
    `${tilesSvg(ICON_MARK)}</svg>`
  );
}

/** Знак вместе со словом GRIDMORO. На тёмном фоне он светлый. */
export function logoSvg(onDark: boolean): string {
  const color = onDark ? BRAND.paper : BRAND.ink;
  const mark = markTiles(24, 14 + 11.157 - 0.25 * 44.628, 44.628, color, BRAND.coral);
  return `<svg viewBox="0 0 690 145" aria-hidden="true"><title>GRIDMORO</title>${tilesSvg(mark)}<path fill="${color}" d="${WORDMARK}"/></svg>`;
}
