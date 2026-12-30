import { describe, expect, it, vi } from 'vitest';
import { LOAD_LIMIT_MS, parsePending, RewardedAds, type AdAdapter, type AdEvent, type PendingReward } from '../../src/platform/ads/controller';
import { admobAds, noAds } from '../../src/platform/ads/adapters';
import { noStore } from '../../src/platform/ads/entitlement';
import { Session } from '../../src/state/session';
import { losingMoves } from '../helpers';

const MEGA = { kind: 'free', tier: 4, index: 0 } as const;
const LOSING = losingMoves(MEGA);

/** Партия в тупике, рекламная служба под управлением теста и память телефона. */
function scene(load: () => Promise<boolean> = async () => true) {
  const session = Session.start(MEGA, 'game-1', () => 0);
  for (const m of LOSING) session.dispatch(m === 'add' ? { type: 'add' } : { type: 'pair', a: m[0], b: m[1] });
  let ids = 0;
  const memory: { ad: PendingReward | null; saved: (PendingReward | null)[]; hidden: boolean } = { ad: null, saved: [], hidden: false };
  let tell: (event: AdEvent) => void = () => undefined;
  let shows = 0;
  let timeout = () => {};
  const adapter: AdAdapter = { isTest: true, load, show: (_, on) => { shows++; tell = on; }, privacy: null };
  const host = {
    createId: () => `op-${++ids}`,
    save: async (p: PendingReward | null) => { memory.ad = p; memory.saved.push(p); },
    apply: ({ id, party, reward }: PendingReward) => party === session.id && session.redeem(reward, id),
    isHidden: () => memory.hidden,
  };
  const ads = new RewardedAds(adapter, host, (ms) => new Promise((done) => { if (ms === LOAD_LIMIT_MS) timeout = done; }));
  return { session, memory, ads, host, adapter, tell: (e: AdEvent) => tell(e), shows: () => shows, expire: () => timeout() };
}
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe('реклама за награду', () => {
  it('просьба записана до показа, награда одна при любых повторах, запись потом стёрта', async () => {
    const s = scene();
    const answer = s.ads.request('continue_game', 'game-1');
    await tick();
    expect(s.ads.state).toBe('showing');
    expect(s.memory.ad).toEqual({ id: 'op-1', reward: 'continue_game', party: 'game-1', stage: 'asked' });
    s.tell('reward');
    s.tell('reward');
    s.tell('closed');
    s.tell('reward');
    s.tell('closed');
    expect(await answer).toBe('rewarded');
    expect([s.session.game.extra, s.memory.ad]).toEqual([1, null]);
  });

  it('закрыта раньше, ошибка показа, нет рекламы, нет сети, вечная загрузка: награды нет', async () => {
    for (const [event, outcome] of [['closed', 'cancelled'], ['failed', 'failed']] as const) {
      const s = scene();
      const answer = s.ads.request('continue_game', 'game-1');
      await tick();
      s.tell(event);
      s.tell('reward');
      expect([await answer, s.session.game.extra, s.memory.ad]).toEqual([outcome, 0, null]);
    }
    for (const load of [async () => false, () => Promise.reject(new Error('нет сети'))]) {
      const s = scene(load);
      expect([await s.ads.request('continue_game', 'game-1'), s.shows(), s.session.status]).toEqual(['unavailable', 0, 'stuck']);
    }
    const slow = scene(() => new Promise(() => undefined));
    const answer = slow.ads.request('continue_game', 'game-1');
    await tick();
    slow.expire();
    expect([await answer, slow.shows()]).toEqual(['unavailable', 0]);
  });

  it('второе нажатие второго ролика не запускает', async () => {
    const s = scene();
    const first = s.ads.request('continue_game', 'game-1');
    expect(await s.ads.request('continue_game', 'game-1')).toBe('busy');
    await tick();
    expect(await s.ads.request('extra_hint', 'game-1')).toBe('busy');
    s.tell('closed');
    await first;
    expect(s.shows()).toBe(1);
  });

  it('игрок не стал ждать или свернул игру: ролик не начнётся', async () => {
    let loaded: (ok: boolean) => void = () => undefined;
    const s = scene(() => new Promise((done) => (loaded = done)));
    const answer = s.ads.request('continue_game', 'game-1');
    await tick();
    s.ads.cancel();
    loaded(true);
    expect([await answer, s.shows(), s.memory.ad]).toEqual(['cancelled', 0, null]);
    const h = scene();
    h.memory.hidden = true;
    expect([await h.ads.request('continue_game', 'game-1'), h.shows()]).toEqual(['cancelled', 0]);
  });

  it('перезапуск: заработанная награда выдаётся один раз, незаработанная и чужая — нет, ролик не включается', async () => {
    const s = scene();
    const earned: PendingReward = { id: 'op-9', reward: 'continue_game', party: 'game-1', stage: 'earned' };
    expect(await s.ads.restore({ ...earned, stage: 'asked' })).toBe(false);
    expect(await s.ads.restore({ ...earned, party: 'game-0' })).toBe(false);
    expect(await s.ads.restore(earned)).toBe(true);
    expect(await s.ads.restore(earned)).toBe(false);
    expect([s.session.game.extra, s.shows(), s.memory.ad]).toEqual([1, 0, null]);
  });

  it('поздний ответ от прошлой партии новой партии не достаётся', async () => {
    const s = scene();
    void s.ads.request('continue_game', 'game-0');
    await tick();
    s.tell('reward');
    expect(s.session.game.extra).toBe(0);
  });

  it('испорченная запись о рекламе равна пустой', () => {
    for (const junk of [null, 1, {}, { id: 'a', party: 'b', reward: 'coins', stage: 'earned' }, { id: 'a', party: 'b', reward: 'extra_hint', stage: 'x' }]) expect(parsePending(junk)).toBeNull();
  });

  it('в магазинной сборке нет ни пробного окна, ни покупки', async () => {
    expect([noAds.isTest, admobAds.isTest, await noAds.load('extra_hint')]).toEqual([false, false, false]);
    const on = vi.fn();
    noAds.show('extra_hint', on);
    expect(on.mock.calls).toEqual([['failed']]);
    expect([await noStore.offer(), await noStore.buy()]).toEqual([null, 'unavailable']);
  });
});
