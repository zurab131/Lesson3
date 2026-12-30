// Собирает отладочный APK, кладёт его в release/ и печатает SHA-256.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Обязательный набор серии: без него APK не собирается.
execFileSync(process.execPath, ['src/canon/check.mjs'], { stdio: 'inherit' });

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const windows = process.platform === 'win32';
execFileSync(windows ? 'gradlew.bat' : './gradlew', ['assembleDebug'], {
  cwd: 'android',
  stdio: 'inherit',
  shell: windows,
});
mkdirSync('release', { recursive: true });
const name = `ugaday-slovo-v${version}-debug.apk`;
copyFileSync('android/app/build/outputs/apk/debug/app-debug.apk', `release/${name}`);
const hash = createHash('sha256').update(readFileSync(`release/${name}`)).digest('hex');
writeFileSync(`release/${name}.sha256`, `${hash}  ${name}\n`);
console.log(`release/${name}\nSHA-256 ${hash}`);
