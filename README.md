# 2ESDS — Obsidian Plugin

**English Study Design Studio (2ESDS)** — плагин для [Obsidian](https://obsidian.md/), предназначенный для оформления заметок с помощью семантических стилей, палитр и фоновых тем.

Этот репозиторий содержит сохранённую автономную копию проекта: исходный код, собранные файлы плагина, тесты, схемы данных, архитектурные документы и актуальную историю работ.

> **Статус:** сохранённая рабочая сборка версии **0.1.3**, не сертифицированный релиз. Реальная работа в Obsidian Desktop и Obsidian Android на текущем HEAD не подтверждена. Смотрите [текущий статус проекта](docs/PROJECT_STATUS_2026-12-16.md).

## Скачать

- **[Скачать весь проект ZIP](https://github.com/MyFajr/2esds/archive/refs/heads/standalone-2esds-plugin-2026-12-16.zip)** — исходники, готовые файлы плагина, тесты и документация.
- **[Открыть отдельную ветку](https://github.com/MyFajr/2esds/tree/standalone-2esds-plugin-2026-12-16)** — просмотр всех файлов прямо на GitHub.
- **[Открыть исходный PR #64](https://github.com/MyFajr/2esds/pull/64)** — история последнего большого блока работ.

## Что находится внутри

- **Плагин:** исходники в `src/`, собранный `main.js`, `styles.css`, `manifest.json`, `versions.json`.
- **Тестирование:** 124 файла/элемента тестового набора в `tests/`, включая unit и Chromium Browser UI E2E.
- **Схемы:** контракты Palette, Background, Callout и хранения данных в `schemas/`.
- **Сборка:** `package.json`, lockfile, TypeScript, esbuild, ESLint, Prettier, Vitest и CI workflows.
- **Документация:** архитектура, решения (ADR), этапные отчёты, настройка разработки, тестовая стратегия.
- **Материалы последней работы:** исходное задание, checkpoint, аудит Render Pipeline и Master Handoff в `docs/project-history/`.

## Установка в Obsidian

В архиве есть уже собранные файлы в папке `dist/2esds/`. Для ручной установки:

1. Скачай ZIP проекта по ссылке выше и распакуй его.
2. Внутри своего хранилища Obsidian открой или создай папку:
   `<папка-хранилища>/.obsidian/plugins/2esds/`
3. Скопируй в неё **четыре файла** из `dist/2esds/`:
   - `main.js`
   - `manifest.json`
   - `styles.css`
   - `versions.json`
4. В Obsidian открой **Settings → Community plugins**, отключи Restricted mode, если он мешает установке, затем включи **2ESDS**.
5. Перезагрузи плагины или перезапусти Obsidian.

Для Android путь тот же: папка находится внутри каталога хранилища. Убедись, что файловый менеджер показывает скрытую папку `.obsidian`.

**Важно:** это сохранённая версия 0.1.3, а не подтверждённая финальная версия. Установка файлов не означает, что все сценарии уже прошли проверку на реальном устройстве.

## Разработка

Требуется Node.js. Точная версия указана в `.nvmrc` (Node 24.23.0); минимальное ограничение проекта — Node 22.

```bash
git clone --branch standalone-2esds-plugin-2026-12-16 https://github.com/MyFajr/2esds.git
cd 2esds
npm ci
npm run check
```

Основные команды:

| Команда | Назначение |
|---|---|
| `npm run dev` | сборка в watch-режиме |
| `npm run build` | production-сборка |
| `npm run typecheck` | проверка TypeScript |
| `npm run lint` | ESLint |
| `npm run format:check` | проверка форматирования |
| `npm run test` | тесты Vitest |
| `npm run test:browser` | Chromium Browser UI E2E |
| `npm run check` | полный проектный quality gate |

Подробности: [настройка разработки](docs/development/setup.md), [архитектура](docs/architecture/overview.md), [стратегия тестирования](docs/testing/strategy.md).

## Текущая проверка и ограничения

Источник кода этой копии — точный коммит `f90c059ccf5057277ce46b5b48178941ac52bcad`, HEAD рабочей ветки PR #64 на момент сохранения.

Подтверждено для этого коммита:

- CI workflow — **SUCCESS**.
- Package workflow — **SUCCESS**.
- Android Emulator/Appium preflight — **SUCCESS**, но проверялся запуск Android emulator и UiAutomator2 session с приложением Android Settings.

Не подтверждено:

- запуск 2ESDS внутри Obsidian Android;
- полноценный runtime smoke test внутри Obsidian Desktop;
- реальное применение палитры и фона к заметке на целевом хосте;
- физическое Android-тестирование.

В аудите также отмечены незавершённые вопросы обновления Reading View/Live Preview при смене сессии и глобального цвета обычного текста/заголовков. Подробности и критерии проверки записаны в [Render Pipeline Audit](docs/project-history/2026-12-16-RENDER-PIPELINE-AUDIT.md).

## Структура

```text
src/                 исходный код плагина
tests/               unit и browser E2E тесты
schemas/             JSON-схемы и контракты
scripts/             сборка, проверки и автоматизация
docs/architecture/   архитектура и ADR
docs/development/    настройка разработки
docs/testing/        стратегия тестирования
docs/project-history/ актуальные handoff, ТЗ и отчёты
dist/2esds/          собранные файлы плагина для установки
```

## Лицензия

Проект содержит файл [LICENSE](LICENSE) (MIT). Лицензия относится к коду проекта 2ESDS; Obsidian и сторонние зависимости сохраняют собственные лицензии.
