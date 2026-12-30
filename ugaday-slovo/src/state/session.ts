import { adviceFor, apply, hintsUsed, newGame, eraseStick, statusOf, type Game, type Move } from '../engine/game';
import { modePuzzle, type Mode } from '../levels';
import { hintsLeft } from '../canon/rules';
import type { Placement } from '../canon/ads';
import type { Lang } from '../words';
import type { SavedGame } from './save';

/** Столько время идёт без ходов, потом замирает до следующего хода. */
export const IDLE_LIMIT_MS = 120_000;

/** Право на одну награду: только этой партии и только за этот запрос. */
export interface Ticket {
  /** Метка запроса, у каждого своя. */
  readonly id: string;
  readonly game: string;
  readonly prize: Placement;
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
  /** Ролик, который сейчас смотрят. После перезапуска не восстанавливается: награды по нему уже не будет. */
  private pending: Ticket | null = null;

  private constructor(
    private current: Game,
    readonly lang: Lang,
    readonly mode: Mode,
    /** Отличает одну партию от другой, даже если слово то же. */
    readonly id: string,
    /** Советы, полученные за рекламу. */
    private hintExtra: number,
    private accumulatedMs: number,
    /** Сколько времени прошло с последнего хода. `null` — ходов ещё не было, время не начиналось. */
    private idleMs: number | null,
    private readonly clock: Clock,
  ) {}

  static start(lang: Lang, mode: Mode, id: string, clock: Clock): Session {
    return new Session(newGame(modePuzzle(lang, mode)), lang, mode, id, 0, 0, null, clock);
  }

  /** Восстановленная партия всегда стоит на паузе. */
  static restore({ game, lang, mode, id, hintExtra, elapsedMs, idleMs }: SavedGame, clock: Clock): Session {
    const session = new Session(game, lang, mode, id, hintExtra, elapsedMs, idleMs, clock);
    session.paused = true;
    return session;
  }

  get game(): Game {
    return this.current;
  }

  get status(): 'playing' | 'stuck' | 'won' | 'lost' {
    const status = statusOf(this.current);
    return status === 'stuck' && this.declined ? 'lost' : status;
  }

  get hintsLeft(): number {
    return hintsLeft(hintsUsed(this.current), this.hintExtra);
  }

  /** Без советов и стёртых палочек. Только такая партия даёт звезду и рекорд времени. */
  get isClean(): boolean {
    return hintsUsed(this.current) === 0 && this.current.extra === 0;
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

  /** Игрок назвал букву. */
  guess(letter: string): boolean {
    return this.play(letter);
  }

  /** Тратит совет и сообщает, что он открыл. */
  useHint(): Move | null {
    if (this.status !== 'playing' || this.hintsLeft <= 0) return null;
    const move = adviceFor(this.current);
    return this.play(move) ? move : null;
  }

  private play(move: Move): boolean {
    if (this.paused || this.isFinished) return false;
    const next = apply(this.current, move);
    if (next === this.current) return false;
    this.current = next;
    this.moved();
    return true;
  }

  /** Запрос награды. Если просить не о чем, его нет. Новый запрос отменяет прежний. */
  ask(prize: Placement, id: string): Ticket | null {
    if (!this.needs(prize)) return null;
    this.pending = { id, game: this.id, prize, after: this.given(prize) };
    return this.pending;
  }

  /** Выдаёт ровно одну попытку или один совет. Чужой, старый и уже использованный запрос ничего не даёт. */
  redeem(ticket: Ticket): boolean {
    const { pending } = this;
    if (!pending || pending.id !== ticket.id || pending.game !== ticket.game || pending.after !== this.given(pending.prize) || !this.needs(pending.prize)) return false;
    this.pending = null;
    if (pending.prize === 'extra_hint') this.hintExtra++;
    else this.current = eraseStick(this.current);
    this.syncTimer();
    return true;
  }

  /** Ролик закрыт. Опоздавшая награда по нему уже ничего не даст. */
  forget(): void {
    this.pending = null;
  }

  private needs(prize: Placement): boolean {
    return prize === 'continue_game' ? this.status === 'stuck' : this.status === 'playing' && this.hintsLeft === 0;
  }

  private given(prize: Placement): number {
    return prize === 'continue_game' ? this.current.extra : this.hintExtra;
  }

  /** Игрок сам закончил игру. */
  giveUp(): void {
    if (this.status !== 'stuck') return;
    this.declined = true;
    this.pending = null;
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
      lang: this.lang,
      mode: this.mode,
      id: this.id,
      hintExtra: this.hintExtra,
      pending: this.pending,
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

