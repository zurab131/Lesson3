import './ui/styles.css';
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { DeviceFeedback } from './platform/feedback';
import { deviceLifecycle } from './platform/lifecycle';
import { deviceStore } from './platform/storage';
import { MinesweeperApp } from './ui/app';

function randomSeed(): string {
  const parts = crypto.getRandomValues(new Uint32Array(3));
  return Array.from(parts, (n) => n.toString(36)).join('-');
}

/** Известный расклад нужен только автотестам; из обычной сборки ветка вырезается. */
function createSeed(): string {
  if (import.meta.env.MODE === 'e2e') {
    const seed = new URLSearchParams(location.search).get('seed');
    if (seed) return seed;
  }
  return randomSeed();
}

/** Дату тоже можно задать только в сборке для автотестов. */
function now(): Date {
  if (import.meta.env.MODE === 'e2e') {
    const today = new URLSearchParams(location.search).get('today');
    if (today) return new Date(`${today}T12:00:00`);
  }
  return new Date();
}

const Frame = registerPlugin<{ setColor(options: { color: string }): Promise<void> }>('Frame');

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

// Обе части шрифта нужны сразу, иначе счётчик мигнёт при первом показе.
void document.fonts.load('600 1em "Unbounded"', '0Я').catch(() => undefined);

void new MinesweeperApp(document.getElementById('app')!, {
  store: deviceStore,
  feedback: new DeviceFeedback(),
  lifecycle: deviceLifecycle,
  clock: () => performance.now(),
  createSeed,
  createId: randomSeed,
  now,
  setBars,
}).start();
