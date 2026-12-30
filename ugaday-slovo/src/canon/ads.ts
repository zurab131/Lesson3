/**
 * Добровольная реклама за награду. Один и тот же слой во всех играх серии: правила игры о нём не знают,
 * а он не знает правил игры. Настоящий адаптер AdMob и тестовый подключаются через AdAdapter.
 */

/** Два рекламных места, они же два блока AdMob у каждой игры. */
export type Placement = 'continue_game' | 'extra_hint';
export type AdState = 'idle' | 'loading' | 'ready' | 'showing' | 'rewarded' | 'cancelled' | 'unavailable' | 'failed';
/** `busy` — другой ролик ещё не закончен, этот запрос ничего не начал. */
export type AdResult = 'rewarded' | 'cancelled' | 'unavailable' | 'failed' | 'busy';

/** События ролика. Сеть может прислать их повторно, с опозданием или не в том порядке. */
export interface AdEvents {
  ready(): void;
  /** Окно согласия открылось или закрылось. Пока игрок его читает, время загрузки не идёт. */
  consent(isOpen: boolean): void;
  /** Спросить прямо перед показом. false — игрок уже не ждёт: ролик не начинать, награды за него не будет. */
  showing(): boolean;
  /** Только подтверждение награды от сети (OnUserEarnedReward), не закрытие и не таймер. */
  rewarded(): void;
  closed(): void;
  /** Нет ролика, сети, сервисов Google или согласия. */
  unavailable(): void;
  failed(): void;
}

export interface AdAdapter {
  /** Загружает и показывает один ролик. Вызывается только после нажатия игрока. */
  show(placement: Placement, on: AdEvents): void;
}

/** Ролик не загрузился за это время — считаем, что рекламы нет. Начаться позже он уже не может. */
export const LOAD_LIMIT_MS = 15_000;

export class RewardedAds {
  private current: AdState = 'idle';
  private busy = false;
  private giveUp: (() => void) | null = null;

  constructor(private readonly adapter: AdAdapter, private readonly limitMs = LOAD_LIMIT_MS) {}

  get state(): AdState {
    return this.current;
  }

  /** Игрок нажал «Не ждать». Начатый ролик так не прервать: его закрывает сама служба. */
  stopWaiting(): void {
    this.giveUp?.();
  }

  /**
   * Один запрос — один ответ и не больше одной награды. `onReward` вызывается сразу по подтверждению:
   * если приложение закроют до конца ролика, награда уже записана.
   */
  request(placement: Placement, onReward: () => void): Promise<AdResult> {
    if (this.busy) return Promise.resolve('busy');
    this.busy = true;
    this.current = 'loading';
    return new Promise((resolve) => {
      let open = true;
      let paid = false;
      let started = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (state: 'cancelled' | 'unavailable' | 'failed') => {
        if (!open) return;
        open = false;
        clearTimeout(timer);
        this.busy = false;
        this.giveUp = null;
        const result = paid ? 'rewarded' : state;
        this.current = result;
        resolve(result);
      };
      const step = (state: AdState) => {
        if (!open) return;
        if (!paid) this.current = state;
      };
      const countDown = () => {
        clearTimeout(timer);
        timer = setTimeout(() => finish('unavailable'), this.limitMs);
      };
      countDown();
      this.giveUp = () => {
        if (!started && !paid) finish('cancelled');
      };
      try {
        this.adapter.show(placement, {
          ready: () => step('ready'),
          consent: (isOpen) => {
            if (!open || started) return;
            if (isOpen) clearTimeout(timer);
            else countDown();
          },
          showing: () => {
            if (!open) return false;
            started = true;
            clearTimeout(timer);
            step('showing');
            return true;
          },
          rewarded: () => {
            // Запоздалая и повторная награда не начисляется.
            if (!open || paid) return;
            step('rewarded');
            paid = true;
            clearTimeout(timer);
            onReward();
          },
          closed: () => finish('cancelled'),
          unavailable: () => finish('unavailable'),
          failed: () => finish('failed'),
        });
      } catch (error) {
        console.warn('Ad failed', error);
        finish('failed');
      }
    });
  }
}

/** В магазинной сборке до подключения AdMob: рекламы нет, награды тоже. Имитации там не бывает. */
export const noAds: AdAdapter = { show: (_, on) => on.unavailable() };

/** Чем может закончиться тестовый просмотр. slow — закрыть, а следующая реклама не загрузится никогда. */
export const TEST_OUTCOMES = ['rewarded', 'closed', 'noFill', 'offline', 'failed', 'slow'] as const;
export type TestOutcome = (typeof TEST_OUTCOMES)[number];

/** Тестовый адаптер без сети. ask показывает окно «Тестовая реклама» и сообщает, что выбрал проверяющий. */
export function testAds(ask: (placement: Placement, answer: (outcome: TestOutcome) => void) => void): AdAdapter {
  let slow = false;
  return {
    show(placement, on) {
      if (slow) {
        slow = false;
        return;
      }
      on.ready();
      on.showing();
      ask(placement, (outcome) => {
        if (outcome === 'rewarded') {
          on.rewarded();
          on.closed();
        } else if (outcome === 'closed' || outcome === 'slow') {
          slow = outcome === 'slow';
          on.closed();
        }
        else if (outcome === 'failed') on.failed();
        else on.unavailable();
      });
    },
  };
}

/** Тестовая реклама существует только в тестовой сборке. */
export const chooseAds = (testBuild: boolean, test: AdAdapter, real: AdAdapter = noAds): AdAdapter => (testBuild ? test : real);
