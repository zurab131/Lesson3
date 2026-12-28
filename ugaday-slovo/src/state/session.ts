import { adviceFor, apply, hintsUsed, newGame, eraseStick, statusOf, type Game, type Move } from '../engine/game';
import { modePuzzle, type Mode } from '../levels';
import type { Prize } from '../platform/rewards';
import type { Lang } from '../words';
import type { SavedGame } from './save';

/** Бесплатные советы на слово. Каждый следующий — за просмотр рекламы. */
export const FREE_HINTS = 3;

/** Сколько раз палочку можно стереть за рекламу, когда рисунок закончен. Потом партия кончается. */
export const MAX_EXTRA = 3;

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
    return status === 'stuck' && (this.declined || this.current.extra >= MAX_EXTRA) ? 'lost' : status;
  }

  get hintsLeft(): number {
    return FREE_HINTS + this.hintExtra - hintsUsed(this.current);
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

  /** Запрос награды. Если просить не о чем, его нет. */
  ask(prize: Prize): Ticket | null {
    const needed = prize === 'try' ? this.status === 'stuck' : this.status === 'playing' && this.hintsLeft <= 0;
    return needed ? { game: this.id, prize, after: this.given(prize) } : null;
  }

  /** Выдаёт ровно одну попытку или один совет. Чужой, старый и уже использованный запрос ничего не даёт. */
  redeem(ticket: Ticket): boolean {
    const { game, prize, after } = ticket;
    if (game !== this.id || after !== this.given(prize) || !this.ask(prize)) return false;
    if (prize === 'hint') this.hintExtra++;
    else this.current = eraseStick(this.current);
    this.syncTimer();
    return true;
  }

  private given(prize: Prize): number {
    return prize === 'try' ? this.current.extra : this.hintExtra;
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
      lang: this.lang,
      mode: this.mode,
      id: this.id,
      hintExtra: this.hintExtra,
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

