import './ui/styles.css';
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { DeviceFeedback } from './platform/feedback';
import { deviceLifecycle } from './platform/lifecycle';
import { deviceStore } from './platform/storage';
import { serverUrl } from './net/address';
import { FleetApp } from './ui/app';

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

/** Отправляет приглашение, а где это невозможно — кладёт его в буфер обмена. */
async function share(text: string, link: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ text, url: link });
      return 'shared';
    }
  } catch (error) {
    // Игрок сам закрыл окно отправки.
    if (error instanceof DOMException && error.name === 'AbortError') return 'failed';
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${link}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** Код из ссылки действует один раз: после обновления страницы он не нужен. */
function invitation(): string | null {
  const code = new URLSearchParams(window.location.search).get('room');
  if (code) window.history.replaceState(null, '', window.location.pathname);
  return code;
}

// Шрифт заголовков нужен сразу, иначе название мигнёт при первом показе.
for (const font of ['600 1em "Unbounded"', '700 1em "Manrope"']) void document.fonts.load(font, 'CС').catch(() => undefined);

void new FleetApp(document.getElementById('app')!, {
  store: deviceStore,
  feedback: new DeviceFeedback(),
  lifecycle: deviceLifecycle,
  clock: () => performance.now(),
  createId: randomId,
  setBars,
  server: serverUrl(),
  invited: invitation(),
  share,
}).start();
