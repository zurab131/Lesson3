// Строит векторную иконку приложения из того же рисунка флага, что и в игре.
import { writeFileSync } from 'node:fs';
import { PICTURES, layer } from '../src/ui/icons.ts';

const path = (d, color) => `    <path android:fillColor="${color}" android:pathData="${d}" />`;
const square = (x, y, size, r) =>
  `M${x + r},${y}h${size - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${size - 2 * r}a${r},${r} 0 0 1 ${-r},${r}` +
  `h${2 * r - size}a${r},${r} 0 0 1 ${-r},${-r}v${2 * r - size}a${r},${r} 0 0 1 ${r},${-r}z`;

// Холст 108, безопасная зона по центру — круг диаметром 66.
const xml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
${path(square(30, 32, 48, 9), '#C9983C')}
${path(square(30, 29, 48, 9), '#F2CD7C')}
    <group android:translateX="40" android:translateY="38" android:scaleX="3" android:scaleY="3">
${path(layer(PICTURES.flag, '#'), '#3A322A')}
${path(layer(PICTURES.flag, 'o'), '#B8472C')}
    </group>
</vector>
`;
writeFileSync('android/app/src/main/res/drawable/ic_launcher_foreground.xml', xml);
