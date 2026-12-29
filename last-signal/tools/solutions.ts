/** Ответы для автотестов и съёмки: номер уровня → пути. В игру не входит. */
import { writeFileSync } from 'node:fs';
import { solve } from '../src/engine/count';
import { LEVEL_COUNT, levelPuzzle } from '../src/levels';

const all = Array.from({ length: LEVEL_COUNT }, (_, i) => solve(levelPuzzle(i)));
writeFileSync(process.argv[2]!, JSON.stringify(all));
