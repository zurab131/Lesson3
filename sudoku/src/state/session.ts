import { isFinished, newGame, reveal, toggleFlag, type Game } from '../engine/game';
import { closedGame, FREE_PLAY, minesFrom, type Difficulty, type Mode } from '../levels';
import type { SavedGame } from './save';

export type Action = { type: 'reveal' | 'flag'; cell: number };
/** Столько взрывов на уровне можно отменить. Следующий заканчивает партию. */
export const MAX_UNDOS = 3;
/** Монотонные часы, мс. */
export type Clock = () => number;

/** Одна партия вместе с её временем. Единственное место, где меняется состояние игры. */
export class Session {
  private accumulatedMs: number;
  private runningSince: number | null = null;
  private paused = false;
  /** Поле до последнего хода: из него возвращаемся, если ход попал на мину. */
  private previous: Game | null = null;
  /** До версии 0.7 старт уровня был открыт заранее. Нетронутое поле из такого сохранения начатым не считается. */
  private touched: boolean;

  private constructor(
    private current: Game,
    readonly mode: Mode,
    /** Отличает одну партию от другой, даже если уровень тот же. */
    readonly id: string,
    private hintCount: number,
    private undoCount: number,
    elapsedMs: number,
    private readonly clock: Clock,
  ) {
    this.accumulatedMs = elapsedMs;
    this.touched = elapsedMs > 0 || current.flagged.size > 0 || (mode.kind !== 'level' && mode.kind !== 'daily');
  }

  static free(difficulty: Difficulty, seed: string, id: string, clock: Clock): Session {
    return new Session(newGame(FREE_PLAY[difficulty], seed, 2), { kind: 'free', difficulty }, id, 0, 0, 0, clock);
  }

  static level(index: number, id: string, clock: Clock): Session {
    return new Session(closedGame({ kind: 'level', index }), { kind: 'level', index }, id, 0, 0, 0, clock);
  }

  static daily(day: string, id: string, clock: Clock): Session {
    return new Session(closedGame({ kind: 'daily', day }), { kind: 'daily', day }, id, 0, 0, 0, clock);
  }

  /** Восстановленная партия всегда стоит на паузе. */
  static restore(saved: SavedGame, clock: Clock): Session {
    const session = new Session(saved.game, saved.mode, saved.id, saved.hints, saved.undos, saved.elapsedMs, clock);
    session.paused = true;
    return session;
  }

  get game(): Game {
    return this.current;
  }

  get hints(): number {
    return this.hintCount;
  }

  get undos(): number {
    return this.undoCount;
  }

  /** Партия честная: без советов и отмен. Только такая идёт в рекорды. */
  get isClean(): boolean {
    return this.hintCount === 0 && this.undoCount === 0;
  }

  /** Сколько взрывов ещё можно отменить. Отмена есть только в путешествии. */
  get undosLeft(): number {
    return this.mode.kind === 'level' ? Math.max(0, MAX_UNDOS - this.undoCount) : 0;
  }

  /** Отменить можно только роковой ход. */
  get canUndo(): boolean {
    return this.undosLeft > 0 && this.current.status === 'lost' && this.previous !== null;
  }

  undo(): boolean {
    if (!this.canUndo) return false;
    this.current = this.previous!;
    this.previous = null;
    this.undoCount++;
    this.syncTimer();
    return true;
  }

  useHint(): void {
    this.hintCount++;
    this.touched = true;
    this.syncTimer();
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get elapsedMs(): number {
    const running = this.runningSince === null ? 0 : Math.max(0, this.clock() - this.runningSince);
    return this.accumulatedMs + running;
  }

  /** Есть что продолжать: партия начата или уже расставлены флаги. */
  get isInProgress(): boolean {
    return (
      (this.current.status === 'playing' && this.touched) ||
      (this.current.status === 'ready' && this.current.flagged.size > 0)
    );
  }

  dispatch(action: Action): boolean {
    if (this.paused) return false;
    const next =
      action.type === 'reveal'
        ? reveal(this.prepare(action.cell), action.cell)
        : toggleFlag(this.current, action.cell);
    if (next === this.current) return false;
    this.previous = this.current;
    this.current = next;
    this.touched = true;
    this.syncTimer();
    return true;
  }

  /** На уровне и в задаче дня мины встают на места при первом ходе. */
  private prepare(cell: number): Game {
    const { mode, current } = this;
    if (current.status !== 'ready' || current.flagged.has(cell)) return current;
    if (mode.kind !== 'level' && mode.kind !== 'daily') return current;
    return { ...current, firstCell: cell, mines: minesFrom(mode, cell) };
  }

  pause(): void {
    this.paused = true;
    this.syncTimer();
  }

  resume(): void {
    this.paused = false;
    this.syncTimer();
  }

  snapshot(): SavedGame {
    return {
      game: this.current,
      mode: this.mode,
      id: this.id,
      undos: this.undoCount,
      hints: this.hintCount,
      elapsedMs: Math.round(this.elapsedMs),
    };
  }

  /** Время идёт: игрок сейчас решает поле. */
  get isRunning(): boolean {
    return this.runningSince !== null;
  }

  private syncTimer(): void {
    const shouldRun = this.current.status === 'playing' && this.touched && !this.paused;
    if (shouldRun && this.runningSince === null) {
      this.runningSince = this.clock();
    } else if (!shouldRun && this.runningSince !== null) {
      this.accumulatedMs = this.elapsedMs;
      this.runningSince = null;
    }
  }

  get isFinished(): boolean {
    return isFinished(this.current);
  }
}
