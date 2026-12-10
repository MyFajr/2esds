import { describe, expect, it } from "vitest";
import {
	emitBlendMode,
	emitColorValue,
	emitFontFamily,
	emitIdentifier,
	emitPxLength,
	emitStructuredLinearGradient,
	emitStructuredShadow,
	emitUnitlessNumber,
	isSafeCssVariableName,
	sanitizeScopeSelector,
} from "../../../src/core/visualization/css-emit";
import { createStyleSession } from "../../../src/core/visualization/apply";
import { semanticClassIds } from "../../../src/core/semantic-classes/ids";

const ATTACKS = [
	"red} body{background:url(https://evil)",
	'red;} @import url("https://evil");',
	"red !important",
	"url(javascript:alert(1))",
	"url(https://evil)",
	"data:text/html,<script>alert(1)</script>",
	"var(--x)}body{color:red",
	"expression(alert(1))",
	"<script>alert(1)</script>",
	"javascript:alert(1)",
	"red\\;}body{}",
	"red;@media all{body{color:red}}",
	"$colors.brand",
	"$__proto__.x",
];

function basePalette(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		schemaVersion: "2.0",
		type: "esds-palette",
		id: "p-security",
		name: "Security Palette",
		paletteVersion: "1",
		semanticRoles: Object.fromEntries(semanticClassIds.map((id) => [id, { color: "#112233" }])),
		...extra,
	};
}

describe("P0-D: color grammar", () => {
	it("accepts palette colors only", () => {
		expect(emitColorValue("#112233")).toBe("#112233");
		expect(emitColorValue("#123")).toBe("#123");
		expect(emitColorValue("#11223344")).toBe("#11223344");
		expect(emitColorValue("rgba(1, 2, 3, 0.5)")).toBe("rgba(1, 2, 3, 0.5)");
	});

	it("rejects every injection vector and non-color form", () => {
		for (const attack of ATTACKS) {
			expect(emitColorValue(attack), attack).toBeNull();
		}
		expect(emitColorValue("transparent")).toBeNull();
		expect(emitColorValue("var(--x)")).toBeNull();
		expect(emitColorValue(42)).toBeNull();
		expect(emitColorValue(null)).toBeNull();
		expect(emitColorValue("#112233".repeat(20))).toBeNull();
	});
});

describe("P0-D: numeric grammars", () => {
	it("rejects NaN/Infinity and out-of-range values", () => {
		for (const bad of [NaN, Infinity, -Infinity, Number.MAX_VALUE * 2, -1, 49, 99999]) {
			expect(emitPxLength(bad, 8, 48), String(bad)).toBeNull();
		}
		expect(emitPxLength(16, 8, 48)).toBe("16px");
		for (const bad of [NaN, Infinity, 0.1, 999]) {
			expect(emitUnitlessNumber(bad, 100, 900), String(bad)).toBeNull();
		}
		expect(emitUnitlessNumber(700, 100, 900)).toBe("700");
		expect(emitPxLength("16", 8, 48)).toBeNull();
		expect(emitPxLength("16px", 8, 48)).toBeNull();
	});
});

describe("P0-D: fontFamily / identifier / blend mode", () => {
	it("fontFamily rejects CSS fragments", () => {
		expect(emitFontFamily("JetBrains Mono, monospace")).toBe("JetBrains Mono, monospace");
		expect(emitFontFamily("a;} body{color:red")).toBeNull();
		expect(emitFontFamily("a;} @import url(evil)")).toBeNull();
		expect(emitFontFamily("url(x)")).toBeNull();
	});

	it("identifier rejects non-ID forms", () => {
		expect(emitIdentifier("palette-1.v2")).toBe("palette-1.v2");
		expect(emitIdentifier("a;}body{}")).toBeNull();
		expect(emitIdentifier("--x")).toBeNull();
	});

	it("blend mode is a closed enum", () => {
		expect(emitBlendMode("multiply")).toBe("multiply");
		expect(emitBlendMode("normal")).toBe("normal");
		expect(emitBlendMode("url(https://evil)")).toBeNull();
		expect(emitBlendMode("everything}body{}")).toBeNull();
	});
});

describe("P0-D: structured shadow / gradient only", () => {
	it("shadow accepts only structured objects", () => {
		expect(emitStructuredShadow("0 0 0 red")).toBeNull();
		expect(emitStructuredShadow({ offsetX: 2, offsetY: 2, blurPx: 4, color: "#000000" })).toBe(
			"2px 2px 4px 0px #000000",
		);
		expect(
			emitStructuredShadow({ offsetX: 1, offsetY: 1, blurPx: 2, color: "red}body{}" }),
		).toBeNull();
		expect(
			emitStructuredShadow({
				offsetX: Number.MAX_VALUE * 2,
				offsetY: 1,
				blurPx: 2,
				color: "#000000",
			}),
		).toBeNull();
	});

	it("gradient accepts only structured stops", () => {
		expect(emitStructuredLinearGradient("linear-gradient(red, blue)")).toBeNull();
		expect(
			emitStructuredLinearGradient({
				angleDeg: 90,
				stops: [
					{ color: "#112233", positionPct: 0 },
					{ color: "#445566", positionPct: 100 },
				],
			}),
		).toBe("linear-gradient(90deg, #112233 0%, #445566 100%)");
		expect(
			emitStructuredLinearGradient({
				angleDeg: 90,
				stops: [{ color: "url(https://evil)", positionPct: 0 }],
			}),
		).toBeNull();
		expect(
			emitStructuredLinearGradient({
				angleDeg: 90,
				stops: [{ color: "#112233", positionPct: 101 }],
			}),
		).toBeNull();
	});
});

