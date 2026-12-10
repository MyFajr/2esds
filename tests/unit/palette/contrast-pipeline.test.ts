import { describe, expect, it } from "vitest";
import { auditSemanticContrast, worstCaseContrastRatio } from "../../../src/core/palette/contrast";
import { parseColorToRgba } from "../../../src/core/palette/color";
import { createStyleSession } from "../../../src/core/visualization/apply";
import { semanticClassIds } from "../../../src/core/semantic-classes/ids";

function basePalette(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		schemaVersion: "2.0",
		type: "esds-palette",
		id: "p-contrast",
		name: "Contrast Palette",
		paletteVersion: "1",
		semanticRoles: Object.fromEntries(semanticClassIds.map((id) => [id, { color: "#112233" }])),
		...extra,
	};
}

describe("P0-E: alpha compositing", () => {
	it("composites translucent foreground over the concrete surface", () => {
		const fg = parseColorToRgba("rgba(0, 0, 0, 0.5)");
		expect(fg).not.toBeNull();
		if (!fg) return;
		const overWhite = worstCaseContrastRatio(fg, parseColorToRgba("#ffffff")!);
		const overBlack = worstCaseContrastRatio(fg, parseColorToRgba("#000000")!);
		expect(overWhite).toBeCloseTo(3.95, 1);
		expect(overBlack).toBeCloseTo(1, 2);
	});

	it("uses white/black worst-case bounds for translucent surfaces", () => {
		const black = parseColorToRgba("#000000")!;
		const translucentWhite = parseColorToRgba("rgba(255, 255, 255, 0.5)")!;
		const worst = worstCaseContrastRatio(black, translucentWhite);
		expect(worst).toBeCloseTo(5.32, 1);
		const white = parseColorToRgba("#ffffff")!;
		expect(worstCaseContrastRatio(white, translucentWhite)).toBeCloseTo(1, 2);
	});

	it("never passes a role on an unknown surface", () => {
		const audit = auditSemanticContrast({ "st-da": { color: "#112233" } }, null);
		expect(audit.passCount).toBe(0);
		expect(audit.issues[0]?.level).toBe("unknown");
		expect(audit.issues[0]?.ratio).toBeNull();
	});

	it("never passes an unparseable colour", () => {
		const audit = auditSemanticContrast(
			{ "st-da": { color: "red} body{" }, "st-le": { color: "#000000" } },
			"#ffffff",
		);
		expect(audit.passCount).toBe(1);
		expect(audit.issues[0]?.level).toBe("unknown");
		expect(audit.issues[0]?.classId).toBe("st-da");
	});
});

describe("P0-E: per-role surfaces", () => {
	it("uses the role surface when present, palette surface otherwise", () => {
		const audit = auditSemanticContrast(
			{
				"st-da": { color: "#000000", surface: "#000000" },
				"st-le": { color: "#000000" },
			},
			"#ffffff",
		);
		expect(audit.passCount).toBe(1);
		expect(audit.issues).toHaveLength(1);
		expect(audit.issues[0]?.classId).toBe("st-da");
		expect(audit.issues[0]?.background).toBe("#000000");
	});

	it("large-text roles pass at 3:1", () => {
		const audit = auditSemanticContrast(
			{ "st-da": { color: "rgba(0, 0, 0, 0.5)", surface: "#ffffff", largeText: true } },
			"#ffffff",
		);
		expect(audit.issues).toHaveLength(0);
		expect(audit.passCount).toBe(1);
	});
});

describe("P0-E: plan integration", () => {
	it("palette without surfaces yields unknown diagnostics, never #1a1a1a", () => {
		const result = createStyleSession({ palette: basePalette() });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const contrast = result.session.plan.diagnostics.filter(
			(d) => d.code === "PLAN_CONTRAST_AA",
		);
		expect(contrast.length).toBe(semanticClassIds.length);
		expect(contrast.every((d) => d.message.includes("unknown"))).toBe(true);
		expect(result.session.stylesheet).not.toContain("#1a1a1a");
		expect(JSON.stringify(result.session.plan.diagnostics)).not.toContain("#1a1a1a");
	});

	it("palette with a surface reports concrete ratios for failing roles", () => {
		const result = createStyleSession({
			palette: basePalette({
				surfaces: { default: "#ffffff" },
				semanticRoles: Object.fromEntries(
					semanticClassIds.map((id) => [id, { color: "#eeeeee" }]),
				),
			}),
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const contrast = result.session.plan.diagnostics.filter(
			(d) => d.code === "PLAN_CONTRAST_AA",
		);
		expect(contrast.length).toBe(semanticClassIds.length);
		expect(contrast[0]?.message).toMatch(/Contrast 1\.\d\d vs surface/);
	});

	it("per-role surface overrides the palette default in diagnostics", () => {
		const result = createStyleSession({
			palette: basePalette({
				surfaces: { default: "#ffffff" },
				semanticRoles: Object.fromEntries([
					...semanticClassIds.map((id) => [id, { color: "#000000" }] as const),
				]),
			}),
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const contrast = result.session.plan.diagnostics.filter(
			(d) => d.code === "PLAN_CONTRAST_AA",
		);
		expect(contrast).toHaveLength(0);
	});
});
