import type { Paint } from './paint';

export interface Palette {
  sky: readonly string[];
  sun: string;
  far: string;
  near: string;
  grass: string;
  grassDark: string;
  wall: string;
  wallShade: string;
  roof: string;
  roofShade: string;
  window: string;
  trunk: string;
  leaves: readonly [string, string, string];
}

export const DAY: Palette = {
  sky: ['#8ccfd0', '#a5dad3', '#c3e4d2', '#e0ecd0'],
  sun: '#fff1b8',
  far: '#7fb79a',
  near: '#5d9c78',
  grass: '#73a64f',
  grassDark: '#5c8c3f',
  wall: '#f3e2c0',
  wallShade: '#d9bf94',
  roof: '#b8482c',
  roofShade: '#8f3420',
  window: '#4f7f8c',
  trunk: '#6d4a32',
  leaves: ['#3f7a46', '#559a52', '#77b75f'],
};
export const NIGHT: Palette = {
  sky: ['#101a3a', '#16244c', '#1f335f', '#2c4672'],
  sun: '#fbf0c8',
  far: '#22365c',
  near: '#1a2a4a',
  grass: '#24483f',
  grassDark: '#1b3833',
  wall: '#8d8aa0',
  wallShade: '#6b6985',
  roof: '#5b3350',
  roofShade: '#432640',
  window: '#ffcf62',
  trunk: '#2c2433',
  leaves: ['#1c3d3c', '#285249', '#386b56'],
};

export function tree(p: Paint, x: number, y: number, r: number, c: Palette): void {
  p.rect(x - 1, y - r, 3, r + 1, c.trunk);
  p.disc(x, y - r - 3, r, c.leaves[0]);
  p.disc(x - 1, y - r - 4, r - 1, c.leaves[1]);
  p.disc(x - Math.ceil(r / 3), y - r - 5, Math.max(1, r - 4), c.leaves[2]);
}

/** x, y — нижний левый угол дома. */
export function house(p: Paint, x: number, y: number, c: Palette): void {
  p.rect(x, y - 13, 24, 13, c.wall);
  p.rect(x + 17, y - 13, 7, 13, c.wallShade);
  p.rect(x + 18, y - 26, 4, 9, c.roofShade);
  for (let i = 0; i < 9; i++) p.rect(x - 3 + i, y - 13 - i, 30 - 2 * i, 1, i % 3 === 2 ? c.roofShade : c.roof);
  p.rect(x + 3, y - 10, 6, 6, c.roofShade);
  p.rect(x + 4, y - 9, 4, 4, c.window);
  p.rect(x + 6, y - 9, 1, 4, c.roofShade);
  p.rect(x + 12, y - 9, 5, 9, c.roofShade);
  p.rect(x + 13, y - 8, 3, 8, c.trunk);
  p.rect(x + 15, y - 4, 1, 1, c.sun);
}

/** Закрытая капсула 40×18. */
export function capsule(p: Paint, x: number, y: number): void {
  p.rect(x + 3, y, 34, 18, '#4f7f86');
  p.rect(x + 1, y + 2, 38, 14, '#4f7f86');
  p.rect(x, y + 4, 40, 10, '#4f7f86');
  p.rect(x + 3, y + 2, 34, 3, '#a9d3cf');
  p.rect(x + 2, y + 5, 36, 4, '#74aaae');
  p.rect(x + 3, y + 15, 34, 2, '#355b66');
  for (const band of [8, 29]) {
    p.rect(x + band, y, 4, 18, '#d59b3a');
    p.rect(x + band, y + 2, 4, 3, '#f6d582');
    p.rect(x + band, y + 15, 4, 3, '#96631f');
  }
  p.rect(x + 16, y + 6, 8, 7, '#d59b3a');
  p.rect(x + 17, y + 7, 6, 5, '#f6d582');
  p.rect(x + 19, y + 8, 2, 3, '#6b4519');
}

/** Открытая капсула 40×30, y — верх крышки. */
export function openCapsule(p: Paint, x: number, y: number): void {
  p.rect(x + 2, y + 2, 36, 10, '#355b66');
  p.rect(x + 4, y, 32, 3, '#74aaae');
  p.rect(x + 8, y, 4, 12, '#96631f');
  p.rect(x + 29, y, 4, 12, '#96631f');
  p.rect(x + 2, y + 11, 36, 4, '#ffe9a6');
  p.rect(x, y + 14, 40, 14, '#4f7f86');
  p.rect(x + 3, y + 28, 34, 2, '#355b66');
  p.rect(x, y + 14, 40, 2, '#a9d3cf');
  p.rect(x + 1, y + 16, 38, 4, '#74aaae');
  for (const band of [8, 29]) {
    p.rect(x + band, y + 14, 4, 16, '#d59b3a');
    p.rect(x + band, y + 14, 4, 3, '#f6d582');
  }
  p.rect(x + 16, y + 17, 8, 6, '#f6d582');
  p.rect(x + 19, y + 19, 2, 2, '#6b4519');
}
