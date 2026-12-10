import { describe, expect, it } from "vitest";
import { validatePaletteV2 } from "../src/core/palette";
import { validateBackgroundV1 } from "../src/core/background";
import {
	createDefaultEffectRegistry,
	EffectRegistry,
	coreEffectProvider,
} from "../src/core/effects";
import {
	buildRenderPlan,
	isCombinationAutoStyleAllowed,
	serializeRenderPlan,
	DEFAULT_CAPABILITIES,
} from "../src/core/visualization";
import type { RenderPlanInput } from "../src/core/visualization";
import { semanticClassIds } from "../src/core/semantic-classes/ids";
import { getSemanticCombinationStatus } from "../src/core/semantic-classes";
import aligned from "./fixtures/palettes/valid-palette-v2-stage2-ids.json";
import validMulti from "./fixtures/backgrounds/valid-background-multi-layer.json";
import validMesh from "./fixtures/effects/valid-third-party-provider-mesh.json";

function makeInput(
	paletteJson: unknown = aligned,
	backgroundJson: unknown = validMulti,
): RenderPlanInput & {
	readonly palette: NonNullable<RenderPlanInput["palette"]>;
	readonly background: NonNullable<RenderPlanInput["background"]>;
} {
	const p = validatePaletteV2(paletteJson);
	const b = validateBackgroundV1(backgroundJson);
	expect(p.ok).toBe(true);
	expect(b.ok).toBe(true);
	const palette: NonNullable<RenderPlanInput["palette"]> = {
		id: p.value!.id,
		semanticRoles: p.value!.semanticRoles,
	};
	if (p.value!.typography) {
		Object.assign(palette, { typography: p.value!.typography });
	}
	return {
		palette,
		background: {
			id: b.value!.id,
			baseColor: b.value!.baseColor,
			composition: b.value!.composition,
			fallback: b.value!.fallback,
		},
	};
}

