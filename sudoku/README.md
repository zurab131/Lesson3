# Судоку «Часовая мастерская», версия 0.1.3

Клеточная игра серии GRIDMORO (G-CELL). Правила серии — в «Библии клеточных игр» v1.2; при расхождении главная Библия.

Есть: игра на выбор из пяти трудностей («Начинающий», «Ученик», «Стандартный», «Мастер», «Мега»), путешествие из 30 уровней в трёх главах (4×4, 6×6, 9×9), заметки, отмена, три сердечка и три совета на поле (дальше по одному за рекламу без ограничения, пока это пробное окно), советы с объяснением, сохранение, четыре оформления, русский и английский.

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

Нужны Node.js 24+, JDK 21, Android SDK (`platforms;android-37`, `build-tools;36.0.0`), переменная `ANDROID_HOME` и ключ `android/debug.keystore` (он не в Git, передаётся в архиве).

## Устройство

| Путь | Что там |
|---|---|
| `src/engine/` | правила, решатель с объяснимыми приёмами, партия. Без экрана, времени и случайности |
| `src/levels/` | готовые поля. `data.ts` создан `npm run levels`, `pools.ts` — `npm run pools`; выпущенные поля больше не меняются |
| `src/state/` | партия на экране, сохранение, прогресс, настройки |
| `src/ui/` | экраны, поле, панель цифр, жесты, эффекты, заставка, значок |
| `src/art/` | рисунки мастерской, всё рисуется кодом |
| `src/platform/` | вибрация и сигналы, хранение, события Android, договор с источником рекламы |
| `src/i18n/` | тексты ru и en |

## Не нарушать

- Доступа в интернет у приложения нет, из разрешений только вибрация.
- `android/debug.keystore` не кладётся в Git и в открытые папки.
- CSS должен работать в Chrome 80: без `inset`, `gap` во flex, `aspect-ratio`, `dvh`, `:has`.

Документы: `docs/DECISIONS.md`, `docs/TEST_REPORT.md`, `docs/PHONE_CHECKLIST.md`, `docs/ASSETS_LICENSES.md`, `docs/CHECKPOINT.md`.
