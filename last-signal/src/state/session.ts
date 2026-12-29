import { FREE_HINTS, hintsLeft } from '../canon/rules';
import { emptyLines, erase, filledCount, isSolved, joinedCount, sameLines, type Lines } from '../engine/lines';
import type { Puzzle } from '../engine/puzzle';
import { puzzleOf, type Mode } from '../levels';
import type { SavedGame } from './save';

/** Столько без ходов и советов время ещё идёт, дальше замирает: телефон могли просто оставить. */
export const IDLE_MS = 120_000;
/** Сколько отмен помнит сохранение. Пока игра открыта, отмен сколько угодно. */
export const SAVED_UNDOS = 40;
/** Монотонные часы, мс. */
export type Clock = () => number;

/** Одна партия вместе с её временем. Единственное место, где меняется состояние игры. */
export class Session {
  private accumulatedMs: number;
  private runningSince: number | null = null;
  private paused = false;
  /** Последний ход, совет или возврат в партию. */
  private activeAt = 0;

  private constructor(
    readonly puzzle: Puzzle,
    readonly mode: Mode,
    /** Отличает одну партию от другой, даже если уровень тот же. */
    readonly id: string,
    private current: Lines,
    private past: Lines[],
    private hintCount: number,
    private bonusCount: number,
    /** Номера уже выданных наград: одна награда — один раз, даже после сбоя. */
    private readonly grants: string[],
    elapsedMs: number,
    private readonly clock: Clock,
  ) {
    this.accumulatedMs = elapsedMs;
  }

  static start(mode: Mode, id: string, clock: Clock): Session {
    const puzzle = puzzleOf(mode);
    return new Session(puzzle, mode, id, emptyLines(puzzle), [], 0, 0, [], 0, clock);
  }

  /** Восстановленная партия всегда стоит на паузе. */
  static restore(s: SavedGame, clock: Clock): Session {
    const session = new Session(s.puzzle, s.mode, s.id, s.lines, [...s.past], s.hints, s.bonus, [...s.grants], s.elapsedMs, clock);
    session.paused = true;
    return session;
  }

  get lines(): Lines {
    return this.current;
  }

  get hints(): number {
    return this.hintCount;
  }

  get hintsLeft(): number {
    return hintsLeft(this.hintCount, this.bonusCount);
  }

  get canUndo(): boolean {
    return this.past.length > 0 && !this.isFinished;
  }

  /** Партия честная: без советов. Только такая идёт в рекорды и даёт звезду. */
  get isClean(): boolean {
    return this.hintCount === 0;
  }

  get joined(): number {
    return joinedCount(this.puzzle, this.current);
  }

  get filled(): number {
    return filledCount(this.puzzle, this.current);
  }

  get isFinished(): boolean {
    return isSolved(this.puzzle, this.current);
  }

  /** Все станции связаны, но пустые клетки остались: сигнал ещё не прошёл. */
  get isGapped(): boolean {
    return this.joined === this.puzzle.pairs.length && !this.isFinished;
  }

  /** Есть что продолжать. */
  get isInProgress(): boolean {
    return !this.isFinished && (this.past.length > 0 || this.hintCount > 0 || this.accumulatedMs > 5000);
  }

  /** Новые линии после движения, совета или стирания. Одно действие — одна отмена. */
  commit(lines: Lines): boolean {
    if (this.paused || this.isFinished || sameLines(lines, this.current)) return false;
    this.past.push(this.current);
    this.current = lines;
    this.wake();
    return true;
  }

  undo(): boolean {
    if (this.paused || !this.canUndo) return false;
    this.current = this.past.pop()!;
    this.wake();
    return true;
  }

  erase(pair: number): boolean {
    return this.commit(erase(this.puzzle, this.current, pair));
  }

  /** Стереть всё. Можно вернуть одной отменой. */
  clear(): boolean {
    return this.commit(emptyLines(this.puzzle));
  }

  /** Тратит совет. false — бесплатные кончились. */
  useHint(): boolean {
    if (this.hintsLeft === 0) return false;
    this.hintCount++;
    this.wake();
    return true;
  }

  /** Совет за рекламу. false — эта награда уже выдана. */
  grantHint(rewardId: string): boolean {
    if (this.grants.includes(rewardId)) return false;
    this.grants.push(rewardId);
    this.bonusCount++;
    return true;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get elapsedMs(): number {
    if (this.runningSince === null) return this.accumulatedMs;
    const until = Math.min(this.clock(), this.activeAt + IDLE_MS);
    return this.accumulatedMs + Math.max(0, until - this.runningSince);
  }

  /** Время идёт: игрок сейчас решает поле. */
  get isRunning(): boolean {
    return this.runningSince !== null && this.clock() - this.activeAt < IDLE_MS;
  }

  pause(): void {
    this.paused = true;
    this.accumulatedMs = this.elapsedMs;
    this.runningSince = null;
  }

  resume(): void {
    this.paused = false;
    this.wake();
  }

  /** Игрок что-то сделал. Простой, если он был, в счёт не идёт. */
  wake(): void {
    this.accumulatedMs = this.elapsedMs;
    this.activeAt = this.clock();
    this.runningSince = this.paused || this.isFinished ? null : this.activeAt;
  }

  snapshot(): SavedGame {
    return {
      puzzle: this.puzzle,
      mode: this.mode,
      id: this.id,
      lines: this.current,
      past: this.past.slice(-SAVED_UNDOS),
      hints: this.hintCount,
      bonus: this.bonusCount,
      grants: this.grants.slice(-20),
      elapsedMs: Math.round(this.elapsedMs),
    };
  }
}

export { FREE_HINTS };
