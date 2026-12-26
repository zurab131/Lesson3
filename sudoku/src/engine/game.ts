import { assertCell, isValidConfig, neighbours, type Config, type Game, type Generator } from './grid';
import { createRandom, randomBelow } from './prng';
import { solve } from './solver';

export * from './grid';

/** Случайный расклад. Алгоритм не менять: на нём стоят сохранённые партии. */
export function randomMines(config: Config, seed: string, firstCell: number): Set<number> {
  if (!isValidConfig(config)) throw new RangeError('Invalid board configuration');
  assertCell(config, firstCell);
  const area = config.width * config.height;
  const safeZone = new Set([firstCell, ...neighbours(config, firstCell)]);
  // Не хватает места для свободной области: безопасной остаётся сама клетка.
  const safe = area - safeZone.size >= config.mines ? safeZone : new Set([firstCell]);

  const candidates: number[] = [];
  for (let cell = 0; cell < area; cell++) if (!safe.has(cell)) candidates.push(cell);

  const random = createRandom(
    [1, config.width, config.height, config.mines, firstCell, seed].join('|'),
  );
  const mines = new Set<number>();
  for (let i = 0; i < config.mines; i++) {
    const j = i + randomBelow(random, candidates.length - i);
    const picked = candidates[j]!;
    candidates[j] = candidates[i]!;
    candidates[i] = picked;
    mines.add(picked);
  }
  return mines;
}

export const MAX_ATTEMPTS = 3000;

/** Перебирает расклады, пока решатель не пройдёт поле без угадывания. */
export function noGuessMines(config: Config, seed: string, firstCell: number): Set<number> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const mines = randomMines(config, `${seed}#${attempt}`, firstCell);
    if (solve(config, mines, firstCell).solved) return mines;
  }
  throw new Error('No solvable layout for this configuration');
}

export function generateMines(
  generator: Generator,
  config: Config,
  seed: string,
  firstCell: number,
): Set<number> {
  return (generator === 2 ? noGuessMines : randomMines)(config, seed, firstCell);
}

/** Партия с готовым раскладом. Стартовая область уже открыта. */
export function presetGame(config: Config, seed: string, mines: Iterable<number>, start: number): Game {
  const game = newGame(config, seed, 0);
  return reveal({ ...game, mines: new Set(mines), firstCell: start }, start);
}

export function newGame(config: Config, seed: string, generator: Generator = 1): Game {
  if (!isValidConfig(config)) throw new RangeError('Invalid board configuration');
  return {
    config: { ...config },
    seed,
    generator,
    firstCell: null,
    mines: null,
    revealed: new Set(),
    flagged: new Set(),
    explodedCell: null,
    status: 'ready',
  };
}

export function isFinished(game: Game): boolean {
  return game.status === 'won' || game.status === 'lost';
}

/** Число мин вокруг клетки. До первого хода расклада нет, поэтому 0. */
export function adjacentMines(game: Game, cell: number): number {
  const { mines } = game;
  if (!mines) return 0;
  let count = 0;
  for (const n of neighbours(game.config, cell)) if (mines.has(n)) count++;
  return count;
}

export function minesLeft(game: Game): number {
  return game.config.mines - game.flagged.size;
}

/** Недопустимый ход возвращает тот же самый объект. */
export function reveal(game: Game, cell: number): Game {
  assertCell(game.config, cell);
  if (isFinished(game) || game.revealed.has(cell) || game.flagged.has(cell)) return game;

  const firstCell = game.firstCell ?? cell;
  const mines = game.mines ?? generateMines(game.generator, game.config, game.seed, firstCell);
  const started: Game = { ...game, firstCell, mines, status: 'playing' };

  const revealed = new Set(game.revealed);
  revealed.add(cell);
  if (mines.has(cell)) return { ...started, revealed, explodedCell: cell, status: 'lost' };

  const queue = [cell];
  while (queue.length > 0) {
    const current = queue.pop()!;
    if (adjacentMines(started, current) !== 0) continue;
    for (const n of neighbours(game.config, current)) {
      if (!revealed.has(n) && !game.flagged.has(n)) {
        revealed.add(n);
        queue.push(n);
      }
    }
  }

  const safeCells = game.config.width * game.config.height - game.config.mines;
  return { ...started, revealed, status: revealed.size === safeCells ? 'won' : 'playing' };
}

export function toggleFlag(game: Game, cell: number): Game {
  assertCell(game.config, cell);
  if (isFinished(game) || game.revealed.has(cell)) return game;
  const flagged = new Set(game.flagged);
  if (!flagged.delete(cell)) flagged.add(cell);
  return { ...game, flagged };
}
