import { pictureArt } from '../art/pictures';
import { journeyScene, type Trail } from '../art/scenes';
import type { Strings } from '../i18n';
import { CHAPTER_STARTS, LEVEL_COUNT, PICTURE_COUNT, PICTURE_SIZE } from '../levels';
import { isPictureDone, isUnlocked, nextLevel, pictureParts, type Progress } from '../state/progress';
import type { Theme } from '../state/settings';
import { h } from './dom';
import { icon } from './icons';

// Пять уровней вокруг картины. По горизонтали доли ширины, по вертикали пиксели.
const PLACES = [[0.16, 0], [0.39, 32], [0.62, 0], [0.84, 58], [0.67, 122]] as const;
const GROUP_HEIGHT = 272;
const HEADING_HEIGHT = 48;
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
  const trail: Trail[] = [];
  const layers: number[] = [];
  const next = nextLevel(progress);
  let y = 26;

  for (let picture = 0; picture < PICTURE_COUNT; picture++) {
    const first = picture * PICTURE_SIZE;
    const chapter = (CHAPTER_STARTS as readonly number[]).indexOf(first);
    if (chapter >= 0) {
      layers.push(chapter === 0 ? 0 : y - 18);
      const heading = h('h2', { class: 'chapter' }, t.chapters[chapter]!);
      heading.style.top = `${y}px`;
      map.append(heading);
      y += HEADING_HEIGHT;
    }
    const top = y + HALF_NODE;
    PLACES.forEach(([fraction, dy], i) => {
      const index = first + i;
      const place = { x: left + track * fraction, y: top + dy };
      trail.push({ ...place, walked: index in progress });
      const node = levelNode(t, progress, index, index === next, on.level);
      node.style.left = `${place.x - HALF_NODE}px`;
      node.style.top = `${place.y - HALF_NODE}px`;
      map.append(node);
    });

    const parts = pictureParts(progress, picture);
    const found = parts.filter(Boolean).length;
    const done = isPictureDone(progress, picture);
    const name = done ? t.pictures[picture]![0]! : t.pictureHidden;
    const card = h(
      'button',
      {
        class: 'find',
        disabled: !done,
        'aria-label': `${name}, ${t.pictureParts}: ${found} ${t.of} ${PICTURE_SIZE}`,
        onclick: () => on.picture(picture),
      },
      h('span', { class: 'frame' }, pictureArt(picture, parts)),
      h('span', { class: 'found' }, `${found}/${PICTURE_SIZE}`),
    );
    card.style.left = `${left + 12}px`;
    card.style.top = `${top + 82}px`;
    card.style.width = `${Math.min(196, track * 0.67 - HALF_NODE - 24)}px`;
    map.append(card);
    y += GROUP_HEIGHT;
  }
  map.style.height = `${y}px`;
  if (theme !== 'contrast') map.prepend(journeyScene(theme, width, y, layers, trail, scroll));
  return map;
}

function levelNode(t: Strings, progress: Progress, index: number, isNext: boolean, open: (index: number) => void): HTMLElement {
  const result = progress[index];
  const unlocked = isUnlocked(progress, index);
  const state = result ? (result.clean ? t.levelClean : t.levelDone) : unlocked ? '' : t.levelLocked;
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

export const journeyTotal = (progress: Progress): string => `${Object.keys(progress).length}/${LEVEL_COUNT}`;
