// Превращает основу в новую игру: имя, номер, пакет Android и свой ключ подписи.
// Запускать один раз, до первой сборки:
//   node tools/new-game.mjs --id g003 --slug sudoku --en "Sudoku" --ru "Судоку"
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: { id: { type: 'string' }, slug: { type: 'string' }, en: { type: 'string' }, ru: { type: 'string' } },
});
const { id, slug, en, ru } = values;
if (!/^g\d{3}$/.test(id ?? '') || !/^[a-z][a-z0-9]*$/.test(slug ?? '') || !en || !ru) {
  console.error('Нужно: --id g003 --slug sudoku --en "Sudoku" --ru "Судоку"');
  process.exit(1);
}
if (/[<>&"'\\]/.test(en + ru)) throw new Error('В названии нельзя < > & кавычки и \\');

const OLD = 'com.g001.minesweeper.dev';
const pack = `com.${id}.${slug}.dev`;
const edit = (file, change) => {
  const before = readFileSync(file, 'utf8');
  const after = change(before);
  if (after === before) throw new Error(`${file}: нечего менять. Основа уже переименована?`);
  writeFileSync(file, after);
};

const java = 'android/app/src/main/java/com';
if (!existsSync(`${java}/g001/minesweeper/dev`)) throw new Error('Основа уже переименована.');

edit('package.json', (t) => {
  const json = JSON.parse(t);
  return `${JSON.stringify({ ...json, name: `${slug}-${id}`, version: '0.1.0' }, null, 2)}\n`;
});
edit('package-lock.json', (t) => {
  const json = JSON.parse(t);
  json.name = json.packages[''].name = `${slug}-${id}`;
  json.version = json.packages[''].version = '0.1.0';
  return `${JSON.stringify(json, null, 2)}\n`;
});
edit('capacitor.config.json', (t) => t.replace(OLD, pack).replace('"Minesweeper"', JSON.stringify(en)));
edit('index.html', (t) => t.replace('<title>Minesweeper</title>', `<title>${en}</title>`));
edit('tools/build-apk.mjs', (t) => t.replace('minesweeper-v', `${slug}-v`));
edit('android/app/build.gradle', (t) =>
  t.replaceAll(OLD, pack).replace(/versionCode \d+/, 'versionCode 1').replace(/versionName "[^"]+"/, 'versionName "0.1.0"'));
edit('android/app/src/main/res/values/strings.xml', (t) => t.replaceAll(OLD, pack).replaceAll('Minesweeper', en));
edit('android/app/src/main/res/values-ru/strings.xml', (t) => t.replaceAll('Сапёр', ru));

mkdirSync(`${java}/${id}/${slug}`, { recursive: true });
renameSync(`${java}/g001/minesweeper/dev`, `${java}/${id}/${slug}/dev`);
if (id !== 'g001') rmSync(`${java}/g001`, { recursive: true });
for (const file of readdirSync(`${java}/${id}/${slug}/dev`)) {
  edit(`${java}/${id}/${slug}/dev/${file}`, (t) => t.replaceAll(OLD, pack));
}

const key = 'android/debug.keystore';
if (!existsSync(key)) {
  execFileSync('keytool', ['-genkeypair', '-keystore', key, '-storepass', 'android', '-keypass', 'android',
    '-alias', 'androiddebugkey', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
    '-dname', 'CN=Android Debug,O=Android,C=US'], { stdio: 'inherit' });
}
console.log(`Готово: ${en} / ${ru}, ${pack}, версия 0.1.0.
Ключ ${key} нужен для всех следующих версий. В Git и в открытые папки его не класть, владельцу отдать отдельно.
Дальше: npm ci, npm test, npm run android:apk. Тексты, правила, картины и значок замените сами.`);
