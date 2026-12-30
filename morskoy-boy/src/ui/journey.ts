import { pictureArt } from '../art/pictures';
import type { Strings } from '../i18n';
import { CHAPTER_STARTS, chapterEnd, LEVEL_COUNT, PICTURE_SIZE } from '../levels';
import { isUnlocked, nextLevel, pictureParts, type Progress } from '../state/progress';
import { h } from './dom';
import { icon } from './icons';

const COLUMNS = 4;
const ROW = 88;
const BANNER = 96;
const SVG = 'http://www.w3.org/2000/svg';
/** Картина, под которой плывёт глава. */
const COVERS = [0, 3, 5, 8, 11, 13, 9, 18];

/** Морская карта: сто точек вдоль одного маршрута, у каждой главы свои воды. */
export function journeyMap(t: Strings, progress: Progress, width: number, open: (index: number) => void): HTMLElement {
  const track = Math.min(width - 22, 440);
  const left = (width - track) / 2;
  const map = h('div', { class: 'map' });
  const next = nextLevel(progress);
  const points: [number, number][] = [];
  let y = 0;
  CHAPTER_STARTS.forEach((from, chapter) => {
    const to = chapterEnd(chapter);
    const done = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((i) => i in progress).length;
    const banner = h(
      'section',
      { class: 'banner' },
      pictureArt(COVERS[chapter]!),
      h('h2', {}, h('small', {}, `${t.chapter} ${chapter + 1} · ${done} ${t.of} ${to - from + 1}`), t.chapters[chapter]!),
    );
    banner.style.top = `${y}px`;
    banner.style.left = `${left}px`;
    banner.style.width = `${track}px`;
    banner.style.height = `${BANNER}px`;
    map.append(banner);
    y += BANNER + ROW / 2 + 6;
    for (let index = from; index <= to; index++) {
      const place = index - from;
      const row = Math.floor(place / COLUMNS);
      // Змейкой: ряд вправо, ряд влево.
      const column = row % 2 ? COLUMNS - 1 - (place % COLUMNS) : place % COLUMNS;
      const x = left + ((column + 0.5) * track) / COLUMNS;
      const top = y + row * ROW + (place % 2 ? 6 : -6);
      points.push([x, top]);
      const result = progress[index];
      const unlocked = isUnlocked(progress, index);
      const state = result ? (result.clean ? t.levelClean : t.levelDone) : unlocked ? '' : t.levelLocked;
      // Каждый пятый уровень завершает картину: он рамкой с её собранными частями.
      const picture = index % PICTURE_SIZE === PICTURE_SIZE - 1 ? Math.floor(index / PICTURE_SIZE) : null;
      const node = h(
        'button',
        {
          class: `level ${result ? 'done' : unlocked ? 'ready' : 'locked'}${index === next ? ' next' : ''}${picture !== null ? ' find' : ''}`,
          disabled: !unlocked,
          'aria-label': [`${t.level} ${index + 1}`, state].filter(Boolean).join(', '),
          onclick: () => open(index),
        },
        picture === null ? null : pictureArt(picture, pictureParts(progress, picture)),
        h('span', {}, String(index + 1)),
        result ? icon(result.clean ? 'star' : 'check') : null,
      );
      node.style.left = `${x}px`;
      node.style.top = `${top}px`;
      map.append(node);
    }
    y += Math.floor((to - from) / COLUMNS) * ROW + ROW / 2 + 16;
  });
  map.style.height = `${y}px`;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'route');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(y));
  svg.setAttribute('aria-hidden', 'true');
  for (const [name, count] of [['ahead', LEVEL_COUNT], ['passed', Math.min(LEVEL_COUNT, (next ?? LEVEL_COUNT) + 1)]] as const) {
    const way = document.createElementNS(SVG, 'polyline');
    way.setAttribute('class', name);
    way.setAttribute('points', points.slice(0, count).map(([px, py]) => `${px},${py}`).join(' '));
    svg.append(way);
  }
  map.prepend(svg);
  return map;
}
