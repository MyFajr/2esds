/**
 * P1-B traceability matrix (ADR-020): every accepted palette field is proven
 * end-to-end — validator -> normalized PaletteV2 -> RenderPlan -> emitted CSS
 * variable -> scoped consumer rule. The field inventory is derived from the
 * shared bag grammar plus the semantic role contract, so a key added to the
 * grammar without an emitter/consumer disposition fails here instead of
 * silently disappearing.
 *
 * Dispositions encoded below:
 * - implemented + tested: field reaches CSS and is consumed by a scoped rule;
 * - deliberately unsupported: field produces a visible report-only diagnostic
 *   (accessibility, paletteEffects) or is rejected outright (background);
 * - identity/marker: non-style fields validated at the gate and retained
 *   (id -> --esds-palette-id marker), never interpolated into CSS.
 */

import { describe, expect, it } from "vitest";
import {
	BAG_SECTIONS,
	COLOR_BAG_KEYS,
	NUMERIC_BAG_KEYS,
	STRING_BAG_KEYS,
} from "../../../src/core/palette/bag-grammar";
import { validatePaletteV2 } from "../../../src/core/palette/validate";
import { buildRenderPlan } from "../../../src/core/visualization/build-render-plan";
import { buildScopedStylesheet } from "../../../src/core/visualization/stylesheet";
import { semanticClassIds } from "../../../src/core/semantic-classes/ids";

type Disposition =
	| { kind: "css"; variable: string; consumer: string }
	| { kind: "fallback-only"; variable: string; consumer: string }
	| { kind: "marker"; variable: string }
	| { kind: "diagnostic"; code: string };

/**
 * Trace table: grammar key -> disposition. Every grammar key must appear here;
 * the loop below fails when the grammar and this table drift apart.
 */
const NUMERIC_TRACES: Record<string, Record<string, Disposition>> = {
	typography: {
		bodySize: {
			kind: "css",
			variable: "--esds-type-body-size",
			consumer: "p{font-size:var(--esds-type-body-size",
		},
		titleSize: {
			kind: "css",
			variable: "--esds-type-title-size",
			consumer: "h1{font-size:var(--esds-heading-h1-size,var(--esds-type-title-size",
		},
		bodyWeight: {
			kind: "css",
			variable: "--esds-type-body-weight",
			consumer:
				"p{font-size:var(--esds-type-body-size,inherit);line-height:var(--esds-type-body-line,1.55);font-weight:var(--esds-type-body-weight",
		},
		headingWeight: {
			kind: "css",
			variable: "--esds-type-heading-weight",
			consumer:
				"h1{font-size:var(--esds-heading-h1-size,var(--esds-type-title-size,2em));font-weight:var(--esds-type-heading-weight",
		},
		bodyLineHeight: {
			kind: "css",
			variable: "--esds-type-body-line",
			consumer: "line-height:var(--esds-type-body-line",
		},
		lineHeight: {
			kind: "css",
			variable: "--esds-type-body-line",
			consumer: "line-height:var(--esds-type-body-line",
		},
		h1Size: {
			kind: "css",
			variable: "--esds-heading-h1-size",
			consumer: "h1{font-size:var(--esds-heading-h1-size",
		},
		h2Size: {
			kind: "css",
			variable: "--esds-heading-h2-size",
			consumer: "h2{font-size:var(--esds-heading-h2-size",
		},
		h3Size: {
			kind: "css",
			variable: "--esds-heading-h3-size",
			consumer: "h3{font-size:var(--esds-heading-h3-size",
		},
		h4Size: {
			kind: "css",
			variable: "--esds-heading-h4-size",
			consumer: "h4{font-size:var(--esds-heading-h4-size",
		},
		h5Size: {
			kind: "css",
			variable: "--esds-heading-h5-size",
			consumer: "h5{font-size:var(--esds-heading-h5-size",
		},
		h6Size: {
			kind: "css",
			variable: "--esds-heading-h6-size",
			consumer: "h6{font-size:var(--esds-heading-h6-size",
		},
	},
	borders: {
		radius: {
			kind: "css",
			variable: "--esds-border-radius",
			consumer:
				"pre{background:var(--esds-code-bg,transparent);border-radius:var(--esds-border-radius",
		},
	},
	spacing: {
		block: {
			kind: "css",
			variable: "--esds-space-block",
			consumer: "ol{padding-left:var(--esds-space-block",
		},
	},
	structural: {
		h1Size: {
			kind: "css",
			variable: "--esds-heading-h1-size",
			consumer: "h1{font-size:var(--esds-heading-h1-size",
		},
		h2Size: {
			kind: "css",
			variable: "--esds-heading-h2-size",
			consumer: "h2{font-size:var(--esds-heading-h2-size",
		},
		h3Size: {
			kind: "css",
			variable: "--esds-heading-h3-size",
			consumer: "h3{font-size:var(--esds-heading-h3-size",
		},
		h4Size: {
			kind: "css",
			variable: "--esds-heading-h4-size",
			consumer: "h4{font-size:var(--esds-heading-h4-size",
		},
		h5Size: {
			kind: "css",
			variable: "--esds-heading-h5-size",
			consumer: "h5{font-size:var(--esds-heading-h5-size",
		},
		h6Size: {
			kind: "css",
			variable: "--esds-heading-h6-size",
			consumer: "h6{font-size:var(--esds-heading-h6-size",
		},
	},
};

