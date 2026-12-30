/**
 * Разовый выкуп «Без рекламы» (статья 105). Пока это только место в коде: магазин не подключён,
 * поэтому покупки нет, кнопки нет и имитации тоже нет.
 */
export interface Entitlement {
  /** Подтверждённая покупка: награды выдаются сразу, без ролика. */
  readonly adFree: boolean;
  /** Предложение магазина с ценой в местной валюте. null — купить нельзя, кнопку не показывать. */
  readonly offer: { readonly price: string; buy(): Promise<boolean>; restore(): Promise<boolean> } | null;
}

export const noStore: Entitlement = { adFree: false, offer: null };
