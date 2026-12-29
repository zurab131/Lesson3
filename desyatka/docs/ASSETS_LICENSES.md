# Ресурсы и лицензии

## Своё, сделано кодом для этой игры

| Ресурс | Где |
|---|---|
| Стол, тетрадь, рисунки под числами | `src/art/` |
| Пиксельные цифры, значки кнопок | `src/ui/icons.ts` |
| Волна и «10» из блёсток | `src/ui/effects.ts` |
| 20 картин и медали | `src/art/pictures.ts`, `src/art/medals.ts`, нарисованы кодом для этой игры |
| Три мелодии | `src/platform/music.ts`, написаны кодом для этой игры |
| Значки и снимки семи игр на полке | `src/library/assets/`, общий эталон GRIDMORO, каталог 6 |
| Сигналы | `src/platform/feedback.ts`, звуковых файлов нет |
| 30 уровней и 500 полей | `tools/make-levels.ts` |
| Значки игр на полке | `src/library/icons.ts`. Сапёр, Шарики и Судоку — временные рисунки, не настоящие значки этих игр |
| Знак GRIDMORO, значок, заставка | `src/ui/brand.ts`, `tools/make-icon.mjs`, по материалам владельца |

## Чужое, входит в APK

| Компонент | Лицензия |
|---|---|
| Шрифт Manrope: заголовки, заставка, контуры цифр и букв (`@fontsource/manrope` 6.0.0, лежит внутри APK) | SIL OFL 1.1 |
| Шрифт Inter | SIL OFL 1.1 |
| Capacitor core, android 9.2.1; app, preferences 9.0.3; haptics 9.0.0 | MIT |
| Библиотеки AndroidX (`android/variables.gradle`) | Apache 2.0 |

Тексты лицензий шрифтов и Capacitor лежат в приложении в `licenses/`. Перед публикацией нужны экран со списком лицензий и юридическая проверка, в том числе имени GRIDMORO.

Только для разработки, в APK не входят: TypeScript, Vite, Vitest, fast-check, Playwright, oxlint, fonttools.
