import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { AdAdapter, AdEvents, Placement } from '../canon/ads';

/** Android-часть лежит в `android/app/src/admob`: Google Mobile Ads и согласие UMP. */
export interface NativeAds {
  load(options: { reward: Placement }): Promise<{ loaded: boolean }>;
  show(options: { reward: Placement }): Promise<{ event: 'rewarded' | 'closed' | 'failed' }>;
  privacyOptions(): Promise<void>;
  addListener(event: 'reward' | 'consent', heard: (data: { open?: boolean }) => void): Promise<PluginListenerHandle>;
}

/** Настоящая реклама под общий слой серии. Время ожидания, «Не ждать» и единственность награды держит он. */
export class AdmobAds implements AdAdapter {
  constructor(
    private readonly native: NativeAds = registerPlugin<NativeAds>('RewardedAds'),
    private readonly isHidden: () => boolean = () => document.visibilityState === 'hidden',
  ) {}

  show(placement: Placement, on: AdEvents): void {
    void this.run(placement, on).catch(() => on.failed());
  }

  privacy(): void {
    void this.native.privacyOptions().catch(() => undefined);
  }

  private async run(reward: Placement, on: AdEvents): Promise<void> {
    const heard = [
      // Награда приходит сразу, как её подтвердил SDK, а ответ на показ — когда ролик закрыт.
      this.native.addListener('reward', () => on.rewarded()),
      this.native.addListener('consent', ({ open }) => on.consent(open === true)),
    ];
    try {
      const { loaded } = await this.native.load({ reward }).catch(() => ({ loaded: false }));
      if (!loaded) return on.unavailable();
      if (this.isHidden()) return on.closed();
      on.ready();
      if (!on.showing()) return;
      const { event } = await this.native.show({ reward });
      // Повтор общий слой пропустит, зато награда не потеряется, если первое событие не дошло.
      if (event === 'rewarded') on.rewarded();
      if (event === 'failed') on.failed();
      else on.closed();
    } finally {
      for (const wait of heard) void wait.then((handle) => handle.remove()).catch(() => undefined);
    }
  }
}
