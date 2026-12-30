import { FREE_HINTS, heartsLeft, hintsLeft, isPossible, mustChoose } from '../canon/rules';
import { isInPuzzle, isShipCell, isSolved, puzzleMarks, type Puzzle } from '../engine/puzzle';
import { DEEP, factsOf, reason, type Step } from '../engine/reason';
import { Mark } from '../engine/match';
import { LEVEL_COUNT, puzzleOf, type Mode } from '../levels';
import { isDay } from './days';
import { IDLE_LIMIT_MS, Stopwatch, type Clock } from './stopwatch';

export interface SavedQuest {
  mode: Mode;
  id: string;
  /** Выстрелы и отметки «вода» по порядку. Всё остальное получается из них. */
  shots: readonly number[];
  notes: readonly number[];
  hints: number;
  /** Номера наград за рекламу: дополнительные попытки и советы. */
  tries: readonly string[];
  rewards: readonly string[];
  elapsedMs: number;
  idleMs: number | null;
}

/** Совет решателя или указание на неверную отметку: совет не верит ошибкам игрока. */
export type QuestHint = { readonly kind: 'step'; readonly step: Step } | { readonly kind: 'wrong'; readonly cells: readonly number[] };

/** Одна морская задача: уровень путешествия или задача дня. */
export class Quest {
  readonly puzzle: Puzzle;
  private readonly watch: Stopwatch;
  private over = false;

  private constructor(private saved: SavedQuest, clock: Clock) {
    this.puzzle = puzzleOf(saved.mode);
    this.watch = new Stopwatch(clock, saved.elapsedMs, saved.idleMs);
  }
  static start = (mode: Mode, id: string, clock: Clock): Quest =>
    new Quest({ mode, id, shots: [], notes: [], hints: 0, tries: [], rewards: [], elapsedMs: 0, idleMs: null }, clock);
  static restore = (saved: SavedQuest, clock: Clock): Quest => new Quest(saved, clock);

  get mode(): Mode {
    return this.saved.mode;
  }
  get id(): string {
    return this.saved.id;
  }
  get shots(): readonly number[] {
    return this.saved.shots;
  }
  get marks(): Mark[] {
    return puzzleMarks(this.puzzle, this.saved.shots);
  }
  /** Отметки, которые ещё что-то значат: открытую клетку отмечать незачем. */
  get notes(): number[] {
    const { marks } = this;
    return this.saved.notes.filter((cell) => marks[cell] === Mark.UNKNOWN);
  }
  get mistakes(): number {
    return this.saved.shots.filter((cell) => !isShipCell(this.puzzle, cell)).length;
  }
  /** В задаче дня сердечек нет: ошибки только отмечаются (Библия, статьи 37 и 60). */
  get hasHearts(): boolean {
    return this.saved.mode.kind === 'level';
  }
  get hearts(): number {
    return heartsLeft(this.mistakes, this.saved.tries.length);
  }
  /** Сердечки кончились: игрок решает, продолжать ли. */
  get mustChoose(): boolean {
    return this.hasHearts && !this.isFinished && mustChoose(this.mistakes, this.saved.tries.length);
  }
  get isSolved(): boolean {
    return isSolved(this.puzzle, this.saved.shots);
  }
  get isFinished(): boolean {
    return this.over || this.isSolved;
  }
  get isStarted(): boolean {
    return this.saved.shots.length + this.saved.notes.length + this.saved.hints > 0;
  }
  /** Без советов и ошибок: за это звезда. */
  get isClean(): boolean {
    return this.saved.hints === 0 && this.mistakes === 0;
  }
  get usedHints(): number {
    return this.saved.hints;
  }
  get elapsedMs(): number {
    return this.watch.elapsedMs;
  }
  get hintsLeft(): number {
    return hintsLeft(this.saved.hints, this.saved.rewards.length);
  }

  /** `null` — стрелять сюда незачем: клетка уже известна. */
  fire(cell: number): 'hit' | 'sunk' | 'miss' | null {
    if (this.isFinished || this.mustChoose || !isInPuzzle(this.puzzle.size, cell) || this.marks[cell] !== Mark.UNKNOWN) return null;
    this.moved({ shots: [...this.saved.shots, cell] });
    const mark: Mark = this.marks[cell]!;
    return ({ [Mark.HIT]: 'hit', [Mark.SUNK]: 'sunk' } as const)[mark as number] ?? 'miss';
  }
  /** Ставит или снимает отметку «вода». За неё сердечек не берут. */
  note(cell: number): boolean {
    if (this.isFinished || this.mustChoose || !isInPuzzle(this.puzzle.size, cell) || this.marks[cell] !== Mark.UNKNOWN) return false;
    const { notes } = this.saved;
    this.moved({ notes: notes.includes(cell) ? notes.filter((c) => c !== cell) : [...notes, cell] });
    return true;
  }

