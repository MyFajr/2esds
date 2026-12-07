import { describe, expect, it } from "vitest";
import {
	CALLOUT_ALIAS_TO_FAMILY,
	CALLOUT_FAMILIES,
	buildCalloutStyles,
	isSupportedCalloutType,
} from "../../../src/core/visualization/callout-styles";
import { semanticClassIds } from "../../../src/core/semantic-classes/ids";

describe("Callout v1.2 matrix (TZ §11)", () => {
	it("defines exactly 12 visual families", () => {
		expect(CALLOUT_FAMILIES).toHaveLength(12);
		expect(new Set(CALLOUT_FAMILIES).size).toBe(12);
	});

	it("maps failure/fail/missing to danger without a separate family", () => {
		expect(CALLOUT_ALIAS_TO_FAMILY.failure).toBe("danger");
		expect(CALLOUT_ALIAS_TO_FAMILY.fail).toBe("danger");
		expect(CALLOUT_ALIAS_TO_FAMILY.missing).toBe("danger");
		expect(CALLOUT_FAMILIES).not.toContain("failure");
	});

	it("maps documented aliases to the correct families", () => {
		expect(CALLOUT_ALIAS_TO_FAMILY.hint).toBe("tip");
		expect(CALLOUT_ALIAS_TO_FAMILY.important).toBe("tip");
		expect(CALLOUT_ALIAS_TO_FAMILY.caution).toBe("warning");
		expect(CALLOUT_ALIAS_TO_FAMILY.error).toBe("danger");
		expect(CALLOUT_ALIAS_TO_FAMILY.check).toBe("success");
		expect(CALLOUT_ALIAS_TO_FAMILY.help).toBe("question");
		expect(CALLOUT_ALIAS_TO_FAMILY.cite).toBe("quote");
		expect(CALLOUT_ALIAS_TO_FAMILY.tldr).toBe("abstract");
	});

	it("emits scoped rules for every family and known alias", () => {
		const css = buildCalloutStyles(".esds-root");
		for (const family of CALLOUT_FAMILIES) {
			expect(css).toContain(`data-callout="${family}"`);
		}
		expect(css).toContain('data-callout="failure"');
		expect(css).toContain('data-callout="fail"');
		expect(css).toContain('data-callout="missing"');
		expect(css).toContain(".esds-root .callout[data-callout=");
	});

	it("rejects unknown custom callout types", () => {
		expect(isSupportedCalloutType("custom-foo")).toBe(false);
		expect(isSupportedCalloutType("note")).toBe(true);
	});
});

describe("Semantic class catalog contract", () => {
	it("exposes exactly 30 stable IDs including st-fo and st-le", () => {
		expect(semanticClassIds).toHaveLength(30);
		expect(semanticClassIds).toContain("st-fo");
		expect(semanticClassIds).toContain("st-le");
	});
});

describe("Callout CSS is pure and theme-independent", () => {
	it("uses fixed rgb triplets, not theme variables", () => {
		const css = buildCalloutStyles(".esds-root");
		expect(css).toMatch(/--callout-color:\d+,\s*\d+,\s*\d+/);
		expect(css).not.toContain("var(--");
		expect(css).not.toContain("var( --");
	});
});
