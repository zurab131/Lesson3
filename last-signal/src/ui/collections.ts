import { medalArt } from '../art/medals';
import { pictureArt } from '../art/pictures';
import { formatDay, formatMonth, formatTime, type Strings } from '../i18n';
import { PICTURE_COUNT, PICTURE_SIZE } from '../levels';
import {
  GOALS,
  isSpeed,
  medalProgress,
  medalValue,
  MEDALS,
  tierOf,
  type Awards,
  type Collected,
  type MedalId,
} from '../state/awards';
import { FIRST_DAILY, type DailyLog } from '../state/daily';
import { dayToDate, monthDays, shiftMonth } from '../state/days';
import { isPictureDone, pictureParts, type Progress } from '../state/progress';
import { h } from './dom';
import { icon } from './icons';

// ---------- Альбом ----------

export function albumPages(t: Strings, progress: Progress, open: (picture: number) => void): HTMLElement {
  return h(
    'div',
    { class: 'pages' },
    ...Array.from({ length: PICTURE_COUNT }, (_, picture) => {
      const parts = pictureParts(progress, picture);
      const done = isPictureDone(progress, picture);
      return h(
        'button',
        { class: `photo${done ? ' complete' : ''}`, disabled: !done, onclick: () => open(picture) },
        h('span', { class: 'frame' }, pictureArt(picture, parts)),
        h('strong', {}, done ? t.pictures[picture]![0] : t.pictureHidden),
        done ? null : h('span', {}, `${parts.filter(Boolean).length} ${t.of} ${PICTURE_SIZE}`),
      );
    }),
  );
}

/** Большая картина с подписью. */
export function photo(t: Strings, picture: number): HTMLElement {
  const [name, line] = t.pictures[picture]!;
  return h(
    'figure',
    { class: 'photo complete large' },
    h('span', { class: 'frame' }, pictureArt(picture)),
    h('figcaption', {}, h('strong', {}, name), h('span', {}, line)),
  );
}

// ---------- Медали ----------

function amount(t: Strings, id: MedalId, value: number): string {
  if (isSpeed(id)) return formatTime(value);
  if (id === 'sitting') return String(Math.floor(value / 60_000));
  if (id === 'hours') return String(Math.floor(value / 360_000) / 10).replace('.', t.of !== 'of' ? ',' : '.');
  return String(value);
}

/** Что нужно до следующей ступени, например «7 из 10». */
export function medalGoal(t: Strings, awards: Awards, id: MedalId, collected: Collected): string {
  const goal = GOALS[id][tierOf(awards, id)];
  const value = medalValue(awards, id, collected);
  if (goal === undefined) return t.medalAll;
  if (isSpeed(id)) {
    const best = value === undefined ? '' : `, ${t.yourBest} ${formatTime(value)}`;
    return `${t.speedGoal} ${formatTime(goal)}${best}`;
  }
  const unit = id === 'sitting' ? ` ${t.minutes}` : id === 'hours' ? ` ${t.hours}` : '';
  return `${amount(t, id, value ?? 0)} ${t.of} ${amount(t, id, goal)}${unit}`;
}

export function medalList(t: Strings, awards: Awards, collected: Collected): HTMLElement {
  return h(
    'ul',
    { class: 'medals' },
    ...MEDALS.map((id) => {
      const tier = tierOf(awards, id);
      const bar = h('i', {});
      bar.style.width = `${Math.round(medalProgress(awards, id, collected) * 100)}%`;
      return h(
        'li',
        { class: `medal tier-${tier}` },
        medalArt(id, tier),
        h(
          'div',
          {},
          h('strong', {}, t.medalNames[id]),
          tier ? h('span', { class: 'tier' }, t.tiers[tier]!) : null,
          h('span', { class: 'goal' }, medalGoal(t, awards, id, collected)),
          tier === 3 ? null : h('span', { class: 'track', 'aria-hidden': 'true' }, bar),
        ),
      );
    }),
  );
}

// ---------- Календарь задач дня ----------

interface CalendarOptions {
  month: string;
  today: string;
  language: string;
  log: DailyLog;
  play(day: string): void;
  turn(month: string): void;
}

export function calendar(t: Strings, { month, today, language, log, play, turn }: CalendarOptions): HTMLElement {
  const { offset, days } = monthDays(month);
  const arrow = (label: string, by: number, off: boolean) =>
    h(
      'button',
      { class: `icon-button${by > 0 ? ' forward' : ''}`, 'aria-label': label, disabled: off, onclick: () => turn(shiftMonth(month, by)) },
      icon('back'),
    );
  return h(
    'section',
    { class: 'calendar' },
    h(
      'header',
      {},
      arrow(t.monthPrevious, -1, month <= FIRST_DAILY.slice(0, 7)),
      h('h2', {}, formatMonth(dayToDate(`${month}-01`), language)),
      arrow(t.monthNext, 1, month >= today.slice(0, 7)),
    ),
    h(
      'div',
      { class: 'dates' },
      ...t.weekdays.map((name) => h('span', { class: 'weekday', 'aria-hidden': 'true' }, name)),
      ...Array.from({ length: offset }, () => h('span', {})),
      ...days.map((day) => {
        const result = log[day];
        const number = String(Number(day.slice(8)));
        const state = [day === today ? t.today : '', result ? (result.clean ? t.dailyClean : t.dailyDone) : ''];
        return h(
          'button',
          {
            class: `date${result ? ' done' : ''}${day === today ? ' today' : ''}`,
            disabled: day > today || day < FIRST_DAILY,
            'aria-label': [formatDay(dayToDate(day), language), ...state].filter(Boolean).join(', '),
            onclick: () => play(day),
          },
          h('span', {}, number),
          result ? icon(result.clean ? 'star' : 'check') : null,
        );
      }),
    ),
  );
}
