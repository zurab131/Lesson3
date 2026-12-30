// Собирает пробный APK, кладёт его в release/ и печатает SHA-256.
// node tools/build-apk.mjs — обычный, без сети; с --admob — с модулем AdMob и тестовыми номерами Google.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const admob = process.argv.includes('--admob');
const flavor = admob ? 'admob' : 'offline';
// Набор GRIDMORO. Пробная сборка может ждать решения владельца, магазинная без выполненного набора не собирается.
try {
  execFileSync(process.execPath, ['src/canon/check.mjs', '--quick'], { stdio: 'inherit' });
} catch {
  if (!readFileSync('android/app/build.gradle', 'utf8').match(/applicationId "[^"]+\.dev"/)) process.exit(1);
  console.warn('Канон ещё не подтверждён: это только пробный APK, для магазина он не годится.');
}
const windows = process.platform === 'win32';
execFileSync(windows ? 'gradlew.bat' : './gradlew', [`assemble${admob ? 'Admob' : 'Offline'}Debug`], {
  cwd: 'android',
  stdio: 'inherit',
  shell: windows,
});
mkdirSync('release', { recursive: true });
const name = `desyatka-v${version}-${admob ? 'admob-test' : 'debug'}.apk`;
copyFileSync(`android/app/build/outputs/apk/${flavor}/debug/app-${flavor}-debug.apk`, `release/${name}`);
const hash = createHash('sha256').update(readFileSync(`release/${name}`)).digest('hex');
writeFileSync(`release/${name}.sha256`, `${hash}  ${name}\n`);
console.log(`release/${name}\nSHA-256 ${hash}`);
