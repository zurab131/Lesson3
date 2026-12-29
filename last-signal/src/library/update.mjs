// Проверка и обновление общего каталога. Из корня любой игры GRIDMORO, нужен Node.js 24:
//   node src/library/update.mjs check
//   node src/library/update.mjs signal       — текст сигнала для чатов всех игр
//   node src/library/update.mjs publish g001 android https://play.google.com/store/apps/details?id=… 2027-02-01
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { catalogErrors } from './catalog.ts';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const catalog = JSON.parse(readFileSync(at('catalog.json'), 'utf8'));
const [command = 'check', id, store, url, day] = process.argv.slice(2);

if (command === 'publish') {
  const game = catalog.games.find((g) => g.gameId === id);
  if (!game) throw new Error(`Нет игры ${id}`);
  Object.assign(game, { status: 'published', publishedAt: game.publishedAt ?? day, stores: { ...game.stores, [store]: url } });
  // Вышла в магазине — пробная ссылка больше не нужна.
  delete game.trial;
  catalog.catalogVersion++;
} else if (command !== 'check' && command !== 'signal') throw new Error(`Неизвестная команда ${command}`);

const errors = catalogErrors(catalog);
const images = catalog.games.flatMap((g) => [g.icon, g.screenshot]);
for (const name of images) if (!existsSync(at(`assets/${name}`))) errors.push(`нет файла assets/${name}`);
if (errors.length) {
  console.error(`Каталог не принят, файл не изменён:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
if (command === 'publish') writeFileSync(at('catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);

// Одинаковое число во всех играх означает одинаковую полку.
const hash = createHash('sha256');
for (const name of ['catalog.json', 'catalog.ts', 'view.ts', 'library.css', ...images.map((i) => `assets/${i}`)]) hash.update(readFileSync(at(name)));
const mark = hash.digest('hex').slice(0, 16);
console.log(`Каталог ${catalog.catalogVersion}, игр: ${catalog.games.length}, отпечаток ${mark}`);

if (command === 'publish') console.log('\nНАПОМНИТЬ ВЛАДЕЛЬЦУ: раздел «Перед публикацией» в src/library/README.md. Он сам просил об этом.');
if (command === 'publish' || command === 'signal') {
  const list = catalog.games.map((g) => `${g.gameId} ${g.title.ru}: ${g.status === 'published' ? `вышла ${g.publishedAt}` : g.trial ? 'пробная версия на Диске' : 'скоро'}`);
  console.log(`
СИГНАЛ GRIDMORO: обновить «Наши игры» до каталога ${catalog.catalogVersion}
${list.join('\n')}
1. Замените папку src/library целиком на эталон, ничего в ней не меняя.
2. node src/library/update.mjs check — отпечаток должен быть ${mark}.
3. Прогоните тесты, поднимите номер сборки, соберите новую версию игры и сдайте на проверку.
4. Ответьте: игра, версия, отпечаток.`);
}
