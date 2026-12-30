import { hintsLeft } from '../canon/rules';
import { randomFleet, type Fleet } from '../engine/fleet';
import { fire, marksOf, newMatch, viewOf, type Match, type Side, type View } from '../engine/match';
import { createRandom, randomBelow } from '../engine/prng';
import { choose, type Level } from '../engine/robot';
import { Stopwatch, type Clock } from './stopwatch';

/** Игрок в партии с роботом всегда первая сторона. */
export const PLAYER: Side = 0;
export const ROBOT: Side = 1;

export interface SavedDuel {
  match: Match;
  level: Level;
  /** Своя метка каждой партии, из неё же берётся случайность робота. */
  id: string;
  elapsedMs: number;
  idleMs: number | null;
  /** Советы: сколько взято и номера наград за рекламу. */
  hints: number;
  rewards: readonly string[];
}

/** Партия с роботом: очередь ходов, пауза и время. */
export class Duel {
  private readonly watch: Stopwatch;
  private timer = 0;
  private paused = true;

  private constructor(
    private current: Match,
    readonly level: Level,
    readonly id: string,
    clock: Clock,
    /** Сколько робот «думает», мс. */
    private readonly thinking: () => number,
    private readonly changed: () => void,
    elapsedMs = 0,
    idleMs: number | null = null,
    private hintCount = 0,
    private readonly rewards: string[] = [],
  ) {
    this.watch = new Stopwatch(clock, elapsedMs, idleMs);
  }

  static start(fleet: Fleet, level: Level, id: string, clock: Clock, thinking: () => number, changed: () => void): Duel {
    const random = createRandom(`fleet-${id}`);
    const first = randomBelow(random, 2) as Side;
    return new Duel(newMatch([fleet, randomFleet(random)], first), level, id, clock, thinking, changed);
  }

  static restore(saved: SavedDuel, clock: Clock, thinking: () => number, changed: () => void): Duel {
    return new Duel(saved.match, saved.level, saved.id, clock, thinking, changed, saved.elapsedMs, saved.idleMs, saved.hints, [...saved.rewards]);
  }

  get match(): Match {
    return this.current;
  }
  get view(): View {
    return viewOf(this.current, PLAYER);
  }
  get isFinished(): boolean {
    return this.current.winner !== null;
  }
  get elapsedMs(): number {
    return this.watch.elapsedMs;
  }

  get hintsLeft(): number {
    return hintsLeft(this.hintCount, this.rewards.length);
  }
  /** Без советов: только такая победа идёт в рекорд. */
  get isClean(): boolean {
    return this.hintCount === 0;
  }
  useHint(): boolean {
    if (this.hintsLeft === 0) return false;
    this.hintCount++;
    return true;
  }
  /** Совет за рекламу. false — эта награда уже выдана. */
  grantHint(rewardId: string): boolean {
    if (this.rewards.includes(rewardId)) return false;
    this.rewards.push(rewardId);
    return true;
  }

  fire(cell: number): boolean {
    return !this.paused && this.apply(PLAYER, cell);
  }

  resume(): void {
    this.paused = false;
    this.watch.set(!this.isFinished);
    this.plan();
  }
  pause(): void {
    this.paused = true;
    this.watch.set(false);
    clearTimeout(this.timer);
  }

  snapshot(): SavedDuel {
    const { idleMs } = this.watch;
    return {
      match: this.current,
      level: this.level,
      id: this.id,
      elapsedMs: Math.round(this.elapsedMs),
      idleMs: idleMs === null ? null : Math.round(idleMs),
      hints: this.hintCount,
      rewards: [...this.rewards],
    };
  }

  private apply(side: Side, cell: number): boolean {
    const next = fire(this.current, side, cell);
    if (!next) return false;
    this.current = next;
    this.watch.moved();
    if (this.isFinished) this.watch.set(false);
    this.plan();
    this.changed();
    return true;
  }

  /** Робот ходит чуть погодя, чтобы за ним можно было уследить. */
  private plan(): void {
    clearTimeout(this.timer);
    if (this.paused || this.isFinished || this.current.turn !== ROBOT) return;
    this.timer = setTimeout(() => this.robot(), this.thinking()) as unknown as number;
  }

  private robot(): void {
    const { fleets, shots, moves } = this.current;
    // Робот видит только отметки своих выстрелов. Перезапуск игры его решения не меняет.
    const seen = marksOf(fleets[PLAYER], shots[ROBOT]);
    this.apply(ROBOT, choose(seen, this.level, createRandom(`${this.id}-${moves.length}`)));
  }
}
