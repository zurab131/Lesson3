import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export interface Lifecycle {
  onHide(handler: () => void): void;
  onShow(handler: () => void): void;
  onBack(handler: () => void): void;
  minimize(): void;
}

export const deviceLifecycle: Lifecycle = {
  onHide(handler) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') handler();
    });
    if (Capacitor.isNativePlatform()) void App.addListener('pause', handler);
  },
  onShow(handler) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') handler();
    });
    window.addEventListener('online', handler);
  },
  onBack(handler) {
    if (Capacitor.isNativePlatform()) void App.addListener('backButton', handler);
    else window.addEventListener('keydown', (e) => e.key === 'Escape' && handler());
  },
  minimize() {
    if (Capacitor.isNativePlatform()) void App.minimizeApp();
  },
};
