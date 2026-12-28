import { Capacitor } from '@capacitor/core';

/**
 * Где живёт сервер комнат. Адрес задаётся при сборке: VITE_SERVER_URL=wss://…/ws.
 * Без него игра в браузере обращается туда, откуда открыта, а у приложения онлайна просто нет.
 */
export function serverUrl(): string | null {
  const set = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (set) return set;
  return Capacitor.isNativePlatform() ? null : `${window.location.origin.replace(/^http/, 'ws')}/ws`;
}

/** Ссылка, по которой друг сразу попадает в комнату. */
export const inviteLink = (server: string, code: string): string => `${server.replace(/^ws/, 'http').replace(/\/ws$/, '')}/?room=${code}`;
