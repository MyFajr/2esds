import { describe, expect, it } from "vitest";

import {
	semanticClassIds,
	validateSemanticClassIdSet,
	validateSemanticClassRegistry,
} from "../../../src/core/semantic-classes/index";

function codesOf(result: ReturnType<typeof validateSemanticClassIdSet>): string[] {
	return result.diagnostics.map((diagnostic) => diagnostic.code);
}

describe("semantic class ID set validation", () => {
	it("accepts an empty set", () => {
		const result = validateSemanticClassIdSet([]);
		expect(result.ok).toBe(true);
		expect(result.diagnostics).toEqual([]);
	});

	it("accepts a single known ID without diagnostics", () => {
		const result = validateSemanticClassIdSet(["st-le"]);
		expect(result.ok).toBe(true);
		expect(result.diagnostics).toEqual([]);
	});

	it("warns that an unapproved pair is treated as not allowed", () => {
		const result = validateSemanticClassIdSet(["st-le", "st-fo"]);
		expect(result.ok).toBe(true); // warnings only, no errors
		expect(result.diagnostics).toHaveLength(1);
		expect(result.diagnostics[0]?.code).toBe("st-undecided-combination");
		expect(result.diagnostics[0]?.classIds).toEqual(["st-fo", "st-le"]);
		expect(result.diagnostics[0]?.severity).toBe("warning");
	});

	it("reports unknown identifiers as errors without dropping known ones", () => {
		const result = validateSemanticClassIdSet(["st-le", "st-ghost", "st-fo"]);
		expect(result.ok).toBe(false);
		expect(codesOf(result)).toEqual(["st-unknown-id", "st-undecided-combination"]);
		expect(result.diagnostics[0]?.classIds).toEqual(["st-ghost"]);
	});

	it("reports duplicated identifiers as errors", () => {
		const result = validateSemanticClassIdSet(["st-le", "st-le", "st-le"]);
		expect(result.ok).toBe(false);
		expect(codesOf(result)).toEqual(["st-duplicate-id", "st-duplicate-id"]);
	});

	it("aggregates unknown, duplicate and undecided-pair diagnostics", () => {
		const result = validateSemanticClassIdSet(["st-le", "st-fo", "st-le", "st-ghost"]);
		expect(result.ok).toBe(false);
		expect(codesOf(result)).toEqual([
			"st-duplicate-id",
			"st-unknown-id",
			"st-undecided-combination",
		]);
	});

	it("is deterministic when the input order changes", () => {
		const base = ["st-td", "st-le", "st-fo", "st-ghost", "st-qu"];
		const reordered = ["st-ghost", "st-qu", "st-td", "st-fo", "st-le"];
		expect(validateSemanticClassIdSet(reordered)).toEqual(validateSemanticClassIdSet(base));
	});

	it("does not mutate the input set", () => {
		const input = ["st-le", "st-fo", "st-ghost"];
		const snapshot = [...input];
		validateSemanticClassIdSet(input);
		expect(input).toEqual(snapshot);
	});

	it("handles edge-case and unicode tokens safely", () => {
		const result = validateSemanticClassIdSet(["", "st-", "ST-LE", "st-le ", "st-l\u0435"]);
		expect(result.ok).toBe(false);
		expect(result.diagnostics).toHaveLength(5);
		for (const diagnostic of result.diagnostics) {
			expect(diagnostic.code).toBe("st-unknown-id");
		}
	});

	it("treats every unapproved pair of the full catalog as undecided", () => {
		const result = validateSemanticClassIdSet([...semanticClassIds]);
		expect(result.ok).toBe(true); // warnings only: the matrix is PROPOSED
		const warnings = result.diagnostics.filter(
			(diagnostic) => diagnostic.code === "st-undecided-combination",
		);
		expect(warnings).toHaveLength(435); // 30 * 29 / 2 unordered pairs
	});
});

describe("semantic registry self-check", () => {
	it("finds no inconsistencies in the shipped registry", () => {
		const result = validateSemanticClassRegistry();
		expect(result.diagnostics).toEqual([]);
		expect(result.ok).toBe(true);
	});
});
