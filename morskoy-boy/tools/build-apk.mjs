// Собирает APK, кладёт его в release/ и печатает SHA-256.
// npm run android:apk            обычная сборка: без сети, вместо ролика подписанное окно
// npm run android:apk -- ads     с модулем AdMob и тестовыми номерами Google
// Ключ --pending собирает версию для проверки, пока владелец не решил спорные статьи канона. Готовой она не считается.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const windows = process.platform === 'win32';
const run = (command, args, options = {}) => execFileSync(command, args, { stdio: 'inherit', shell: windows, ...options });
const ads = process.argv.includes('ads');

try {
  run(process.execPath, ['src/canon/check.mjs', ...(process.argv.includes('--quick') ? ['--quick'] : [])]);
} catch {
  if (!process.argv.includes('--pending')) process.exit(1);
  console.warn('\nВНИМАНИЕ: канон не выполнен, список выше. Это сборка только для проверки, публиковать её нельзя.\n');
}
run('npx', ['tsc']);
run('npx', ['vite', 'build', ...(ads ? ['--mode', 'admob'] : [])]);
run('npx', ['cap', 'sync', 'android']);
run(windows ? 'gradlew.bat' : './gradlew', [ads ? 'assembleAdmobPhone' : 'assembleOfflinePhone'], { cwd: 'android' });

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const flavor = ads ? 'admob' : 'offline';
const name = `morskoy-boy-v${version}${ads ? '-admob-test' : ''}.apk`;
mkdirSync('release', { recursive: true });
copyFileSync(`android/app/build/outputs/apk/${flavor}/phone/app-${flavor}-phone.apk`, `release/${name}`);
const hash = createHash('sha256').update(readFileSync(`release/${name}`)).digest('hex');
writeFileSync(`release/${name}.sha256`, `${hash}  ${name}\n`);
console.log(`release/${name}\nSHA-256 ${hash}`);
