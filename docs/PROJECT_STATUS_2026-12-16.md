# Состояние проекта 2ESDS — 16 декабря 2026

## Идентификация сохранённой копии

- Продукт: **2ESDS — English Study Design Studio**, плагин Obsidian.
- Версия в `manifest.json` и `package.json`: **0.1.3**.
- Репозиторий: [MyFajr/2esds](https://github.com/MyFajr/2esds).
- Сохранённая ветка: `standalone-2esds-plugin-2026-12-16`.
- Исходный commit: `f90c059ccf5057277ce46b5b48178941ac52bcad`.
- Исходная рабочая ветка: `work/gallery-ux-remediation-2026-12-16`.
- PR #64: OPEN / DRAFT / NOT MERGED.
- Каноническая ветка `delivery/android-installable` не изменялась этим сохранением.

## Что подтверждено

Для точного исходного HEAD `f90c059` в информации PR #64 и аудите зафиксировано:

- CI workflow run [49833015794](https://github.com/MyFajr/2esds/actions/runs/49833015794): SUCCESS.
- Package workflow run [49833015925](https://github.com/MyFajr/2esds/actions/runs/49833015925): SUCCESS.
- Android Emulator + Appium preflight [49833015764](https://github.com/MyFajr/2esds/actions/runs/49833015764): SUCCESS.
- Installable artifact [17016972070](https://github.com/MyFajr/2esds/actions/runs/49833015925/artifacts/17016972070): 474,494 bytes; SHA-256 `96bec1e22fe14a02368f2aca1fbed2783b3eb0b6471bda5d4c5062f996051948`; срок хранения до 23 декабря 2026 года.

Android preflight подтверждает готовность эмулятора и создание UiAutomator2 session. Он запускает session против Android Settings, а не Obsidian. Поэтому он **не является** тестом 2ESDS внутри Obsidian.

## Не подтверждено / остаётся проблемой

1. **Obsidian Android runtime E2E — NOT TESTED.**
2. **Obsidian Desktop runtime E2E — NOT TESTED.**
3. Физическое Android-устройство — NOT TESTED.
4. Реальное применение Palette/Background к открытой заметке на целевом хосте — NOT VERIFIED.
5. Полная приёмка всех сценариев Gallery/Category/Preview — NOT COMPLETE.
6. Этапы Stage 1–7 — NOT CERTIFIED.

### Зафиксированные технические риски

- **AUD-01:** при смене сессии существует риск неполного обновления уже открытых Reading View roots; Live Preview refresh не доказывает обновление всех Reading View поверхностей.
- **AUD-02:** в текущем контракте Palette v2 нет явного global foreground token для обычного текста и заголовков; семантические inline роли не гарантируют цвет всего body text.
- **AUD-03:** Callout pipeline подключён через RenderPlan и stylesheet generation, однако фактическое поведение на Obsidian host не подтверждено.
- **AUD-04:** Background engine поддерживает несколько типов слоёв и эффектов, но поведение на реальном viewport/split panes/scroll не host-verified.

## Состав сохранённого снимка

Сохранены исходники, build/configuration files, workflows, schemas, tests, архитектурные и этапные документы, а также собранные файлы плагина. Удалены из snapshot старые установочные ZIP, которые не были подтверждены как артефакты exact source HEAD. Это не удаляет их из истории репозитория.

## Рекомендация по дальнейшему использованию

Использовать эту ветку как **архивную точку сохранения исходников и документации**. Не считать её сертифицированным релизом и не распространять как проверенный production build до выполнения реальных Obsidian Desktop/Android host acceptance tests и устранения зафиксированных P0-рисков.

## Связанные материалы

- [PR #64](https://github.com/MyFajr/2esds/pull/64)
- [Render Pipeline Audit](project-history/2026-12-16-RENDER-PIPELINE-AUDIT.md)
- [Gallery UX execution checkpoint](project-history/2026-12-16-GALLERY-UX-CHECKPOINT.md)
- [Gallery UX task](project-history/2026-12-16-GALLERY-UX-TASK.md)
- [Master Handoff](project-history/MASTER-HANDOFF-2026-12-16.md)
