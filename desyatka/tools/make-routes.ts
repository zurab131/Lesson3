// Записывает в игру решения полей, которые быстрый поиск совета сам не находит.
// Запуск: npm run routes (после npm run levels)
import { readFileSync, writeFileSync } from 'node:fs';
import { HINT_WIDTH, solve } from '../src/engine/solver';
import { freeGame, LEVEL_COUNT, levelGame, TIER_COUNT } from '../src/levels';

const { levels, pools } = JSON.parse(readFileSync('tests/fixtures/solutions.json', 'utf8')) as { levels: string[]; pools: string[][] };
const lines: string[] = [];
for (let i = 0; i < LEVEL_COUNT; i++) {
  const { start, limit } = levelGame(i);
  if (!solve(start, limit, HINT_WIDTH)) lines.push(`  'level-${i}': '${levels[i]}',`);
}
for (let tier = 0; tier < TIER_COUNT; tier++) {
  pools[tier]!.forEach((moves, i) => {
    const { start, limit } = freeGame(tier, i);
    if (!solve(start, limit, HINT_WIDTH)) lines.push(`  '${tier}-${i}': '${moves}',`);
  });
}
writeFileSync('src/levels/routes.ts', `// Создано tools/make-routes.ts. Не править вручную.\n/** «трудность-поле» или «level-номер с нуля»: ходы до пустого поля, плюс — добавление. */\nexport const ROUTES: Readonly<Record<string, string>> = {\n${lines.join('\n')}\n};\n`);
console.log(`записано решений: ${lines.length}`);