describe("P0-D: scope selector and variable names", () => {
	it("sanitizes hostile scope selectors", () => {
		expect(sanitizeScopeSelector(".esds-root")).toBe(".esds-root");
		expect(sanitizeScopeSelector(".esds-root} body{color:red")).toBe(".esds-root");
		expect(sanitizeScopeSelector(".a @import url(x)")).toBe(".esds-root");
		expect(sanitizeScopeSelector(undefined)).toBe(".esds-root");
	});

	it("variable names must be --esds-* constants", () => {
		expect(isSafeCssVariableName("--esds-role-st-da-color")).toBe(true);
		expect(isSafeCssVariableName("__proto__")).toBe(false);
		expect(isSafeCssVariableName("color")).toBe(false);
		expect(isSafeCssVariableName("--esds-x}body{}")).toBe(false);
	});
});

describe("P0-D: end-to-end session security matrix", () => {
	it("every CSS-bound bag field drops injection payloads and emits clean CSS", () => {
		const result = createStyleSession({
			palette: basePalette({
				typography: {
					bodySize: "red} body{background:url(https://evil)",
					titleSize: ATTACKS[0],
					headingWeight: ATTACKS[1],
					bodyLineHeight: ATTACKS[3],
					h1Size: ATTACKS[4],
					h3Size: "a;} @import url(evil)",
				},
				surfaces: {
					default: ATTACKS[0],
					background: ATTACKS[1],
					code: ATTACKS[2],
				},
				borders: { color: ATTACKS[3], radius: ATTACKS[4] },
				spacing: { block: ATTACKS[5] },
				structural: {
					linkColor: ATTACKS[6],
					blockquoteBorder: ATTACKS[7],
					codeBackground: ATTACKS[8],
					codeColor: ATTACKS[9],
					h2Size: ATTACKS[10],
				},
				code: {
					background: ATTACKS[11],
					color: ATTACKS[12],
					fontFamily: "a;} body{color:red",
				},
				mermaid: { background: ATTACKS[0], color: ATTACKS[1] },
				colors: { brand: "#445566" },
			}),
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const css = result.session.stylesheet;
		expect(css).not.toMatch(/;[a-z-]+\{/);
		expect(css).not.toContain("url(");
		expect(css).not.toContain("@import");
		expect(css).not.toContain("@media all{body");
		expect(css).not.toContain("!important");
		expect(css).not.toContain("expression(");
		expect(css).not.toContain("data:");
		expect(css).not.toContain("<script");
		expect(css).not.toContain("javascript:");
		expect(css).not.toContain("var(--x)}body");
		expect(css).not.toMatch(/"\$/);
		expect(css).not.toContain("body{");
	});

	it("role fields with hostile values are rejected or resolved, never emitted raw", () => {
		const rejected = createStyleSession({
			palette: basePalette({
				semanticRoles: Object.fromEntries(
					semanticClassIds.map((id) => [id, { color: "red} body{background:url(evil)" }]),
				),
			}),
		});
		expect(rejected.ok).toBe(false);

		const resolved = createStyleSession({
			palette: basePalette({
				colors: { brand: "#445566" },
				semanticRoles: Object.fromEntries(
					semanticClassIds.map((id) => [id, { color: "$colors.brand" }]),
				),
			}),
		});
		expect(resolved.ok).toBe(true);
		if (!resolved.ok) return;
		expect(resolved.session.stylesheet).toContain("#445566");
		expect(resolved.session.stylesheet).not.toMatch(/:\$[a-zA-Z]/);
	});

	it("prototype-polluting keys are ignored and never emitted", () => {
		const hostile = JSON.parse(
			'{"background":"#111111","__proto__":{"x":"red}body{}"},"constructor":{"prototype":{"y":1}}}',
		) as Record<string, unknown>;
		const result = createStyleSession({
			palette: basePalette({ code: hostile }),
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const css = result.session.stylesheet;
		expect(css).toContain("#111111");
		expect(css).not.toContain("__proto__");
		expect(css).not.toContain("constructor");
		expect(css).not.toContain("body{");
		expect(result.session.ownedVariables.every((v) => v.startsWith("--esds"))).toBe(true);
	});

	it("hostile scope selector and palette id cannot alter the emitted structure", () => {
		const result = createStyleSession({
			palette: basePalette({ id: "p}body{color:red" }),
			scopeSelector: ".esds-root} body{background:url(https://evil)}",
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const css = result.session.stylesheet;
		expect(css.startsWith(".esds-root{")).toBe(true);
		expect(css).not.toContain("url(");
		expect(css).not.toContain("body{");
	});
});
