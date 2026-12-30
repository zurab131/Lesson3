import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { AdAdapter, AdEvents, Placement } from '../canon/ads';

/** Android-часть лежит в `android/app/src/admob`: Google Mobile Ads и согласие UMP. */
export interface NativeAds {
  load(options: { reward: Placement }): Promise<{ loaded: boolean }>;
  show(options: { reward: Placement }): Promise<{ event: 'rewarded' | 'closed' | 'failed' }>;
  privacyOptions(): Promise<void>;
  addListener(event: 'reward' | 'consent', heard: (data: { open?: boolean }) => void): Promise<PluginListenerHandle>;
}

/** Настоящая реклама под общий слой серии. Ролик, которого игрок уже не ждёт, не начинается. */
export class AdmobAds implements AdAdapter {
  constructor(
    private readonly native: NativeAds = registerPlugin<NativeAds>('RewardedAds'),
    private readonly isHidden: () => boolean = () => document.visibilityState === 'hidden',
  ) {}

  show(reward: Placement, on: AdEvents): void {
    void this.run(reward, on).catch(() => on.failed());
  }

  privacy(): void {
    void this.native.privacyOptions().catch(() => undefined);
  }

  private async run(reward: Placement, on: AdEvents): Promise<void> {
    const consent = await this.native.addListener('consent', ({ open }) => on.consent(open === true));
    const loaded = await this.native.load({ reward }).then((answer) => answer.loaded, () => false).finally(() => void consent.remove());
    if (!loaded) return on.unavailable();
    on.ready();
    // Игру свернули, пока ролик грузился: он не начинается.
    if (this.isHidden()) return on.closed();
    if (!on.showing()) return;
    // Награда приходит сразу, как её подтвердил SDK, а ответ на показ — когда ролик закрыт.
    // Повтор общий слой пропустит, зато награда не потеряется, если первое событие не дошло.
    const heard = await this.native.addListener('reward', () => on.rewarded());
    const { event } = await this.native.show({ reward }).finally(() => void heard.remove());
    if (event === 'rewarded') on.rewarded();
    if (event === 'failed') on.failed();
    else on.closed();
  }
}
