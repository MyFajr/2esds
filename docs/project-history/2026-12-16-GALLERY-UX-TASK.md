# 2ESDS — ТЗ на функциональное восстановление библиотеки Palette/Background и полноценного UX

**Дата:** 2026-12-16  
**Статус:** READY FOR IMPLEMENTATION  
**Тип задачи:** owner-requested product remediation, navigation/UX, functional integration, regression verification  
**Приоритет:** P0 для основных пользовательских сценариев; P1 для перечисленных улучшений  
**Продуктовый репозиторий:** https://github.com/MyFajr/2esds  
**Каноническая продуктовая ветка:** `delivery/android-installable`  
**Проверенный исходный HEAD:** `12120e727fcab1af2d1f35048552eb8e05a7dab5`  
**Версия плагина в handoff:** `0.1.3`  
**Минимальный Obsidian в manifest по handoff:** `1.5.0`  
**Канонический архив требований:** https://github.com/MyFajr/TZ/tree/main/2ESDS

---

## 0. Назначение и ожидаемый результат

Владелец передал два скриншота интерфейса 2ESDS и описал проблемы реального использования на Android. На первом скриншоте Palette Library открыта в узкой боковой панели: отсутствуют ожидаемые чекбоксы, категории не представлены как самостоятельный экран, работа с каталогом неудобна. На втором скриншоте Preview Palette также зажат в узкой панели; визуальные роли выглядят одинаково, а оформление Callout не демонстрирует ожидаемого разнообразия.

Цель — не косметически поправить скриншот и не добавить недействующие кнопки. Нужно восстановить законченные пользовательские сценарии Palette и Background: навигацию, категории, выбор, сортировку, избранное, недавние, меню действий, большой предпросмотр, независимое применение Palette/Background и предсказуемый Back.

**Критерий успеха:** пользователь открывает 2ESDS из Obsidian, попадает в нужную библиотеку, просматривает все объекты или категории, выбирает один/несколько элементов, открывает большой корректный Preview, применяет объект и видит результат в заметке, безопасно возвращается назад. После повторного открытия/перезагрузки состояние согласовано. Каждое действие реально завершается через поддерживаемый application use case и repository/storage/host adapter; интерфейс показывает только подтверждённый результат.

Наличие DOM-элемента, кнопки, Action ID, обработчика или зелёного unit-теста само по себе **не означает**, что сценарий работает. Необходимо проверять изменение состояния и визуальный результат на целевом интерфейсе.

## 1. Источники и границы полномочий

### 1.1. Обязательные источники

До изменения кода прочитать и сверить с текущим деревом продукта:

