import type { SemanticClassGroupDefinition } from "./types";

/**
 * The five approved semantic class groups: 6 + 8 + 4 + 5 + 7 = 30
 * (ТЗ Этапа 2, часть II). The order of the array is the stable display
 * order. Group membership of every class is declared in the registry and
 * verified against these counts by tests.
 */
const groupLiterals = [
	{
		id: "A",
		name: "Язык, лексика и фонетика",
		description:
			"Учебные языковые фрагменты: лексика, иностранный текст, буквы, звуки, произношение и перевод.",
		order: 1,
		expectedClassCount: 6,
	},
	{
		id: "B",
		name: "Термины, значения и смысловые акценты",
		description:
			"Термины и смысловые роли изложения: значения, определения, факты, акценты, примечания и цитаты.",
		order: 2,
		expectedClassCount: 8,
	},
	{
		id: "C",
		name: "Грамматика и языковые формы",
		description:
			"Артикли, грамматические категории, личные местоимения, правила и закономерности.",
		order: 3,
		expectedClassCount: 4,
	},
	{
		id: "D",
		name: "Структура, связи и данные",
		description: "Сравнения, схемы, классификации, числовые данные и даты.",
		order: 4,
		expectedClassCount: 5,
	},
	{
		id: "E",
		name: "Обучение, практика и обратная связь",
		description: "Примеры, предупреждения, вопросы, задания, выводы, результаты и оценка.",
		order: 5,
		expectedClassCount: 7,
	},
] as const satisfies readonly SemanticClassGroupDefinition[];

export const semanticClassGroups: readonly SemanticClassGroupDefinition[] = Object.freeze([
	...groupLiterals,
]);

const groupsById = new Map<string, SemanticClassGroupDefinition>(
	semanticClassGroups.map((group) => [group.id, group]),
);

/** Finds a group by ID; returns undefined for unknown group IDs. */
export function getSemanticClassGroup(groupId: string): SemanticClassGroupDefinition | undefined {
	return groupsById.get(groupId);
}
