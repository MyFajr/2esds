import { describe, expect, it } from "vitest";

import {
	defaultCombinationStatus,
	findSemanticClassDefinition,
	getSemanticClassGroup,
	getSemanticClassesInGroup,
	getSemanticCombinationStatus,
	semanticClassDefinitions,
	semanticClassGroups,
	semanticClassIds,
} from "../../../src/core/semantic-classes/index";

describe("semantic class public API", () => {
	it("exposes frozen, immutable catalog data", () => {
		expect(Object.isFrozen(semanticClassIds)).toBe(true);
		expect(Object.isFrozen(semanticClassGroups)).toBe(true);
		expect(Object.isFrozen(semanticClassDefinitions)).toBe(true);
	});

	it("finds definitions without throwing on unknown IDs", () => {
		const definition = findSemanticClassDefinition("st-le");
		expect(definition?.id).toBe("st-le");
		expect(definition?.groupId).toBe("A");
		expect(findSemanticClassDefinition("st-nope")).toBeUndefined();
		expect(findSemanticClassDefinition("")).toBeUndefined();
	});

	it("returns the five groups and their classes in a stable order", () => {
		expect(semanticClassGroups.map((group) => group.id)).toEqual(["A", "B", "C", "D", "E"]);
		expect(getSemanticClassesInGroup("C").map((definition) => definition.id)).toEqual([
			"st-ar",
			"st-ct",
			"st-pe",
			"st-ri",
		]);
		expect(getSemanticClassesInGroup("E")).toHaveLength(7);
		expect(getSemanticClassGroup("D")?.name.trim()).not.toBe("");
		expect(getSemanticClassGroup("X")).toBeUndefined();
	});

	it("is deterministic across repeated calls", () => {
		expect(findSemanticClassDefinition("st-td")).toEqual(findSemanticClassDefinition("st-td"));
		expect(getSemanticClassesInGroup("B")).toEqual(getSemanticClassesInGroup("B"));
		expect(semanticClassIds).toEqual([...semanticClassIds]);
	});

	it("answers combination lookups symmetrically with the documented default", () => {
		expect(getSemanticCombinationStatus("st-le", "st-fo")).toBe("contextual");
		expect(getSemanticCombinationStatus("st-fo", "st-le")).toBe("contextual");
		expect(getSemanticCombinationStatus("st-le", "st-co")).toBe(defaultCombinationStatus);
		expect(getSemanticCombinationStatus("st-co", "st-le")).toBe(defaultCombinationStatus);
		for (const first of semanticClassIds) {
			for (const second of semanticClassIds) {
				if (first === second) continue;
				expect(getSemanticCombinationStatus(first, second)).toBe(
					getSemanticCombinationStatus(second, first),
				);
			}
		}
	});
});
