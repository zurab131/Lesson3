// Обязательный набор серии. Из корня игры: node src/canon/check.mjs
// Сборка APK запускает его сама и останавливается, если чего-то нет.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');
const errors = [];
const need = (ok, what) => { if (!ok) errors.push(what); };

const canon = JSON.parse(read('canon.json') || '{}');
need(/^g\d{3}$/.test(canon.gameId ?? ''), 'canon.json: нет gameId');
need(canon.canon === '1.8', 'canon.json: версия канона должна быть "canon": "1.8"');
const exceptions = [];
for (const [key, name] of [['hearts', 'три сердечка'], ['hints', 'три совета'], ['levels', 'не меньше 100 уровней']]) {
  const value = canon[key];
  if (typeof value === 'string' && /владел.*\d{2}\.\d{2}\.\d{4}/.test(value)) exceptions.push(`${name}: ${value}`);
  else need(value === true, `canon.json: ${name} — true или решение владельца с датой`);
}

const catalog = JSON.parse(read('src/library/catalog.json') || '{"games":[]}');
const card = catalog.games.find((g) => g.gameId === canon.gameId);
need(card, 'этой игры нет на полке «Наши игры»');
need(card?.trial || card?.status === 'published', 'на полке нет ссылки на папку игры в «GRIDMORO — Скачать игры»');
need(read('tests/e2e/canon.spec.ts').includes('canonTests('), 'нет tests/e2e/canon.spec.ts с общими проверками');
const manifest = read('android/app/src/main/AndroidManifest.xml');
// Строка с tools:node="remove" разрешение не просит, а убирает.
need(!/permission\.INTERNET"(?![^>]*remove)/.test(manifest) || canon.internet, 'приложение просит интернет без решения владельца');
// Игра может лежать и в папке внутри общего Git, поэтому спрашиваем у самого Git.
const tracked = (() => { try { return execFileSync('git', ['ls-files'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } })();
need(!tracked.match(/\.(keystore|jks|apk|aab)$/m), 'в Git попал ключ или APK');
for (const name of ['controller.ts', 'adapters.ts', 'entitlement.ts']) need(existsSync(`src/platform/ads/${name}`), `нет общего модуля рекламы: src/platform/ads/${name}`);
const shop = read('src/platform/ads/entitlement.ts');
need(!/['"`]\s*\$?\d+[.,]\d\d\s*(\$|₽|₾|USD)?['"`]/.test(shop), 'цена покупки зашита в код: её говорит только магазин');

const stop = () => {
  if (!errors.length) return;
  console.error(`Обязательный набор не выполнен, APK не собирать:\n- ${errors.join('\n- ')}`);
  process.exit(1);
};
stop();
try {
  execFileSync(process.execPath, ['src/library/update.mjs', 'check'], { stdio: 'inherit' });
} catch { errors.push('каталог «Наши игры» не прошёл проверку'); }
if (!process.argv.includes('--quick')) {
  try {
    execFileSync('npx', ['playwright', 'test', 'canon.spec', '--trace', 'off'], { stdio: 'inherit', shell: process.platform === 'win32' });
  } catch { errors.push('не прошли общие проверки, список выше'); }
}
stop();

const hash = createHash('sha256');
for (const name of ['rules.ts', 'texts.ts', 'tests.ts', 'check.mjs', '../platform/ads/controller.ts', '../platform/ads/adapters.ts', '../platform/ads/entitlement.ts']) hash.update(readFileSync(at(name)));
if (exceptions.length) console.log(`Исключения по решению владельца:\n- ${exceptions.join('\n- ')}`);
console.log(`Канон 1.8 выполнен, отпечаток ${hash.digest('hex').slice(0, 16)}`);
