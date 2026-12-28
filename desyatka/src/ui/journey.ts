import { drawing } from '../art/drawings';
import { pictureArt } from '../art/pictures';
import type { Strings } from '../i18n';
import { CHAPTERS, PICTURE_COUNT, PICTURE_SIZE } from '../levels';
import { isPictureDone, isUnlocked, nextLevel, pictureParts, type Progress } from '../state/progress';
import { h } from './dom';
import { icon } from './icons';

/** Пять уровней вокруг картины. По горизонтали доли ширины, по вертикали пиксели. Каждая вторая пятёрка отражена. */
const PLACES = [[0.14, 0], [0.38, 30], [0.62, 0], [0.86, 52], [0.72, 122]] as const;
const GROUP_HEIGHT = 264;
const HEADING_HEIGHT = 74;
const HALF_NODE = 28;

interface Point {
  x: number;
  y: number;
  walked: boolean;
}

const SVG = 'http://www.w3.org/2000/svg';

/** Дорога карандашом: впереди пунктир, пройденное обведено. */
function road(points: readonly Point[], width: number, height: number): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'road');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('aria-hidden', 'true');
  const parts = { ahead: '', walked: '' };
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i]!, points[i + 1]!];
    const [before, after] = [points[i - 1] ?? a, points[i + 2] ?? b];
    const spot = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    parts[a.walked && b.walked ? 'walked' : 'ahead'] +=
      `M${spot(a.x, a.y)}C${spot(a.x + (b.x - before.x) / 6, a.y + (b.y - before.y) / 6)} ${spot(b.x - (after.x - a.x) / 6, b.y - (after.y - a.y) / 6)} ${spot(b.x, b.y)}`;
  }
  for (const [name, d] of Object.entries(parts)) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('class', name);
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

export interface JourneyHandlers {
  level(index: number): void;
  picture(index: number): void;
}

/** Дорога из 100 точек по тетрадному листу. */
export function journeyMap(t: Strings, progress: Progress, width: number, doodles: boolean, on: JourneyHandlers): HTMLElement {
  const track = Math.min(width, 440);
  const left = (width - track) / 2;
  const map = h('div', { class: 'map' });
  const points: Point[] = [];
  const next = nextLevel(progress);
  const place = (element: HTMLElement | SVGElement, x: number, y: number) => {
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
    map.append(element);
  };
  let y = 14;

  for (let picture = 0; picture < PICTURE_COUNT; picture++) {
    const first = picture * PICTURE_SIZE;
    const mirrored = picture % 2 === 1;
    const side = (part: number) => left + track * (mirrored ? 1 - part : part);
    const chapter = CHAPTERS.indexOf(first);
    if (chapter >= 0) {
      const heading = h('h2', { class: 'chapter-name' }, t.chapters[chapter]!);
      place(heading, left + 12, y);
      heading.style.width = `${track - 24}px`;
      y += HEADING_HEIGHT;
    }
    const top = y + HALF_NODE;
    PLACES.forEach(([part, dy], i) => {
      const index = first + i;
      const point = { x: side(part), y: top + dy, walked: index in progress };
      points.push(point);
      place(levelNode(t, progress, index, index === next, on.level), point.x - HALF_NODE, point.y - HALF_NODE);
    });

    const parts = pictureParts(progress, picture);
    const found = parts.filter(Boolean).length;
    const done = isPictureDone(progress, picture);
    const wide = Math.min(204, track * 0.72 - HALF_NODE - 26);
    const card = h(
      'button',
      {
        class: `find${done ? ' complete' : ''}`,
        disabled: !done,
        'aria-label': `${done ? t.pictures[picture]![0]! : t.pictureHidden}, ${t.pictureParts}: ${found} ${t.of} ${PICTURE_SIZE}`,
        onclick: () => on.picture(picture),
      },
      pictureArt(picture, parts),
      h('span', { class: 'found' }, `${found}/${PICTURE_SIZE}`),
    );
    card.style.width = `${wide}px`;
    place(card, mirrored ? left + track - 12 - wide : left + 12, top + 72);
    if (doodles && track >= 350) {
      const sketch = drawing(picture);
      sketch.setAttribute('class', 'doodle');
      place(sketch, side(0.64) - 27, top + 166);
    }
    y += GROUP_HEIGHT;
  }
  map.style.height = `${y}px`;
  map.prepend(road(points, width, y));
  return map;
}

function levelNode(t: Strings, progress: Progress, index: number, isNext: boolean, open: (index: number) => void): HTMLElement {
  const result = progress[index];
  const unlocked = isUnlocked(progress, index);
  const state = result ? (result.clean ? t.levelStar : t.levelDone) : unlocked ? '' : t.levelLocked;
  return h(
    'button',
    {
      class: `level ${result ? 'done' : unlocked ? 'ready' : 'locked'}${isNext ? ' next' : ''}`,
      disabled: !unlocked,
      'aria-label': [`${t.level} ${index + 1}`, state].filter(Boolean).join(', '),
      onclick: () => open(index),
    },
    h('span', {}, String(index + 1)),
    result ? icon(result.clean ? 'star' : 'check') : null,
  );
}
