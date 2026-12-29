/** Лист для просмотра глазами: все находки и сцены сразу. В игру не входит. Открыть: npm run dev, /tools/preview.html */
import { pictureArt } from '../src/art/pictures';
import { drawChapter, drawWorld } from '../src/art/scenes';

const theme = (new URLSearchParams(location.search).get('theme') ?? 'dark') as 'dark';
if (new URLSearchParams(location.search).has('pictures')) {
  for (let i = 0; i < 20; i++) { const c = pictureArt(i); c.style.cssText = 'width:300px;margin:4px;image-rendering:pixelated'; document.body.append(c); }
} else {
  for (const light of [0, 0.5, 1]) {
    for (let i = 0; i < 8; i++) {
      const c = document.createElement('canvas');
      [c.width, c.height] = [300, 230]; c.style.margin = '4px';
      if (i < 7) drawChapter(c.getContext('2d')!, 300, 230, i, light, 2.3, theme);
      else drawWorld(c.getContext('2d')!, 300, 230, Array(8).fill(light), 2.3, theme);
      document.body.append(c);
    }
    document.body.append(document.createElement('br'));
  }
}
