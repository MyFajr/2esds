# ADR-004: scope применения 30 семантических ID — inline bracketed spans, блоки только через штатные Callouts

Дата: 7 декабря 2026 года. Статус: ACCEPTED (делегированное решение исполнителя в рамках задачи
`2ESDS-ANDROID-INSTALLABLE-COMPLETION-01`; ADR-002 остаётся в силе, этот ADR фиксирует его
inline-часть как production-контракт).

## Контекст

ADR-002 (ACCEPTED) зафиксировал Pandoc-подобный bracketed span как рекомендуемый inline-кандидат
и оставил финальный inline-синтаксис PROPOSED. Журнал изменений продукта остался без
утверждённого inline-scope, из-за чего Reading View и Live Preview не могли подключить
семантическую разметку: `createLivePreviewExtensions()` возвращал пустой список, post-processor
не распознавал синтаксис, а `action.palette.apply`/`action.background.apply` возвращали warning
«rendering is not connected».

## Решение

1. **Все 30 утверждённых Semantic IDs могут быть явно указаны в inline bracketed span**:

    ```md
    [содержимое]{.st-le}
    [beautiful]{.st-le .st-fo}
    [**Present Perfect**]{.st-te}
    ```

    Синтаксис — ограниченное подмножество Pandoc bracketed spans, реализуемое собственным
    парсером 2ESDS без Pandoc runtime-зависимости:

    - открывающая `[`, непустое inline-содержимое, закрывающая `]`;
    - непосредственно следующий атрибут `{.st-xx .st-yy}`;
    - один или несколько уникальных ID из канонического реестра (`semanticClassIds`);
    - порядок классов не меняет семантику; сериализация использует порядок канонического
      реестра;
    - только inline spans, одна строка; многострочные, вложенные и пересекающиеся semantic
      spans не поддерживаются; соседние разрешены;
    - произвольные атрибуты, HTML, `style`, `id`, URL и неизвестные классы запрещены;
    - повреждённая конструкция и неизвестный ID остаются обычным текстом с диагностикой;
      автокоррекция запрещена;
    - `[text](url)`, reference links, изображения и обычные скобки никогда не становятся
      ESDS-разметкой;
    - code spans и fenced code никогда не интерпретируются как ESDS;
    - inline Markdown внутри span сохраняется; исходный Markdown заметки не изменяется.

2. **Блоки оформляются только штатными Obsidian Callouts** (см. ADR-002). Ни один `st-*`
   класс не превращается в собственный блоковый delimiter или тип Callout. Синтаксис `:::`
   не используется.

3. **Это решение не изменяет ID, их определения, порядок и пять групп** (`ids.ts`,
   `groups.ts`, `registry.ts` остаются неизменными) и **не ослабляет комбинационную матрицу**
   (`rules.ts`): `ALLOWED` — применять совместно; `DISALLOWED` — не применять и показать
   диагностику; `CONTEXTUAL` — применять только при выполнении контекстного правила;
   `UNDECIDED` — автоматическую совместную стилизацию не выполнять. Спан с агрегированным
   статусом `disallowed` не стилизуется.

## Проверка синхронизации

Политика scope проверяется тестом на полное покрытие канонического `semanticClassIds`
(см. `tests/unit/semantic-markup/parser-scope.test.ts`): список ID не дублируется без
синхронизирующей проверки, покрытие 30/30 подтверждается автоматически.

## Последствия

- Parser v1 (`src/core/semantic-markup/`) — чистый детерминированный модуль без Obsidian,
  DOM, сети и Node API; типы `SemanticSpan`, `SemanticMarkupDiagnostic`, `SemanticParseResult`.
- Reading View использует `registerMarkdownPostProcessor`; Live Preview — Editor Extension
  с CM6 ViewPlugin, `visibleRanges` и `syntaxTree` (code-исключение).
- Дополнительная нагрузка на бандл отсутствует: CM6-пакеты остаются externalized.
- Расширение грамматики (многострочные/вложенные spans, произвольные атрибуты) требует
  нового ADR.
