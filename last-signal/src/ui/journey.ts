import { pictureArt } from '../art/pictures';
import { drawChapter, SceneView } from '../art/scenes';
import type { Strings } from '../i18n';
import { CHAPTER_STARTS, chapterEnd, LEVEL_COUNT, PICTURE_SIZE } from '../levels';
import { isUnlocked, nextLevel, pictureParts, type LevelResult, type Progress } from '../state/progress';
import { hasScenes, type Theme } from '../state/settings';
import { h } from './dom';
import { icon } from './icons';

const COLUMNS = 4;
const ROW = 92;
const BANNER = 132;
const SVG = 'http://www.w3.org/2000/svg';

/** Доля пройденного в главе, 0..1. */
export function chapterLight(progress: Progress, chapter: number): number {
  const from = CHAPTER_STARTS[chapter]!;
  const count = chapterEnd(chapter) - from + 1;
  return Array.from({ length: count }, (_, i) => from + i).filter((i) => i in progress).length / count;
}

/** Карта: восемь глав, у каждой своё место, и сто уровней вдоль одного кабеля. */
export function journeyMap(t: Strings, progress: Progress, theme: Theme, width: number, open: (index: number) => void, revive: (chapter: number) => void): HTMLElement {
  const track = Math.min(width - 16, 460);
  const left = (width - track) / 2;
  const map = h('div', { class: 'map' });
  const next = nextLevel(progress);
  const points: [number, number][] = [];
  let y = 0;
  CHAPTER_STARTS.forEach((from, chapter) => {
    const light = chapterLight(progress, chapter);
    const name = h('h2', {}, h('small', {}, `${t.chapter} ${chapter + 1}`), t.chapters[chapter]![0]);
    // Пройденную главу можно оживить ещё раз.
    const banner = light === 1 ? h('button', { class: 'banner lit', onclick: () => revive(chapter) }, name) : h('section', { class: 'banner' }, name);
    banner.style.top = `${y}px`;
    banner.style.height = `${BANNER}px`;
    if (hasScenes(theme)) {
      const scene = new SceneView(theme, true, (c, w, hh, l, time) => drawChapter(c, w, hh, chapter, l, time, theme), light);
      scene.resize(width, BANNER);
      banner.prepend(scene.canvas);
    }
    map.append(banner);
    y += BANNER + ROW / 2 + 8;
    const to = chapterEnd(chapter);
    for (let index = from; index <= to; index++) {
      const place = index - from;
      const row = Math.floor(place / COLUMNS);
      // Змейкой: ряд вправо, ряд влево.
      const column = row % 2 ? COLUMNS - 1 - (place % COLUMNS) : place % COLUMNS;
      const x = left + ((column + 0.5) * track) / COLUMNS;
      points.push([x, y + row * ROW]);
      const node = levelNode(t, progress, index, index === next, open);
      node.style.left = `${x}px`;
      node.style.top = `${y + row * ROW}px`;
      map.append(node);
    }
    y += Math.floor((to - from) / COLUMNS) * ROW + ROW / 2 + 14;
  });
  map.style.height = `${y}px`;

  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'cable');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(y));
  svg.setAttribute('aria-hidden', 'true');
  const lit = next ?? LEVEL_COUNT;
  for (const [name, count] of [['dark', LEVEL_COUNT], ['lit', Math.min(LEVEL_COUNT, lit + 1)]] as const) {
    const line = document.createElementNS(SVG, 'polyline');
    line.setAttribute('class', name);
    line.setAttribute('points', points.slice(0, count).map(([px, py]) => `${px},${py}`).join(' '));
    svg.append(line);
  }
  map.prepend(svg);
  return map;
}

function levelNode(t: Strings, progress: Progress, index: number, isNext: boolean, open: (index: number) => void): HTMLElement {
  const result: LevelResult | undefined = progress[index];
  const unlocked = isUnlocked(progress, index);
  const state = result ? (result.clean ? t.levelClean : t.levelDone) : unlocked ? '' : t.levelLocked;
  // Каждый пятый уровень завершает находку: на карте он виден рамкой с её собранными частями.
  const find = index % PICTURE_SIZE === PICTURE_SIZE - 1 ? Math.floor(index / PICTURE_SIZE) : null;
  return h(
    'button',
    {
      class: `level ${result ? 'done' : unlocked ? 'ready' : 'locked'}${isNext ? ' next' : ''}${find !== null ? ' find' : ''}`,
      disabled: !unlocked,
      'aria-label': [`${t.level} ${index + 1}`, state].filter(Boolean).join(', '),
      onclick: () => open(index),
    },
    find === null ? null : pictureArt(find, pictureParts(progress, find)),
    h('span', {}, String(index + 1)),
    result ? icon(result.clean ? 'star' : 'check') : null,
  );
}
