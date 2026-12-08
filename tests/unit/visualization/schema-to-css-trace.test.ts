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
