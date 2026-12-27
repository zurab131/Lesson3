import { readFileSync } from 'node:fs';
import { add, addsLeft, newGame, pair, pairsOf, statusOf, type Game, type Move } from '../src/engine/game';
import { createRandom, randomBelow } from '../src/engine/prng';
import { modeGame, type Mode } from '../src/levels';

/** Поле из строк: точка — пусто. */
export const field = (...rows: string[]): number[] => Array.from(rows.join(''), (c) => (c === '.' ? 0 : Number(c)));

const parse = (text: string): Move[] =>
  text.split(' ').map((move) => (move === '+' ? 'add' : (move.split('-').map(Number) as [number, number])));
const file = JSON.parse(readFileSync('tests/fixtures/solutions.json', 'utf8')) as { levels: string[]; pools: string[][] };
export const levelSolution = (index: number): Move[] => parse(file.levels[index]!);
export const freeSolution = (tier: number, index: number): Move[] => parse(file.pools[tier]![index]!);

/** Ходы наугад, пока партия не кончится. */
export function randomMoves(mode: Mode, seed: string): { moves: Move[]; game: Game } {
  const random = createRandom(seed);
  let game = modeGame(mode);
  while (statusOf(game) === 'playing') {
    const pairs = pairsOf(game.board);
    if (pairs.length) {
      const [a, b] = pairs[randomBelow(random, pairs.length)]!;
      game = pair(game, a, b);
    } else game = add(game);
  }
  return { moves: [...game.moves], game };
}

/** Ходы, которые заводят партию в тупик. */
export function losingMoves(mode: Mode): Move[] {
  for (let i = 0; i < 500; i++) {
    const { moves, game } = randomMoves(mode, `lose-${i}`);
    if (statusOf(game) === 'stuck') return moves;
  }
  throw new Error('тупика не нашлось');
}
export { addsLeft, newGame };