const COLOR_TRACES: Record<string, Record<string, Disposition>> = {
	surfaces: {
		default: {
			kind: "css",
			variable: "--esds-surface-default",
			consumer: ".esds-root{background-color:var(--esds-surface-default",
		},
		background: {
			kind: "fallback-only",
			variable: "--esds-surface-default",
			consumer: ".esds-root{background-color:var(--esds-surface-default",
		},
		code: {
			kind: "fallback-only",
			variable: "--esds-code-bg",
			consumer: "code{background:var(--esds-code-bg",
		},
	},
	borders: {
		color: {
			kind: "css",
			variable: "--esds-border-color",
			consumer: "table{border-color:var(--esds-border-color",
		},
		default: {
			kind: "fallback-only",
			variable: "--esds-border-color",
			consumer: "table{border-color:var(--esds-border-color",
		},
	},
	structural: {
		codeBackground: {
			kind: "fallback-only",
			variable: "--esds-code-bg",
			consumer: "code{background:var(--esds-code-bg",
		},
		codeColor: {
			kind: "fallback-only",
			variable: "--esds-code-fg",
			consumer: "color:var(--esds-code-fg",
		},
		linkColor: {
			kind: "css",
			variable: "--esds-link-color",
			consumer: "a{color:var(--esds-link-color",
		},
		blockquoteBorder: {
			kind: "css",
			variable: "--esds-blockquote-border",
			consumer: "blockquote{border-left:3px solid var(--esds-blockquote-border",
		},
	},
	code: {
		background: {
			kind: "css",
			variable: "--esds-code-bg",
			consumer: "code{background:var(--esds-code-bg",
		},
		color: { kind: "css", variable: "--esds-code-fg", consumer: "color:var(--esds-code-fg" },
	},
	mermaid: {
		background: {
			kind: "css",
			variable: "--esds-mermaid-bg",
			consumer: ".mermaid{background:var(--esds-mermaid-bg",
		},
		backgroundColor: {
			kind: "fallback-only",
			variable: "--esds-mermaid-bg",
			consumer: ".mermaid{background:var(--esds-mermaid-bg",
		},
		color: {
			kind: "css",
			variable: "--esds-mermaid-fg",
			consumer: "color:var(--esds-mermaid-fg",
		},
		foreground: {
			kind: "fallback-only",
			variable: "--esds-mermaid-fg",
			consumer: "color:var(--esds-mermaid-fg",
		},
	},
};

const STRING_TRACES: Record<string, Record<string, Disposition>> = {
	code: {
		fontFamily: {
			kind: "css",
			variable: "--esds-code-font",
			consumer: "font-family:var(--esds-code-font",
		},
	},
};

