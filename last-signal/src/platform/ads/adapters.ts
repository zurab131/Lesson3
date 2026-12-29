import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { AdAdapter, AdEvent, Reward } from './controller';

/** Пробное окно вместо ролика: сети нет, денег нет, на экране так и написано. open рисует сама игра. */
export const offlineAds = (open: (reward: Reward, on: (event: AdEvent) => void) => void): AdAdapter => ({
  isTest: true,
  load: async () => true,
  show: open,
  privacy: null,
});

/** Рекламы нет вовсе: телефон без служб Google, браузер, сборка без рекламы. Игра при этом полная. */
export const noAds: AdAdapter = {
  isTest: false,
  load: async () => false,
  show: (_, on) => on('failed'),
  privacy: null,
};

/** Android-часть лежит в `android/app/src/admob`: Google Mobile Ads и согласие UMP. */
const Native = registerPlugin<{
  load(options: { reward: Reward }): Promise<{ loaded: boolean }>;
  show(options: { reward: Reward }): Promise<{ event: 'rewarded' | 'closed' | 'failed' }>;
  privacyOptions(): Promise<void>;
  addListener(event: 'reward', heard: () => void): Promise<PluginListenerHandle>;
}>('RewardedAds');

export const admobAds: AdAdapter = {
  isTest: false,
  load: (reward) => Native.load({ reward }).then((r) => r.loaded, () => false),
  show: (reward, on) => {
    // Награда приходит сразу, как её подтвердил SDK, а ответ на показ — когда ролик закрыт.
    // Второе «reward» controller пропустит, зато награда не потеряется, если первое событие не дошло.
    const heard = Native.addListener('reward', () => on('reward'));
    const forget = () => void heard.then((handle) => handle.remove(), () => undefined);
    Native.show({ reward }).finally(forget).then(({ event }) => {
      if (event === 'rewarded') on('reward');
      on(event === 'failed' ? 'failed' : 'closed');
    }, () => on('failed'));
  },
  privacy: () => Native.privacyOptions().catch(() => undefined),
};
