import { describe, expect, it } from "vitest";
import {
	CALLOUT_ALIAS_TO_FAMILY,
	CALLOUT_FAMILIES,
	buildCalloutStyles,
	isSupportedCalloutType,
	resolveCalloutFamilyRgb,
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
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: {
				"st-da": { classId: "st-da", color: "#ff465a" },
				"st-wa": { classId: "st-wa", color: "#ffb428" },
			},
		});
		for (const family of CALLOUT_FAMILIES) {
			expect(css).toContain(`data-callout="${family}"`);
		}
		expect(css).toContain('data-callout="failure"');
		expect(css).toContain('data-callout="fail"');
		expect(css).toContain('data-callout="missing"');
		expect(css).toContain(".esds-root .callout:is([data-callout=");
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

describe("Callout colours come from palette, not hard-coded core table", () => {
	it("without palette input emits no fixed RGB accent table", () => {
		const css = buildCalloutStyles(".esds-root");
		expect(css).not.toMatch(/--callout-color:\d+,\s*\d+,\s*\d+/);
	});

	it("uses semantic role colours when callouts tokens are absent", () => {
		const rgb = resolveCalloutFamilyRgb("danger", {
			semanticStyles: { "st-da": { classId: "st-da", color: "#ff465a" } },
		});
		expect(rgb).toBe("255, 70, 90");
		const css = buildCalloutStyles(".esds-root", {
			semanticStyles: { "st-da": { classId: "st-da", color: "#ff465a" } },
		});
		expect(css).toContain("--callout-color:255, 70, 90");
	});

	it("prefers explicit palette.callouts tokens over roles", () => {
		const rgb = resolveCalloutFamilyRgb("danger", {
			callouts: { danger: { color: "#112233" } },
			semanticStyles: { "st-da": { classId: "st-da", color: "#ff465a" } },
		});
		expect(rgb).toBe("17, 34, 51");
	});
});

it("emits structural geometry without duplicating the native fold rule", () => {
	const css = buildCalloutStyles(".esds-root", {
		semanticStyles: { "st-da": { classId: "st-da", color: "#ff0000" } },
	});
	expect(css).toContain("padding:0.75rem 1rem");
	// Native fold is owned by the host app.css: our CSS must NOT restate it.
	expect(css).not.toContain("is-collapsed");
});
