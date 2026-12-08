import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { validatePaletteV2 } from "../../../src/core/palette/validate";

const FIXTURE_DIR = join(process.cwd(), "tests/fixtures/palettes");

function loadJson(name: string): unknown {
	return JSON.parse(readFileSync(join(FIXTURE_DIR, name), "utf8"));
}

describe("F10 palette fixture corpus", () => {
	const files = readdirSync(FIXTURE_DIR).filter((f) => f.endsWith(".json"));

	it("discovers at least the baseline + injection fixtures", () => {
		expect(files.length).toBeGreaterThanOrEqual(6);
		expect(files.some((f) => f.startsWith("valid-"))).toBe(true);
		expect(files.some((f) => f.startsWith("invalid-"))).toBe(true);
	});

	it("accepts all valid-* fixtures", () => {
		for (const file of files.filter((f) => f.startsWith("valid-"))) {
			const result = validatePaletteV2(loadJson(file) as Record<string, unknown>);
			expect(result.ok, file).toBe(true);
		}
	});

	it("rejects invalid-schema-major", () => {
		const result = validatePaletteV2(
			loadJson("invalid-schema-major.json") as Record<string, unknown>,
		);
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "PALETTE_SCHEMA_VERSION")).toBe(true);
	});

	it("does not accept CSS injection via code bag unknown keys as errors that pass through", () => {
		const result = validatePaletteV2(
			loadJson("invalid-injection-code-bag.json") as Record<string, unknown>,
		);
		// Either rejected or accepted with unknown-key warnings; must not be silent pass-through of evil.
		if (result.ok && result.value) {
			const code = (result.value as { code?: Record<string, unknown> }).code;
			expect(code?.["evil"]).toBeUndefined();
		}
	});

	it("does not accept CSS-breaking fontFamily as validated value", () => {
		const result = validatePaletteV2(
			loadJson("invalid-css-fontfamily.json") as Record<string, unknown>,
		);
		if (result.ok && result.value) {
			const typography = (result.value as { typography?: { fontFamily?: string } })
				.typography;
			if (typography?.fontFamily !== undefined) {
				expect(typography.fontFamily).not.toMatch(/[;{}]/);
			}
		}
	});
});
