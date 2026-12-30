/** Правила «Угадай слово». Без рисунков и слов на экране: только буквы, попытки и подсказки. */

/** Девять бесплатных попыток: столько палочек в рисунке. Решение владельца от 29.12.2026, дублируется в canon.json. */
export const TRIES = 9;
/** Туманная и точная подсказки. */
export const CLUES = 2;

export interface Puzzle {
  readonly word: string;
  /** Буквы, открытые с самого начала. */
  readonly opened: readonly string[];
  /** Сколько подсказок видно с самого начала. */
  readonly clues: number;
}

/** «А» — игрок назвал букву, «!А» — букву открыл совет, «?» — совет открыл подсказку. */
export type Move = string;

export interface Game {
  readonly puzzle: Puzzle;
  /** Палочки, стёртые за рекламу. */
  readonly extra: number;
  readonly moves: readonly Move[];
  /** Известные буквы слова. */
  readonly found: readonly string[];
  /** Названные буквы, которых в слове нет. */
  readonly missed: readonly string[];
  readonly clues: number;
}

export const lettersOf = (word: string): string[] => [...new Set(word)];
export const newGame = (puzzle: Puzzle): Game => ({
  puzzle, extra: 0, moves: [], found: puzzle.opened, missed: [], clues: puzzle.clues,
});

export const triesLeft = ({ extra, missed }: Game): number => TRIES + extra - missed.length;
export const hiddenLetters = ({ puzzle, found }: Game): string[] => lettersOf(puzzle.word).filter((letter) => !found.includes(letter));

export function statusOf(game: Game): 'playing' | 'stuck' | 'won' {
  if (hiddenLetters(game).length === 0) return 'won';
  return triesLeft(game) > 0 ? 'playing' : 'stuck';
}

/** Ход не по правилам возвращает ту же партию: уже названная буква ничего не стоит. */
export function apply(game: Game, move: Move): Game {
  if (statusOf(game) !== 'playing') return game;
  const { puzzle, found, missed } = game;
  const moves = [...game.moves, move];
  if (move === '?') return game.clues < CLUES ? { ...game, moves, clues: game.clues + 1 } : game;
  const letter = move.replace('!', '');
  if (letter.length !== 1 || found.includes(letter) || missed.includes(letter)) return game;
  if (puzzle.word.includes(letter)) return { ...game, moves, found: [...found, letter] };
  return move === letter ? { ...game, moves, missed: [...missed, letter] } : game;
}

/** Стирает одну палочку. */
export const eraseStick = (game: Game): Game => (statusOf(game) === 'stuck' ? { ...game, extra: game.extra + 1 } : game);

/** Что сделает «Совет»: сначала подсказка, потом первая неоткрытая буква слова. */
export const adviceFor = (game: Game): Move => (game.clues < CLUES ? '?' : `!${hiddenLetters(game)[0]}`);
export const hintsUsed = ({ moves }: Game): number => moves.filter((move) => move === '?' || move.startsWith('!')).length;

/** Повторяет партию по записи. Null, если запись не по правилам. */
export function replay(puzzle: Puzzle, extra: number, moves: readonly Move[]): Game | null {
  let game = newGame(puzzle);
  let given = 0;
  const fill = () => {
    while (statusOf(game) === 'stuck' && given < extra) {
      game = eraseStick(game);
      given++;
    }
  };
  for (const move of moves) {
    fill();
    const next = apply(game, move);
    if (next === game) return null;
    game = next;
  }
  fill();
  return given === extra ? game : null;
}
