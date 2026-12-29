// Собирает сжатый APK для телефона, кладёт его в release/ и печатает SHA-256.
//   node tools/build-apk.mjs                  — приёмочная сборка: без полного канона не соберётся
//   node tools/build-apk.mjs --before-acceptance — сборка для проверки до решений владельца, это видно по имени файла
//   … --admob                                 — с настоящим модулем AdMob и тестовыми номерами Google
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const early = process.argv.includes('--before-acceptance');
const admob = process.argv.includes('--admob');
const windows = process.platform === 'win32';
const run = (command, args, options = {}) => execFileSync(windows && command === './gradlew' ? 'gradlew.bat' : command, args, { stdio: 'inherit', shell: windows, ...options });

try {
  run(process.execPath, ['src/canon/check.mjs']);
} catch {
  if (!early) process.exit(1);
  console.log('\nКанон ещё не выполнен, причины выше. Сборка только для проверки: не раздавать и не класть в «Скачать игры».\n');
}
run('npx', ['tsc']);
run('npx', ['vite', 'build', ...(admob ? ['--mode', 'admob'] : [])]);
run('npx', ['cap', 'sync', 'android']);

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const flavor = admob ? 'admob' : 'offline';
run('./gradlew', [`assemble${flavor[0].toUpperCase()}${flavor.slice(1)}Phone`, '--console=plain', '-q'], { cwd: 'android' });
mkdirSync('release', { recursive: true });
const name = `last-signal-v${version}${early ? '-do-priemki' : ''}${admob ? '-admob-test' : ''}.apk`;
copyFileSync(`android/app/build/outputs/apk/${flavor}/phone/app-${flavor}-phone.apk`, `release/${name}`);
const hash = createHash('sha256').update(readFileSync(`release/${name}`)).digest('hex');
writeFileSync(`release/${name}.sha256`, `${hash}  ${name}\n`);
console.log(`release/${name}\nSHA-256 ${hash}`);
