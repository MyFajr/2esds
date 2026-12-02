import { describe, expect, it } from "vitest";
import { validatePaletteV2 } from "../src/core/palette";
import { semanticClassIds } from "../src/core/semantic-classes/ids";
import aligned from "./fixtures/palettes/valid-palette-v2-stage2-ids.json";
import extensionMinimal from "./fixtures/palettes/valid-palette-v2-minimal.json";
import legacyWithBackground from "./fixtures/palettes/legacy-palette-v1-with-background.json";

describe("validatePaletteV2", () => {
	it("accepts Stage-2-aligned valid palette", () => {
		const result = validatePaletteV2(aligned);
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
		const result = validatePaletteV2(legacyWithBackground);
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
		const roles = { ...aligned.semanticRoles, "st-le": { color: "var(--text-normal)" } };
		const result = validatePaletteV2({ ...aligned, semanticRoles: roles });
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "PALETTE_ROLE_COLOR_FORBIDDEN")).toBe(true);
	});

	it("rejects Extension fixture whose semantic IDs diverge from Stage-2 registry", () => {
		// Stage 3 Extension fixture is NOT a valid positive fixture for Stage 2 IDs.
		const result = validatePaletteV2(extensionMinimal);
		expect(result.ok).toBe(false);
		const codes = result.issues.map((i) => i.code);
		expect(codes).toContain("PALETTE_ROLES_UNKNOWN_ID");
		expect(codes).toContain("PALETTE_ROLES_MISSING_ID");
	});
});
