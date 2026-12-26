/** За что игрок смотрит рекламу. */
export type Prize = 'attempt' | 'hint';
/** `earned` — досмотрена, награда заслужена. `closed` — закрыта раньше. `unavailable` — ролика нет: это не отказ игрока. */
export type RewardResult = 'earned' | 'closed' | 'unavailable';

/** События ролика. Источник может прислать их повторно или с опозданием. */
export interface RewardEvents {
  earned(): void;
  closed(): void;
  unavailable(): void;
}

/**
 * Откуда берётся награда. Сейчас это пробное окно без сети, позже — ролик рекламной сети:
 * `earned` он обязан присылать только по её подтверждению, а не по закрытию окна.
 */
export interface RewardSource {
  show(prize: Prize, on: RewardEvents): void;
}

/** Один запрос — один ответ, сколько бы событий ни пришло. */
export function askReward(source: RewardSource, prize: Prize): Promise<RewardResult> {
  return new Promise((resolve) => {
    let earned = false;
    try {
      source.show(prize, {
        earned: () => void (earned = true),
        closed: () => resolve(earned ? 'earned' : 'closed'),
        unavailable: () => resolve(earned ? 'earned' : 'unavailable'),
      });
    } catch (error) {
      console.warn('Reward failed', error);
      resolve('unavailable');
    }
  });
}
