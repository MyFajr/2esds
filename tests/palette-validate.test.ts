import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validatePaletteV2 } from "../src/core/palette";
import { semanticClassIds } from "../src/core/semantic-classes/ids";

function loadJson(rel: string): unknown {
	const path = resolve(__dirname, rel);
	return JSON.parse(readFileSync(path, "utf8")) as unknown;
}

describe("validatePaletteV2", () => {
	it("accepts Stage-2-aligned valid palette", () => {
		const data = loadJson("fixtures/palettes/valid-palette-v2-stage2-ids.json");
		const result = validatePaletteV2(data);
		expect(result.ok).toBe(true);
		expect(result.value).toBeDefined();
		expect(result.value!.schemaVersion).toBe("2.0");
		expect(result.value!.type).toBe("esds-palette");
		expect(Object.keys(result.value!.semanticRoles)).toHaveLength(30);
		for (const id of semanticClassIds) {
			expect(result.value!.semanticRoles[id]).toBeDefined();
			expect(result.value!.semanticRoles[id].color).toMatch(/^#/);
		}
	});

	it("rejects palette with embedded background field", () => {
		const data = loadJson("fixtures/palettes/legacy-palette-v1-with-background.json");
		const result = validatePaletteV2(data);
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "PALETTE_FORBIDDEN_BACKGROUND")).toBe(true);
	});

	it("rejects wrong schema version", () => {
		const data = {
			schemaVersion: "1.0",
			type: "esds-palette",
			id: "x",
			name: "x",
			paletteVersion: "1.0.0",
			semanticRoles: {},
		};
		const result = validatePaletteV2(data);
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "PALETTE_SCHEMA_VERSION")).toBe(true);
	});

	it("rejects theme variables in colours", () => {
		const base = loadJson("fixtures/palettes/valid-palette-v2-stage2-ids.json") as Record<
			string,
			unknown
		>;
		const roles = { ...(base["semanticRoles"] as Record<string, { color: string }>) };
		roles["st-le"] = { color: "var(--text-normal)" };
		const result = validatePaletteV2({ ...base, semanticRoles: roles });
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "PALETTE_ROLE_COLOR_FORBIDDEN")).toBe(true);
	});

	it("flags Stage-3 fixture ID mismatch against Stage-2 registry (documented)", () => {
		// The published valid-palette-v2-minimal.json uses a different set of 30 IDs
		// than src/core/semantic-classes/ids.ts. This is a contract contradiction;
		// validator correctly rejects it. See docs/phase-4/WORKLOG.md.
		const data = loadJson("fixtures/palettes/valid-palette-v2-minimal.json");
		const result = validatePaletteV2(data);
		expect(result.ok).toBe(false);
		const codes = result.issues.map((i) => i.code);
		expect(codes).toContain("PALETTE_ROLES_UNKNOWN_ID");
		expect(codes).toContain("PALETTE_ROLES_MISSING_ID");
	});
});
