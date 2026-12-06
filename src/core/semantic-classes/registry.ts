import type { SemanticClassDefinition, SemanticClassGroupId } from "./types";

/**
 * The 30 approved semantic class definitions: the single executable source
 * of semantic truth (утверждённый каталог v1.1 + ТЗ Этапа 2, раздел 8–9).
 * Order: groups A–E, approved order inside each group (matches ids.ts).
 * No colors, palettes, CSS or UI data may appear here.
 * The scope stays "undecided" until ADR-002 is accepted and the
 * owner approves the applicability of each class.
 *
 * Semantics (label, description, whenToUse, whenNotToUse, distinguishFrom)
 * aligned to 2ESDS_Каталог_семантических_классов_v1.1_утверждённые_определения.md.
 */
const definitions: readonly SemanticClassDefinition[] = [
	// ——— Group A: язык, лексика и фонетика (6) ———
	{
		id: "st-le",
		label: "Изучаемая лексическая единица",
		description: "Слово или устойчивое выражение как объект изучения словаря",
		groupId: "A",
		whenToUse:
			"Слово или устойчивое выражение является объектом изучения словаря: его запоминают, разбирают, повторяют",
		whenNotToUse:
			"Любой иностранный текст просто встречается в предложении, но не рассматривается как отдельная словарная единица",
		distinguishFrom: ["st-fo"],
		examples: ["apple", "good morning"],
		scope: "undecided",
	},
	{
		id: "st-fo",
		label: "Иноязычный фрагмент",
		description:
			"Слово, словосочетание или предложение на изучаемом/иностранном языке как языковой материал",
		groupId: "A",
		whenToUse:
			"Слово, словосочетание или предложение на изучаемом/иностранном языке выступает как языковой материал",
		whenNotToUse:
			"Фрагмент — отдельная буква/буквосочетание как объект орфографии (st-lt), либо русское пояснение/перевод (st-tr)",
		distinguishFrom: ["st-lt", "st-tr"],
		examples: ["beautiful", "I am learning English."],
		scope: "undecided",
	},
	{
		id: "st-lt",
		label: "Буква и графема/буквосочетание",
		description:
			"Отдельная буква, сочетание букв, орфографический фрагмент, морфема или окончание как объект написания",
		groupId: "A",
		whenToUse:
			"Отдельная буква, сочетание букв, орфографический фрагмент, морфема или окончание рассматриваются именно как написание",
		whenNotToUse:
			"Обсуждается звук, который они обозначают (st-so), или произношение/IPA (st-pr)",
		distinguishFrom: ["st-so", "st-pr"],
		examples: ["th", "ough", "A"],
		scope: "undecided",
	},
	{
		id: "st-so",
		label: "Звук и фонетическое явление",
		description:
			"Фонема, конкретный звук, артикуляция, изменение или фонетическое противопоставление",
		groupId: "A",
		whenToUse:
			"Объект объяснения — фонема, конкретный звук, артикуляция, изменение или фонетическое противопоставление",
		whenNotToUse:
			"Приведена только запись произношения/транскрипция (st-pr) либо буквенная запись (st-lt)",
		distinguishFrom: ["st-pr", "st-lt"],
		examples: ["/θ/", "артикуляция звука th"],
		scope: "undecided",
	},
	{
		id: "st-pr",
		label: "Произношение и фонетическая транскрипция",
		description: "IPA или другая явная запись произношения",
		groupId: "A",
		whenToUse:
			"Показано, как произносится слово/фрагмент; сюда относится IPA и другая явная запись произношения",
		whenNotToUse:
			"Объясняется сам звук или артикуляционное явление без записи произношения (st-so)",
		distinguishFrom: ["st-so"],
		examples: ["[ˈθɪŋk]", "/ˈæp.əl/"],
		scope: "undecided",
	},
	{
		id: "st-tr",
		label: "Перевод",
		description: "Эквивалент иноязычного слова, выражения или предложения на целевом языке",
		groupId: "A",
		whenToUse: "Дан эквивалент иноязычного слова, выражения или предложения на целевом языке",
		whenNotToUse:
			"Дано толкование, оттенок или объяснение значения без перевода (st-mi); дано формальное определение термина (st-de)",
		distinguishFrom: ["st-mi", "st-de"],
		examples: ["яблоко", "красивый"],
		scope: "undecided",
	},

	// ——— Group B: термины, значения и смысловые акценты (8) ———
	{
		id: "st-te",
		label: "Термин",
		description: "Название специального понятия/явления предметной области",
		groupId: "B",
		whenToUse:
			"Название специального понятия/явления предметной области вводится или разбирается как термин",
		whenNotToUse:
			"Обычное слово изучается как лексика (st-le) или приводится формальное объяснение уже названного понятия (st-de)",
		distinguishFrom: ["st-le", "st-de"],
		examples: ["Present Perfect", "фонема"],
		scope: "undecided",
	},
	{
		id: "st-mi",
		label: "Толкование и смысловой оттенок",
		description:
			"Значение выражения в контексте, смысловые оттенки, коннотации или интерпретации",
		groupId: "B",
		whenToUse:
			"Объясняется, что выражение означает в контексте, какие имеет смысловые оттенки, коннотации или интерпретации",
		whenNotToUse:
			"Приведён прямой перевод (st-tr) или краткое формальное определение термина (st-de)",
		distinguishFrom: ["st-tr", "st-de"],
		examples: ["оттенок значения слова almost", "home подразумевает чувство уюта"],
		scope: "undecided",
	},
	{
		id: "st-de",
		label: "Определение понятия",
		description:
			"Точное, относительно формальное объяснение того, что такое термин, категория или явление",
		groupId: "B",
		whenToUse:
			"Даётся точное, относительно формальное объяснение того, что такое термин, категория или явление",
		whenNotToUse:
			"Даётся свободное пояснение/нюанс (st-mi) или отдельное фактическое утверждение (st-fa)",
		distinguishFrom: ["st-mi", "st-fa"],
		examples: ["Фонема — минимальная смыслоразличительная единица звуковой системы"],
		scope: "undecided",
	},
	{
		id: "st-fa",
		label: "Фактическое утверждение",
		description:
			"Проверяемый факт, правило природы/языка или конкретное сведение, предлагаемое как факт",
		groupId: "B",
		whenToUse:
			"Фрагмент сообщает проверяемый факт, правило природы/языка или конкретное сведение, которое предлагается как факт",
		whenNotToUse:
			"Объясняется значение термина (st-de) или формулируется предписание/закономерность для применения (st-ri)",
		distinguishFrom: ["st-de", "st-ri"],
		examples: ["В Великобритании левостороннее движение"],
		scope: "undecided",
	},
	{
		id: "st-im",
		label: "Критически важная информация",
		description:
			"Информация, которая должна быть замечена и учтена, но сама по себе не является предупреждением",
		groupId: "B",
		whenToUse:
			"Информация должна быть замечена и учтена, но сама по себе не является предупреждением об ошибке/риске",
		whenNotToUse:
			"Есть конкретная опасность, типичная ошибка или предостережение (st-wa); второстепенное пояснение (st-no)",
		distinguishFrom: ["st-wa", "st-no"],
		examples: ["Это правило работает во всех временах"],
		scope: "undecided",
	},
	{
		id: "st-no",
		label: "Примечание",
		description: "Дополнительное, вспомогательное пояснение, контекст или оговорка",
		groupId: "B",
		whenToUse:
			"Дополнительное, вспомогательное пояснение, контекст или оговорка, не являющиеся центральной частью изложения",
		whenNotToUse:
			"Информация обязательна для правильного понимания (st-im) или предостерегает от ошибки (st-wa)",
		distinguishFrom: ["st-im", "st-wa"],
		examples: ["В американском варианте произношение иное"],
		scope: "undecided",
	},
	{
		id: "st-ac",
		label: "Смысловой акцент",
		description: "Короткий фрагмент, который нужно особо выделить как ключевую мысль",
		groupId: "B",
		whenToUse:
			"Короткий фрагмент нужно особо выделить как ключевую мысль внутри уже существующего текста",
		whenNotToUse:
			"Нужно просто сделать текст жирным/курсивным по эстетическим причинам; акцентируется целый большой блок без конкретной ключевой мысли",
		distinguishFrom: [],
		examples: ["ключевой вывод урока"],
		scope: "undecided",
	},
	{
		id: "st-qt",
		label: "Цитируемый фрагмент",
		description: "Текст, воспроизводимый как дословная цитата из источника/чужого высказывания",
		groupId: "B",
		whenToUse:
			"Текст воспроизводится как дословная цитата из источника/чужого высказывания, а не как авторское изложение",
		whenNotToUse:
			"Обычный текст оформлен структурой Markdown blockquote без функции цитирования; структурный стиль blockquote сам по себе не делает текст семантической цитатой",
		distinguishFrom: [],
		examples: ["To be, or not to be"],
		scope: "undecided",
	},

	// ——— Group C: грамматика и языковые формы (4) ———
	{
		id: "st-ar",
		label: "Артикль и связанная с ним форма",
		description: "Артикль (a/an/the/нулевой) или его грамматическое употребление",
		groupId: "C",
		whenToUse:
			"Разбирается артикль (a/an/the/нулевой артикль) или его грамматическое употребление",
		whenNotToUse:
			"Любое слово рядом с артиклем; общий грамматический термин без фокуса на артиклях (st-ct)",
		distinguishFrom: ["st-ct", "st-fo"],
		examples: ["the", "a", "an"],
		scope: "undecided",
	},
	{
		id: "st-ct",
		label: "Грамматическая категория",
		description:
			"Грамматический признак/категория: число, род, время, лицо, залог, часть речи и т. п.",
		groupId: "C",
		whenToUse:
			"Указывается грамматический признак/категория: число, род, время, лицо, залог, часть речи, степень сравнения и т. п.",
		whenNotToUse: "Группа объектов классифицируется по произвольному признаку (st-ca)",
		distinguishFrom: ["st-ca"],
		examples: ["множественное число", "Present Simple"],
		scope: "undecided",
	},
	{
		id: "st-pe",
		label: "Личное местоимение и его форма",
		description: "Личное местоимение или непосредственно связанная с ним форма/парадигма",
		groupId: "C",
		whenToUse:
			"Изучается личное местоимение или непосредственно связанная с ним форма/парадигма (например, subject/object form)",
		whenNotToUse:
			"Любое местоимение без учебного фокуса на личных местоимениях; общий иноязычный фрагмент (st-fo)",
		distinguishFrom: ["st-fo"],
		examples: ["he", "them", "I / me"],
		scope: "undecided",
	},
	{
		id: "st-ri",
		label: "Правило или закономерность",
		description:
			"Обобщённый принцип, по которому строят, изменяют или употребляют языковую форму/конструкцию",
		groupId: "C",
		whenToUse:
			"Формулируется обобщённый принцип, по которому строят, изменяют или употребляют языковую форму/конструкцию",
		whenNotToUse:
			"Сообщается отдельный факт (st-fa), определяется термин (st-de) или даётся инструкция выполнить упражнение (st-td)",
		distinguishFrom: ["st-fa", "st-de", "st-td"],
		examples: ["После модального глагола инфинитив без to"],
		scope: "undecided",
	},

	// ——— Group D: структура, связи и данные (5) ———
	{
		id: "st-co",
		label: "Сравнение и противопоставление",
		description: "Сопоставление двух или более объектов по общему критерию",
		groupId: "D",
		whenToUse:
			"Два или более объекта сопоставляются по общему критерию: сходства, различия, условия употребления",
		whenNotToUse:
			"Просто перечисляются категории (st-ca) или показана схема/последовательность без сравнения (st-sc)",
		distinguishFrom: ["st-ca", "st-sc"],
		examples: ["must против have to"],
		scope: "undecided",
	},
	{
		id: "st-sc",
		label: "Схема или структурная модель",
		description:
			"Отношения, иерархия, этапы, связи или устройство материала в виде схемы/структурированного представления",
		groupId: "D",
		whenToUse:
			"Фрагмент представляет отношения, иерархию, этапы, связи или устройство материала в виде схемы/структурированного представления",
		whenNotToUse: "Обычный список без структурной/модельной функции; простое сравнение (st-co)",
		distinguishFrom: ["st-co"],
		examples: ["последовательность частей правила"],
		scope: "undecided",
	},
	{
		id: "st-ca",
		label: "Классификация объектов",
		description:
			"Распределение объектов по типам/группам на основании признака или системы категорий",
		groupId: "D",
		whenToUse:
			"Объекты распределяются по типам/группам на основании признака или системы категорий",
		whenNotToUse: "Указывается грамматический признак конкретной языковой формы (st-ct)",
		distinguishFrom: ["st-ct"],
		examples: ["типы местоимений"],
		scope: "undecided",
	},
	{
		id: "st-nu",
		label: "Числовое значение/данные",
		description: "Число как количество, величина, номер, счётное или измеряемое значение",
		groupId: "D",
		whenToUse: "Число важно как количество, величина, номер, счётное или измеряемое значение",
		whenNotToUse:
			"Цифры являются частью даты/времени (st-da), кода, идентификатора или декоративной нумерации без самостоятельной числовой роли",
		distinguishFrom: ["st-da"],
		examples: ["100 новых слов", "3 формы"],
		scope: "undecided",
	},
	{
		id: "st-da",
		label: "Дата и время",
		description: "Календарная дата, время суток, длительность или временной период",
		groupId: "D",
		whenToUse:
			"Фрагмент обозначает календарную дату, время суток, длительность или временной период",
		whenNotToUse: "Число используется как количество/величина (st-nu)",
		distinguishFrom: ["st-nu"],
		examples: ["5 декабря 2026", "в 15:00"],
		scope: "undecided",
	},

	// ——— Group E: обучение, практика и обратная связь (7) ———
	// Order matches ids.ts / catalog.test.ts: st-ex, st-wa, st-qu, st-su, st-rs, st-ev, st-td
	{
		id: "st-ex",
		label: "Пример",
		description: "Иллюстрация слова, правила, формы, конструкции или принципа",
		groupId: "E",
		whenToUse: "Фрагмент иллюстрирует слово, правило, форму, конструкцию или принцип",
		whenNotToUse:
			"Фрагмент является заданием, которое должен выполнить читатель (st-td), или ответом на него (st-rs)",
		distinguishFrom: ["st-td", "st-rs"],
		examples: ["She goes to school."],
		scope: "undecided",
	},
	{
		id: "st-wa",
		label: "Предупреждение и типичная ошибка",
		description:
			"Ошибочный вариант, ловушка, исключение с высоким риском неправильного применения или предостережение",
		groupId: "E",
		whenToUse:
			"Указывается ошибочный вариант, ловушка, исключение с высоким риском неправильного применения или предостережение",
		whenNotToUse:
			"Просто важное сведение без риска ошибки (st-im) или дополнительная справка (st-no)",
		distinguishFrom: ["st-im", "st-no"],
		examples: ["Не путай their и there", "Типичная ошибка: I am agree"],
		scope: "undecided",
	},
	{
		id: "st-qu",
		label: "Вопрос",
		description: "Вопрос, на который ожидается ответ или размышление",
		groupId: "E",
		whenToUse: "Фрагмент формулирует вопрос, на который ожидается ответ/размышление",
		whenNotToUse: "Формулируется действие/инструкция без вопросительной задачи (st-td)",
		distinguishFrom: ["st-td"],
		examples: ["Какой вариант правильный?", "Почему здесь нужен the?"],
		scope: "undecided",
	},
	{
		id: "st-su",
		label: "Итоговый вывод и резюме",
		description: "Обобщённый итог раздела/темы, объединяющий несколько фактов или результатов",
		groupId: "E",
		whenToUse:
			"Подводится обобщённый итог раздела/темы, объединяющий несколько фактов или результатов",
		whenNotToUse: "Указан единичный ответ/результат упражнения (st-rs)",
		distinguishFrom: ["st-rs"],
		examples: ["Итак, три правила объясняют употребление артиклей"],
		scope: "undecided",
	},
	{
		id: "st-rs",
		label: "Результат/ответ",
		description: "Конкретный ответ, итог выполнения упражнения, расчёта или проверки",
		groupId: "E",
		whenToUse: "Показан конкретный ответ, итог выполнения упражнения, расчёта или проверки",
		whenNotToUse:
			"Формулируется общий вывод по теме (st-su) или оценка качества ответа (st-ev)",
		distinguishFrom: ["st-su", "st-ev"],
		examples: ["Ответ: B", "Ответ: вариант B"],
		scope: "undecided",
	},
	{
		id: "st-ev",
		label: "Оценка/критерий проверки",
		description:
			"Оценка качества, правильности или соответствия критериям; критерии оценивания/самопроверки",
		groupId: "E",
		whenToUse:
			"Сообщается оценка качества, правильности или соответствия критериям; задаются критерии оценивания/самопроверки",
		whenNotToUse: "Показан только правильный ответ (st-rs) или само задание (st-td)",
		distinguishFrom: ["st-rs", "st-td"],
		examples: ["Ответ оценивается по точности и грамматике", "Зачёт: условие выполнено"],
		scope: "undecided",
	},
	{
		id: "st-td",
		label: "Задание или учебное действие",
		description:
			"Упражнение, преобразование, перевод, проверка или другое действие для читателя",
		groupId: "E",
		whenToUse:
			"Читателю предлагается выполнить упражнение, преобразование, перевод, проверку или другое действие",
		whenNotToUse:
			"Только задаётся вопрос для обсуждения (st-qu) или приводится уже готовый ответ (st-rs)",
		distinguishFrom: ["st-qu", "st-rs"],
		examples: ["Выбери правильный вариант и объясни ответ", "Составьте 5 предложений"],
		scope: "undecided",
	},
];

export const semanticClassDefinitions: readonly SemanticClassDefinition[] = Object.freeze([
	...definitions,
]);

const definitionsById = new Map<string, SemanticClassDefinition>(
	semanticClassDefinitions.map((definition) => [definition.id, definition]),
);

/** Finds a definition by ID; returns undefined for unknown IDs, never throws. */
export function findSemanticClassDefinition(id: string): SemanticClassDefinition | undefined {
	return definitionsById.get(id);
}

/** Returns the definitions of one group in the stable approved order. */
export function getSemanticClassesInGroup(
	groupId: SemanticClassGroupId,
): readonly SemanticClassDefinition[] {
	return semanticClassDefinitions.filter((definition) => definition.groupId === groupId);
}
