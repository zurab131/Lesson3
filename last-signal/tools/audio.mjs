// Записывает музыку в файлы, чтобы послушать и измерить отдельно от игры.
// Запуск: OUT=папка node tools/audio.mjs. Нужен ffmpeg.
import { chromium } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const out = process.env.OUT ?? 'dist-audio';
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 4190, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const page = await browser.newPage();
await page.goto('http://localhost:4190/licenses/');
for (const name of ['lighthouse', 'surf', 'ether']) {
  const base64 = await page.evaluate(async (track) => {
    const { writeMusic, BEAT, BEATS } = await import('/src/platform/music.ts');
    const bars = Math.round(50 / (BEATS * BEAT[track]));
    const context = new OfflineAudioContext(2, Math.round((bars * BEATS * BEAT[track] + 2) * 44100), 44100);
    writeMusic(context, track, bars);
    const buffer = await context.startRendering();
    const pcm = new Float32Array(buffer.length * 2);
    const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    for (let i = 0; i < buffer.length; i++) [pcm[i * 2], pcm[i * 2 + 1]] = [left[i], right[i]];
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.readAsDataURL(new Blob([pcm.buffer]));
    });
  }, name);
  const raw = `${out}/${name}.f32`;
  writeFileSync(raw, Buffer.from(base64, 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', '44100', '-ac', '2', '-i', raw, `${out}/${name}.wav`]);
  rmSync(raw);
  const { stderr } = spawnSync('ffmpeg', ['-hide_banner', '-i', `${out}/${name}.wav`, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const end = stderr.slice(stderr.lastIndexOf('Summary'));
  console.log(name, /I:\s+(\S+ LUFS)/.exec(end)?.[1], 'пик', /Peak:\s+(\S+ dBFS)/.exec(end)?.[1]);
}
await browser.close();
await server.close();
