import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chooseAds, LOAD_LIMIT_MS, noAds, RewardedAds, TEST_OUTCOMES, testAds, type AdEvents, type AdResult } from '../../src/canon/ads';
import { noStore } from '../../src/canon/entitlement';
import { heartsLeft, hintsLeft, isPossible, mustChoose } from '../../src/canon/rules';

/** Ролик, который ведёт себя так, как скажет тест. */
function rig() {
  let on!: AdEvents;
  const show = vi.fn((_: unknown, events: AdEvents) => void (on = events));
  const ads = new RewardedAds({ show });
  const prize = vi.fn();
  return { ads, prize, show, get on() { return on; }, ask: () => ads.request('continue_game', prize) };
}
const settled = async (wait: Promise<AdResult>) => {
  let answer: AdResult | null = null;
  void wait.then((result) => (answer = result));
  for (let i = 0; i < 5; i++) await Promise.resolve();
  return answer;
};

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('правила серии', () => {
  it('выбор начинается с третьей ошибки и не кончается никогда', () => {
    for (let mistakes = 0; mistakes < 50; mistakes++) {
      const extra = Math.max(0, mistakes - 3);
      expect(mustChoose(mistakes, extra)).toBe(mistakes >= 3);
      expect(mustChoose(mistakes, extra + 1)).toBe(false);
      expect(heartsLeft(mistakes, extra + 1)).toBeGreaterThan(0);
    }
    expect([0, 1, 2, 3, 4].map((n) => hintsLeft(n, 0))).toEqual([3, 2, 1, 0, 0]);
    expect(hintsLeft(3, 1)).toBe(1);
  });

  it('прощений столько, сколько было остановок, или на одно меньше', () => {
    const possible = (mistakes: number) => [0, 1, 2, 3, 4, 5, 6].filter((extra) => isPossible(mistakes, extra));
    expect([0, 2, 3, 4, 7].map(possible)).toEqual([[0], [0], [0, 1], [1, 2], [4, 5]]);
  });
});

describe('добровольная реклама', () => {
  it('награда один раз, сразу по подтверждению; ответ — после закрытия', async () => {
    const r = rig();
    const wait = r.ask();
    expect(r.ads.state).toBe('loading');
    r.on.ready();
    r.on.showing();
    expect(r.ads.state).toBe('showing');
    r.on.rewarded();
    r.on.rewarded();
    expect(r.prize).toHaveBeenCalledTimes(1);
    expect(await settled(wait)).toBeNull();
    r.on.closed();
    r.on.closed();
    r.on.failed();
    expect(await wait).toBe('rewarded');
  });

  it.each([['closed', 'cancelled'], ['unavailable', 'unavailable'], ['failed', 'failed']] as const)('%s: награды нет, запоздалая тоже не считается', async (event, result) => {
    const r = rig();
    const wait = r.ask();
    r.on[event]();
    r.on.rewarded();
    expect(await wait).toBe(result);
    expect(r.prize).not.toHaveBeenCalled();
  });

  it('событие прошлого ролика не трогает новый', async () => {
    const r = rig();
    const first = r.ask();
    const late = r.on;
    late.closed();
    await first;
    const second = r.ask();
    late.rewarded();
    late.closed();
    expect(r.prize).not.toHaveBeenCalled();
    expect(await settled(second)).toBeNull();
    r.on.rewarded();
    r.on.closed();
    expect(await second).toBe('rewarded');
    expect(r.prize).toHaveBeenCalledTimes(1);
  });

  it('второй запрос, пока идёт первый, ролика не открывает', async () => {
    const r = rig();
    const first = r.ask();
    expect(await r.ask()).toBe('busy');
    expect(r.show).toHaveBeenCalledTimes(1);
    r.on.closed();
    expect(await first).toBe('cancelled');
  });

  it('молчащая сеть не вешает игру, а начатый ролик время не обрывает', async () => {
    const silent = rig();
    const wait = silent.ask();
    vi.advanceTimersByTime(LOAD_LIMIT_MS - 1);
    expect(await settled(wait)).toBeNull();
    vi.advanceTimersByTime(1);
    expect(await wait).toBe('unavailable');
    const long = rig();
    const video = long.ask();
    long.on.showing();
    vi.advanceTimersByTime(LOAD_LIMIT_MS * 10);
    expect(await settled(video)).toBeNull();
    long.on.rewarded();
    long.on.closed();
    expect(await video).toBe('rewarded');
  });

  it('ролик, который загрузился слишком поздно, не начинается', async () => {
    const r = rig();
    const wait = r.ask();
    vi.advanceTimersByTime(LOAD_LIMIT_MS);
    expect(await wait).toBe('unavailable');
    r.on.ready();
    expect(r.on.showing()).toBe(false);
    expect(r.ads.state).toBe('unavailable');
    const next = r.ask();
    expect(r.on.showing(), 'новый запрос живой').toBe(true);
    r.on.closed();
    await next;
  });

  it('«Не ждать» отпускает сразу, начатый ролик не прерывает', async () => {
    const r = rig();
    r.ads.stopWaiting();
    const wait = r.ask();
    r.on.ready();
    r.ads.stopWaiting();
    expect(await wait).toBe('cancelled');
    expect(r.on.showing()).toBe(false);
    const video = r.ask();
    expect(r.on.showing()).toBe(true);
    r.ads.stopWaiting();
    expect(await settled(video)).toBeNull();
    r.on.rewarded();
    r.on.closed();
    expect(await video).toBe('rewarded');
    expect(r.prize).toHaveBeenCalledTimes(1);
  });

  it('пока открыто окно согласия, время не идёт; после него отсчёт сначала', async () => {
    const r = rig();
    const wait = r.ask();
    vi.advanceTimersByTime(LOAD_LIMIT_MS - 1);
    r.on.consent(true);
    vi.advanceTimersByTime(LOAD_LIMIT_MS * 10);
    expect(await settled(wait)).toBeNull();
    r.on.consent(false);
    vi.advanceTimersByTime(LOAD_LIMIT_MS - 1);
    expect(await settled(wait)).toBeNull();
    vi.advanceTimersByTime(1);
    expect(await wait).toBe('unavailable');
    r.on.consent(false);
    expect(r.on.showing()).toBe(false);
  });

  it('поломка адаптера — не поломка игры', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const ads = new RewardedAds({ show: () => { throw new Error('нет сервисов'); } });
    expect(await ads.request('extra_hint', () => expect.unreachable())).toBe('failed');
    expect(await ads.request('extra_hint', () => expect.unreachable()), 'следующий запрос снова возможен').toBe('failed');
  });

  it('тестовое окно: награду даёт только один исход из пяти', async () => {
    const results: [AdResult, number][] = [];
    for (const outcome of TEST_OUTCOMES) {
      const prize = vi.fn();
      const ads = new RewardedAds(testAds((_, answer) => { answer(outcome); answer('rewarded'); }));
      results.push([await ads.request('extra_hint', prize), prize.mock.calls.length]);
    }
    expect(results).toEqual([['rewarded', 1], ['cancelled', 0], ['unavailable', 0], ['unavailable', 0], ['failed', 0], ['cancelled', 0]]);
  });

  it('в магазинной сборке тестового окна нет, купить нельзя', async () => {
    const test = testAds(() => expect.unreachable());
    expect(chooseAds(false, test)).toBe(noAds);
    expect(chooseAds(true, test)).toBe(test);
    expect(await new RewardedAds(chooseAds(false, test)).request('continue_game', () => expect.unreachable())).toBe('unavailable');
    expect(noStore.adFree).toBe(false);
  });
});
