import { describe, expect, it } from "vitest";
import { validatePaletteV2 } from "../../../src/core/palette/validate";
import { resolveTokenRef, MAX_TOKEN_DEPTH } from "../../../src/core/palette/token-resolver";
import { createStyleSession } from "../../../src/core/visualization/apply";
import { semanticClassIds } from "../../../src/core/semantic-classes/ids";

function basePalette(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		schemaVersion: "2.0",
		type: "esds-palette",
		id: "p-strict",
		name: "Strict Palette",
		paletteVersion: "1",
		semanticRoles: Object.fromEntries(semanticClassIds.map((id) => [id, { color: "#112233" }])),
		...extra,
	};
}

describe("P0-C: schema version policy", () => {
	it("rejects unknown major versions", () => {
		const result = validatePaletteV2(basePalette({ schemaVersion: "3.0" }));
		expect(result.ok).toBe(false);
		expect(
			result.issues.some(
				(i) => i.code === "PALETTE_SCHEMA_VERSION" && i.severity === "error",
			),
		).toBe(true);
	});

	it("accepts compatible minor versions with a warning", () => {
		const result = validatePaletteV2(basePalette({ schemaVersion: "2.1" }));
		expect(result.ok).toBe(true);
		expect(result.issues.some((i) => i.code === "PALETTE_SCHEMA_MINOR")).toBe(true);
	});

	it("rejects malformed versions", () => {
		const result = validatePaletteV2(basePalette({ schemaVersion: "two" }));
		expect(result.ok).toBe(false);
	});
});

describe("P0-C: token resolver", () => {
	it("resolves in-palette references including chained ones", () => {
		const root = { colors: { primary: "#112233" }, alias: "$colors.primary" };
		expect(resolveTokenRef("$colors.primary", root)).toEqual({ ok: true, value: "#112233" });
		expect(resolveTokenRef("$alias", root)).toEqual({ ok: true, value: "#112233" });
	});

	it("detects cycles and over-deep chains", () => {
		const root = { a: "$b", b: "$a" };
		const cycle = resolveTokenRef("$a", root);
		expect(cycle.ok).toBe(false);
		expect(cycle.issue?.code).toBe("PALETTE_TOKEN_CYCLE");

		const deepRoot: Record<string, unknown> = { end: "#000000" };
		let prev = "$end";
		for (let i = 0; i < MAX_TOKEN_DEPTH + 3; i++) {
			deepRoot[`t${i}`] = prev;
			prev = `$t${i}`;
		}
		const tooDeep = resolveTokenRef(`$t${MAX_TOKEN_DEPTH + 2}`, deepRoot);
		expect(tooDeep.ok).toBe(false);
		expect(tooDeep.issue?.code).toBe("PALETTE_TOKEN_DEPTH");
	});

	it("reports unresolved tokens", () => {
		const result = resolveTokenRef("$colors.missing", { colors: {} });
		expect(result.ok).toBe(false);
		expect(result.issue?.code).toBe("PALETTE_TOKEN_UNRESOLVED");
	});
});

describe("P0-C: role colors via tokens", () => {
	it("resolves role color tokens end-to-end", () => {
		const result = validatePaletteV2(
			basePalette({
				colors: { brand: "#445566" },
				semanticRoles: Object.fromEntries(
					semanticClassIds.map((id) => [id, { color: "$colors.brand" }]),
				),
			}),
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value?.semanticRoles["st-da"]?.color).toBe("#445566");
	});

	it("rejects role color tokens that do not resolve to a color", () => {
		const result = validatePaletteV2(
			basePalette({
				colors: { count: 42 },
				semanticRoles: Object.fromEntries(
					semanticClassIds.map((id) => [id, { color: "$colors.count" }]),
				),
			}),
		);
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "PALETTE_ROLE_COLOR_TOKEN")).toBe(true);
	});

	it("session CSS contains resolved colors and never a $token", () => {
		const result = createStyleSession({
			palette: basePalette({
				colors: { brand: "#445566" },
				semanticRoles: Object.fromEntries(
					semanticClassIds.map((id) => [id, { color: "$colors.brand" }]),
				),
			}),
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.session.stylesheet).toContain("#445566");
		expect(result.session.stylesheet).not.toMatch(/"\$[a-zA-Z]/);
		expect(result.session.stylesheet).not.toMatch(/:\$[a-zA-Z]/);
	});
});

