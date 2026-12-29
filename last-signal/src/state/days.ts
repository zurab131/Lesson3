/** Дни записываются как YYYY-MM-DD, поэтому сравниваются обычным сравнением строк. */
const pad = (n: number) => String(n).padStart(2, '0');

/** День по часам телефона: для серии игровых дней. */
export const localDay = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** День по UTC: по нему меняется задача дня (Библия, статья 38). */
export const utcDay = (d: Date): string => d.toISOString().slice(0, 10);

const DAY_MS = 86_400_000;
export const dayToDate = (day: string): Date => new Date(`${day}T00:00:00Z`);
export const daysBetween = (from: string, to: string): number =>
  Math.round((dayToDate(to).getTime() - dayToDate(from).getTime()) / DAY_MS);

export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = dayToDate(value);
  return !Number.isNaN(date.getTime()) && utcDay(date) === value;
}

/** Месяц для календаря: номер дня недели первого числа (0 — понедельник) и все дни. */
export function monthDays(month: string): { offset: number; days: string[] } {
  const first = dayToDate(`${month}-01`);
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return {
    offset: (first.getUTCDay() + 6) % 7,
    days: Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`),
  };
}
export function shiftMonth(month: string, by: number): string {
  const first = dayToDate(`${month}-01`);
  return utcDay(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + by, 1))).slice(0, 7);
}
