// Строит значок приложения и знак для системной заставки из src/ui/brand.ts.
// Запуск: node tools/make-icon.mjs
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({
  resolve: (name, context, next) => next(name === './glyphs' ? './glyphs.ts' : name, context),
});
const { BRAND, ICON_BACK, ICON_LINES, ICON_MARK, markTiles } = await import('../src/ui/brand.ts');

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
const line = ({ d, width, color }, paint) =>
  `<path android:strokeColor="${paint ?? color}" android:strokeWidth="${width}" android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="#00000000" android:pathData="${d}" />`;
const vector = (size, view, body) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Создано tools/make-icon.mjs -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${view}" android:viewportHeight="${view}">
${body}
</vector>
`;
const placed = (body) =>
  `<group android:translateX="24" android:translateY="17" android:scaleX="0.135" android:scaleY="0.135">\n${body}\n</group>`;
const out = (name, xml) => writeFileSync(`android/app/src/main/res/drawable/${name}.xml`, xml);

out('ic_launcher_foreground', vector(108, 108, placed([...ICON_LINES.map((l) => line(l)), mark(ICON_MARK)].join('\n'))));
out('ic_launcher_monochrome', vector(108, 108, placed([...ICON_LINES.map((l) => line(l, '#FFFFFF')), mark(ICON_MARK, { fill: '#FFFFFF' })].join('\n'))));
// Знак на системной заставке: круг видимости занимает две трети холста 288.
const tiles = (color) => mark(markTiles(96.6, 90, 42, color, BRAND.coral));
writeFileSync('android/app/src/main/res/values/ic_launcher_background.xml', `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${ICON_BACK}</color>\n    <color name="splash_dark">${BRAND.ink}</color>\n    <color name="splash_light">${BRAND.paper}</color>\n</resources>\n`);
out('splash_mark_dark', vector(288, 288, tiles(BRAND.paper)));
out('splash_mark_light', vector(288, 288, tiles(BRAND.ink)));
