import { describe, expect, it } from "vitest";
import { validateBackgroundV1 } from "../src/core/background";
import { createDefaultEffectRegistry } from "../src/core/effects";
import validMulti from "./fixtures/backgrounds/valid-background-multi-layer.json";
import invalidRaw from "./fixtures/backgrounds/invalid-raw-css.json";
import invalidUnknown from "./fixtures/effects/invalid-unknown-provider.json";
import validMesh from "./fixtures/effects/valid-third-party-provider-mesh.json";

describe("validateBackgroundV1", () => {
	it("accepts valid multi-layer background", () => {
		const result = validateBackgroundV1(validMulti);
		expect(result.ok).toBe(true);
		expect(result.value).toBeDefined();
		expect(result.value!.type).toBe("esds-background");
		expect(result.value!.composition.layers.length).toBeGreaterThan(0);
		expect(result.value!.fallback.type).toBe("solid");
	});

	it("rejects raw CSS in layer params", () => {
		const result = validateBackgroundV1(invalidRaw);
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "BG_LAYER_FORBIDDEN_PAYLOAD")).toBe(true);
	});

	it("rejects missing fallback", () => {
		const { fallback: _f, ...rest } = validMulti;
		const result = validateBackgroundV1(rest);
		expect(result.ok).toBe(false);
		expect(result.issues.some((i) => i.code === "BG_FALLBACK_MISSING")).toBe(true);
	});
});

describe("EffectRegistry with backgrounds", () => {
	it("accepts esds.core layers from valid background", () => {
		const bg = validateBackgroundV1(validMulti);
		expect(bg.ok).toBe(true);
		const registry = createDefaultEffectRegistry();
		const reg = registry.validateLayers(bg.value!.composition.layers);
		expect(reg.skippedLayerIds).toHaveLength(0);
		expect(reg.ok).toBe(true);
	});

	it("rejects unknown provider / forbidden payload fixture", () => {
		// Fixture includes rawCss/script in params AND unknown providerId.
		// Schema validator must reject forbidden payload; if structure were clean,
		// EffectRegistry would reject the unknown provider.
		const bg = validateBackgroundV1(invalidUnknown);
		if (bg.ok) {
			const registry = createDefaultEffectRegistry();
			const reg = registry.validateLayers(bg.value!.composition.layers);
			expect(reg.ok).toBe(false);
			expect(reg.issues.some((i) => i.code === "EFFECT_UNKNOWN_PROVIDER")).toBe(true);
		} else {
			expect(bg.issues.some((i) => i.code === "BG_LAYER_FORBIDDEN_PAYLOAD")).toBe(true);
		}
	});

	it("skips esds.mesh when only core is registered", () => {
		const bg = validateBackgroundV1(validMesh);
		expect(bg.ok).toBe(true);
		const registry = createDefaultEffectRegistry();
		const reg = registry.validateLayers(bg.value!.composition.layers);
		expect(reg.skippedLayerIds.length).toBeGreaterThan(0);
		expect(reg.acceptedLayers.length).toBeGreaterThan(0);
	});
});