1. [MASTER HANDOFF — актуальная координационная копия](https://github.com/saxaravgl-creator/Vloge/blob/coordination/2esds-master-handoff-2026-12-10/2ESDS/MASTER_HANDOFF/2ESDS_MASTER_HANDOFF_2026-12-10.md). Читать весь документ, включая последний addendum; исторический статус не принимать за live state.
2. [Полный Stage 1–7 UI interaction audit и recursive completion](https://github.com/MyFajr/TZ/blob/main/2ESDS/EXECUTION_TASKS/2ESDS_STAGE_1_7_FULL_UI_INTERACTION_AUDIT_AND_RECURSIVE_COMPLETION_2026-12-10.md).
3. [6.2 Navigation](https://github.com/MyFajr/TZ/blob/main/2ESDS/STAGE_6/SPECIFICATION/06_2_NAVIGATION.md).
4. [6.3 Catalogs](https://github.com/MyFajr/TZ/blob/main/2ESDS/STAGE_6/SPECIFICATION/06_3_CATALOGS.md).
5. [6.4 Actions, Preview и Feedback](https://github.com/MyFajr/TZ/blob/main/2ESDS/STAGE_6/SPECIFICATION/06_4_ACTIONS_PREVIEW_FEEDBACK.md).
6. [6.6 Selection и Bulk Actions](https://github.com/MyFajr/TZ/blob/main/2ESDS/STAGE_6/SPECIFICATION/06_6_SELECTION_BULK.md).
7. Stage 5: Product Inventory, Information Architecture, Visual System, Action Records и Interaction Data Contracts: https://github.com/MyFajr/TZ/tree/main/2ESDS/STAGE_5
8. Stage 4 rendering implementation specification: https://github.com/MyFajr/TZ/blob/main/2ESDS/2ESDS_STAGE_4_RENDERING_ENGINE_IMPLEMENTATION_SPEC.md
9. Уже поставленная независимая QA-задача: [External AI Full Interaction Audit 2026-12-15](https://github.com/saxaravgl-creator/Vloge/blob/coordination/2esds-master-handoff-2026-12-10/2ESDS/EXECUTION_TASKS/2ESDS_EXTERNAL_AI_FULL_INTERACTION_AUDIT_2026-12-15.md).

Если документы, код, текущие Action Registry, схемы и live branch расходятся, зафиксировать точный конфликт и первичный источник. Нельзя считать старый отчёт доказательством текущего поведения или молча переписывать принятые контракты.

### 1.2. Отделение реализации от независимого QA

External AI Full Interaction Audit от 2026-12-15 — отдельная QA-only задача, которая запрещает её исполнителю менять production code. Настоящее ТЗ — отдельная owner-requested remediation-задача на реализацию и интеграцию. Их результаты сопоставляются, но не смешиваются:
- независимый QA фиксирует воспроизводимые дефекты и evidence;
- remediation исправляет подтверждённые дефекты в отдельной feature branch/PR;
- после исправлений тестовые сценарии повторяются на новом exact SHA;
- исходный QA-отчёт и исторические отчёты не переписываются.

### 1.3. Границы проекта

Соблюдать действующие ограничения MASTER HANDOFF и ADR:

- не начинать Stage 8, не создавать release/tag и не менять версию без отдельного основания;
- не пушить implementation прямо в default branch или canonical product branch;
- не force-push, не переписывать общую историю, не удалять чужие ветки и не менять настройки репозитория;
- не открывать, читать, копировать или менять личный vault, реальные заметки, Properties/frontmatter, настройки Obsidian, установленный экземпляр плагина и личный data.json владельца;
- E2E выполнять в disposable Obsidian profile и новом тестовом vault с синтетическими fixtures;
- не менять фиксированные 30 Semantic IDs и их 5 групп;
- не вводить 32 декоративных user Callouts, новые markup-синтаксисы и parser/CM6 semantic decorations вне принятых ADR;
- не смешивать типы Palette и Background;
- не добавлять стилизацию фона отдельных table cells/rows/columns;
- не вводить Light/Dark variants;
- сохранять Android compatibility (isDesktopOnly=false), не использовать Node/Electron/fs в Android runtime;
- Core остаётся pure: без Obsidian, DOM, Node и storage imports;
- сохранять feature-oriented modular monolith, ports/adapters на внешних границах, один composition root, typed contracts и constructor injection;
- не вводить global service locator, ненужный CQRS/event sourcing или новый UI framework без доказанного выигрыша;
- все Obsidian/DOM subscriptions и handlers имеют lifecycle owner и освобождаются при закрытии view/modal/plugin.

---

## 2. Исходный baseline и честность проверок

На момент подготовки документа live branch delivery/android-installable была прочитана на SHA:

`12120e727fcab1af2d1f35048552eb8e05a7dab5` — commit «ci: add Android emulator and Appium preflight».

Этот commit добавляет workflow .github/workflows/android-emulator-appium-preflight.yml. Проверки именно этого SHA:

| Проверка | Run | Результат | Фактическая причина/предел |
|---|---:|---|---|
| CI #1344 | [49625730744](https://github.com/MyFajr/2esds/actions/runs/49625730744) | FAIL | TypeScript и ESLint прошли, Chromium Browser UI E2E прошёл; Prettier остановил quality gate из-за форматирования нового Appium workflow. Unit/build/package validation не запускались после precheck. |
| Package #622 | [49625730716](https://github.com/MyFajr/2esds/actions/runs/49625730716) | FAIL | Rebuild и package refresh прошли; exact-source quality gate остановлен той же Prettier-ошибкой. Проверки manifest/inventory/reproducibility/SHA-256/ZIP integrity не завершены. |
| Android/Appium preflight | [49625730999](https://github.com/MyFajr/2esds/actions/runs/49625730999) | FAIL | Appium 2.19.0 несовместим с выбранным UiAutomator2 driver, который требует сервер ^4.0.0-beta.8; запуск эмулятора не состоялся. |

Следствия:
1. Не заявлять, что текущий HEAD имеет успешные CI и Package gates.
2. Не переносить успешные результаты с родительского SHA de67e31a849c3b300456ea8f4aa4dec323910466 на новый SHA.
3. До продуктовой реализации устранить форматирование workflow и совместимость Appium/UiAutomator2; получить успешные CI и Package на одном неизменном SHA.
4. Appium preflight — только проверка готовности инструментария. Даже успешное открытие Appium session на Android Settings не является тестом 2ESDS.
5. Chromium Browser UI E2E PASS — полезное, но ограниченное свидетельство. Оно не подтверждает настоящий Obsidian ItemView, host Modal, системный Back, мобильные safe areas или реальный рендер в заметке.

При старте исполнитель повторно проверяет HEAD и workflow runs. Если ветка уже перемещена, записывает исходный SHA этого ТЗ и новый фактически тестируемый SHA отдельно.

---

## 3. Целевая информационная архитектура

### 3.1. Два самостоятельных каталога

Palette Library и Background Library должны быть самостоятельными typed destinations.

**Palette Library** оперирует только Palette refs, Palette categories, Palette queries, Palette preview model, Palette applied state и действиями Palette.

**Background Library** оперирует только Background refs, Background categories, Background queries, Background preview model, Background layers/effects и Background applied state.

Переход между нижними вкладками «Палитры» и «Фоны» должен менять заголовок, typed scope, данные, фильтры, category index, сортировки, preview и available actions. Нельзя оставлять прежние данные с изменённой только подсветкой вкладки. Тип определяется discriminated typed model, а не наличием произвольного поля.

Favorites/Recents могут быть объединёнными read-only каталогами typed union, но у каждой карточки должны быть ясная маркировка типа и typed action target. Любое изменяющее действие получает конкретный PaletteRef или BackgroundRef.

### 3.2. Отдельные режимы просмотра для каждого каталога

В Palette Library доступны три самостоятельных представления:
1. **Все палитры** — список/сетка Palette items.
2. **Категории** — самостоятельный Category Index, где отображаются категории.
3. **Недавно добавленные** — отдельный список Palette, отсортированный по достоверному времени добавления.

В Background Library — те же три режима, но только для Background:
1. Все фоны.
2. Категории фонов.
3. Недавно добавленные фоны.

Category Index не должен быть подписью над общим списком карточек. По нажатию на категорию пользователь переходит на отдельный экран её содержимого. Там видны название, тип библиотеки, доступные actions, достоверный count, поиск/сортировка в границах категории и Back.

Quick category strip остаётся shortcuts, но не единственным способом открыть категорию. Категория, скрытая из quick bar, остаётся в полном Category Index и доступных поисковых/навигационных путях согласно каноническому контракту.

### 3.3. Минимальные routes

- Plugin Home / Library Home;
- Palette Library: All;
- Palette Category Index;
- Palette Category Contents;
- Palette Recently Added;
- Background Library: All;
- Background Category Index;
- Background Category Contents;
- Background Recently Added;
- Favorites;
- Recents;
- Search Results с явным typed scope;
- Details/Preview<Palette>;
- Details/Preview<Background>;
- Selection Mode / Bulk Actions;
- существующие Editors и остальные экраны, если capability реализована.

Не создавать ложные ссылки на будущие функции Stage 7. Экран/command скрывается или disabled с объяснением, если соответствующей capability нет.

### 3.4. Состояние при возврате

При закрытии Preview или Back восстанавливать исходный каталог настолько точно, насколько допускает текущий контракт:
- текущая библиотека и категория;
- query и query revision;
- filters и sort;
- grid/list и density;
- scroll anchor;
- selection snapshot, если scope не изменился;
- фокус на исходной карточке/контроле.

Нельзя неожиданно сбрасывать каталог на первую страницу или менять scope. Если данные изменились и старый selection/query snapshot больше не безопасен, показать понятное состояние обновления и использовать предусмотренное контрактом решение; нельзя тайно расширять selection на новые результаты.

---

## 4. Карточки, категории и постоянные чекбоксы

### 4.1. Checkbox каждого объекта

На каждой карточке Palette и Background должен присутствовать постоянный checkbox в правом верхнем углу. Он не появляется только после long-press или скрытого переключения режима выбора.

Checkbox доступен минимум:
- All Palettes / All Backgrounds;
- Category Contents;
- Recently Added;
- Favorites;
- Recents;
- Search Results;
- Grid и List.

Нажатие checkbox выбирает/снимает только соответствующий typed объект. Нажатие основной области карточки открывает объект/детали по отдельной семантике. Область checkbox не должна случайно открывать Preview.

### 4.2. Checkbox категорий

Каждая категория в Category Index также имеет checkbox в правой верхней части карточки/строки. Нельзя путать selection категории и selection содержимого категории. Категория имеет собственный typed CategoryRef и собственное состояние выбора.

Если текущий Action Registry не содержит необходимой семантики для конкретного bulk category operation:
- сохранять явное category selection state;
- предлагать только уже поддерживаемые действия;
- отсутствующее действие обозначить в traceability matrix как blocked/needs formal contract;
- подготовить предложение по расширению нормативного Action Registry отдельным ADR/decision;
- не подменять category action действием Palette/Background и не создавать ad hoc Action ID.

### 4.3. Selection model

Поддерживать:
- выбор одного объекта;
- выбор нескольких объектов;
- Select all в пределах полного текущего query snapshot, а не только видимых/смонтированных DOM-карточек;
- Clear selection;
- выход из режима выбора;
- keyboard equivalent и доступный touch target;
- явное количество выбранных объектов и текущий scope.

Selection хранит typed refs, library kind, category scope, query text/revision, filters и детерминированный snapshot. Она не зависит от DOM nodes и корректна при pagination/lazy rendering/virtualization.

Смена Palette на Background, категории, query, filter или sort не должна незаметно перенаправлять selection на другой набор. Если контракт не разрешает сохранить selection, очистить её безопасно или запросить явное решение пользователя.

### 4.4. Bulk toolbar

При наличии выбранных объектов показывать компактную bulk toolbar или явное меню групповых действий. В него попадают только семантически допустимые и включённые по Capability Map действия для выбранного типа и количества элементов.

Ожидаемые типы операций, если уже поддерживаются canonical registry/use cases:
- добавить/убрать из Favorites;
- переместить в категорию того же типа;
- отправить в Trash/удалить в соответствии с текущей моделью удаления;
- открыть совместимые details/preview;
- иные зарегистрированные действия.

Не показывать Rename для нескольких выбранных объектов, если нет конкретной bulk rename semantics. Нельзя предлагать Background категории при перемещении Palette и наоборот.

Bulk result — один aggregate OperationReport с attempted/succeeded/unchanged/skipped/failed/cancelled и результатом/причиной по каждому элементу. Не отправлять отдельный toast на каждую карточку.

### 4.5. Overflow menu («три точки»)

На карточке объекта и категории должен быть отдельный overflow control (три точки) с accessible name. Оно не заменяет checkbox. Меню открывается без случайного открытия карточки и без изменения selection.

Для Palette/Background item menu строится из реально поддерживаемых actions и capability:
- открыть/подробности/предпросмотр;
- применить или снять применение;
- добавить в избранное / убрать из избранного;
- переместить в категорию того же типа;
- переименовать;
- отправить в Trash/удалить, если capability реализована и разрешена;
- прочие зарегистрированные действия.

Для Category menu — только поддерживаемые операции категории: открыть, переименовать/редактировать, скрыть/показать в quick access, удалить или иные зарегистрированные category actions. Последствия удаления категории и судьба содержимого должны быть явно определены действующим контрактом и подтверждением. Категория не должна исчезать из-за простого переключения quick bar.

Destructive actions требуют confirmation с точным объектом/количеством/последствиями. Отмена не меняет данные. Успех сообщается только после подтверждения use case и authoritative reload.

---

## 5. Сортировка, фильтры и представления

### 5.1. Сортировка объектов

Sort control должен менять реальный порядок и видимое selected state, а не только текст выбранной опции.

Предоставить только сортировки, для которых есть достоверные данные:
- Название: A → Z;
- Название: Z → A;
- Дата добавления/создания: новые → старые;
- Дата добавления/создания: старые → новые;
- Дата изменения: новые → старые;
- Дата изменения: старые → новые;
- Последнее применение/использование: новые → старые, только если authoritative event/timestamp существует;
- Последнее применение/использование: старые → новые, только если такой timestamp существует;
- ручной порядок — только если он действительно поддерживается и сохраняется;
- дополнительные режимы — только если metadata существует и логика доказуема.

Не выводить «Недавно использовано» по несуществующей дате. Не заменять неизвестное значение текущим временем. Для равных/отсутствующих значений использовать стабильный tie-break: соответствующая дата, нормализованное название, стабильный ID — в порядке canonical query contract.

### 5.2. Сортировка категорий

Category Index имеет независимую сортировку:
- название A → Z / Z → A;
- созданные новые → старые / старые → новые, когда дата есть;
- изменённые новые → старые / старые → новые, когда дата есть;
- количество элементов — только как точно вычисляемое значение с корректной обработкой pagination/scope;
- manual order — только если поддерживается.

Сортировка объектов внутри категории не меняет порядок категорий и наоборот.

### 5.3. Grid/List и плотность

Grid и List — реальные разные layouts:
- Grid меняет число колонок и геометрию карточек, а не только selected chip;
- List переходит к строковому представлению;
- при узкой панели число колонок вычисляется из фактической ширины и минимальной читаемой ширины карточки;
- switch не теряет query, filters, sort, scroll и selection;
- Large/Medium/Compact/List density не дублирует и не подменяет Grid/List semantics.

Не форсировать две колонки, если текст/preview становится нечитаемым. Не делать горизонтальный overflow в корне или навигации.

### 5.4. Состояния каталога

Различать initial/loading/loaded, empty library, empty category, empty search, filtered empty, loading next page, refreshing, partial/unavailable preview, capability unavailable, error loading и retryable stale state. Пустой результат поиска не является ошибкой. При ошибке загрузки нельзя показывать пустой экран без сообщения и recovery path.

---

## 6. Favorites и Recents

### 6.1. Favorites filter

Favorites должен иметь фильтр типа:
- Все;
- Только палитры;
- Только фоны.

По умолчанию допустимо комбинированное представление, если оно соответствует текущему IA. У каждой записи виден type label/icon: Palette или Background. Checkbox и overflow menu есть на каждой карточке; checkbox выбирает точный typed object.

Фильтр не меняет состав Favorites и не переносит элемент. После возврата или повторного открытия сохранение filter state определяется контрактом/preferences, но UI не должен неожиданно показывать другой тип из-за stale state.

### 6.2. Recents filter

Recents имеет аналогичный type filter:
- Все;
- Только палитры;
- Только фоны.

Сортировка Recents основана на реальных событиях, не на updatedAt, если семантика «последнее действие» иная. Для каждой записи указывать тип, имя объекта и фактическую дату/время события, если оно известно. Checkbox выбирает объект через typed ref; повторяющиеся события одного объекта не должны создавать двусмысленную selection identity.

### 6.3. Согласованность

Favorite toggle из карточки, Preview и Favorites приводит к одному действию и одному handler. После успешного изменения все открытые представления обновляются согласованно или помечаются для authoritative refresh. Нельзя оставлять карточку со звездой в старом состоянии.

---

## 7. Большой Preview

### 7.1. Размер и размещение

По нажатию на Palette/Background пользователь получает крупный полноценный preview, а не экран, зажатый в узкой боковой панели.

Целевой размер — примерно 90% доступной ширины и высоты рабочего окна/viewport. Использовать адаптивные единицы и ограничения размеров, не сантиметры:
- ширина/высота рассчитываются от viewport и safe areas;
- на телефоне допускается почти полноэкранный modal, если 90% мешает читаемости/клавиатуре;
- на Desktop/tablet — крупный центрированный dialog/modal или выделенная detail surface;
- максимальная ширина ограничивается для читаемости, длинное содержимое прокручивается внутри preview;
- системные inset/safe area, нижняя навигация, клавиатура и landscape должны быть учтены.

Preview не наследует узкую ширину right sidebar. Проверить фактическое поведение Obsidian Modal/host overlay в Android и Desktop; если стандартный modal ограничен pane, выбрать документированную host-compatible overlay strategy, а не CSS hack на глобальном DOM.

### 7.2. Кнопки и layout Preview

В Preview должны быть:
- X/Close control в верхнем правом углу;
- нижняя закреплённая action bar: «Предыдущая», «Следующая», «Применить/Снять применение», «В избранное/Убрать», «В корзину/Удалить» (только если capability доступна), «Закрыть»;
- понятное название и тип объекта;
- индикатор позиции в текущем наборе, например N из M;
- при необходимости category/tag metadata без переполнения;
- скроллируемая центральная область, footer при этом остаётся доступен.

Кнопка «Закрыть» внизу — явная, не только маленький крестик. X и кнопка Close выполняют один и тот же безопасный close flow, восстанавливая исходный каталог и focus target.

### 7.3. Previous/Next

Previous/Next перемещаются внутри текущего query/filter/sort snapshot и только в рамках текущего typed library/scope:
- не перескакивать из Palette в Background;
- не активировать кнопку за пределами набора;
- корректно обрабатывать первый/последний элемент;
- при изменении набора/удалении current item пересчитать индекс без случайного перехода;
- если исходный query snapshot устарел — обновить безопасно и показать корректный state;
- после Next/Previous обновляются название, sample, type, Favorite/Applied state.

### 7.4. Preview как sandbox

Preview использует нейтральное синтетическое содержимое, не реальную заметку пользователя. Он не изменяет Markdown, YAML/frontmatter, note metadata, current applied state, user files или содержимое vault. Он отображает детерминированный результат того же rendering path/approved renderer, который используется для целевых surfaces, с явной диагностикой различий Reading View и Live Preview, когда их capabilities различаются.

### 7.5. Palette Preview fixture и визуальная различимость

В Preview Palette показать:
- H1, H2 и H3 — визуально различимые по утверждённым семантическим ролям;
- обычный текст, strong, italic, ссылку, inline code и code block;
- цитату и списки;
- два столбца/колонки с разными семантическими назначениями и различимым визуальным оформлением; сами таблицы не получают запрещённые cell/row/column backgrounds;
- четыре native callout examples: Note, Tip, Important, Warning;
- короткие metadata labels, показывающие, какая semantic role отображается.

Нельзя назначать всем заголовкам один цвет из-за потери mapping/adapter. Нельзя использовать один общий текстовый цвет для всех accent roles, если Palette определяет различные approved roles. Каждая тестовая fixture должна содержать ожидаемую таблицу semantic-role → computed token/render output.

**Callout border treatments:** Note/Tip/Important/Warning должны быть визуально различимы не только текстом и заливкой, но и оформлением границы там, где это допускает утверждённый contract: например, сплошная боковая линия, подчёркнутый край, штриховая рамка или другой вариант, предусмотренный render model. Проверить, что CSS не схлопывает четыре значения в один селектор/одинаковый border. Не менять 30 Semantic IDs, 5 групп и markup grammar.

Если текущая схема не имеет отдельного typed способа задать border treatment, не добавлять скрытые CSS-only данные и не притворяться, что настройка уже существует. Подготовить в feature branch документированный ADR/proposal на presentation-only enum/descriptor с backward-compatible default, validator, migration и fixture tests. Не вводить новые Semantic IDs или 32 декоративных Callouts; расширение сохраняет legacy rendering и не ломает импорт/экспорт. Если изменение нарушает принятый ADR/owner decision, явно пометить BLOCKED, приложить сравнение вариантов и не выполнять молча.

### 7.6. Background Preview

Preview Background показывает именно Background model:
- реальный composited background;
- фактические layers/effects, порядок и opacity/blend согласно схеме;
- доступную визуализацию слоёв и их статусов;
- понятный fallback для неподдерживаемого/частично доступного слоя;
- ошибка одного thumbnail/слоя не ломает весь каталог.

Нельзя показывать Palette colors как замену Background. Нельзя отображать sample только по названию файла, если render engine может показать composited output. Если adapter не поддерживает конкретный effect/layer, честно указать это и использовать approved fallback/diagnostic.

### 7.7. Применение из Preview

Apply/Unapply использует тот же canonical action/use case, что и Details и overflow menu. Нельзя писать отдельную логику для кнопки Preview. После подтверждённого результата обновляются applied-state controls и feedback; при ошибке остаётся прежнее состояние с понятной причиной.

---

## 8. Реальное применение Palette и Background — P0

Владелец сообщил, что Apply не работает и для Palette, и для Background.

### 8.1. Раздельные use cases

Использовать существующие canonical Action IDs и typed flows:
- `action.palette.apply` / соответствующий unapply action;
- `action.background.apply` / соответствующий unapply action.

Проверить фактические canonical IDs в current Action Registry перед реализацией. Не создавать новых ID для разных размещений кнопки.

Palette и Background применяются независимо:
- Apply Palette не сбрасывает текущий Background;
- Apply Background не сбрасывает текущую Palette;
- Unapply Palette сохраняет Background;
- Unapply Background сохраняет Palette;
- repeat activation не создаёт дубликатов операции;
- оба объекта могут применяться вместе, если текущий render contract это поддерживает;
- отсутствие одного типа не требует фиктивного «пустого» объекта другого типа.

### 8.2. Путь действия

UI control → canonical Action Dispatcher → capability/typed context validation → application use case → domain validation → repository/adapter → accepted styling/render path → authoritative result/reload → UI state/feedback.

Click handler не содержит бизнес-логики и не пишет storage напрямую. Компонент не решает самостоятельно, какой CSS inject/uninject. Существующий approved render engine и Obsidian adapters остаются единственным нормативным путём применения.

### 8.3. Обязательные сценарии Apply/Unapply

Проверить:
- Palette first, then Background;
- Background first, then Palette;
- Palette alone;
- Background alone;
- оба активны;
- unapply одного при активном другом;
- переключение на другой объект того же типа;
- repeat tap / double tap;
- отсутствующий объект, invalid payload, stale revision;
- отсутствие/ошибка capability;
- adapter error / rejected promise;
- переключение Reading View ↔ Live Preview;
- открытие другой заметки и возврат;
- plugin disable/reload и повторное включение;
- authoritative state после перечитывания библиотеки и перезагрузки disposable vault.

Убедиться, что визуальный результат действительно виден в тестовой заметке, а preview sandbox не меняет заметку. Не модифицировать note Markdown/frontmatter ради применения оформления.

### 8.4. Feedback и idempotency

Нельзя показывать «Применено» до подтверждения use case/adapter. Нормализовать outcomes: succeeded, partial, failed, cancelled, outcome-unknown. Для outcome-unknown запрещён слепой retry/undo до reconciliation по operation ID/authoritative state. Повторные taps при operation loading не запускают duplicate mutation.

Если Apply технически невозможен в конкретном host/surface, кнопка disabled с коротким объяснением, а не выглядит рабочей и ничего не делает.

---

## 9. Back, постоянная нижняя кнопка и системный Back Android

### 9.1. Постоянная кнопка Back

Кнопка «Назад» постоянно доступна в нижней части plugin UI на каждом вложенном экране. Она не исчезает при прокрутке списка, Preview, Category Contents или настроек. Располагать её так, чтобы она не перекрывала нижнюю навигацию и контент:
- нижняя закреплённая зона/toolbar с учётом safe-area inset;
- внутренний scroll container прокручивается отдельно;
- высота и touch target достаточны для телефона;
- при открытой системной клавиатуре кнопка не перекрывается;
- кнопка не является частью прокручиваемого контента.

В root screen кнопка может выполнять «Закрыть 2ESDS»/возврат в точку входа, но поведение определяется внутренней history, а не статичным названием экрана.

### 9.2. Единая внутренняя history

Навигация управляется единым typed route stack/state machine, а не несколькими независимыми goBack callbacks. Правило Back:
1. закрыть верхний безопасный overlay/modal/popover;
2. если открыт Preview, вернуться в исходный экран/карточку и восстановить состояние каталога;
3. если открыт Editor с dirty draft — показать Save / Discard / Stay, безопасный default Stay; Back не теряет draft;
4. если есть предыдущий внутренний route — перейти на него;
5. если внутренний stack пуст, вернуть пользователя в предыдущий host context (например, ранее активную заметку) и закрыть/освободить plugin view согласно выбранному host lifecycle;
6. не создавать дубликат plugin view и не открывать новую копию note;
7. Back на root не должен циклически оставаться на том же route.

Внутренний маршрут хранит origin host leaf/логический focus target достаточно, чтобы безопасно восстановить его, но не сохраняет DOM element как persistent navigation state.

### 9.3. Android system Back / gesture

Пользователь ожидает, что системная кнопка/gesture Back внутри 2ESDS двигает назад внутри плагина, а не закрывает плагин и не возвращает заметку сразу.

Проверить актуальный публичный Obsidian API и Android host behavior. При наличии поддерживаемого public API подключить системный Back к тому же navigation coordinator. Не использовать undocumented internal APIs, monkey-patching Obsidian internals или глобальные listeners, которые ломают Back других views/плагинов.

Если в поддерживаемом Obsidian API нет публичного способа перехватить системный Android Back на уровне plugin view, зафиксировать host limitation, привести источник, реализовать постоянную кнопку Back и безопасный default host behavior. Не заявлять, что системный Back перехвачен, если это не проверено на Android. Не подавлять системную навигацию способом, который может заблокировать пользователя.

### 9.4. Keyboard Back/Escape

Escape закрывает верхний безопасный overlay или покидает surface согласно контракту. Escape не подтверждает destructive action, не discard'ит draft и не выполняет Apply. Desktop keyboard Back/close следует той же state machine.

---

## 10. Открытие 2ESDS из Obsidian Command Palette

При нажатии команды 2ESDS в Obsidian Command Palette пользователь ожидает полноценный экран в основной рабочей области — как вкладку/заметку, а не узкую правую боковую панель.

Требования:
1. Зарегистрировать один стабильный custom ItemView/View Type согласно Obsidian API.
2. Команда из Command Palette открывает/активирует view в основной workspace content area/root split, не вызывает getRightLeaf и не создаёт узкую sidebar leaf по умолчанию.
3. При повторном вызове искать существующую view через Workspace API getLeavesOfType, переиспользовать её и reveal/focus. Не создавать новый leaf каждый раз.
4. Сохранить host note/leaf, откуда пользователь вызвал команду, как origin для корректного возврата.
5. Не закрывать и не заменять пользовательскую заметку как side effect. Новый plugin tab/leaf должен вести себя предсказуемо и быть закрываемым.
6. Разделить command handler, leaf selection, setViewState и reveal/focus, чтобы повторные вызовы и lifecycle не порождали orphan listeners и дублей.
7. Поддержать повторное open после close, split leaf, plugin unload/reload и workspace restore.
8. Проверить фактическое размещение в актуальном Desktop и Android Obsidian. Не считать, что desktop popout API означает Android-compatible окно.

Размер не задаётся сантиметрами. Он определяется доступным размером workspace leaf и responsive layout. Пользовательский ориентир «около 90%» относится к Preview dialog, а не к жёсткой ширине окна плагина.

Официальные starting references:
- https://docs.obsidian.md/Plugins/User+interface/Workspace
- https://docs.obsidian.md/Plugins/User+interface/Views

Сигнатуры и актуальность API перепроверить по установленному obsidian.d.ts и официальной документации на момент реализации. Не полагаться на непубличные методы.

---

## 11. Визуальная система, адаптивность и доступность

Сохранять утверждённую визуальную концепцию UI 2ESDS: AMOLED dark UI, читаемые поверхности, selective neon accent, отдельные tokens UI shell. Не менять всю визуальную систему в рамках фикса каталога.

Использовать иерархию tokens: foundation → component → state → feature → responsive. Не раскидывать HEX по компонентам. Стили UI должны быть namespaced под plugin-owned root и не переопределять глобальные body/html/workspace/modal styles, host-wide Obsidian classes или note Palette/Background tokens.

Layout определяется фактической шириной текущей pane/window, а не названием устройства. Проверить узкую sidebar area, основной workspace tab, split view, medium/tablet и expanded Desktop. Grid columns вычисляются по min card width. Смена размера не сбрасывает query/sort/selection/draft.

Официальные adaptive layout references:
- https://developer.android.com/develop/adaptive-apps
- https://developer.android.com/develop/ui/views/layout/use-window-size-classes

Обязательно:
- touch target не меньше 48×48 dp на Android;
- checkbox и overflow button имеют отдельные accessible names/roles/states;
- visible focus ring, логичный tab order, Enter/Space activation;
- selection не кодируется только цветом;
- labels не обрезаются в узких panes и при text scaling;
- контраст обычного текста ориентируется минимум на WCAG 2.2 4.5:1, non-text boundaries/focus — минимум 3:1 там, где применимо;
- reduced motion отключает декоративные transitions;
- focus возвращается в исходную карточку после закрытия Preview/Modal;
- screen reader объявляет тип и имя объекта, selection/favorite/applied state и aggregate result;
- destructive controls визуально отделены от Apply/Save.

Референсы:
- https://www.w3.org/TR/WCAG22/
- https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html

---

## 12. Архитектурные требования

1. **UI не владеет бизнес-логикой.** Сортировка, mutation, apply, favorite, category move и storage save проходят через canonical dispatcher/use case. Click handler только передаёт typed input.
2. **Один semantic action — один Action ID и один handler.** Размещение в карточке, Preview, overflow, Favorites или toolbar не создаёт новый action ID.
3. **Typed references.** Palette category нельзя передавать в Background repository и наоборот. Favorites/Recents имеют typed union только для read/display; mutation принимает конкретный typed ref. CategoryRef не путать с ObjectRef.
4. **Ephemeral vs persistent state.** Query, scroll anchor, открытый Preview, selected refs, focus target и navigation stack — view state. Favorites, categories, object metadata, user preferences и operation records сохраняются только через approved repository/storage adapter и актуальные schema/migration contracts.
5. **Не дописывать UI metadata в Palette/Background payload.** Не менять схемы без версионируемого backward-compatible решения, validator и migration tests.
6. **Capability Map.** Состояния hidden / disabled / enabled / loading должны соответствовать реальному наличию handler, typed context, prerequisites и capability. Disabled объясняет причину. Loading блокирует повторную мутацию.
7. **Lifecycle/concurrency.** Для каждой async операции определить owner, cancellation boundary и cleanup при закрытии view/modal/plugin. Старый query response не заменяет новый; использовать request revision/token. При двойном tap idempotency/operation ID предотвращает дубли. После закрытия Preview поздний async result не обновляет закрытый DOM или новую view.
8. **Один rendering path.** Palette/Background apply использует действующие Stage 4 rendering engine и host adapters. Нельзя делать отдельный CSS engine для Preview и ещё один для заметки. Preview может иметь sandbox container/fixtures, но использует общий validated render plan и surface-specific capability rules.

---

## 13. Порядок выполнения по блокам

Исполнитель ведёт задачу блоками. После каждого блока — commit/PR checkpoint, execution report и короткая запись прогресса в GitHub handoff. Не делать огромный merge вслепую.

### Block A — Baseline, source reconciliation и диагностика
- подтвердить live branch HEAD и чистоту выбранной feature branch;
- прочитать актуальные AGENTS.md и source docs;
- восстановить состояние CI/Package/Appium на точном baseline;
- устранить Prettier и Appium/UiAutomator2 mismatch до использования этих gates;
- найти actual command registration, ItemView/leaf strategy, route coordinator, catalogs, Preview/Modal, action use cases, repositories, apply pipeline и Android Back support;
- воспроизвести каждый пользовательский дефект в disposable vault или automated harness;
- классифицировать: confirmed defect / source-level risk / not reproducible / host limitation;
- создать atomic defect-to-source/test matrix.

**Gate A:** baseline и причины failures записаны; CI и Package восстановлены на одном SHA либо документирован внешний blocker; Appium preflight pinned/совместим, а его результат не преувеличен.

### Block B — Workspace entry point и route/back architecture
- исправить Command Palette entry;
- добиться главного workspace leaf, reuse существующей view и корректного origin return;
- исправить internal route stack;
- сделать sticky Back control;
- реализовать подтверждённую часть system Back mapping и документировать ограничения;
- добавить lifecycle и duplicate-view regression tests.

**Gate B:** повторное открытие не создаёт duplicates; Command Palette попадает в main workspace; nested Back возвращает на previous route; root Back возвращает в origin; dirty drafts и host note не теряются.

### Block C — Разделённые каталоги и категории
- проверить и исправить Palette/Background scope separation;
- реализовать All / Categories / Recently Added отдельно для обоих типов;
- Category Index и Category Contents;
- query/filter/sort state isolation per type;
- Grid/List visible switch;
- loading/empty/error states.

**Gate C:** переход Palette ↔ Background меняет typed data и результаты; category index открывает отдельный список категорий; категория открывается отдельным route; Back восстанавливает catalog state.

### Block D — Checkbox, selection и overflow
- постоянный checkbox каждой объектной карточки;
- checkbox category card/row;
- checkbox в Favorites и Recents;
- single/multi selection, Select All query snapshot, clear/exit;
- per-item/per-category overflow;
- bulk toolbar и aggregate operation report;
- capability/type guards, confirmation, undo/retry policies только по canonical contracts.

**Gate D:** чекбоксы selectable в каждом указанном surface; selection переживает paging/lazy render; не меняет scope при переключении библиотеки; неподдерживаемые mutation не предлагают ложную команду.

### Block E — Search, sort, filters, Favorites и Recents
- реализовать sort options по достоверным metadata;
- отдельная сортировка категорий и объектов;
- Favorite type filter All/Palette/Background;
- Recent type filter All/Palette/Background;
- stable ordering/tie-break; сохранение state при Back;
- обновление карточек после action.

**Gate E:** для каждого доступного sort fixture доказывает ожидаемый порядок; unavailable metadata не создаёт фиктивную сортировку; Favorites/Recents filters дают только выбранные типы.

### Block F — Large Preview Palette и Background
- крупный responsive Preview, не side-pane-constrained;
- Preview header, top-right X, bottom sticky actions, Close;
- Previous/Next в рамках текущего snapshot;
- полноценный Palette fixture с role coverage;
- полноценный Background composited fixture;
- отличие Callout treatments в рамках утверждённого contract или formal ADR по разделу 7.5;
- focus restoration, safe area, scroll и loading/error states.

**Gate F:** Preview на телефоне и Desktop занимает ожидаемую область; Palette и Background показывают соответствующий различимый контент; X/Close/Next/Previous корректны на границах; нет mutation note/vault.

### Block G — Apply/Unapply end-to-end
- исправить `action.palette.apply`/unapply;
- исправить `action.background.apply`/unapply;
- обеспечить независимость двух применяемых сущностей;
- использовать единый renderer и adapters;
- truthful feedback, retry/cancel/idempotency/reconciliation;
- повторить tests по Reading View/Live Preview.

**Gate G:** Apply Palette и Background работают по отдельности и вместе; каждый Unapply снимает только свой тип; реальная синтетическая заметка визуально изменяется ожидаемым образом; applied state согласуется после reload; никаких ложных success.

### Block H — Integration, accessibility, host/device E2E и документация
- проверить все маршруты и интерактивные controls;
- проверить nested menus/dialogs/notifications/error messages;
- проверить Android touch, orientation, safe areas, system Back;
- проверить Desktop keyboard/focus/resize/split;
- rerun CI и Package на одном точном финальном SHA;
- post-merge CI/Package на canonical SHA;
- опубликовать execution report, matrices, screenshots, trace/log links и handoff addendum;
- повторить независимые QA регрессии из External AI Full Interaction Audit.

**Gate H:** все P0 acceptance criteria ниже PASS или есть чётко подписанный BLOCKED с причиной, средой и доказательством. Нельзя закрывать задачу по одному зелёному pipeline, если critical runtime journey остаётся не проверен.

---

## 14. Конкретный E2E test matrix

Каждый сценарий получает уникальный Test ID, шаги, expected/actual, статус и evidence path/URL. Статусы только PASS / FAIL / BLOCKED / NOT TESTED / NOT APPLICABLE.

| ID | Область | Проверка | Ожидаемый результат |
|---|---|---|---|
| NAV-01 | Command Palette | Запустить 2ESDS из host note | Открывается main workspace ItemView, не узкая правая sidebar |
| NAV-02 | Workspace | Повторно вызвать команду 3 раза | Одна intended view; нет duplicate leaves/listeners |
| NAV-03 | Root Back | Вызвать Back на root | Вернуться в origin host note/context и освободить view |
| NAV-04 | Nested Back | Palette → Category Index → Category Contents → Preview → Back | По одному шагу назад; не закрывать plugin раньше времени |
| NAV-05 | Scroll | Прокрутить длинную библиотеку | Нижняя Back control остаётся доступной |
| NAV-06 | System Back | Android system Back/gesture на вложенном route | Внутренний Back, если поддерживается public API; иначе честно зафиксирован host limitation и UI Back работает |
| NAV-07 | Host lifecycle | Close/reopen, unload/reload, workspace restore | Нет orphan view/listeners, origin и данные не теряются |
| CAT-01 | Typed catalogs | Palette → Background | Заголовок, тип, данные, категории и actions соответствуют Background |
| CAT-02 | Typed catalogs | Background → Palette | Аналогично корректный возврат к Palette |
| CAT-03 | Category Index | Открыть Categories | Отображаются самостоятельные category cards/rows |
| CAT-04 | Category Contents | Открыть категорию | Только соответствующий тип/категория, count согласован |
| CAT-05 | Recently Added | Открыть отдельно для Palette и Background | Реальный created/added time, корректный тип и порядок |
| CAT-06 | Grid/List | Переключить Grid ↔ List | Видимая геометрия действительно меняется; state сохраняется |
| SEL-01 | Checkboxes | Palette/Background cards | Checkbox есть на каждой карточке, отдельная зона клика |
| SEL-02 | Category selection | Category Index | Checkbox есть на каждой категории, не открывает category |
| SEL-03 | Favorites/Recents | Проверить checkbox | Checkbox и typed ObjectRef работают |
| SEL-04 | Multi-select | Выбрать несколько элементов | Точный count и scope, совместимые bulk actions |
| SEL-05 | Select all | Select All при pagination/lazy rendering | Выбираются все результаты query snapshot, не только DOM |
| SEL-06 | Scope switch | Изменить library/category/query после selection | Нет скрытого переноса selection на другой scope |
| MENU-01 | Item overflow | Открыть 3-dot menu | Только допустимые команды по типу/capability |
| MENU-02 | Category overflow | Открыть 3-dot menu категории | Категорийные команды, ясные последствия |
| MENU-03 | Destructive | Отменить удаление/перемещение | Данные не меняются |
| MENU-04 | Mutation | Подтвердить разрешённое действие | Authoritative reload и корректный feedback |
| SORT-01 | Sort items | A→Z / Z→A | Стабильный ожидаемый алфавитный порядок |
| SORT-02 | Sort items | Created/Modified both directions | Порядок соответствует fixture metadata |
| SORT-03 | Sort recent-use | Последнее использование | Только достоверные event timestamps |
| SORT-04 | Sort categories | Alphabetical/date/count options | Отдельный порядок категорий, стабильные ties |
| FAV-01 | Favorites | All / Palette only / Background only | Фильтр показывает только ожидаемые типы |
| REC-01 | Recents | All / Palette only / Background only | События фильтруются по типу корректно |
| PRE-01 | Preview size | Palette из узкой pane | Preview не ограничен шириной pane; около 90% viewport/host overlay |
| PRE-02 | Preview size | Background из узкой pane | То же, соответствующий Background output |
| PRE-03 | Palette fixture | H1/H2/H3 и semantic roles | Реальные разные tokens/roles отображаются различимо |
| PRE-04 | Palette fixture | Column A/B, code, quote, lists | Fixture samples отображаются, role mapping корректен |
| PRE-05 | Callout | Note/Tip/Important/Warning | Различимые approved border/color treatments; никаких новых semantic IDs |
| PRE-06 | Background fixture | Layers/effects composite | Видна реальная композиция, порядок и diagnostics |
| PRE-07 | Navigation | Previous/Next | Переход в рамках текущего typed snapshot, границы корректны |
| PRE-08 | Close | X и нижняя Close | Одинаковое безопасное закрытие и возврат/focus restore |
| APP-01 | Apply Palette | Palette при no Background | Palette применяется без фиктивного Background |
| APP-02 | Apply Background | Background при no Palette | Background применяется без фиктивной Palette |
| APP-03 | Apply both | Palette first / Background first | Оба слоя корректно сочетаются |
| APP-04 | Unapply | Снять только Palette | Background остаётся |
| APP-05 | Unapply | Снять только Background | Palette остаётся |
| APP-06 | Host render | Reading View и Live Preview | Реальный визуальный результат и точный surface diagnostic |
| APP-07 | Error | Adapter reject/invalid/stale | Нет ложного success; ошибка объяснена, state восстановлен |
| APP-08 | Repeat | Double tap/reopen/apply same | Нет duplicate writes/requests; state согласован |
| APP-09 | Reload | Plugin/vault reload | Applied state и библиотека согласованы с repository/persistence |
| A11Y-01 | Keyboard | Tab/Shift+Tab/Enter/Space/Escape | Фокус видим, активация корректна, destructive не подтверждается Escape |
| A11Y-02 | Screen reader | Checkbox/menu/Preview/favorites/applied state | Accessible names/states содержат тип и имя объекта |
| A11Y-03 | Touch | Checkbox/menu/Back/buttons | Hit target не меньше принятого Android target |
| RESP-01 | Responsive | 360/390 dp narrow + landscape | Нет клиппинга, overlap, горизонтального overflow |
| RESP-02 | Responsive | tablet/desktop/split panes | Layout основан на доступной ширине, не на устройстве |
| ERR-01 | Failures | load/repository/adapter failure | Контекстный error + recovery, no fake empty state |
| ERR-02 | Async lifecycle | Close modal while promise pending | Нет stale UI update/unhandled rejection |
| ERR-03 | Bulk | Partial/cancel/outcome unknown | Aggregate report точен, unsafe retry/undo заблокирован |

Дополнить матрицу **каждым обнаруженным контролом** из actual source/runtime inventory. Не ограничиваться перечнем выше.

---

## 15. Test strategy и evidence

### 15.1. Уровни

1. **Unit:** pure route reducer/back stack; typed scope; sort/tie-break; selection snapshot; mapping semantic roles; capability rules; result normalization.
2. **Integration:** dispatcher → use case → repository adapter; apply/unapply; persistence/reload; category/query/filter state; bulk operation report.
3. **DOM/Component:** checkbox/menu behavior; focus; preview dimensions; bottom action bar; empty/loading/error; event propagation; modal close/cancel.
4. **Chromium browser E2E:** repeatable synthetic browser environment. Маркировать как Browser E2E, не host.
5. **Obsidian Desktop host E2E:** disposable profile/vault, настоящий Obsidian, ItemView, workspace, host modal, command palette, Reading View и Live Preview.
6. **Android emulator E2E:** Obsidian Android в disposable vault, Appium/UiAutomator2 или другой совместимый инструмент.
7. **Physical Android:** если доступен тестировщику — отдельная запись с моделью/версией/экраном. Эмулятор не считается physical-device PASS.

### 15.2. Tooling

- Проверить пригодность WebdriverIO Obsidian Plugin Testing Service: https://webdriver.io/docs/wdio-obsidian-service
- Для Android automation — актуальный Appium и совместимый UiAutomator2 driver: https://appium.io/docs/en/latest/ и https://appium.io/docs/en/3.4/ecosystem/tools/
- Playwright Electron support допустим как вспомогательный harness, но не как доказательство native Obsidian behavior: https://playwright.dev/docs/api/class-electron
- Mobile development/inspect: https://docs.obsidian.md/Plugins/Getting+started/Mobile+development

Перед выбором tooling проверить совместимость с установленными Obsidian/Electron/Android/Node версиями и закрепить совместимые версии явно. Устранить текущую ошибку Appium server/UiAutomator2 driver mismatch; не использовать плавающие latest dependencies без обоснования.

### 15.3. Evidence package

Для каждого PASS/FAIL прикладывать screenshot, video/trace, console log, structured JSON, test report или exact run URL. Для host/device указывать:
- OS;
- устройство/эмулятор и модель;
- Android version/API;
- Obsidian version;
- plugin version;
- exact source SHA;
- viewport/resolution и pane dimensions;
- тестовый инструмент/driver version;
- disposable profile/vault identifier без личных данных.

Скриншоты содержат только синтетический vault. Не публиковать исходные owner screenshots, если в них видны личные note titles/содержимое/другие данные.

### 15.4. Pipeline gates

На одном и том же final PR HEAD должны PASS:
- TypeScript;
- lint;
- format;
- unit tests;
- build;
- package validation;
- Chromium Browser UI E2E;
- Package reproducibility, manifest/version consistency, inventory, SHA-256 и ZIP structure/integrity.

После merge на canonical SHA повторить CI и Package. Тесты привязывать к SHA, а не только к названию ветки. Package artifact и digest приложить в report.

Отдельно показать Desktop host, Android emulator и physical Android результаты. Не смешивать их с CI.

---

## 16. Acceptance criteria — что означает «готово»

### P0 — обязательные критерии

- [ ] Command Palette открывает 2ESDS в основной workspace area, не в узкой right sidebar.
- [ ] Повторный запуск переиспользует view и не создаёт duplicate leaves.
- [ ] Palette и Background — реальные раздельные каталоги с правильными данными и scoped actions.
- [ ] В каждом каталоге есть All / Categories / Recently Added.
- [ ] Category Index — отдельный screen; открытие категории показывает contents; Back возвращает в Index.
- [ ] На каждой Palette/Background карточке есть checkbox справа сверху.
- [ ] На каждой Category карточке/строке есть checkbox справа сверху.
- [ ] Checkbox доступен также в Favorites и Recents.
- [ ] Single/multi selection работает на реальных refs, не зависит от DOM/pagination.
- [ ] Overflow menu («три точки») имеет реальные действия и capability gating.
- [ ] Sort реально меняет порядок объектов и категорий; недоступные metadata не маскируются.
- [ ] Favorites фильтруется по All / Palette / Background.
- [ ] Recents фильтруется по All / Palette / Background.
- [ ] Preview открывается большим отдельным surface, не зажатым в side pane.
- [ ] Preview имеет X сверху и постоянно доступную нижнюю Close/action bar.
- [ ] Previous/Next работают на typed current snapshot и учитывают границы.
- [ ] Palette Preview показывает различимые H1/H2/H3, semantic role colors, columns/content fixtures и approved Callout treatments.
- [ ] Background Preview показывает реальную композицию Background layers/effects.
- [ ] Apply Palette реально работает отдельно от Background.
- [ ] Apply Background реально работает отдельно от Palette.
- [ ] Unapply одного типа не снимает другой.
- [ ] Apply/Unapply обновляет реальный render в тестовой заметке и подтверждённое applied state.
- [ ] Нижняя кнопка Back доступна при длинном scroll на каждом вложенном экране.
- [ ] Internal Back возвращает ровно на один маршрут и не закрывает plugin преждевременно.
- [ ] Root Back безопасно возвращает в host origin; не закрывает чужую note и не порождает duplicate.
- [ ] Ошибки/отмена/repeat taps не создают silent no-op, duplicate writes или ложный success.
- [ ] Нет P0/P1 blocker по security, data loss, lifecycle или type boundary.
- [ ] Текущий exact SHA имеет успешные CI и Package gates.
- [ ] Есть E2E evidence для целевых сценариев на реальном Obsidian Desktop и Android emulator; физический Android отмечен отдельно, если недоступен.

### P1 — улучшения, если не нарушают P0

- [ ] Расширенная category sort по item count при достоверном derived count.
- [ ] Улучшенный split/list-detail layout на tablet/Desktop.
- [ ] Оптимизация lazy preview/rendering большого каталога по измерениям.
- [ ] Дополнительные keyboard shortcuts, не конфликтующие с Obsidian.
- [ ] Полировка анимации/reduced motion и focus return.

P1 нельзя использовать как оправдание незакрытых P0.

### Неприемлемые признаки завершения

Задача **не закрыта**, если кнопка видна, но ничего не меняет; onClick вызывается, но authoritative state не меняется; Apply показывает success, но note render не обновлён; Palette и Background показывают один dataset; Preview — только уменьшенная карточка; Next/Previous не переключают данные; checkbox есть только в одном каталоге или только после long-press; сортировка меняет label, но не order; category не имеет отдельного route; Back скрывается при scroll; системный Back закрывает plugin при наличии внутренних маршрутов; runtime PASS заявляется только по unit tests/Chromium; проверки прошли на старом SHA.

---

## 17. Deliverables и отчетность в GitHub

Опубликовать:
1. Feature branch и отдельный focused PR в MyFajr/2esds на delivery/android-installable.
2. Production implementation без unrelated changes.
3. Tests всех уровней, соответствующие фактическим сценариям и edge cases.
4. Полную control-to-requirement-to-test matrix: каждый контроль, Action ID, use case, persistence expectation, test ID и evidence.
5. Defect log: severity, reproduction, expected/actual, root cause только если доказан, fix commit и regression test.
6. UI screenshots/trace/video из synthetic disposable vault: Palette Library, Background Library, Category Index, Category Contents, Favorites filters, Recents filters, Preview Palette, Preview Background, Apply result, Back/root return.
7. Exact CI/Package run URLs, final SHA, post-merge SHA, artifact/digest.
8. Host/device matrix с Desktop/Android emulator/physical Android отдельными status.
9. ADR/proposal и migration notes — только если действительно необходимо и допустимо расширять schema/render contract.
10. Execution report в MyFajr/TZ/2ESDS/EXECUTION_REPORTS/ и копию/сводку в handoff repo Vloge.
11. Новый датированный addendum в MASTER HANDOFF с текущим статусом, commit/PR, evidence, NOT TESTED/BLOCKED items и следующим READY шагом.

Не переписывать исторические отчёты. Не присваивать себе незапущенные проверки. Не закрывать PR только потому, что CI зелёный, если runtime E2E не покрывает обязательные сценарии.

---

## 18. Правило самостоятельного продолжения

Владелец уже дал требование и делегировал технические решения. Исполнитель действует автономно в пределах ТЗ:
- сам выбирает устойчивую реализацию из совместимых с текущими ADR вариантов;
- сначала изучает действующий код и не дублирует существующие механизмы;
- разбивает реализацию на блоки и публикует прогресс после каждого блока;
- не спрашивает владельца о каждой мелочи и не останавливает работу после написания плана;
- сравнивает варианты по maintainability, testability, lifecycle, Android compatibility и стоимости изменения;
- фиксирует решение в PR description/ADR;
- если обнаружена реальная граница owner decision или несовместимость с принятым контрактом — не меняет её молча, сохраняет частичный прогресс, публикует точный blocker и предлагает минимальное совместимое решение;
- продолжает к следующему READY блоку, пока все P0 acceptance criteria не закрыты или не доказан внешний blocker.

В каждом статусе разделять **DONE / IN PROGRESS / BLOCKED / NOT TESTED**. Не писать «всё работает», опираясь на наличие кода или один вид тестирования.

---

## 19. Внешние технические references

Проверять актуальность документации на дату implementation; ниже — starting references, а не разрешение использовать undocumented APIs:

- Obsidian Workspace API: https://docs.obsidian.md/Plugins/User+interface/Workspace
- Obsidian custom Views API: https://docs.obsidian.md/Plugins/User+interface/Views
- Obsidian Mobile development: https://docs.obsidian.md/Plugins/Getting+started/Mobile+development
- Obsidian API typings: https://github.com/obsidianmd/obsidian-api
- Android adaptive apps: https://developer.android.com/develop/adaptive-apps
- Android window size classes: https://developer.android.com/develop/ui/views/layout/use-window-size-classes
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Appium: https://appium.io/docs/en/latest/
- WebdriverIO Obsidian service: https://webdriver.io/docs/wdio-obsidian-service

---

**Definition of Done:** все P0 acceptance criteria проверены на exact final product SHA; CI и Package успешны на одном SHA; relevant host/device journeys имеют фактическое evidence и честные статусы; PR и reports опубликованы; MASTER HANDOFF обновлён. До выполнения этих условий нельзя объявлять, что библиотека 2ESDS функционально восстановлена.
