import { describe, expect, it } from "vitest";
import { buildDescribedByIds, resolveAccessibleName } from "../src/features/shared-ui/contracts";

describe("shared UI accessibility contracts", () => {
	it("prefers an explicit accessible name and trims whitespace", () => {
		expect(resolveAccessibleName({ label: "Open", accessibleName: "  Open palette  " })).toBe(
			"Open palette",
		);
	});

	it("falls back to the visible label", () => {
		expect(resolveAccessibleName({ label: "Save changes" })).toBe("Save changes");
	});

	it("rejects controls without an accessible name", () => {
		expect(() => resolveAccessibleName({ label: " ", accessibleName: " " })).toThrow(
			"An accessible name or visible label is required.",
		);
	});

	it("joins unique description IDs and omits empty values", () => {
		expect(buildDescribedByIds("hint", undefined, " error ", "hint")).toBe("hint error");
		expect(buildDescribedByIds(undefined, " ")).toBeUndefined();
	});
});
