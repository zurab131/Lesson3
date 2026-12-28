/** Монотонные часы, мс. */
export type Clock = () => number;
/** Столько время идёт без ходов, потом замирает до следующего хода. */
export const IDLE_LIMIT_MS = 120_000;

/** Время партии: начинается с первого хода, стоит на паузе и без ходов. */
export class Stopwatch {
  private since: number | null = null;
  private running = false;

  constructor(private readonly clock: Clock, private total = 0, private idle: number | null = null) {}

  get elapsedMs(): number {
    return this.total + this.run;
  }
  /** `null` — ходов ещё не было. */
  get idleMs(): number | null {
    return this.idle === null ? null : this.idle + this.run;
  }

  moved(): void {
    this.sync();
    this.idle = 0;
    this.sync();
  }
  set(running: boolean): void {
    this.running = running;
    this.sync();
  }

  private get run(): number {
    if (this.since === null) return 0;
    return Math.min(Math.max(0, this.clock() - this.since), IDLE_LIMIT_MS - this.idle!);
  }
  private sync(): void {
    const { run } = this;
    this.total += run;
    if (this.idle !== null) this.idle += run;
    this.since = this.running && this.idle !== null ? this.clock() : null;
  }
}
