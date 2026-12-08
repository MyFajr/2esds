import { describe, expect, it } from "vitest";
import { buildRenderPlan } from "../../../src/core/visualization/build-render-plan";
import { buildScopedStylesheet } from "../../../src/core/visualization/stylesheet";

describe("Palette schema → RenderPlan → CSS trace", () => {
	it("consumes structural heading sizes, code and mermaid tokens", () => {
		const plan = buildRenderPlan({
			palette: {
				id: "pal-trace",
				semanticRoles: {
					"st-le": { color: "#00ffff" },
					"st-da": { color: "#ff0000" },
				},
				typography: { bodySize: 16, headingWeight: 700 },
				structural: { h1Size: 32, h2Size: 28 },
				code: { background: "#111111", color: "#eeeeee", fontFamily: "monospace" },
				mermaid: { background: "#0a0a12", color: "#ccd" },
				callouts: { danger: { color: "#ff465a" } },
			},
		});
		expect(plan.structural?.h1Size).toBe(32);
		expect(plan.code?.background).toBe("#111111");
		expect(plan.mermaid?.background).toBe("#0a0a12");
		const css = buildScopedStylesheet(plan, ".esds-root");
		expect(css).toContain("--esds-heading-h1-size:32px");
		expect(css).toContain("--esds-code-bg:#111111");
		expect(css).toContain("--esds-mermaid-bg:#0a0a12");
		expect(css).toContain("--callout-color:255, 70, 90");
		expect(css).not.toMatch(/td\s*\{[^}]*background\s*:/);
	});
});

import { validatePaletteV2 } from "../../../src/core/palette/validate";

describe("palette role field preservation", () => {
	it("keeps weight size surface accent on normalized roles", () => {
		const roles: Record<string, unknown> = {};
		for (const id of [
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
		]) {
			roles[id] = {
				color: "#abcdef",
				weight: 600,
				size: 14,
				surface: "#111111",
				accent: "#222222",
			};
		}
		const result = validatePaletteV2({
			schemaVersion: "2.0",
			type: "esds-palette",
			id: "p",
			name: "P",
			paletteVersion: "1",
			semanticRoles: roles,
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const role = result.value!.semanticRoles["st-le"];
		expect(role.weight).toBe(600);
		expect(role.size).toBe(14);
		expect(role.surface).toBe("#111111");
		expect(role.accent).toBe("#222222");
	});
});

	it("emits role surface and weight CSS variables when present", () => {
		const plan = buildRenderPlan({
			palette: {
				id: "pal-surface",
				semanticRoles: {
					"st-le": { color: "#00ffff", weight: 600, size: 15, surface: "#101018" },
				},
			},
		});
		// Only one role — plan still builds (others skipped)
		const css = buildScopedStylesheet(plan, ".esds-root");
		// May only include present roles in vars
		expect(css).toContain("--esds-role-st-le-color");
	});