describe("P0-C: strict bag validation", () => {
	it("drops unknown keys with warnings and never emits them to CSS", () => {
		const result = validatePaletteV2(
			basePalette({
				code: { background: "#111111", evil: "x} body{background:url(https://evil)" },
			}),
		);
		expect(result.ok).toBe(true);
		expect(
			result.issues.some(
				(i) => i.code === "PALETTE_BAG_UNKNOWN_KEY" && i.path === "code.evil",
			),
		).toBe(true);
		if (!result.ok) return;
		const code = result.value?.code as Record<string, unknown> | undefined;
		expect(code?.["evil"]).toBeUndefined();
		expect(code?.["background"]).toBe("#111111");
	});

	it("rejects out-of-range numbers with warnings", () => {
		const result = validatePaletteV2(
			basePalette({ typography: { bodySize: 500 }, structural: { h1Size: 12 } }),
		);
		expect(result.ok).toBe(true);
		expect(
			result.issues.some(
				(i) => i.code === "PALETTE_BAG_VALUE" && i.path === "typography.bodySize",
			),
		).toBe(true);
		if (!result.ok) return;
		expect((result.value?.typography as Record<string, unknown>)["bodySize"]).toBeUndefined();
		expect((result.value?.structural as Record<string, unknown>)["h1Size"]).toBe(12);
	});

	it("fontFamily accepts only plain font names", () => {
		const ok = validatePaletteV2(
			basePalette({ code: { fontFamily: "JetBrains Mono, monospace" } }),
		);
		expect(ok.ok).toBe(true);
		expect((ok.value?.code as Record<string, unknown>)["fontFamily"]).toBe(
			"JetBrains Mono, monospace",
		);
		const bad = validatePaletteV2(basePalette({ code: { fontFamily: "a;} body{color:red" } }));
		expect(
			bad.issues.some((i) => i.path === "code.fontFamily" && i.code === "PALETTE_BAG_VALUE"),
		).toBe(true);
	});

	it("resolves token values inside bags", () => {
		const result = validatePaletteV2(
			basePalette({
				colors: { ink: "#0a0a0a" },
				code: { background: "$colors.ink" },
				structural: { h1Size: "$sizes.h1" },
				sizes: { h1: 32 },
			}),
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect((result.value?.code as Record<string, unknown>)["background"]).toBe("#0a0a0a");
		expect((result.value?.structural as Record<string, unknown>)["h1Size"]).toBe(32);
	});
});

describe("P0-C: accessibility / paletteEffects disposition chain", () => {
	it("keeps validated accessibility thresholds and the metadata disposition warning", () => {
		const result = validatePaletteV2(
			basePalette({ accessibility: { minContrastBody: 4.5, minContrastLarge: 3 } }),
		);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value?.accessibility).toEqual({ minContrastBody: 4.5, minContrastLarge: 3 });
		expect(result.issues.some((i) => i.code === "PALETTE_ACCESSIBILITY_METADATA")).toBe(true);
	});

	it("drops invalid accessibility thresholds with a warning", () => {
		const result = validatePaletteV2(basePalette({ accessibility: { minContrastBody: 999 } }));
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value?.accessibility).toEqual({});
		expect(result.issues.some((i) => i.path === "accessibility.minContrastBody")).toBe(true);
	});

	it("retains paletteEffects as metadata-only with a warning and carries both into the plan", () => {
		const result = createStyleSession({
			palette: basePalette({
				paletteEffects: { grain: { intensity: 0.2 } },
				accessibility: { minContrastBody: 4.5 },
			}),
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.session.plan.paletteEffects).toEqual({ grain: { intensity: 0.2 } });
		expect(result.session.plan.accessibility).toEqual({ minContrastBody: 4.5 });
		expect(
			result.session.plan.diagnostics.some((d) => d.code === "PALETTE_EFFECTS_METADATA"),
		).toBe(true);
	});
});
