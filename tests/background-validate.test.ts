import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateBackgroundV1 } from "../src/core/background";
import { createDefaultEffectRegistry } from "../src/core/effects";

function loadJson(rel: string): unknown {
	return JSON.parse(readFileSync(resolve(__dirname, rel), "utf8")) as unknown;
}

describe("validateBackgroundV1", () => {
	it("accepts valid multi-layer background", () => {
		const data = loadJson("fixtures/backgrounds/valid-background-multi-layer.json");
		const result = validateBackgroundV1(data);
		expect(result.ok).toBe(true);
		expect(result.value).toBeDefined();
		expect(result.value!.type).toBe("esds-background");
		expect(result.value!.composition.layers.length).toBeGreaterThan(0);
		expect(result.value!.fallback.type).toBe("solid");
	});

	it("rejects raw CSS in layer params", () => {
		const data = loadJson("fixtures/backgrounds/invalid-raw-css.json");
		const result = validateBackgroundV1(data);
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "BG_LAYER_FORBIDDEN_PAYLOAD")).toBe(true);
	});

	it("rejects missing fallback", () => {
		const data = loadJson("fixtures/backgrounds/valid-background-multi-layer.json") as Record<
			string,
			unknown
		>;
		const { fallback: _f, ...rest } = data;
		const result = validateBackgroundV1(rest);
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "BG_FALLBACK_MISSING")).toBe(true);
	});
});

describe("EffectRegistry with backgrounds", () => {
	it("accepts esds.core layers from valid background", () => {
		const data = loadJson("fixtures/backgrounds/valid-background-multi-layer.json");
		const bg = validateBackgroundV1(data);
		expect(bg.ok).toBe(true);
		const registry = createDefaultEffectRegistry();
		const reg = registry.validateLayers(bg.value!.composition.layers);
		// All layers in the sample use esds.core
		expect(reg.skippedLayerIds).toHaveLength(0);
		expect(reg.ok).toBe(true);
	});

	it("rejects unknown provider without fallback (invalid-unknown-provider fixture)", () => {
		const data = loadJson("fixtures/effects/invalid-unknown-provider.json");
		const bg = validateBackgroundV1(data);
		// Schema-level may pass (structure ok); registry must fail
		expect(bg.ok).toBe(true);
		const registry = createDefaultEffectRegistry();
		const reg = registry.validateLayers(bg.value!.composition.layers);
		expect(reg.ok).toBe(false);
		expect(reg.issues.some((i) => i.code === "EFFECT_UNKNOWN_PROVIDER")).toBe(true);
		expect(reg.skippedLayerIds.length).toBeGreaterThan(0);
	});

	it("warns and skips esds.mesh when only core is registered (valid mesh fixture)", () => {
		const data = loadJson("fixtures/effects/valid-third-party-provider-mesh.json");
		const bg = validateBackgroundV1(data);
		expect(bg.ok).toBe(true);
		const registry = createDefaultEffectRegistry();
		const reg = registry.validateLayers(bg.value!.composition.layers);
		// mesh layer skipped; core layers accepted
		expect(reg.skippedLayerIds.length).toBeGreaterThan(0);
		expect(reg.acceptedLayers.length).toBeGreaterThan(0);
	});
});
