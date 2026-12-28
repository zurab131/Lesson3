import { Preferences } from '@capacitor/preferences';

export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

/** На Android это SharedPreferences, в браузере localStorage. */
export const deviceStore: KeyValueStore = {
  get: async (key) => (await Preferences.get({ key })).value,
  set: (key, value) => Preferences.set({ key, value }),
};

/**
 * Пишет строго по очереди. Если за время записи пришло несколько новых значений ключа,
 * сохраняется последнее, поэтому старое состояние не может перезаписать новое.
 */
export class QueuedWriter {
  private readonly pending = new Map<string, string>();
  private working: Promise<void> | null = null;

  constructor(private readonly store: KeyValueStore) {}

  write(key: string, value: string): void {
    this.pending.set(key, value);
    this.working ??= this.drain();
  }

  async flush(): Promise<void> {
    while (this.working) await this.working;
  }

  private async drain(): Promise<void> {
    for (;;) {
      const next = this.pending.entries().next();
      if (next.done) break;
      const [key, value] = next.value;
      this.pending.delete(key);
      try {
        await this.store.set(key, value);
      } catch (error) {
        console.warn('Save failed', error);
      }
    }
    this.working = null;
  }
}