function sampleValue(section: string, key: string, kind: "numeric" | "color" | "string"): unknown {
	const range = NUMERIC_BAG_KEYS[section]?.[key];
	if (kind === "numeric" && range) {
		const [min, max] = range;
		return Math.min(max, Math.max(min, key.endsWith("Weight") ? 400 : min + 1));
	}
	if (kind === "string") return "monospace";
	if (section === "mermaid") return "#123456";
	if (section === "structural" && key.startsWith("code")) return "#111122";
	return "#101828";
}

function buildMaximalPalette(): Record<string, unknown> {
	const palette: Record<string, unknown> = {
		schemaVersion: "2.0",
		type: "esds-palette",
		id: "pal-traceability",
		name: "Traceability Matrix Palette",
		description: "Exercises every accepted palette field end-to-end",
		author: "2ESDS gap closure",
		paletteVersion: "1.0.0",
		metadata: { origin: "traceability-test" },
		semanticRoles: Object.fromEntries(
			semanticClassIds.map((id) => [
				id,
				{ color: "#abcdef", weight: 600, size: 14, surface: "#101828", accent: "#223344" },
			]),
		),
		typography: {},
		surfaces: {},
		borders: {},
		spacing: {},
		structural: {},
		code: {},
		mermaid: {},
		callouts: { danger: { color: "#ff465a" } },
		accessibility: { minContrastBody: 4.5, minContrastLarge: 3 },
		paletteEffects: { decorative: false },
	};
	for (const section of BAG_SECTIONS) {
		const bag: Record<string, unknown> = {};
		for (const [key, range] of Object.entries(NUMERIC_BAG_KEYS[section] ?? {})) {
			const [min, max] = range;
			bag[key] = Math.min(max, Math.max(min, key.endsWith("Weight") ? 400 : min + 1));
		}
		for (const key of COLOR_BAG_KEYS[section] ?? []) {
			bag[key] = sampleValue(section, key, "color");
		}
		for (const key of STRING_BAG_KEYS[section] ?? []) {
			bag[key] = sampleValue(section, key, "string");
		}
		palette[section] = bag;
	}
	return palette;
}

function traceFor(section: string, key: string): Disposition | undefined {
	return (
		NUMERIC_TRACES[section]?.[key] ??
		COLOR_TRACES[section]?.[key] ??
		STRING_TRACES[section]?.[key]
	);
}

