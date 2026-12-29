/**
 * Разовый выкуп «Без рекламы» (Библия v1.8, статья 105). Общий интерфейс серии.
 * Пока магазин не может законно продать покупку, offer() отвечает null и кнопки в игре нет вовсе.
 */
export type Owned = 'owned' | 'none' | 'unknown';
export type Purchase = 'owned' | 'pending' | 'cancelled' | 'unavailable';

export interface Entitlement {
  /** unknown — магазин не ответил: верим подтверждённому раньше. */
  check(): Promise<Owned>;
  /** Цена словами магазина, в валюте покупателя. null — купить сейчас нельзя, кнопку не показывать. */
  offer(): Promise<{ price: string } | null>;
  buy(): Promise<Purchase>;
}

/** Магазин не подключён. Ничего не продаёт и не притворяется. */
export const noStore: Entitlement = {
  check: async () => 'unknown',
  offer: async () => null,
  buy: async () => 'unavailable',
};

/** Что помнить: подтверждённая покупка живёт офлайн, возврат денег её снимает. */
export const settleOwned = (remembered: boolean, answer: Owned): boolean => (answer === 'unknown' ? remembered : answer === 'owned');