describe("buildRenderPlan", () => {
	it("produces a deterministic plan for the same inputs", () => {
		const input = makeInput();
		const a = buildRenderPlan(input);
		const b = buildRenderPlan(input);
		expect(serializeRenderPlan(a)).toBe(serializeRenderPlan(b));
		expect(a.version).toBe("1.0");
		expect(a.paletteId).toBe(aligned.id);
		expect(a.backgroundId).toBe(validMulti.id);
	});

	it("includes semantic styles for all Stage-2 IDs present in the palette", () => {
		const plan = buildRenderPlan(makeInput());
		for (const id of semanticClassIds) {
			expect(plan.semanticStyles[id]).toBeDefined();
			expect(plan.semanticStyles[id].color).toMatch(/^#/);
			expect(plan.semanticStyles[id].classId).toBe(id);
		}
	});

	it("resolves palette and background independently", () => {
		const input = makeInput();
		const plan = buildRenderPlan(input);
		expect(plan.semanticStyles["st-le"]).toBeDefined();
		expect(plan.backgroundLayers.length).toBeGreaterThan(0);
		expect(plan.backgroundFallback?.color).toBe(validMulti.fallback.color);
		expect(plan.baseColor).toBe(validMulti.baseColor);
		// Changing only capabilities must not clear semantic styles
		const plan2 = buildRenderPlan({
			...input,
			capabilities: { ...DEFAULT_CAPABILITIES, maxBackgroundLayers: 1 },
		});
		expect(Object.keys(plan2.semanticStyles)).toEqual(Object.keys(plan.semanticStyles));
		expect(plan2.backgroundLayers.length).toBeLessThanOrEqual(1);
	});

	it("builds Palette-only and Background-only plans without placeholder branches", () => {
		const input = makeInput();
		const paletteOnly = buildRenderPlan({ palette: input.palette });
		expect(paletteOnly.paletteId).toBe(aligned.id);
		expect(paletteOnly.backgroundId).toBeUndefined();
		expect(paletteOnly.backgroundLayers).toHaveLength(0);
		expect(paletteOnly.backgroundFallback).toBeUndefined();

		const backgroundOnly = buildRenderPlan({ background: input.background });
		expect(backgroundOnly.paletteId).toBeUndefined();
		expect(backgroundOnly.backgroundId).toBe(validMulti.id);
		expect(Object.keys(backgroundOnly.semanticStyles)).toHaveLength(0);
		expect(backgroundOnly.backgroundFallback?.color).toBe(validMulti.fallback.color);
	});

	it("skips unknown semantic IDs without dropping valid ones", () => {
		const input = makeInput();
		const polluted = {
			...input,
			palette: {
				...input.palette,
				semanticRoles: {
					...input.palette.semanticRoles,
					"st-not-real": { color: "#ffffff" },
				},
			},
		};
		const plan = buildRenderPlan(polluted);
		expect(plan.semanticStyles["st-le"]).toBeDefined();
		expect(plan.skipped).toContain("semantic:st-not-real");
		expect(plan.diagnostics.some((d) => d.code === "PLAN_UNKNOWN_SEMANTIC_ID")).toBe(true);
	});

	it("skips mesh provider when only esds.core is registered", () => {
		const input = makeInput(aligned, validMesh);
		const plan = buildRenderPlan(input, createDefaultEffectRegistry());
		expect(plan.backgroundLayers.every((l) => l.providerId === "esds.core")).toBe(true);
		expect(plan.skipped.some((s) => s.startsWith("layer:"))).toBe(true);
	});

	it("applies maxBackgroundLayers budget", () => {
		const input = makeInput();
		const plan = buildRenderPlan({
			...input,
			capabilities: { ...DEFAULT_CAPABILITIES, maxBackgroundLayers: 1 },
		});
		expect(plan.backgroundLayers.length).toBeLessThanOrEqual(1);
		if (input.background.composition.layers.length > 1) {
			expect(plan.diagnostics.some((d) => d.code === "PLAN_LAYER_BUDGET")).toBe(true);
		}
	});

	it("respects priority floor in runtime policy", () => {
		const input = makeInput();
		const plan = buildRenderPlan({
			...input,
			policy: { softUnknownProviders: true, minLayerPriority: 10_000 },
		});
		// All sample layers have priority <= 1000, so all dropped
		expect(plan.backgroundLayers).toHaveLength(0);
		expect(
			plan.diagnostics.some(
				(d) => d.code === "PLAN_LAYER_PRIORITY_FLOOR" || d.code === "PLAN_LAYER_BUDGET",
			),
		).toBe(true);
		// Fallback still present
		expect(plan.backgroundFallback?.color).toBeTruthy();
	});

	it("does not embed HTML or JavaScript in the plan", () => {
		const plan = buildRenderPlan(makeInput());
		const json = serializeRenderPlan(plan);
		expect(json.toLowerCase()).not.toContain("<script");
		expect(json.toLowerCase()).not.toContain("javascript:");
		expect(json).not.toContain("eval(");
	});

	it("accepts a registry that includes esds.mesh", () => {
		const meshProvider = {
			...coreEffectProvider,
			providerId: "esds.mesh",
			capabilities: ["multi-spot-mesh"],
		};
		const registry = new EffectRegistry([coreEffectProvider, meshProvider]);
		const input = makeInput(aligned, validMesh);
		const plan = buildRenderPlan(
			{
				...input,
				capabilities: {
					...DEFAULT_CAPABILITIES,
					effectProviders: ["esds.core", "esds.mesh"],
				},
			},
			registry,
		);
		expect(plan.backgroundLayers.some((l) => l.providerId === "esds.mesh")).toBe(true);
	});
});

describe("isCombinationAutoStyleAllowed (D3)", () => {
	it("never treats UNDECIDED as allowed", () => {
		const status = getSemanticCombinationStatus("st-le", "st-da");
		const allowed = isCombinationAutoStyleAllowed("st-le", "st-da");
		if (status === "undecided" || status === "disallowed") {
			expect(allowed).toBe(false);
		}
	});

	it("does not auto-style contextual pairs without evaluating their condition", () => {
		expect(getSemanticCombinationStatus("st-ac", "st-ar")).toBe("contextual");
		expect(isCombinationAutoStyleAllowed("st-ac", "st-ar")).toBe(false);
	});

	it("allows only explicitly allowed pairs", () => {
		expect(getSemanticCombinationStatus("st-ac", "st-qt")).toBe("allowed");
		expect(isCombinationAutoStyleAllowed("st-ac", "st-qt")).toBe(true);
	});

	it("returns true for identical class ids", () => {
		expect(isCombinationAutoStyleAllowed("st-le", "st-le")).toBe(true);
	});
});
