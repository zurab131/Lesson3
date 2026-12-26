export const MAX_SIDE = 100;

export type Status = 'ready' | 'playing' | 'won' | 'lost';

/** 0 — готовый расклад уровня, 1 — случайный (v0.1), 2 — решаемый без угадывания. */
export type Generator = 0 | 1 | 2;

export interface Config {
  readonly width: number;
  readonly height: number;
  readonly mines: number;
}

export interface Game {
  readonly config: Config;
  readonly seed: string;
  readonly generator: Generator;
  readonly firstCell: number | null;
  readonly mines: ReadonlySet<number> | null;
  readonly revealed: ReadonlySet<number>;
  readonly flagged: ReadonlySet<number>;
  readonly explodedCell: number | null;
  readonly status: Status;
}

export function isValidConfig(c: Config): boolean {
  const side = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_SIDE;
  return (
    side(c.width) &&
    side(c.height) &&
    Number.isInteger(c.mines) &&
    c.mines >= 1 &&
    c.mines < c.width * c.height
  );
}

export function assertCell(config: Config, cell: number): void {
  if (!Number.isInteger(cell) || cell < 0 || cell >= config.width * config.height) {
    throw new RangeError(`Cell ${cell} is outside the board`);
  }
}

export function neighbours(config: Config, cell: number): number[] {
  const x = cell % config.width;
  const y = Math.floor(cell / config.width);
  const result: number[] = [];
  for (let ny = Math.max(0, y - 1); ny <= Math.min(config.height - 1, y + 1); ny++) {
    for (let nx = Math.max(0, x - 1); nx <= Math.min(config.width - 1, x + 1); nx++) {
      if (nx !== x || ny !== y) result.push(ny * config.width + nx);
    }
  }
  return result;
}
