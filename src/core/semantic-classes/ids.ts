/**
 * The single executable source of the 30 approved semantic class IDs
 * (ТЗ Этапа 2, часть II). Order: groups A-E, approved order inside each
 * group. Renaming, adding or removing an ID is a contract change: it
 * requires owner approval, spec/ADR updates and test updates.
 */
const semanticClassIdLiterals = [
	"st-le",
	"st-fo",
	"st-lt",
	"st-so",
	"st-pr",
	"st-tr",
	"st-te",
	"st-mi",
	"st-de",
	"st-fa",
	"st-im",
	"st-no",
	"st-ac",
	"st-qt",
	"st-ar",
	"st-ct",
	"st-pe",
	"st-ri",
	"st-co",
	"st-sc",
	"st-ca",
	"st-nu",
	"st-da",
	"st-ex",
	"st-wa",
	"st-qu",
	"st-su",
	"st-rs",
	"st-ev",
	"st-td",
] as const;

export type SemanticClassId = (typeof semanticClassIdLiterals)[number];

/** Frozen runtime list of all approved IDs, in the stable approved order. */
export const semanticClassIds: readonly SemanticClassId[] = Object.freeze([
	...semanticClassIdLiterals,
]);

const knownIds = new Set<string>(semanticClassIds);

/**
 * Type guard for an input string. True only for the exact 30 approved IDs;
 * safe for any input, including empty strings and unknown "st-" prefixes.
 */
export function isSemanticClassId(value: string): value is SemanticClassId {
	return knownIds.has(value);
}
