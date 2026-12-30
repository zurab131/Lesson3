import { describe, expect, it, vi } from 'vitest';
import { LOAD_LIMIT_MS, RewardedAds } from '../../src/canon/ads';
import { AdmobAds, type NativeAds } from '../../src/platform/admob';
import { Session } from '../../src/state/session';
import { losingMoves } from '../helpers';

const MEGA = { kind: 'free', tier: 4, index: 0 } as const;

/** Партия в тупике и телефонная часть рекламы под управлением теста. */
function scene() {
  const session = Session.start(MEGA, 'game-1', () => 0);
  for (const m of losingMoves(MEGA)) session.dispatch(m === 'add' ? { type: 'add' } : { type: 'pair', a: m[0], b: m[1] });
  const phone = { loaded: (() => {}) as (ok: boolean) => void, ended: (() => {}) as (event: 'rewarded' | 'closed' | 'failed') => void, reward: () => {}, consent: (() => {}) as (open: boolean) => void, removed: 0, hidden: false };
  const native = {
    load: vi.fn(() => new Promise<{ loaded: boolean }>((done) => (phone.loaded = (loaded) => done({ loaded })))),
    show: vi.fn(() => new Promise<{ event: 'rewarded' | 'closed' | 'failed' }>((done) => (phone.ended = (event) => done({ event })))),
    privacyOptions: vi.fn(async () => undefined),
    addListener: async (event: 'reward' | 'consent', heard: (data: { open?: boolean }) => void) => {
      if (event === 'reward') phone.reward = () => heard({});
      else phone.consent = (open) => heard({ open });
      return { remove: async () => void phone.removed++ };
    },
  } satisfies NativeAds;
  const admob = new AdmobAds(native, () => phone.hidden);
  const ads = new RewardedAds(admob);
  const ask = () => ads.request('continue_game', () => void session.redeem('continue_game', 'op-1'));
  return { session, phone, native, admob, ads, ask };
}
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe('AdMob под общим слоем серии', () => {
  it('награда одна: событие, повтор события и ответ на показ', async () => {
    const s = scene();
    const answer = s.ask();
    s.phone.loaded(true);
    await tick();
    expect(s.ads.state).toBe('showing');
    s.phone.reward();
    s.phone.reward();
    expect(s.session.game.extra, 'награда не ждёт закрытия').toBe(1);
    s.phone.ended('rewarded');
    expect(await answer).toBe('rewarded');
    await tick();
    expect([s.session.game.extra, s.phone.removed]).toEqual([1, 2]);
  });

  it('награда не теряется, если само событие не дошло', async () => {
    const s = scene();
    const answer = s.ask();
    s.phone.loaded(true);
    await tick();
    s.phone.ended('rewarded');
    expect([await answer, s.session.game.extra]).toEqual(['rewarded', 1]);
  });

  it('закрыта, ошибка, нет ролика: награды нет', async () => {
    for (const [event, result] of [['closed', 'cancelled'], ['failed', 'failed']] as const) {
      const s = scene();
      const answer = s.ask();
      s.phone.loaded(true);
      await tick();
      s.phone.ended(event);
      expect([await answer, s.session.game.extra]).toEqual([result, 0]);
    }
    const s = scene();
    const answer = s.ask();
    s.phone.loaded(false);
    expect([await answer, s.native.show.mock.calls.length, s.session.status]).toEqual(['unavailable', 0, 'stuck']);
  });

  it('игрок не стал ждать, свернул игру или ждал слишком долго: ролик не начинается', async () => {
    const left = scene();
    const answer = left.ask();
    left.ads.stopWaiting();
    left.phone.loaded(true);
    await tick();
    expect([await answer, left.native.show.mock.calls.length]).toEqual(['cancelled', 0]);
    const hidden = scene();
    const second = hidden.ask();
    hidden.phone.hidden = true;
    hidden.phone.loaded(true);
    expect([await second, hidden.native.show.mock.calls.length]).toEqual(['cancelled', 0]);
    vi.useFakeTimers();
    const late = scene();
    const third = late.ask();
    vi.advanceTimersByTime(LOAD_LIMIT_MS);
    late.phone.loaded(true);
    expect([await third, late.native.show.mock.calls.length]).toEqual(['unavailable', 0]);
    await tick();
    expect(late.native.show).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('пока открыт вопрос о согласии, время ожидания стоит', async () => {
    vi.useFakeTimers();
    const s = scene();
    const answer = s.ask();
    s.phone.consent(true);
    vi.advanceTimersByTime(LOAD_LIMIT_MS * 10);
    s.phone.consent(false);
    s.phone.loaded(true);
    await tick();
    expect(s.native.show).toHaveBeenCalledTimes(1);
    s.phone.ended('rewarded');
    expect(await answer).toBe('rewarded');
    vi.useRealTimers();
  });

  it('начатый ролик отменой не прерывается', async () => {
    const s = scene();
    const answer = s.ask();
    s.phone.loaded(true);
    await tick();
    s.ads.stopWaiting();
    expect(s.ads.state).toBe('showing');
    s.phone.ended('rewarded');
    expect(await answer).toBe('rewarded');
  });

  it('награда с тем же номером партии второй раз не достаётся', () => {
    const { session } = scene();
    expect([session.redeem('continue_game', 'a'), session.redeem('continue_game', 'a'), session.game.extra]).toEqual([true, false, 1]);
  });
});
