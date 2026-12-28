import { add, backTo, grant, pair, statusOf, undo, type Game } from '../engine/game';
import { modeGame, type Mode } from '../levels';
import type { Prize } from '../platform/rewards';
import type { SavedGame } from './save';

export type Action = { type: 'pair'; a: number; b: number } | { type: 'undo' | 'add' } | { type: 'back'; keep: number };

/** Бесплатные советы на поле. Каждый следующий — за просмотр рекламы. */
export const FREE_HINTS = 3;

/** Столько время идёт без ходов, потом замирает до следующего хода. */
export const IDLE_LIMIT_MS = 120_000;

/** Право на одну награду: только этой партии и только за этот запрос. */
export interface Ticket {
  readonly game: string;
  readonly prize: Prize;
  /** Сколько таких наград уже было. */
  readonly after: number;
}

/** Монотонные часы, мс. */
export type Clock = () => number;

/** Одна партия вместе с её временем. Единственное место, где меняется состояние игры. */
export class Session {
  private runningSince: number | null = null;
  private declined = false;
  private paused = false;

  private constructor(
    private current: Game,
    readonly mode: Mode,
    /** Отличает одну партию от другой, даже если поле то же. */
    readonly id: string,
    private hintCount: number,
    /** Советы, полученные за рекламу. */
    private hintExtra: number,
    /** Поле, для которого показан последний совет. */
    private hintAt: string,
    private chosen: number | null,
    private accumulatedMs: number,
    /** Сколько времени прошло с последнего хода. `null` — ходов ещё не было, время не начиналось. */
    private idleMs: number | null,
    private readonly clock: Clock,
  ) {}

  static start(mode: Mode, id: string, clock: Clock): Session {
    return new Session(modeGame(mode), mode, id, 0, 0, '', null, 0, null, clock);
  }

  /** Восстановленная партия всегда стоит на паузе. */
  static restore(saved: SavedGame, clock: Clock): Session {
    const { game, mode, id, hints, hintExtra, hintAt, selected, elapsedMs, idleMs } = saved;
    const session = new Session(game, mode, id, hints, hintExtra, hintAt, selected, elapsedMs, idleMs, clock);
    session.paused = true;
    return session;
  }

  get game(): Game {
    return this.current;
  }

  get status(): 'playing' | 'stuck' | 'won' | 'lost' {
    return this.declined ? 'lost' : statusOf(this.current);
  }

  /** Первое число будущей пары. */
  get selected(): number | null {
    return this.chosen;
  }

  get hintsLeft(): number {
    return FREE_HINTS + this.hintExtra - this.hintCount;
  }

  get canUndo(): boolean {
    return !this.isFinished && this.current.moves.length > 0;
  }

  /** Без советов и добавлений сверх условия. Только такая партия даёт звезду и рекорд времени. */
  get isClean(): boolean {
    return this.hintCount === 0 && this.current.extra === 0;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get isFinished(): boolean {
    return this.status === 'won' || this.status === 'lost';
  }

  /** Игрок что-то сделал, и партию есть смысл продолжать. */
  get isStarted(): boolean {
    return this.idleMs !== null;
  }

  get isInProgress(): boolean {
    return this.isStarted && !this.isFinished;
  }

  get elapsedMs(): number {
    return this.accumulatedMs + this.runMs;
  }

  /** Время с последней остановки счёта, не больше двух минут без ходов. */
  private get runMs(): number {
    if (this.runningSince === null) return 0;
    return Math.min(Math.max(0, this.clock() - this.runningSince), IDLE_LIMIT_MS - this.idleMs!);
  }

  /** Выбор числа ходом не считается и время не запускает. */
  select(cell: number | null): void {
    if (this.paused || this.status !== 'playing') return;
    this.chosen = cell !== null && this.current.board[cell] ? cell : null;
  }

  dispatch(action: Action): boolean {
    if (this.paused || this.isFinished) return false;
    const { current } = this;
    const next =
      action.type === 'pair' ? pair(current, action.a, action.b)
      : action.type === 'add' ? add(current)
      : action.type === 'back' ? backTo(current, action.keep)
      : undo(current);
    if (next === current) return false;
    this.current = next;
    this.chosen = null;
    this.moved();
    return true;
  }

  /** Тратит совет. Тот же совет для того же поля можно открыть снова бесплатно. */
  useHint(): boolean {
    const now = this.current.board.join('');
    if (this.hintAt === now) return true;
    if (this.hintsLeft <= 0) return false;
    this.hintCount++;
    this.hintAt = now;
    this.moved();
    return true;
  }

  /** Запрос награды. Если просить не о чем, его нет. */
  ask(prize: Prize): Ticket | null {
    const needed = prize === 'add' ? this.status === 'stuck' : this.status === 'playing' && this.hintsLeft <= 0;
    return needed ? { game: this.id, prize, after: this.given(prize) } : null;
  }

  /** Выдаёт ровно одно добавление или один совет. Чужой, старый и уже использованный запрос ничего не даёт. */
  redeem(ticket: Ticket): boolean {
    const { game, prize, after } = ticket;
    if (game !== this.id || after !== this.given(prize) || !this.ask(prize)) return false;
    if (prize === 'hint') this.hintExtra++;
    else this.current = grant(this.current);
    this.syncTimer();
    return true;
  }

  private given(prize: Prize): number {
    return prize === 'add' ? this.current.extra : this.hintExtra;
  }

  /** Игрок сам закончил игру. */
  giveUp(): void {
    if (this.status !== 'stuck') return;
    this.declined = true;
    this.syncTimer();
  }

  /** Поле показано. Время идёт, если первый ход уже был и две минуты без ходов не прошли. */
  resume(): void {
    this.paused = false;
    this.syncTimer();
  }

  pause(): void {
    this.paused = true;
    this.syncTimer();
  }

  snapshot(): SavedGame {
    return {
      game: this.current,
      mode: this.mode,
      id: this.id,
      hints: this.hintCount,
      hintExtra: this.hintExtra,
      hintAt: this.hintAt,
      selected: this.chosen,
      elapsedMs: Math.round(this.elapsedMs),
      idleMs: this.idleMs === null ? null : Math.round(this.idleMs + this.runMs),
    };
  }

  /** Игрок сделал ход или взял совет: время идёт, две минуты отсчитываются заново. */
  private moved(): void {
    this.syncTimer();
    this.idleMs = 0;
    this.syncTimer();
  }

  /** Записывает прошедшее время и решает, идёт ли оно дальше. */
  private syncTimer(): void {
    const run = this.runMs;
    this.accumulatedMs += run;
    if (this.idleMs !== null) this.idleMs += run;
    this.runningSince = this.idleMs !== null && !this.paused && this.status === 'playing' ? this.clock() : null;
  }
}

