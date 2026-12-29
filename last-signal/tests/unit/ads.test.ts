import { describe, expect, it } from 'vitest';
import { parsePending, RewardedAds, type AdAdapter, type AdEvent, type PendingReward } from '../../src/platform/ads/controller';
import { noStore, settleOwned } from '../../src/platform/ads/entitlement';
import { noAds } from '../../src/platform/ads/adapters';

/** Служба, которой управляет тест: события приходят, когда он скажет. */
function stand(options: { loads?: boolean | Promise<boolean>; hidden?: boolean; adapter?: AdAdapter } = {}) {
  const saved: (PendingReward | null)[] = [];
  const given: string[] = [];
  let send: (event: AdEvent) => void = () => undefined;
  let shown = 0;
  let id = 0;
  let expire: () => void = () => undefined;
  const adapter: AdAdapter = options.adapter ?? {
    isTest: true,
    privacy: null,
    load: async () => options.loads ?? true,
    show: (_, on) => { shown++; send = on; },
  };
  const ads = new RewardedAds(adapter, {
    createId: () => `ad${id++}`,
    save: async (pending) => void saved.push(pending),
    apply: (pending) => (given.includes(pending.id) ? false : (given.push(pending.id), true)),
    isHidden: () => options.hidden ?? false,
  }, () => new Promise((done) => (expire = done)));
  const settle = () => new Promise((done) => setTimeout(done, 0));
  return { ads, saved, given, send: (e: AdEvent) => send(e), shown: () => shown, expire: () => expire(), settle };
}

describe('награда за рекламу', () => {
  it('досмотрел — одна награда, просьба сохранена до показа и забыта после', async () => {
    const s = stand();
    const answer = s.ads.request('extra_hint', 'p1');
    await s.settle();
    expect(s.saved[0]).toEqual({ id: 'ad0', reward: 'extra_hint', party: 'p1', stage: 'asked' });
    expect(s.given).toEqual([]);
    s.send('reward');
    s.send('reward');
    expect(s.saved.at(-1)).toMatchObject({ id: 'ad0', stage: 'earned' });
    s.send('closed');
    s.send('closed');
    s.send('reward');
    expect(await answer).toBe('rewarded');
    expect(s.given).toEqual(['ad0']);
    expect(s.saved.at(-1)).toBeNull();
  });

  it('закрыл раньше — награды нет, запоздалая награда ничего не меняет', async () => {
    const s = stand();
    const answer = s.ads.request('extra_hint', 'p1');
    await s.settle();
    s.send('closed');
    s.send('reward');
    expect(await answer).toBe('cancelled');
    expect(s.given).toEqual([]);
  });

  it('ролика нет, показ сорвался, служба молчит — игра получает ответ, награды нет', async () => {
    expect(await stand({ loads: false }).ads.request('extra_hint', 'p')).toBe('unavailable');
    expect(await stand({ adapter: noAds }).ads.request('extra_hint', 'p')).toBe('unavailable');
    expect(await stand({ loads: Promise.reject(new Error('сеть')) }).ads.request('extra_hint', 'p')).toBe('unavailable');
    const s = stand();
    const answer = s.ads.request('extra_hint', 'p');
    await s.settle();
    s.send('failed');
    expect(await answer).toBe('failed');
    const slow = stand({ loads: new Promise<boolean>(() => undefined) });
    const late = slow.ads.request('extra_hint', 'p');
    await slow.settle();
    slow.expire();
    expect(await late).toBe('unavailable');
    expect([...s.given, ...slow.given]).toEqual([]);
  });

  it('второе нажатие второй ролик не запускает', async () => {
    const s = stand();
    const first = s.ads.request('extra_hint', 'p');
    expect(await s.ads.request('extra_hint', 'p')).toBe('busy');
    await s.settle();
    expect(await s.ads.request('extra_hint', 'p')).toBe('busy');
    expect(s.shown()).toBe(1);
    s.send('closed');
    await first;
  });

  it('передумал ждать или свернул игру — ролик не начинается', async () => {
    let ready: (ok: boolean) => void = () => undefined;
    const s = stand({ loads: new Promise<boolean>((done) => (ready = done)) });
    const answer = s.ads.request('extra_hint', 'p');
    await s.settle();
    s.ads.cancel();
    ready(true);
    expect(await answer).toBe('cancelled');
    const hidden = stand({ hidden: true });
    expect(await hidden.ads.request('extra_hint', 'p')).toBe('cancelled');
    expect([s.shown(), hidden.shown()]).toEqual([0, 0]);
  });

  it('после остановки игры: заработанное отдают один раз, незаконченное забывают, ролик сам не идёт', async () => {
    const s = stand();
    const earned: PendingReward = { id: 'old', reward: 'extra_hint', party: 'p', stage: 'earned' };
    expect(await s.ads.restore(earned)).toBe(true);
    expect(await s.ads.restore(earned)).toBe(false);
    expect(await s.ads.restore({ ...earned, id: 'new', stage: 'asked' })).toBe(false);
    expect(await s.ads.restore(null)).toBe(false);
    expect([s.given, s.shown()]).toEqual([['old'], 0]);
  });

  it('числу роликов предела нет', async () => {
    const s = stand();
    for (let i = 0; i < 12; i++) {
      const answer = s.ads.request('extra_hint', 'p');
      await s.settle();
      s.send('reward');
      s.send('closed');
      expect(await answer).toBe('rewarded');
    }
    expect(s.given).toHaveLength(12);
  });

  it('испорченная запись о рекламе ничего не даёт', () => {
    for (const junk of [null, 5, {}, { id: 'a', party: 'p', reward: 'gold', stage: 'earned' }, { id: 'a', party: 'p', reward: 'extra_hint', stage: 'x' }, { id: 1, party: 'p', reward: 'extra_hint', stage: 'earned' }]) {
      expect(parsePending(junk)).toBeNull();
    }
  });
});

it('покупка не продаётся и не притворяется, купленное живёт офлайн, возврат его снимает', async () => {
  expect(await noStore.offer()).toBeNull();
  expect(await noStore.buy()).toBe('unavailable');
  expect(settleOwned(false, await noStore.check())).toBe(false);
  expect([settleOwned(true, 'unknown'), settleOwned(true, 'none'), settleOwned(false, 'owned')]).toEqual([true, false, true]);
});
