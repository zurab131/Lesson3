import './ui/styles.css';
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import type { Catalog } from './library/catalog';
import games from './library/catalog.json';
import { DeviceFeedback } from './platform/feedback';
import { deviceLifecycle } from './platform/lifecycle';
import { deviceStore } from './platform/storage';
import { UgadaySlovoApp } from './ui/app';

/** Метка партии. */
function randomId(): string {
  const parts = crypto.getRandomValues(new Uint32Array(3));
  return Array.from(parts, (n) => n.toString(36)).join('-');
}

const Frame = registerPlugin<{ setColor(options: { color: string; dark: boolean }): Promise<void> }>('Frame');

/** Полосы под часами и кнопками телефона повторяют цвет оформления, следующая заставка тоже. */
function setBars(color: string, dark: boolean): void {
  if (!Capacitor.isNativePlatform()) return;
  // Android не понимает короткую запись цвета вроде #fff.
  const full = color.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
  // Порядок важен: setStyle сбрасывает фон окна.
  SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
    .then(() => Frame.setColor({ color: full, dark }))
    .catch(() => undefined);
}

// Шрифт заголовков нужен сразу, иначе название мигнёт при первом показе.
void document.fonts.load('700 1em "Manrope"', 'CС').catch(() => undefined);

void new UgadaySlovoApp(document.getElementById('app')!, {
  store: deviceStore,
  feedback: new DeviceFeedback(),
  lifecycle: deviceLifecycle,
  catalog: games as Catalog,
  clock: () => performance.now(),
  now: () => new Date(),
  createId: randomId,
  setBars,
}).start();
