import { pictureArt } from '../art/pictures';
import { roadScene, type Shelves, type Stop } from '../art/road';
import type { Strings } from '../i18n';
import { CHAPTERS, PICTURE_COUNT, PICTURE_SIZE } from '../levels';
import { isPictureDone, isUnlocked, nextLevel, pictureParts, type Progress } from '../state/progress';
import type { Theme } from '../state/settings';
import { h } from './dom';
import { icon } from './icons';

// Пять уровней и картина. Три стоят на полке, два спускаются сбоку. Каждая следующая группа отражена: дорога вьётся.
const PLACES = [[0.15, 0], [0.5, 0], [0.85, 0], [0.85, 82], [0.85, 160]] as const;
const GROUP_HEIGHT = 252;
/** Полка с часами и название главы. */
const HEADING_HEIGHT = 152;
const HALF_NODE = 28;

interface JourneyHandlers {
  level(index: number): void;
  picture(index: number): void;
}

export function journeyMap(t: Strings, progress: Progress, theme: Theme, scroll: HTMLElement, on: JourneyHandlers): HTMLElement {
  const width = scroll.clientWidth;
  const track = Math.min(width, 440);
  const left = (width - track) / 2;
  const map = h('div', { class: 'map' });
  const stops: Stop[] = [];
  const rows: number[] = [];
  const clocks: Shelves['clocks'][number][] = [];
  const next = nextLevel(progress);
  let y = 0;
  for (let picture = 0; picture < PICTURE_COUNT; picture++) {
    const first = picture * PICTURE_SIZE;
    const chapter = CHAPTERS.findIndex(({ start }) => start === first);
    if (chapter >= 0) {
      clocks.push({ y: y + 80, shift: picture === 0 ? 0 : picture % 2 ? -26 : 26 });
      const heading = h('h2', { class: 'chapter' }, t.chapters[chapter]!);
      heading.style.top = `${y + 98}px`;
      map.append(heading);
      y += HEADING_HEIGHT;
    }
    const mirrored = picture % 2 === 1;
    const top = y + HALF_NODE;
    rows.push(top + HALF_NODE + 6);
    PLACES.forEach(([fraction, dy], i) => {
      const index = first + i;
      const place = { x: left + track * (mirrored ? 1 - fraction : fraction), y: top + dy };
      stops.push({ ...place, walked: index in progress });
      const node = levelNode(t, progress, index, index === next, on.level);
      node.style.left = `${place.x - HALF_NODE}px`;
      node.style.top = `${place.y - HALF_NODE}px`;
      map.append(node);
    });
    const parts = pictureParts(progress, picture);
    const found = parts.filter(Boolean).length;
    const done = isPictureDone(progress, picture);
    const card = h(
      'button',
      {
        class: 'find',
        disabled: !done,
        'aria-label': `${done ? t.pictures[picture]![0]! : t.pictureHidden}, ${t.pictureParts}: ${found} ${t.of} ${PICTURE_SIZE}`,
        onclick: () => on.picture(picture),
      },
      h('span', { class: 'frame' }, pictureArt(picture, parts)),
      h('span', { class: 'found' }, `${found}/${PICTURE_SIZE}`),
    );
    // Картина 4:3 не должна достать до следующего ряда.
    const size = Math.min(206, track * 0.85 - HALF_NODE - 24);
    card.style.width = `${size}px`;
    card.style.left = `${mirrored ? left + track - size - 12 : left + 12}px`;
    card.style.top = `${top + 58}px`;
    map.append(card);
    y += GROUP_HEIGHT;
  }
  y += 24;
  map.style.height = `${y}px`;
  map.prepend(roadScene(theme, width, y, stops, { rows, clocks }, scroll));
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
    result ? icon(result.clean ? 'star' : 'check') : unlocked ? null : icon('lock'),
  );
}
