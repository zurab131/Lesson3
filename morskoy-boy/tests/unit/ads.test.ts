import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LOAD_LIMIT_MS, RewardedAds } from '../../src/canon/ads';
import { AdmobAds, type NativeAds } from '../../src/platform/admob';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Подставная Android-часть: ответы приходят, когда скажет тест. */
function phone(hidden = false) {
  const heard: Record<string, ((data: { open?: boolean }) => void) | undefined> = {};
  let load: (loaded: boolean) => void = () => undefined;
  let show: (event: 'rewarded' | 'closed' | 'failed') => void = () => undefined;
  const shows = vi.fn();
  const native: NativeAds = {
    load: () => new Promise((done) => (load = (loaded) => done({ loaded }))),
    show: () => (shows(), new Promise((done) => (show = (event) => done({ event })))),
    privacyOptions: async () => undefined,
    addListener: async (event, run) => {
      heard[event] = run;
      return { remove: async () => void delete heard[event] };
    },
  };
  const ads = new RewardedAds(new AdmobAds(native, () => hidden));
  const reward = vi.fn();
  const settle = () => vi.advanceTimersByTimeAsync(0);
  return { ads, reward, shows, settle, heard, load: (ok: boolean) => (load(ok), settle()), show: (e: 'rewarded' | 'closed' | 'failed') => (show(e), settle()) };
}
async function asked(hidden = false) {
  const p = phone(hidden);
  const answer = p.ads.request('extra_hint', p.reward);
  await p.settle();
  return { ...p, answer };
}

it('награда одна: событие награды и ответ о показе не складываются', async () => {
  const p = await asked();
  await p.load(true);
  p.heard.reward!({});
  p.heard.reward!({});
  expect(p.reward).toHaveBeenCalledTimes(1);
  await p.show('rewarded');
  expect([await p.answer, p.reward.mock.calls.length]).toEqual(['rewarded', 1]);
});

it('закрыл раньше, ошибка показа, рекламы нет — без награды', async () => {
  for (const [event, result] of [['closed', 'cancelled'], ['failed', 'failed']] as const) {
    const p = await asked();
    await p.load(true);
    await p.show(event);
    expect([await p.answer, p.reward.mock.calls.length]).toEqual([result, 0]);
  }
  const p = await asked();
  await p.load(false);
  expect([await p.answer, p.shows.mock.calls.length]).toEqual(['unavailable', 0]);
});

it('ролик, которого уже не ждут, не начинается: «Не ждать», 15 секунд, игру свернули', async () => {
  const bored = await asked();
  bored.ads.stopWaiting();
  await bored.load(true);
  expect([await bored.answer, bored.shows.mock.calls.length]).toEqual(['cancelled', 0]);

  const late = await asked();
  await vi.advanceTimersByTimeAsync(LOAD_LIMIT_MS);
  await late.load(true);
  expect([await late.answer, late.shows.mock.calls.length]).toEqual(['unavailable', 0]);

  const away = await asked(true);
  await away.load(true);
  expect([await away.answer, away.shows.mock.calls.length]).toEqual(['cancelled', 0]);
});

it('пока открыт вопрос о согласии, время загрузки не идёт', async () => {
  const p = await asked();
  p.heard.consent!({ open: true });
  await vi.advanceTimersByTimeAsync(LOAD_LIMIT_MS * 4);
  p.heard.consent!({ open: false });
  await p.load(true);
  await p.show('rewarded');
  expect([await p.answer, p.reward.mock.calls.length]).toEqual(['rewarded', 1]);
});
