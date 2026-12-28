# Ресурсы и лицензии

## Своё, сделано кодом для этой игры

| Ресурс | Где |
|---|---|
| Каюта, карта, радио, кораблик | `src/art/cabin.ts` |
| Корабли и отметки | `src/ui/sea.ts` |
| Значки кнопок, брызги | `src/ui/icons.ts`, `src/ui/effects.ts` |
| Сигналы | `src/platform/feedback.ts`, звуковых файлов нет |
| Общая витрина: значки и снимки полей всех игр | `src/library`, из игр GRIDMORO |
| Знак GRIDMORO, значок, заставка | `src/ui/brand.ts`, `tools/make-icon.mjs`, по материалам владельца |

## Чужое, входит в APK

| Компонент | Лицензия |
|---|---|
| Шрифты Manrope, Inter | SIL OFL 1.1 |
| Capacitor core, android, app, preferences, haptics | MIT |
| Библиотеки AndroidX | Apache 2.0 |

На сервере, в APK не входит: `ws`, лицензия MIT.

Тексты лицензий шрифтов и Capacitor лежат в `public/licenses/`. Перед публикацией нужны экран со списком лицензий и юридическая проверка, в том числе имени GRIDMORO.
