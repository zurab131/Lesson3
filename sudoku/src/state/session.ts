import {
  erase,
  fillNotes,
  forgive,
  heartsLeft,
  place,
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

/** Бесплатные советы на поле. Каждый следующий — за просмотр рекламы. */
export const FREE_HINTS = 3;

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
    private filled: boolean,
    private accumulatedMs: number,
    private readonly clock: Clock,
  ) {}

  static start(mode: Mode, id: string, clock: Clock): Session {
    return new Session(modeGame(mode), mode, id, 0, 0, '', false, 0, clock);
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
    const { history, mistakes } = this.current;
    return history.length > 0 || mistakes.length > 0 || this.hintCount > 0;
  }

  get isInProgress(): boolean {
    return this.isStarted && !this.isFinished;
  }

  get elapsedMs(): number {
    const running = this.runningSince === null ? 0 : Math.max(0, this.clock() - this.runningSince);
    return this.accumulatedMs + running;
  }

  get isRunning(): boolean {
    return this.runningSince !== null;
  }

  dispatch(action: Action): boolean {
    if (this.paused) return false;
    const next = apply(this.current, action);
    if (next === this.current) return false;
    this.current = next;
    if (action.type === 'fill') this.filled = true;
    this.syncTimer();
    return true;
  }

  /** Тратит совет. Тот же совет для того же поля можно открыть снова бесплатно. */
  useHint(): boolean {
    const now = formatGrid(this.current.values);
    if (this.hintAt === now) return true;
    if (this.hintsLeft <= 0) return false;
    this.hintCount++;
    this.hintAt = now;
    return true;
  }

  /** Награда за просмотр рекламы: ещё один совет. */
  addHint(): void {
    this.hintExtra++;
  }

  /** Награда за просмотр рекламы: ошибка прощена, игра идёт дальше. */
  forgive(): void {
    this.current = forgive(this.current);
    this.syncTimer();
  }

  /** Игрок отказался от рекламы: игра окончена. */
  giveUp(): void {
    if (this.status === 'stuck') this.declined = true;
  }

  /** Поле показано. Дальше время идёт: над судоку думают и до первого хода. */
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
    };
  }

  private syncTimer(): void {
    const shouldRun = !this.paused && this.status === 'playing';
    if (shouldRun && this.runningSince === null) {
      this.runningSince = this.clock();
    } else if (!shouldRun && this.runningSince !== null) {
      this.accumulatedMs = this.elapsedMs;
      this.runningSince = null;
    }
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
