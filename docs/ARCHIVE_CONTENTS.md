# Состав автономной копии 2ESDS

Эта ветка содержит продуктовый код и документацию, необходимые для сохранения проекта 2ESDS отдельно от остальных рабочих материалов репозитория.

## Включено
- весь `src/` — приложение, core, host adapters и features;
- весь `tests/` — unit, integration-like и browser UI E2E tests;
- весь `schemas/` — контракты данных;
- весь `scripts/` и относящиеся к продукту GitHub Actions workflows;
- package/build/lint/typecheck/test конфигурация и lockfile;
- `manifest.json`, `main.js`, `styles.css`, `versions.json`;
- `dist/2esds/` — собранные файлы плагина;
- архитектурные документы, ADR, этапные отчёты, testing strategy и setup;
- текущий Project Status, Gallery UX task/checkpoint, Render Pipeline audit и Master Handoff.

## Осознанно исключено
Старые ZIP-файлы из `dist/` не включены, поскольку их соответствие точному исходному HEAD `f90c059` не подтверждено. Их наличие в старой истории репозитория не затрагивается.

## Как скачать
Полный ZIP текущего дерева этой ветки доступен по ссылке:

https://github.com/MyFajr/2esds/archive/refs/heads/standalone-2esds-plugin-2026-12-16.zip

Архив содержит только текущее дерево этой ветки, а не содержимое остальных веток.
