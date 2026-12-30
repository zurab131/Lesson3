import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { LOAD_LIMIT_MS, type AdAdapter, type AdEvents, type Placement } from '../canon/ads';

/** Android-часть лежит в `android/app/src/admob`: Google Mobile Ads и согласие UMP. */
export interface NativeAds {
  load(options: { reward: Placement }): Promise<{ loaded: boolean }>;
  show(options: { reward: Placement }): Promise<{ event: 'rewarded' | 'closed' | 'failed' }>;
  privacyOptions(): Promise<void>;
  addListener(event: 'reward', heard: () => void): Promise<PluginListenerHandle>;
}

/** Настоящая реклама под общий слой серии. Ролик, которого игрок уже не ждёт, не начинается. */
export class AdmobAds implements AdAdapter {
  private turn = 0;
  private stop: (() => void) | null = null;

  constructor(
    private readonly native: NativeAds = registerPlugin<NativeAds>('RewardedAds'),
    private readonly isHidden: () => boolean = () => document.visibilityState === 'hidden',
    private readonly now: () => number = () => performance.now(),
  ) {}

  show(placement: Placement, on: AdEvents): void {
    const turn = ++this.turn;
    const began = this.now();
    this.stop = () => {
      this.turn++;
      this.stop = null;
      on.closed();
    };
    void this.native.load({ reward: placement }).then(({ loaded }) => loaded, () => false).then((loaded) => {
      if (turn !== this.turn) return;
      this.stop = null;
      // Общий слой к этому времени уже ответил «рекламы нет».
      if (!loaded || this.now() - began >= LOAD_LIMIT_MS) return on.unavailable();
      if (this.isHidden()) return on.closed();
      on.ready();
      on.showing();
      this.play(placement, on);
    });
  }

  /** Игрок не стал ждать загрузку. Начатый ролик так не прервать: его закрывает сама служба. */
  cancel(): void {
    this.stop?.();
  }

  privacy(): void {
    void this.native.privacyOptions().catch(() => undefined);
  }

  private play(reward: Placement, on: AdEvents): void {
    // Награда приходит сразу, как её подтвердил SDK, а ответ на показ — когда ролик закрыт.
    // Повтор общий слой пропустит, зато награда не потеряется, если первое событие не дошло.
    const heard = this.native.addListener('reward', () => on.rewarded());
    const forget = () => void heard.then((handle) => handle.remove(), () => undefined);
    void this.native.show({ reward }).finally(forget).then(({ event }) => {
      if (event === 'rewarded') on.rewarded();
      if (event === 'failed') on.failed();
      else on.closed();
    }, () => on.failed());
  }
}
