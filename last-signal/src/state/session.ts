import { FREE_HINTS, heartsLeft, hintsLeft, mustChoose } from '../canon/rules';
import { solve } from '../engine/count';
import { findSlip, sameSlip, type Slip } from '../engine/hint';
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
  /** Решение у поля одно, поэтому неверный ход виден сразу. */
  readonly solution: number[][] | null;
  /** Чем плох последний ход: клетка, куда линия свернула, и новая ли это ошибка. */
  slip: { cell: number; fresh: boolean } | null = null;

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
    /** Разные ошибки этой партии. Каждая забирает сердечко один раз. */
    private readonly mistakes: Slip[],
    /** Попытки, полученные за рекламу. */
    private extra: number,
    /** Игрок отказался от продолжения. */
    private over: boolean,
    elapsedMs: number,
    private readonly clock: Clock,
  ) {
    this.solution = solve(puzzle);
    this.accumulatedMs = elapsedMs;
  }

  static start(mode: Mode, id: string, clock: Clock): Session {
    const puzzle = puzzleOf(mode);
    return new Session(puzzle, mode, id, emptyLines(puzzle), [], 0, 0, [], [], 0, false, 0, clock);
  }

  /** Восстановленная партия всегда стоит на паузе. */
  static restore(s: SavedGame, clock: Clock): Session {
    const session = new Session(s.puzzle, s.mode, s.id, s.lines, [...s.past], s.hints, s.bonus, [...s.grants], [...s.mistakes], s.extra, s.over, s.elapsedMs, clock);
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

  get hearts(): number {
    return heartsLeft(this.mistakes.length, this.extra);
  }

  /** Сердечек нет, и неверный ход ещё на поле: вернуть его за рекламу или закончить. */
  get isStuck(): boolean {
    return !this.over && mustChoose(this.mistakes.length, this.extra);
  }

  get isLost(): boolean {
    return this.over;
  }

  /** Партия честная: без советов и возврата за рекламу. Только такая идёт в рекорды и даёт звезду. */
  get isClean(): boolean {
    return this.hintCount === 0 && this.extra === 0;
  }

  get joined(): number {
    return joinedCount(this.puzzle, this.current);
  }

  get filled(): number {
    return filledCount(this.puzzle, this.current);
  }

  get isWon(): boolean {
    return isSolved(this.puzzle, this.current);
  }

  /** Ходить больше некуда: победа или проигрыш. */
  get isFinished(): boolean {
    return this.over || this.isWon;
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
    if (this.paused || this.isFinished || this.isStuck || sameLines(lines, this.current)) return false;
    const found = this.solution && findSlip(this.solution, this.current, lines);
    const fresh = !!found && !this.mistakes.some((old) => sameSlip(old, found.slip));
    if (found && fresh) this.mistakes.push(found.slip);
    this.slip = found && { cell: found.cell, fresh };
    this.past.push(this.current);
    this.current = lines;
    this.wake();
    return true;
  }

  undo(): boolean {
    if (this.paused || this.isStuck || !this.canUndo) return false;
    this.current = this.past.pop()!;
    this.slip = null;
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

  /** Реклама досмотрена: неверный ход возвращается, есть ещё одна попытка. false — эта награда уже выдана. */
  grantTry(rewardId: string): boolean {
    if (!this.isStuck || this.grants.includes(rewardId)) return false;
    this.grants.push(rewardId);
    this.extra++;
    this.current = this.past.pop() ?? this.current;
    this.slip = null;
    this.wake();
    return true;
  }

  giveUp(): boolean {
    if (!this.isStuck) return false;
    this.wake();
    this.over = true;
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
    this.runningSince = this.paused || this.isFinished || this.isStuck ? null : this.activeAt;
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
      mistakes: [...this.mistakes],
      extra: this.extra,
      over: this.over,
      elapsedMs: Math.round(this.elapsedMs),
    };
  }
}

export { FREE_HINTS };
