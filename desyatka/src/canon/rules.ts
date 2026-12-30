/** Общие правила серии GRIDMORO: сердечки, советы, реклама. Папка одинакова во всех играх, внутри игры не меняется. */

/** Версия набора. Меняется вместе с Библией. */
export const CANON = '1.8';
/** Сердечек на поле. */
export const HEARTS = 3;
/** Советов на поле без рекламы. Дальше каждый за рекламу, без ограничения числа. */
export const FREE_HINTS = 3;
/** Сколько видно ошибку, прежде чем поле закроет окно. */
export const STOP_MS = 700;

/** mistakes — сколько было разных ошибок, extra — сколько попыток добавила реклама. Числу продолжений предела нет. */
export const heartsLeft = (mistakes: number, extra: number): number => Math.max(0, HEARTS + extra - mistakes);

/** Сердечек нет: игрок выбирает — реклама и ещё попытка или конец игры. */
export const mustChoose = (mistakes: number, extra: number): boolean => heartsLeft(mistakes, extra) === 0;

/** bonus — советы, полученные за рекламу и ещё не потраченные, сюда входят. */
export const hintsLeft = (hints: number, bonus = 0): number => Math.max(0, FREE_HINTS + bonus - hints);

/** Могла ли такая партия быть. Реклама даёт попытку, только когда сердечки кончились. */
export const isPossible = (mistakes: number, extra: number): boolean =>
  extra >= 0 && mistakes >= 0 && mistakes <= HEARTS + extra && (extra === 0 || mistakes >= HEARTS + extra - 1);
export const isHintsPossible = (hints: number, bonus: number): boolean =>
  hints >= 0 && bonus >= 0 && hints <= FREE_HINTS + bonus && (bonus === 0 || hints >= FREE_HINTS + bonus - 1);
