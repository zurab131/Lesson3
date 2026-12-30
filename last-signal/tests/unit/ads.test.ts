import { describe, expect, it, vi } from 'vitest';
import { chooseAds, LOAD_LIMIT_MS, noAds, RewardedAds, TEST_OUTCOMES, testAds, type TestOutcome } from '../../src/canon/ads';
import { noStore } from '../../src/canon/entitlement';
import { AdmobAds, type NativeAds } from '../../src/platform/admob';
import { Session } from '../../src/state/session';

type End = 'rewarded' | 'closed' | 'failed';

/** Партия без советов и телефонная часть рекламы, которой управляет тест. */
function scene() {
  const session = Session.start({ kind: 'level', index: 0 }, 'party', () => 0);
  session.resume();
  while (session.useHint());
  const phone = { loaded: (_: boolean) => {}, ended: (_: End) => {}, reward: () => {}, consent: (_: boolean) => {}, removed: 0, hidden: false, order: 0 };
  const native = {
    load: vi.fn(() => new Promise<{ loaded: boolean }>((done) => (phone.loaded = (loaded) => done({ loaded })))),
    show: vi.fn(() => new Promise<{ event: End }>((done) => (phone.ended = (event) => done({ event })))),
    privacyOptions: vi.fn(async () => undefined),
    addListener: async (event: 'reward' | 'consent', heard: (data: { open?: boolean }) => void) => {
      if (event === 'reward') phone.reward = () => heard({});
      else phone.consent = (open) => heard({ open });
      return { remove: async () => void phone.removed++ };
    },
  } satisfies NativeAds;
  const admob = new AdmobAds(native, () => phone.hidden);
  const ads = new RewardedAds(admob);
  const ask = () => {
    const id = `ad${phone.order++}`;
    return ads.request('extra_hint', () => void session.grantHint(id));
  };
  return { session, phone, native, admob, ads, ask };
}
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe('AdMob под общим слоем серии', () => {
  it('награда одна: событие, повтор события, ответ на показ и запоздалое событие', async () => {
    const s = scene();
    const answer = s.ask();
    s.phone.loaded(true);
    await tick();
    expect([s.ads.state, s.session.hintsLeft]).toEqual(['showing', 0]);
    s.phone.reward();
    s.phone.reward();
    expect(s.session.hintsLeft, 'награда не ждёт закрытия').toBe(1);
    s.phone.ended('rewarded');
    expect(await answer).toBe('rewarded');
    s.phone.reward();
    await tick();
    expect([s.session.hintsLeft, s.phone.removed]).toEqual([1, 2]);
  });

  it('награда не теряется, если само событие не дошло', async () => {
    const s = scene();
    const answer = s.ask();
    s.phone.loaded(true);
    await tick();
    s.phone.ended('rewarded');
    expect([await answer, s.session.hintsLeft]).toEqual(['rewarded', 1]);
  });

  it('закрыта, ошибка, нет ролика, сбой загрузки: награды нет, поздняя награда ничего не меняет', async () => {
    for (const [event, result] of [['closed', 'cancelled'], ['failed', 'failed']] as const) {
      const s = scene();
      const answer = s.ask();
      s.phone.loaded(true);
      await tick();
      s.phone.ended(event);
      expect(await answer).toBe(result);
      s.phone.reward();
      expect(s.session.hintsLeft).toBe(0);
    }
    const s = scene();
    const answer = s.ask();
    s.phone.loaded(false);
    expect([await answer, s.native.show.mock.calls.length]).toEqual(['unavailable', 0]);
    const broken = scene();
    broken.native.load.mockRejectedValueOnce(new Error('сеть'));
    expect([await broken.ask(), broken.session.hintsLeft]).toEqual(['unavailable', 0]);
  });

  it('служба молчит: через положенное время игра отпускает, поздний ролик не начинается', async () => {
    vi.useFakeTimers();
    const s = scene();
    const answer = s.ask();
    vi.advanceTimersByTime(LOAD_LIMIT_MS);
    expect(await answer).toBe('unavailable');
    vi.useRealTimers();
    s.phone.loaded(true);
    await tick();
    expect([s.native.show.mock.calls.length, s.session.hintsLeft]).toEqual([0, 0]);
  });

  it('игрок не стал ждать или свернул игру: ролик не начинается; начатый отменой не прервать', async () => {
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
    const started = scene();
    const third = started.ask();
    started.phone.loaded(true);
    await tick();
    started.ads.stopWaiting();
    expect(started.ads.state).toBe('showing');
    started.phone.ended('rewarded');
    expect(await third).toBe('rewarded');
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

  it('второе нажатие второй ролик не запускает; числу роликов предела нет', async () => {
    const s = scene();
    for (let i = 0; i < 12; i++) {
      const answer = s.ask();
      expect(await s.ask()).toBe('busy');
      s.phone.loaded(true);
      await tick();
      s.phone.reward();
      s.phone.ended('rewarded');
      expect(await answer).toBe('rewarded');
      expect([s.session.useHint(), s.session.useHint()]).toEqual([true, false]);
    }
    expect([s.native.show.mock.calls.length, s.session.hints]).toEqual([12, 15]);
  });
});

it('пробное окно: награда только за досмотр; в магазинной сборке без AdMob его нет', async () => {
  const results = ['rewarded', 'cancelled', 'unavailable', 'unavailable', 'failed', 'cancelled'];
  for (const [i, outcome] of TEST_OUTCOMES.entries()) {
    const given = vi.fn();
    const ads = new RewardedAds(chooseAds(true, testAds((_, answer: (o: TestOutcome) => void) => answer(outcome))));
    expect(await ads.request('extra_hint', given)).toBe(results[i]);
    expect(given).toHaveBeenCalledTimes(outcome === 'rewarded' ? 1 : 0);
  }
  const ask = vi.fn();
  const shop = chooseAds(false, testAds(ask));
  expect(shop).toBe(noAds);
  expect(await new RewardedAds(shop).request('extra_hint', ask)).toBe('unavailable');
  expect(ask).not.toHaveBeenCalled();
});

it('покупка не продаётся и не притворяется', () => expect(noStore).toEqual({ adFree: false, offer: null }));
