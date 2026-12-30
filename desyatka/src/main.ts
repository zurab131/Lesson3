import './ui/styles.css';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { appId } from '../capacitor.config.json';
import type { Catalog } from './library/catalog';
import games from './library/catalog.json';
import { admobAds, noAds } from './platform/ads/adapters';
import { DeviceFeedback } from './platform/feedback';
import { deviceLifecycle, Frame } from './platform/lifecycle';
import { deviceStore } from './platform/storage';
import { DesyatkaApp } from './ui/app';

/** Метка партии. */
function randomId(): string {
  const parts = crypto.getRandomValues(new Uint32Array(3));
  return Array.from(parts, (n) => n.toString(36)).join('-');
}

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

/** Пробная сборка узнаётся по номеру приложения. Автотесты могут посмотреть и магазинную: ?build=store. */
const TEST_BUILD = appId.endsWith('.dev') && !(import.meta.env.MODE === 'e2e' && new URLSearchParams(location.search).get('build') === 'store');

void new DesyatkaApp(document.getElementById('app')!, {
  store: deviceStore,
  feedback: new DeviceFeedback(),
  lifecycle: deviceLifecycle,
  // Настоящая реклама только в отдельной сборке, пробное окно только в пробной. В магазинной без рекламы её просто нет.
  ads: import.meta.env.MODE === 'admob' ? admobAds : TEST_BUILD ? null : noAds,
  testBuild: TEST_BUILD,
  catalog: games as Catalog,
  clock: () => performance.now(),
  now: () => new Date(),
  createId: randomId,
  setBars,
}).start();
