import { describe, expect, it } from "vitest";
import { isSemanticVersion } from "../../src/core/types/version";

describe("isSemanticVersion", () => {
	it("accepts valid x.y.z versions", () => {
		expect(isSemanticVersion("0.1.0")).toBe(true);
		expect(isSemanticVersion("1.0.0")).toBe(true);
		expect(isSemanticVersion("12.34.56")).toBe(true);
	});

	it("rejects invalid strings", () => {
		expect(isSemanticVersion("")).toBe(false);
		expect(isSemanticVersion("1.0")).toBe(false);
		expect(isSemanticVersion("v1.0.0")).toBe(false);
		expect(isSemanticVersion("1.0.0-beta")).toBe(false);
		expect(isSemanticVersion("not-a-version")).toBe(false);
	});
});
