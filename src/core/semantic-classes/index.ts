/**
 * Public API of the semantic class domain (Stage 2).
 *
 * Pure TypeScript only: no Obsidian API, DOM, network, storage, palettes,
 * colors or CSS. Consumers receive immutable catalog data and pure
 * validation functions with deterministic diagnostics.
 */

export { isSemanticClassId, semanticClassIds, type SemanticClassId } from "./ids";
export { getSemanticClassGroup, semanticClassGroups } from "./groups";
export {
	findSemanticClassDefinition,
	getSemanticClassesInGroup,
	semanticClassDefinitions,
} from "./registry";
export {
	combinationRules,
	defaultCombinationStatus,
	getSemanticCombinationRule,
	getSemanticCombinationStatus,
	type SemanticCombinationRule,
} from "./rules";
export { validateSemanticClassIdSet, validateSemanticClassRegistry } from "./validation";
export type {
	SemanticClassDefinition,
	SemanticClassGroupId,
	SemanticClassScope,
	SemanticCombinationStatus,
	SemanticDiagnostic,
	SemanticDiagnosticCode,
	SemanticDiagnosticSeverity,
	SemanticValidationResult,
} from "./types";
