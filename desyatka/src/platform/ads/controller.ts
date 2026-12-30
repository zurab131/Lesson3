/**
 * Награда за добровольную рекламу. Общий модуль серии (Библия v1.8, статьи 100–103): одинаков во всех играх.
 * Игра говорит только «нужна награда», а про рекламную службу знает адаптер.
 *
 * Правила, которые здесь держатся:
 * — ролик начинается только из request(), то есть после нажатия игрока;
 * — до показа просьба сохранена со своим номером;
 * — награда выдаётся по событию службы, ровно один раз и только той партии, что просила;
 * — после конца показа поздние и повторные ответы ничего не меняют;
 * — после перезапуска реклама сама не включается, а уже заработанная награда не теряется.
 */
export type Reward = 'continue_game' | 'extra_hint';
export type AdState = 'idle' | 'loading' | 'ready' | 'unavailable' | 'showing' | 'rewarded' | 'cancelled' | 'failed';
export type AdEvent = 'reward' | 'closed' | 'failed';
export type AdOutcome = 'rewarded' | 'cancelled' | 'unavailable' | 'failed' | 'busy';

export interface AdAdapter {
  /** Пробный адаптер: без сети и без денег. В публичной сборке запрещён. */
  readonly isTest: boolean;
  load(reward: Reward): Promise<boolean>;
  show(reward: Reward, on: (event: AdEvent) => void): void;
  /** Окно согласия, если закон его требует. null — показывать нечего. */
  privacy: (() => Promise<void>) | null;
}

export interface PendingReward {
  id: string;
  reward: Reward;
  /** Партия, которая просила. Другой партии награда не достанется. */
  party: string;
  stage: 'asked' | 'earned';
}

export interface AdHost {
  createId(): string;
  /** Записать просьбу. null — забыть. */
  save(pending: PendingReward | null): Promise<void>;
  /** Выдать награду партии и записать её номер вместе с партией. false — такой номер уже был или партия другая. */
  apply(pending: PendingReward): boolean;
  /** Игру свернули: показывать ролик нельзя. */
  isHidden(): boolean;
}

export const LOAD_LIMIT_MS = 20_000;

export class RewardedAds {
  state: AdState = 'idle';
  private turn = 0;

  constructor(
    private readonly adapter: AdAdapter,
    private readonly host: AdHost,
    private readonly wait: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)),
  ) {}

  get isBusy(): boolean {
    return this.state === 'loading' || this.state === 'ready' || this.state === 'showing';
  }

  async request(reward: Reward, party: string): Promise<AdOutcome> {
    if (this.isBusy) return 'busy';
    const turn = ++this.turn;
    this.state = 'loading';
    const pending: PendingReward = { id: this.host.createId(), reward, party, stage: 'asked' };
    await this.host.save(pending);
    let loaded = false;
    try {
      loaded = await Promise.race([this.adapter.load(reward), this.wait(LOAD_LIMIT_MS).then(() => false)]);
    } catch { /* ошибка службы — то же, что нет рекламы */ }
    // Игрок передумал, пока ролик загружался.
    if (turn !== this.turn) return 'cancelled';
    if (!loaded) return this.finish('unavailable');
    this.state = 'ready';
    if (this.host.isHidden()) return this.finish('cancelled');
    this.state = 'showing';
    return new Promise((done) => {
      let earned = false;
      let over = false;
      const on = (event: AdEvent): void => {
        if (over) return;
        if (event === 'reward') {
          if (earned) return;
          earned = true;
          void this.host.save({ ...pending, stage: 'earned' });
          this.host.apply(pending);
          return;
        }
        over = true;
        void this.finish(earned ? 'rewarded' : event === 'closed' ? 'cancelled' : 'failed').then(done);
      };
      try {
        this.adapter.show(reward, on);
      } catch {
        on('failed');
      }
    });
  }

  /** Игрок закрыл окно ожидания. Начатый показ так не прервать: его закрывает сама служба. */
  cancel(): void {
    if (this.state !== 'loading') return;
    this.turn++;
    void this.finish('cancelled');
  }

  /** После запуска: рекламу не включаем, но заработанное отдаём. */
  async restore(pending: PendingReward | null): Promise<boolean> {
    if (!pending) return false;
    const given = pending.stage === 'earned' && this.host.apply(pending);
    await this.host.save(null);
    return given;
  }

  private async finish(outcome: Exclude<AdOutcome, 'busy'>): Promise<AdOutcome> {
    this.state = outcome;
    await this.host.save(null);
    return outcome;
  }
}

export function parsePending(raw: unknown): PendingReward | null {
  const p = raw as Partial<PendingReward> | null;
  if (typeof p !== 'object' || p === null || typeof p.id !== 'string' || typeof p.party !== 'string') return null;
  if (p.reward !== 'continue_game' && p.reward !== 'extra_hint') return null;
  if (p.stage !== 'asked' && p.stage !== 'earned') return null;
  return { id: p.id, reward: p.reward, party: p.party, stage: p.stage };
}
