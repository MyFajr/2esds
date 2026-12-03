import { describe, expect, it } from "vitest";

import {
	combinationRules,
	getSemanticCombinationStatus,
	semanticClassIds,
} from "../../../src/core/semantic-classes/index";

function pairKey(first: string, second: string): string {
	return first < second ? first + "|" + second : second + "|" + first;
}

describe("semantic combination matrix v1", () => {
	it("contains one explicit rule for each classified unordered pair", () => {
		const keys = combinationRules.map((rule) => pairKey(rule.first, rule.second));
		expect(combinationRules).toHaveLength(83);
		expect(new Set(keys).size).toBe(83);
		for (const rule of combinationRules) {
			expect(rule.first).not.toBe(rule.second);
			expect(rule.first < rule.second).toBe(true);
		}
	});

	it("requires a condition for contextual rules and a reason for disallowed rules", () => {
		for (const rule of combinationRules) {
			if (rule.status === "contextual") {
				expect(rule.condition?.trim()).not.toBe("");
			}
			if (rule.status === "disallowed") {
				expect(rule.reason?.trim()).not.toBe("");
			}
		}
	});

	it("classifies all 435 unordered pairs with the approved distribution", () => {
		const counts = { allowed: 0, disallowed: 0, contextual: 0, undecided: 0 };
		let pairCount = 0;
		for (let i = 0; i < semanticClassIds.length; i += 1) {
			for (let j = i + 1; j < semanticClassIds.length; j += 1) {
				const first = semanticClassIds[i];
				const second = semanticClassIds[j];
				if (!first || !second)
					throw new Error("Missing semantic class ID in pair enumeration.");
				pairCount += 1;
				counts[getSemanticCombinationStatus(first, second)] += 1;
				expect(getSemanticCombinationStatus(first, second)).toBe(
					getSemanticCombinationStatus(second, first),
				);
			}
		}
		expect(pairCount).toBe(435);
		expect(counts).toEqual({
			allowed: 32,
			disallowed: 12,
			contextual: 39,
			undecided: 352,
		});
	});

	it("keeps all unclassified pairs undecided rather than treating them as allowed", () => {
		expect(getSemanticCombinationStatus("st-le", "st-co")).toBe("undecided");
		expect(getSemanticCombinationStatus("st-co", "st-le")).toBe("undecided");
	});

	it("allows the documented foreign-term overlap", () => {
		expect(getSemanticCombinationStatus("st-fo", "st-te")).toBe("allowed");
		expect(getSemanticCombinationStatus("st-te", "st-fo")).toBe("allowed");
	});

	it("rejects contradictory or mutually exclusive semantic roles", () => {
		expect(getSemanticCombinationStatus("st-tr", "st-mi")).toBe("disallowed");
		expect(getSemanticCombinationStatus("st-qu", "st-td")).toBe("disallowed");
		expect(getSemanticCombinationStatus("st-su", "st-rs")).toBe("disallowed");
	});
});
