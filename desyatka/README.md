# Десятка «Числовая тетрадь», версия 0.1.1

Клеточная игра серии GRIDMORO (G-CELL), английское имя Number Match. Правила серии — в «Библии клеточных игр» v1.2; при расхождении главная Библия.

Зачёркивайте пары одинаковых чисел и пары, дающие в сумме 10. Под числами понемногу открывается рисунок.

Есть: игра на выбор из пяти трудностей, путешествие из 30 уровней в трёх главах, отмена, честный счётчик добавлений, советы с объяснением (три бесплатно, дальше по одному за пробную рекламу), сохранение, четыре оформления, русский и английский, полка «Библиотека GRIDMORO».

## Запуск

```bash
npm ci
npm run dev                          # игра в браузере
npm test && npm run lint && npm run typecheck
npm run test:e2e -- --trace off      # проверки касаниями в браузере
npm run build && node tools/screenshots.mjs         # снимки в docs/screenshots
npm run build && node tools/screenshots.mjs video   # видео эффектов, нужен ffmpeg
npm run android:apk                  # APK и SHA-256 в release/
```

Нужны Node.js 24+, JDK 21, Android SDK (`platforms;android-37.0`, `build-tools;36.0.0`), переменная `ANDROID_HOME` и ключ `android/debug.keystore` (он не в Git, передаётся владельцу отдельно).

## Устройство

| Путь | Что там |
|---|---|
| `src/engine/` | правила, поиск полной очистки, партия. Без экрана, времени и случайности |
| `src/levels/` | готовые поля. `data.ts` и `pools.ts` созданы `npm run levels`, `routes.ts` — `npm run routes`; выпущенные поля больше не меняются |
| `src/state/` | партия на экране, сохранение, прогресс, настройки |
| `src/library/` | полка серии (R01): список игр и проверка ссылок. От правил игры не зависит |
| `src/ui/` | экраны, поле, жесты, эффекты, заставка, значок |
| `src/art/` | стол и рисунки под числами, всё рисуется кодом |
| `src/platform/` | вибрация и сигналы, хранение, события Android, договор с источником рекламы |
| `src/i18n/` | тексты ru и en |
| `tests/fixtures/solutions.json` | записанное решение каждого из 530 полей |

## Не нарушать

- Доступа в интернет у приложения нет, из разрешений только вибрация.
- `android/debug.keystore` не кладётся в Git и в открытые папки.
- CSS должен работать в Chrome 80: без `inset`, `gap` во flex, `aspect-ratio`, `dvh`, `:has`.

Документы: `docs/DECISIONS.md`, `docs/TEST_REPORT.md`, `docs/PHONE_CHECKLIST.md`, `docs/ASSETS_LICENSES.md`, `docs/CHECKPOINT.md`.
