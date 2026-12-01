import type { SemanticClassId } from "./ids";
import type { SemanticCombinationStatus } from "./types";

/**
 * Pairwise combination rules (ТЗ Этапа 2, разделы 12.1-12.2).
 *
 * The combination matrix is PROPOSED: until the owner approves the pair
 * statuses, every pair is UNDECIDED and the validator treats it as not
 * allowed (never as a permission). Approved deviations from the default
 * rule are recorded here as one row per unordered pair; the lookup is
 * symmetric and deterministic.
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

/** Status for pairs without an approved exception. */
export const defaultCombinationStatus: SemanticCombinationStatus = "undecided";

/** Approved exceptions from the default rule; empty while the matrix is PROPOSED. */
export const combinationRules: readonly SemanticCombinationRule[] = Object.freeze([]);

const rulesByPair = new Map<string, SemanticCombinationRule>(
	combinationRules.map((rule) => [pairKey(rule.first, rule.second), rule]),
);

function pairKey(first: string, second: string): string {
	return first < second ? first + "|" + second : second + "|" + first;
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
	const rule = rulesByPair.get(pairKey(first, second));
	return rule ? rule.status : defaultCombinationStatus;
}
