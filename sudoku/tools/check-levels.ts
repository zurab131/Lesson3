// Полная проверка уровней: каждая возможная первая клетка. Запуск: node dist-tools/check-levels.js <номер с нуля> <шаг>
import { levelGame, minesFrom } from '../src/levels';
import { solve } from '../src/engine/solver';

const from = Number(process.argv[2] ?? 0);
const step = Number(process.argv[3] ?? 1);
for (let index = from; index < 100; index += step) {
  const { config, mines, firstCell } = levelGame(index);
  const area = config.width * config.height;
  const goal = solve(config, mines!, firstCell!).steps.pair;
  let [bad, slowest, widest, gap] = [0, 0, 0, 0];
  for (let first = 0; first < area; first++) {
    const began = performance.now();
    const placed = minesFrom({ kind: 'level', index }, first);
    slowest = Math.max(slowest, performance.now() - began);
    const { solved, opening, steps } = solve(config, placed, first);
    if (!solved || opening < 4 || placed.size !== config.mines || (index >= 5 && opening / (area - config.mines) >= 0.5)) bad++;
    widest = Math.max(widest, opening / (area - config.mines));
    gap = Math.max(gap, Math.abs(steps.pair - goal));
  }
  console.log(`${index + 1} ${config.width}x${config.height} мин ${config.mines} приёмов ${goal} плохих ${bad} дольше всего ${slowest.toFixed(0)} мс открыто до ${widest.toFixed(2)} разница до ${gap}`);
}