  /** Что подсказал бы решатель. Неверные отметки важнее нового хода. `null` — короткого рассуждения нет. */
  findHint(): QuestHint | null {
    const { puzzle, notes } = this;
    const wrong = notes.filter((cell) => isShipCell(puzzle, cell));
    if (wrong.length) return { kind: 'wrong', cells: wrong };
    const step = reason(factsOf(puzzle, this.saved.shots, notes), DEEP);
    return step && { kind: 'step', step };
  }
  useHint(): boolean {
    if (this.hintsLeft === 0) return false;
    this.saved = { ...this.saved, hints: this.saved.hints + 1 };
    return true;
  }
  /** Награды за рекламу. false — эта уже выдана. */
  grantHint(id: string): boolean {
    if (this.saved.rewards.includes(id)) return false;
    this.saved = { ...this.saved, rewards: [...this.saved.rewards, id] };
    return true;
  }
  grantTry(id: string): boolean {
    if (!this.mustChoose || this.saved.tries.includes(id)) return false;
    this.saved = { ...this.saved, tries: [...this.saved.tries, id] };
    return true;
  }
  giveUp(): void {
    this.over = true;
    this.watch.set(false);
  }

  resume(): void {
    this.watch.set(!this.isFinished && !this.mustChoose);
  }
  pause(): void {
    this.watch.set(false);
  }
  snapshot(): SavedQuest {
    const { idleMs } = this.watch;
    return { ...this.saved, elapsedMs: Math.round(this.elapsedMs), idleMs: idleMs === null ? null : Math.round(idleMs) };
  }

  private moved(part: Partial<SavedQuest>): void {
    this.saved = { ...this.saved, ...part };
    this.watch.moved();
    if (this.isFinished || this.mustChoose) this.watch.set(false);
  }
}

export const QUEST_VERSION = 1;
export const serializeQuest = (saved: SavedQuest): string => JSON.stringify({ v: QUEST_VERSION, ...saved });

export function parseMode(raw: unknown): Mode | null {
  const { kind, index, day } = (raw ?? {}) as Record<string, unknown>;
  if (kind === 'level' && Number.isInteger(index) && (index as number) >= 0 && (index as number) < LEVEL_COUNT) return { kind, index: index as number };
  return kind === 'daily' && isDay(day) ? { kind, day } : null;
}

/** Возвращает `null`, если запись повреждена или ходы не по правилам. */
export function parseQuest(raw: unknown): SavedQuest | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { v, mode: savedMode, id, shots, notes, hints, tries, rewards, elapsedMs, idleMs } = raw as Record<string, unknown>;
  const mode = parseMode(savedMode);
  if (v !== QUEST_VERSION || !mode || typeof id !== 'string') return null;
  const { size, open, ...puzzle } = puzzleOf(mode);
  const isList = (list: unknown): list is number[] => Array.isArray(list) && list.every((c) => isInPuzzle(size, c)) && new Set(list).size === list.length;
  const isIds = (list: unknown): list is string[] => Array.isArray(list) && list.every((r) => typeof r === 'string') && new Set(list).size === list.length;
  if (!isList(shots) || !isList(notes) || !isIds(tries) || !isIds(rewards) || shots.some((c) => open.includes(c))) return null;
  const mistakes = shots.filter((c) => !isShipCell({ size, open, ...puzzle }, c)).length;
  if (mode.kind === 'level' ? !isPossible(mistakes, tries.length) : tries.length > 0) return null;
  if (!Number.isSafeInteger(hints) || (hints as number) < 0 || (hints as number) > FREE_HINTS + rewards.length) return null;
  if (typeof elapsedMs !== 'number' || !(elapsedMs >= 0 && Number.isFinite(elapsedMs))) return null;
  if (idleMs === null ? elapsedMs > 0 : !(typeof idleMs === 'number' && idleMs >= 0 && idleMs <= IDLE_LIMIT_MS)) return null;
  return { mode, id, shots, notes, hints: hints as number, tries, rewards, elapsedMs, idleMs: idleMs as number | null };
}
