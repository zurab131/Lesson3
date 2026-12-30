/** Общие правила серии GRIDMORO: сердечки, советы, реклама. Папка одинакова во всех играх, внутри игры не меняется. */

/** Сердечек на поле. */
export const HEARTS = 3;
/** Советов на поле без рекламы. Дальше каждый за рекламу, без ограничения числа. */
export const FREE_HINTS = 3;

/** mistakes — сколько было разных ошибок, extra — сколько попыток добавила реклама. Одна попытка — одно сердечко. */
export const heartsLeft = (mistakes: number, extra: number): number => Math.max(0, HEARTS + extra - mistakes);

/** Сердечек нет, и последняя ошибка ещё не прощена: игрок выбирает, реклама или конец игры. Потолка нет. */
export const mustChoose = (mistakes: number, extra: number): boolean => mistakes >= HEARTS + extra;

export const hintsLeft = (hints: number, extra: number): number => Math.max(0, FREE_HINTS + extra - hints);

/** Могла ли такая неоконченная партия быть: прощают только ту ошибку, на которой игра остановилась. */
export function isPossible(mistakes: number, extra: number): boolean {
  const asked = Math.max(0, mistakes - HEARTS + 1);
  return extra === asked || extra === asked - 1;
}
