// Записывает в игру решения полей, которые быстрый поиск совета сам не находит.
// Запуск: npm run routes (после npm run levels)
import { readFileSync, writeFileSync } from 'node:fs';
import { HINT_WIDTH, solve } from '../src/engine/solver';
import { freeGame, LEVEL_COUNT, levelGame, TIER_COUNT } from '../src/levels';

const { pools } = JSON.parse(readFileSync('tests/fixtures/solutions.json', 'utf8')) as { pools: string[][] };
for (let i = 0; i < LEVEL_COUNT; i++) {
  const { start, limit } = levelGame(i);
  if (!solve(start, limit, HINT_WIDTH)) throw new Error(`уровень ${i + 1} тоже требует записи`);
}
const lines: string[] = [];
for (let tier = 0; tier < TIER_COUNT; tier++) {
  pools[tier]!.forEach((moves, i) => {
    const { start, limit } = freeGame(tier, i);
    if (!solve(start, limit, HINT_WIDTH)) lines.push(`  '${tier}-${i}': '${moves}',`);
  });
}
writeFileSync('src/levels/routes.ts', `// Создано tools/make-routes.ts. Не править вручную.\n/** «трудность-поле»: ходы до пустого поля, плюс — добавление. */\nexport const ROUTES: Readonly<Record<string, string>> = {\n${lines.join('\n')}\n};\n`);
console.log(`записано решений: ${lines.length}`);
