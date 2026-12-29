# Ресурсы и лицензии

## Своё, сделано кодом для этой игры

| Ресурс | Где |
|---|---|
| Мастерская, часы, стена | `src/art/` |
| Пиксельные цифры, значки кнопок | `src/ui/icons.ts` |
| Волна и циферблат из блёсток | `src/ui/effects.ts` |
| Сигналы | `src/platform/feedback.ts`, звуковых файлов нет |
| 100 уровней | `tools/make-levels.ts`, `tools/make-journey.ts` |
| 20 картин альбома, медали, дорога путешествия | `src/art/pictures.ts`, `medals.ts`, `road.ts` |
| Мелодии «Маятник», «Дождь за окном», «Лампа» | `src/platform/score.ts`, `music.ts`: ноты пишет код, звуковых файлов нет |
| Иконки и снимки игр серии | `src/library/assets/`, общая витрина владельца |
| Знак GRIDMORO, значок, заставка | `src/ui/brand.ts`, `tools/make-icon.mjs`, по материалам владельца |

## Чужое, входит в APK

| Компонент | Лицензия |
|---|---|
| Шрифт Manrope Bold: заголовки, заставка, контуры цифр и букв | SIL OFL 1.1 |
| Шрифт Inter | SIL OFL 1.1 |
| Capacitor core, android 9.2.1; app, preferences 9.0.3; haptics 9.0.0 | MIT |
| Библиотеки AndroidX (`android/variables.gradle`) | Apache 2.0 |

Тексты лицензий шрифтов и Capacitor лежат в приложении в `licenses/`. Перед публикацией нужны экран со списком лицензий и юридическая проверка, в том числе имени GRIDMORO.

Только для разработки, в APK не входят: TypeScript, Vite, Vitest, fast-check, Playwright, oxlint, fonttools.
