import { FREE_HINTS } from '../canon/rules';
import {
  erase,
  fillNotes,
  forgive,
  heartsLeft,
  place,
  setBlind,
  statusOf,
  toggleNote,
  undo,
  type Game,
  type Status,
} from '../engine/game';
import { formatGrid } from '../engine/grid';
import { modeGame, type Mode } from '../levels';
import type { SavedGame } from './save';

export type Action =
  | { type: 'place' | 'note'; cell: number; digit: number }
  | { type: 'erase'; cell: number }
  | { type: 'undo' | 'fill' };

/** Столько время идёт без ходов, потом замирает до следующего хода. */
export const IDLE_LIMIT_MS = 120_000;

/** За что игрок смотрит рекламу. */
export type Prize = 'attempt' | 'hint';
/** Запрос награды: у каждого свой номер, и сработать он может один раз. */
export interface Pending {
  readonly operation: string;
  readonly prize: Prize;
}

/** Монотонные часы, мс. */
export type Clock = () => number;

/** Одна партия вместе с её временем. Единственное место, где меняется состояние игры. */
export class Session {
  private runningSince: number | null = null;
  private declined = false;
  private paused = false;
  private pending: Pending | null = null;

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
    private filled: boolean,
    private accumulatedMs: number,
    /** Сколько времени прошло с последнего хода. `null` — ходов ещё не было, время не начиналось. */
    private idleMs: number | null,
    private asked: number,
    private readonly clock: Clock,
  ) {}

  static start(mode: Mode, id: string, clock: Clock): Session {
    return new Session(modeGame(mode), mode, id, 0, 0, '', false, 0, null, 0, clock);
  }

  /** Восстановленная партия всегда стоит на паузе. */
  static restore(saved: SavedGame, clock: Clock): Session {
    const session = new Session(
      saved.game,
      saved.mode,
      saved.id,
      saved.hints,
      saved.hintExtra,
      saved.hintAt,
      saved.filled,
      saved.elapsedMs,
      saved.idleMs,
      saved.asked,
      clock,
    );
    session.paused = true;
    return session;
  }

  get game(): Game {
    return this.current;
  }

  get status(): Status {
    return this.declined ? 'lost' : statusOf(this.current);
  }

  get hintsLeft(): number {
    return FREE_HINTS + this.hintExtra - this.hintCount;
  }

  get hearts(): number {
    return heartsLeft(this.current);
  }

  get canUndo(): boolean {
    return this.status === 'playing' && this.current.history.length > 0;
  }

  /** Без советов, ошибок и готовых заметок. Только такая партия даёт звезду и рекорд. */
  get isClean(): boolean {
    return this.hintCount === 0 && !this.filled && this.current.mistakes.length === 0;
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

  dispatch(action: Action): boolean {
    if (this.paused) return false;
    const next = apply(this.current, action);
    if (next === this.current) return false;
    this.current = next;
    if (action.type === 'fill') this.filled = true;
    this.moved();
    return true;
  }

  /** Тратит совет. Тот же совет для того же поля можно открыть снова бесплатно. */
  useHint(): boolean {
    const now = formatGrid(this.current.values);
    if (this.hintAt === now) return true;
    if (this.hintsLeft <= 0) return false;
    this.hintCount++;
    this.hintAt = now;
    this.moved();
    return true;
  }

  /** Запрос награды. Если просить не о чем, его нет. */
  ask(prize: Prize): Pending | null {
    if (!this.needs(prize)) return null;
    this.asked++;
    this.pending = { operation: `${this.id}/${prize}/${this.asked}`, prize };
    return this.pending;
  }

  private needs(prize: Prize): boolean {
    return prize === 'attempt' ? this.status === 'stuck' : this.status === 'playing' && this.hintsLeft <= 0;
  }

  /** Ролик кончился без награды. */
  drop({ operation }: Pending): void {
    if (this.pending?.operation === operation) this.pending = null;
  }

  /** Выдаёт ровно одну попытку или один совет. Чужой, старый и уже использованный запрос ничего не даёт. */
  redeem({ operation, prize }: Pending): boolean {
    if (this.pending?.operation !== operation || !this.needs(prize)) return false;
    this.pending = null;
    if (prize === 'hint') this.hintExtra++;
    else this.current = forgive(this.current);
    this.syncTimer();
    return true;
  }

  /** Прячет или показывает ошибки задачи дня. Возвращает, изменилось ли что-нибудь. */
  setBlind(blind: boolean): boolean {
    const next = this.isFinished ? this.current : setBlind(this.current, blind);
    const changed = next !== this.current;
    this.current = next;
    return changed;
  }

  /** Игрок сам закончил игру. */
  giveUp(): void {
    if (this.status === 'stuck') this.declined = true;
  }

  /** Идёт ли время прямо сейчас. */
  get isRunning(): boolean {
    return this.runningSince !== null && this.idleMs! + this.runMs < IDLE_LIMIT_MS;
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
      filled: this.filled,
      elapsedMs: Math.round(this.elapsedMs),
      idleMs: this.idleMs === null ? null : Math.round(this.idleMs + this.runMs),
      asked: this.asked,
      pending: this.pending,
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

function apply(game: Game, action: Action): Game {
  switch (action.type) {
    case 'place':
      return place(game, action.cell, action.digit);
    case 'note':
      return toggleNote(game, action.cell, action.digit);
    case 'erase':
      return erase(game, action.cell);
    case 'undo':
      return undo(game);
    case 'fill':
      return fillNotes(game);
  }
}
