import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';

/** Своя часть для Android: `FramePlugin.java`. */
export const Frame = registerPlugin<{
  setColor(options: { color: string; dark: boolean }): Promise<void>;
  ready(): Promise<void>;
}>('Frame');

export interface Lifecycle {
  onHide(handler: () => void): void;
  onBack(handler: () => void): void;
  /** Первый экран нарисован, системную заставку можно убрать. */
  ready(): void;
  /** Свернуть игру, как кнопка «Домой». Партия к этому времени сохранена. */
  minimize(): void;
}

export const deviceLifecycle: Lifecycle = {
  onHide(handler) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') handler();
    });
    if (Capacitor.isNativePlatform()) void App.addListener('pause', handler);
  },
  onBack(handler) {
    if (Capacitor.isNativePlatform()) void App.addListener('backButton', handler);
    else window.addEventListener('keydown', (e) => e.key === 'Escape' && handler());
  },
  ready() {
    if (Capacitor.isNativePlatform()) Frame.ready().catch(() => undefined);
  },
  minimize() {
    if (Capacitor.isNativePlatform()) void App.minimizeApp();
  },
};
