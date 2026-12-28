// Строит значок приложения и знак для системной заставки из src/ui/brand.ts.
// Запуск: node tools/make-icon.mjs
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (name, context, next) => next(name === './glyphs' ? './glyphs.ts' : name, context),
});
const { BRAND, ICON_BACK, ICON_MARK, ICON_SHAPES, ICON_TILES, ICON_WAVE, markTiles } = await import('../src/ui/brand.ts');

const n = (v) => Number(v.toFixed(3));
const square = ({ x, y, size, round: r }) => {
  const side = n(size - 2 * r);
  const [a, b] = [n(r), n(-r)];
  return `M${n(x + r)},${n(y)}h${side}a${a},${a} 0 0 1 ${a},${a}v${side}a${a},${a} 0 0 1 ${b},${a}h${-side}a${a},${a} 0 0 1 ${b},${b}v${-side}a${a},${a} 0 0 1 ${a},${b}z`;
};
const tile = (t, paint = {}) =>
  `<path android:fillColor="${paint.fill ?? t.fill}" android:pathData="${square(t)}"` +
  `${t.stroke ? ` android:strokeColor="${paint.fill ?? t.stroke}" android:strokeWidth="5"` : ''} />`;
const mark = (tiles, paint) =>
  tiles.map((t, i) =>
    i < 3
      ? tile(t, paint)
      : `<group android:rotation="12" android:pivotX="${n(t.x + t.size / 2)}" android:pivotY="${n(t.y + t.size / 2)}">${tile(t, paint)}</group>`,
  ).join('\n');
const shapes = (color) => ICON_SHAPES.map(({ path, fill }) => `<path android:fillColor="${color ?? fill}" android:pathData="${path}" />`).join('\n');
const wave = (color) =>
  `<path android:strokeColor="${color}" android:strokeWidth="${ICON_WAVE.width}" android:strokeLineCap="round" android:fillColor="#00000000" android:pathData="${ICON_WAVE.path}" />`;
const vector = (size, view, body) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Создано tools/make-icon.mjs -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${view}" android:viewportHeight="${view}">
${body}
</vector>
`;
const placed = (body) =>
  `<group android:translateX="12" android:translateY="11" android:scaleX="0.16" android:scaleY="0.16">\n${body}\n</group>`;
const out = (name, xml) => writeFileSync(`android/app/src/main/res/drawable/${name}.xml`, xml);

out('ic_launcher_foreground', vector(108, 108, placed([...ICON_TILES.map((t) => tile(t)), shapes(), wave(ICON_WAVE.color), mark(ICON_MARK)].join('\n'))));
// Одноцветный значок: система видит только форму, поэтому вместо листа остаётся контур, кораблик и волна.
const outline = ICON_TILES.map(
  (t) => `<path android:strokeColor="#FFFFFF" android:strokeWidth="6" android:fillColor="#00000000" android:pathData="${square({ ...t, x: t.x + 3, y: t.y + 3, size: t.size - 6 })}" />`,
).join('\n');
out('ic_launcher_monochrome', vector(108, 108, placed([outline, shapes('#FFFFFF'), wave('#FFFFFF'), mark(ICON_MARK, { fill: '#FFFFFF' })].join('\n'))));
// Знак на системной заставке: круг видимости занимает две трети холста 288.
const tiles = (color) => mark(markTiles(96.6, 90, 42, color, BRAND.coral));
writeFileSync('android/app/src/main/res/values/ic_launcher_background.xml', `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${ICON_BACK}</color>\n    <color name="splash_dark">${BRAND.ink}</color>\n    <color name="splash_light">${BRAND.paper}</color>\n</resources>\n`);
out('splash_mark_dark', vector(288, 288, tiles(BRAND.paper)));
out('splash_mark_light', vector(288, 288, tiles(BRAND.ink)));
