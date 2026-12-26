// Записывает музыку и взрыв в файлы, чтобы послушать отдельно от игры.
// Запуск: OUT=папка node tools/audio.mjs. Нужен ffmpeg.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const out = process.env.OUT ?? 'dist-audio';
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 4190, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto('http://localhost:4190/licenses/');

for (const name of ['clock', 'mist', 'steps', 'boom']) {
  const base64 = await page.evaluate(async (what) => {
    const { writeMusic, BEAT, BEATS } = await import('/src/platform/music.ts');
    const { playBoom } = await import('/src/platform/boom.ts');
    const bars = what === 'boom' ? 0 : Math.round(50 / (BEATS * BEAT[what]));
    const seconds = what === 'boom' ? 4.2 : bars * BEATS * BEAT[what] + 2;
    const context = new OfflineAudioContext(2, Math.round(seconds * 44100), 44100);
    if (what === 'boom') playBoom(context, 0.05);
    else writeMusic(context, what, bars);
    const buffer = await context.startRendering();
    const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    const pcm = new Float32Array(buffer.length * 2);
    for (let i = 0; i < buffer.length; i++) {
      pcm[i * 2] = left[i];
      pcm[i * 2 + 1] = right[i];
    }
    const blob = new Blob([pcm.buffer]);
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(blob);
    });
  }, name);
  const raw = `${out}/${name}.f32`;
  writeFileSync(raw, Buffer.from(base64, 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', '44100', '-ac', '2', '-i', raw, `${out}/${name}.wav`]);
  rmSync(raw);
}
await browser.close();
await server.close();
