import type { SemanticClassId } from "./ids";
import type { SemanticCombinationStatus } from "./types";

/**
 * Pairwise combination rules for the initial conservative matrix v1.
 *
 * The matrix applies to two distinct semantic classes assigned to the same
 * semantic fragment/node. Adjacent or nested fragments are not a pair here.
 * Pairs without an explicit entry remain UNDECIDED and are never permission.
 */
export interface SemanticCombinationRule {
	readonly first: SemanticClassId;
	readonly second: SemanticClassId;
	readonly status: Exclude<SemanticCombinationStatus, "undecided">;
	/** Required for "contextual": the condition under which the pair applies. */
	readonly condition?: string;
	/** Required for "disallowed": short explanation of the contradiction. */
	readonly reason?: string;
}

/** Status for pairs without an explicit rule. */
export const defaultCombinationStatus: SemanticCombinationStatus = "undecided";

/**
 * Initial conservative classification: 32 allowed, 12 disallowed,
 * 39 contextual. The remaining 352 pairs intentionally stay undecided.
 */
export const combinationRules: readonly SemanticCombinationRule[] = Object.freeze([
	{
		first: "st-ac",
		second: "st-ar",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-ca",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-co",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-ct",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-da",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-de",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-ev",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-ex",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-fa",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-fo",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-im",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-le",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-lt",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-mi",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-no",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-nu",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-pe",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-pr",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-ac",
		second: "st-qu",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-ri",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-rs",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-sc",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-so",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-su",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-td",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-te",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-tr",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ac",
		second: "st-wa",
		status: "contextual",
		condition:
			"Только если фрагмент действительно является ключевым смысловым акцентом и одновременно соответствует второму классу; не использовать st-ac как декоративный дубль.",
	},
	{
		first: "st-ar",
		second: "st-fo",
		status: "allowed",
	},
	{
		first: "st-ar",
		second: "st-pe",
		status: "disallowed",
		reason: "Один и тот же языковой токен не может одновременно быть артиклем и личным местоимением в одном разборе; использовать грамматически корректный класс.",
	},
	{
		first: "st-ar",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-ca",
		second: "st-co",
		status: "disallowed",
		reason: "Сопоставление объектов и распределение по категориям — разные операции. Не назначать оба класса одному фрагменту.",
	},
	{
		first: "st-ca",
		second: "st-ct",
		status: "disallowed",
		reason: "Грамматическая/счётная категория отличается от общей классификации объектов. Выбрать st-ct либо st-ca.",
	},
	{
		first: "st-ca",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-co",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-ct",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-da",
		second: "st-nu",
		status: "disallowed",
		reason: "Если число является частью даты/временного обозначения, более конкретная роль st-da заменяет st-nu на том же фрагменте.",
	},
	{
		first: "st-da",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-de",
		second: "st-fa",
		status: "contextual",
		condition:
			"Только если фрагмент одновременно формулирует формальное определение и используется как самостоятельное проверяемое фактическое утверждение; иначе выбрать одну роль.",
	},
	{
		first: "st-de",
		second: "st-mi",
		status: "disallowed",
		reason: "Смысловой оттенок/интерпретация не равен формальному определению. Не дублировать один фрагмент.",
	},
	{
		first: "st-de",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-de",
		second: "st-ri",
		status: "contextual",
		condition:
			"Только если один и тот же фрагмент одновременно даёт формальное определение закономерности и формулирует её как правило; иначе выбрать более точный класс.",
	},
	{
		first: "st-ev",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-ev",
		second: "st-rs",
		status: "contextual",
		condition:
			"Только если фрагмент содержит сам результат и его оценочный статус; при раздельных ответе и оценке размечать отдельно.",
	},
	{
		first: "st-ex",
		second: "st-fo",
		status: "contextual",
		condition:
			"Только если тот же фрагмент одновременно является примером и иностранным текстом; исходное ТЗ оговаривает зависимость от формата разметки.",
	},
	{
		first: "st-ex",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-ex",
		second: "st-qu",
		status: "contextual",
		condition:
			"Только если вопрос используется именно как образец формата вопроса; обычный проверочный вопрос получает st-qu.",
	},
	{
		first: "st-ex",
		second: "st-ri",
		status: "contextual",
		condition:
			"Только если один и тот же блок одновременно формулирует правило и демонстрирует его как пример; если пример следует за правилом, размечать отдельно.",
	},
	{
		first: "st-ex",
		second: "st-td",
		status: "contextual",
		condition:
			"Только если один и тот же блок содержит задание и встроенный образец выполнения; иначе задание и пример — отдельные фрагменты.",
	},
	{
		first: "st-fa",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-fo",
		second: "st-le",
		status: "contextual",
		condition:
			"Только если иностранный фрагмент одновременно изучается как конкретная лексическая единица; иностранность сама по себе не даёт st-le.",
	},
	{
		first: "st-fo",
		second: "st-lt",
		status: "contextual",
		condition:
			"Только если тот же фрагмент одновременно является иностранным текстом и объектом отдельного разбора написания; если изучается только буквосочетание, использовать st-lt.",
	},
	{
		first: "st-fo",
		second: "st-pe",
		status: "allowed",
	},
	{
		first: "st-fo",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-fo",
		second: "st-te",
		status: "allowed",
	},
	{
		first: "st-im",
		second: "st-no",
		status: "disallowed",
		reason: "Существенная информация, которую нельзя пропустить, не является необязательным дополнительным примечанием. Выбрать st-im или st-no.",
	},
	{
		first: "st-im",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-im",
		second: "st-wa",
		status: "disallowed",
		reason: "Важная информация без предупреждения отличается от предостережения/риска ошибки. Для предупреждения использовать st-wa.",
	},
	{
		first: "st-le",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-le",
		second: "st-te",
		status: "contextual",
		condition:
			"Только если термин одновременно изучается как отдельная лексическая единица; терминологический статус сам по себе не требует st-le.",
	},
	{
		first: "st-lt",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-lt",
		second: "st-so",
		status: "contextual",
		condition:
			"Только при явном разборе соответствия написания и звука на одном обозначении; в обычном описании различать графему и фонему.",
	},
	{
		first: "st-mi",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-mi",
		second: "st-tr",
		status: "disallowed",
		reason: "Перевод и смысловое пояснение — разные роли. Для одного и того же фрагмента выбрать перевод либо пояснение.",
	},
	{
		first: "st-no",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-no",
		second: "st-wa",
		status: "disallowed",
		reason: "Примечание без предупреждающего смысла не является предупреждением; если присутствует риск/предостережение, использовать st-wa.",
	},
	{
		first: "st-nu",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-pe",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-pr",
		second: "st-qt",
		status: "allowed",
	},
	{
		first: "st-pr",
		second: "st-so",
		status: "disallowed",
		reason: "Звук/фонема как объект объяснения отличается от записи произношения/IPA. Использовать st-so для понятия звука и st-pr для транскрипции.",
	},
	{
		first: "st-qt",
		second: "st-qu",
		status: "allowed",
	},
	{
		first: "st-qt",
		second: "st-ri",
		status: "allowed",
	},
	{
		first: "st-qt",
		second: "st-rs",
		status: "allowed",
	},
	{
		first: "st-qt",
		second: "st-sc",
		status: "allowed",
	},
	{
		first: "st-qt",
		second: "st-so",
		status: "allowed",
	},
	{
		first: "st-qt",
		second: "st-su",
		status: "allowed",
	},
	{
		first: "st-qt",
		second: "st-td",
		status: "allowed",
	},
	{
		first: "st-qt",
		second: "st-te",
		status: "allowed",
	},
	{
		first: "st-qt",
		second: "st-tr",
		status: "allowed",
	},
	{
		first: "st-qt",
		second: "st-wa",
		status: "allowed",
	},
	{
		first: "st-qu",
		second: "st-td",
		status: "disallowed",
		reason: "Вопрос, на который нужно ответить, и инструкция выполнить действие — разные учебные функции. Размечать их раздельно.",
	},
	{
		first: "st-rs",
		second: "st-su",
		status: "disallowed",
		reason: "Общий вывод/резюме и конкретный результат выполнения задания — разные роли. Для одного фрагмента выбрать точную роль.",
	},
]);

function pairKey(first: string, second: string): string {
	return first < second ? first + "|" + second : second + "|" + first;
}

const rulesByPair = new Map<string, SemanticCombinationRule>(
	combinationRules.map((rule) => [pairKey(rule.first, rule.second), rule]),
);

/** Returns the full explicit rule for an unordered pair, if one exists. */
export function getSemanticCombinationRule(
	first: SemanticClassId,
	second: SemanticClassId,
): SemanticCombinationRule | undefined {
	return rulesByPair.get(pairKey(first, second));
}

/**
 * Returns the approved status of an unordered pair of distinct class IDs.
 * Symmetric and deterministic. An "undecided" result must not be treated
 * as "allowed" by callers (see validation.ts).
 */
export function getSemanticCombinationStatus(
	first: SemanticClassId,
	second: SemanticClassId,
): SemanticCombinationStatus {
	return getSemanticCombinationRule(first, second)?.status ?? defaultCombinationStatus;
}