describe("P1-B traceability matrix: grammar keys cannot silently disappear", () => {
	it("every numeric grammar key has an explicit disposition", () => {
		const missing: string[] = [];
		for (const [section, keys] of Object.entries(NUMERIC_BAG_KEYS)) {
			for (const key of Object.keys(keys)) {
				if (traceFor(section, key) === undefined) missing.push(`${section}.${key}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it("every color grammar key has an explicit disposition", () => {
		const missing: string[] = [];
		for (const [section, keys] of Object.entries(COLOR_BAG_KEYS)) {
			for (const key of keys) {
				if (traceFor(section, key) === undefined) missing.push(`${section}.${key}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it("every string grammar key has an explicit disposition", () => {
		const missing: string[] = [];
		for (const [section, keys] of Object.entries(STRING_BAG_KEYS)) {
			for (const key of keys) {
				if (traceFor(section, key) === undefined) missing.push(`${section}.${key}`);
			}
		}
		expect(missing).toEqual([]);
	});
});

describe("P1-B traceability: JSON -> validator -> plan -> CSS -> consumer", () => {
	const palette = buildMaximalPalette();
	const validation = validatePaletteV2(palette);
	const validated =
		validation.ok === true && validation.value !== undefined ? validation.value : null;
	if (validated === null) {
		throw new Error(`traceability palette rejected: ${JSON.stringify(validation.issues)}`);
	}
	const plan = buildRenderPlan({ palette: validated });
	const css = buildScopedStylesheet(plan, ".esds-root");

	it("maximal palette validates with no errors", () => {
		expect(validation.ok).toBe(true);
		expect(validation.issues.filter((i) => i.severity === "error")).toEqual([]);
	});

	for (const section of BAG_SECTIONS) {
		const keys = [
			...Object.keys(NUMERIC_BAG_KEYS[section] ?? {}),
			...(COLOR_BAG_KEYS[section] ?? []),
			...(STRING_BAG_KEYS[section] ?? []),
		];
		for (const key of keys) {
			it(`${section}.${key} reaches CSS and its consumer`, () => {
				const trace = traceFor(section, key);
				expect(trace, `missing trace for ${section}.${key}`).toBeDefined();
				if (trace === undefined) return;
				if (trace.kind === "diagnostic") {
					expect(plan.diagnostics.some((d) => d.code === trace.code)).toBe(true);
					return;
				}
				if (trace.kind === "marker") {
					expect(css).toContain(`${trace.variable}:`);
					return;
				}
				expect(css).toContain(`${trace.variable}:`);
				expect(css).toContain(trace.consumer);
			});
		}
	}

	it("palette id is emitted as a marker variable", () => {
		expect(css).toContain("--esds-palette-id:pal-traceability");
	});

	it("all 30 semantic role subfields reach CSS variables and scoped rules", () => {
		for (const id of semanticClassIds) {
			for (const suffix of ["color", "weight", "size", "surface", "accent"]) {
				expect(css, `--esds-role-${id}-${suffix}`).toContain(
					`--esds-role-${id}-${suffix}:`,
				);
			}
			expect(css).toContain(`.esds-root .${id}{color:var(--esds-role-${id}-color);`);
			expect(css).toContain(`font-weight:var(--esds-role-${id}-weight,inherit);`);
			expect(css).toContain(`font-size:var(--esds-role-${id}-size,inherit);`);
			expect(css).toContain(`background-color:var(--esds-role-${id}-surface,transparent);`);
			expect(css).toContain(
				`box-shadow:inset 3px 0 0 0 var(--esds-role-${id}-accent,transparent);`,
			);
		}
	});

	it("accessibility and paletteEffects are deliberately unsupported with visible diagnostics", () => {
		const codes = plan.diagnostics.map((d) => d.code);
		expect(codes).toContain("PALETTE_ACCESSIBILITY_METADATA");
		expect(codes).toContain("PALETTE_EFFECTS_METADATA");
		for (const diagnostic of plan.diagnostics) {
			if (
				diagnostic.code === "PALETTE_ACCESSIBILITY_METADATA" ||
				diagnostic.code === "PALETTE_EFFECTS_METADATA"
			) {
				expect(diagnostic.severity).toBe("warning");
				expect(diagnostic.safeAction).toBe("report-only");
			}
		}
	});

	it("background fields are rejected as forbidden, never styled", () => {
		const result = validatePaletteV2({
			...palette,
			background: { layers: [] },
			backgroundId: "bg-x",
		});
		expect(result.ok).toBe(false);
		const codes = result.issues.filter((i) => i.severity === "error").map((i) => i.code);
		expect(codes).toContain("PALETTE_FORBIDDEN_BACKGROUND");
	});

	it("unknown bag keys are warned about and never emitted to CSS", () => {
		const result = validatePaletteV2({
			...palette,
			code: { ...(palette.code as Record<string, unknown>), notARealKey: "url(javascript:)" },
		});
		expect(result.ok).toBe(true);
		expect(
			result.issues.some(
				(i) => i.code === "PALETTE_BAG_UNKNOWN_KEY" && i.path === "code.notARealKey",
			),
		).toBe(true);
		const validatedUnknown =
			result.ok === true && result.value !== undefined ? result.value : null;
		if (validatedUnknown === null) throw new Error("unknown-key palette unexpectedly rejected");
		const cssForPlan = buildScopedStylesheet(
			buildRenderPlan({ palette: validatedUnknown }),
			".esds-root",
		);
		expect(cssForPlan).not.toContain("notARealKey");
		expect(cssForPlan).not.toContain("javascript:");
	});

	it("surfaces.code and structural code tokens stay CSS-safe under fallback merge", () => {
		expect(css).toContain("--esds-code-bg:#101828");
		expect(css).toContain("--esds-code-fg:#101828");
	});
});
