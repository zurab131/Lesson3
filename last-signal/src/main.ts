import './ui/styles.css';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { appId } from '../capacitor.config.json';
import type { Catalog } from './library/catalog';
import catalog from './library/catalog.json';
import { DeviceFeedback } from './platform/feedback';
import { deviceLifecycle, Frame } from './platform/lifecycle';
import { admobAds, noAds } from './platform/ads/adapters';
import { noStore } from './platform/ads/entitlement';
import { deviceStore } from './platform/storage';
import { SignalApp } from './ui/app';

function randomId(): string {
  const parts = crypto.getRandomValues(new Uint32Array(3));
  return Array.from(parts, (n) => n.toString(36)).join('-');
}

/** Дату тоже можно задать только в сборке для автотестов. */
function now(): Date {
  if (import.meta.env.MODE === 'e2e') {
    const today = new URLSearchParams(location.search).get('today');
    if (today) return new Date(`${today}T12:00:00`);
  }
  return new Date();
}

/** Каталог полки. Автотесты могут «выпустить» вторую игру: ?library=published. */
function shelfCatalog(): Catalog {
  const all = JSON.parse(JSON.stringify(catalog)) as Catalog;
  if (import.meta.env.MODE === 'e2e' && new URLSearchParams(location.search).get('library') === 'published') {
    Object.assign(all.games[1]!, {
      status: 'published',
      publishedAt: '2027-01-01',
      stores: { android: 'https://play.google.com/store/apps/details?id=com.example.lines' },
    });
  }
  return all;
}

/** Полосы под часами и кнопками телефона повторяют цвет оформления. */
function setBars(color: string, dark: boolean): void {
  if (!Capacitor.isNativePlatform()) return;
  // Android не понимает короткую запись цвета вроде #fff.
  const full = color.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
  // Порядок важен: setStyle сбрасывает фон окна.
  SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
    .then(() => Frame.setColor({ color: full }))
    .catch(() => undefined);
}

// Обе части шрифтов нужны сразу, иначе надписи мигнут при первом показе.
for (const font of ['700 1em Manrope', '700 1em Inter', '400 1em Inter']) {
  void document.fonts.load(font, '0Я').catch(() => undefined);
}

void new SignalApp(document.getElementById('app')!, {
  store: deviceStore,
  // AdMob включается только отдельной сборкой. В пробной — окно без сети, в остальных рекламы нет вовсе.
  ads: import.meta.env.MODE === 'admob' ? admobAds : appId.endsWith('.dev') ? null : noAds,
  shop: noStore,
  feedback: new DeviceFeedback(),
  lifecycle: deviceLifecycle,
  clock: () => performance.now(),
  createId: randomId,
  now,
  setBars,
  library: {
    catalog: shelfCatalog(),
    store: 'android',
    testBuild: appId.endsWith('.dev'),
    // Android сам передаёт чужой адрес магазину или браузеру, игра остаётся открытой.
    openLink: (url) => void window.open(url, '_blank'),
  },
}).start();
