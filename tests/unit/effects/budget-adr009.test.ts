import { describe, expect, it } from "vitest";
import {
	applyEffectBudget,
	DEVICE_EFFECT_BUDGETS,
	budgetForDevice as runtimeBudgetForDevice,
	estimateLayerCost,
} from "../../../src/core/effects/runtime";
import {
	budgetForDevice as publicBudgetForDevice,
	createDefaultEffectRegistry,
} from "../../../src/core/effects";
import { buildRenderPlan } from "../../../src/core/visualization/build-render-plan";
import { buildBackgroundCssVariables } from "../../../src/core/background/engine";
import type { BackgroundV1, LayerDescriptor } from "../../../src/core/background/types";
import {
	DEFAULT_CAPABILITIES,
	DEFAULT_RUNTIME_POLICY,
} from "../../../src/core/visualization/types";

function layer(overrides: Partial<LayerDescriptor> = {}): LayerDescriptor {
	return {
		id: "l1",
		providerId: "esds.core",
		effectType: "linear",
		params: {},
		opacity: 1,
		order: 1,
		priority: 10,
		...overrides,
	};
}

function background(layers: readonly LayerDescriptor[]): BackgroundV1 {
	return {
		schemaVersion: "1.0",
		type: "esds-background",
		id: "bg-budget",
		name: "Budget background",
		backgroundVersion: "1",
		baseColor: "#101010",
		composition: { layers },
		fallback: { type: "solid", color: "#202020" },
	};
}

describe("P1-E: budget measurable units (ADR-009 §2)", () => {
	it("stop count increases the estimated cost", () => {
		const few = estimateLayerCost({
			id: "a",
			effectType: "linear",
			order: 1,
			priority: 1,
			stopCount: 2,
		});
		const many = estimateLayerCost({
			id: "b",
			effectType: "linear",
			order: 1,
			priority: 1,
			stopCount: 20,
		});
		expect(many).toBeGreaterThan(few);
	});

	it("blend complexity increases the estimated cost", () => {
		const normal = estimateLayerCost({ id: "a", effectType: "linear", order: 1, priority: 1 });
		const blended = estimateLayerCost({
			id: "b",
			effectType: "linear",
			order: 1,
			priority: 1,
			blendMode: "overlay",
		});
		expect(blended).toBeGreaterThan(normal);
	});

	it("budget application consumes blend units, not only layer counts", () => {
		const base = [
			layer({ id: "heavy", effectType: "mesh", priority: 30, order: 1 }),
			layer({ id: "mid", effectType: "linear", priority: 20, order: 2 }),
			layer({ id: "flat", effectType: "solid", priority: 10, order: 3 }),
		];
		const unblended = applyEffectBudget(base, {
			maxLayers: 8,
			minPriority: 0,
			maxCostUnits: 8,
		});
		expect(unblended.dropped).toEqual([]);
		const blended = applyEffectBudget(
			[
				layer({
					id: "heavy",
					effectType: "mesh",
					priority: 30,
					order: 1,
					blendMode: "overlay",
				}),
				...base.slice(1),
			],
			{ maxLayers: 8, minPriority: 0, maxCostUnits: 8 },
		);
		expect(blended.dropped).toEqual(["flat"]);
		expect(blended.kept.map((l) => l.id)).toEqual(["heavy", "mid"]);
	});
});

describe("P1-E: public device budget API", () => {
	it("re-exports the same device budgets through the core effects barrel", () => {
		expect(publicBudgetForDevice).toBe(runtimeBudgetForDevice);
		expect(publicBudgetForDevice("desktop")).toEqual(DEVICE_EFFECT_BUDGETS.desktop);
		expect(publicBudgetForDevice("android")).toEqual(DEVICE_EFFECT_BUDGETS.android);
	});
});

describe("P1-E: deterministic progressive simplification (ADR-009 §3)", () => {
	it("drops lowest-priority decorative layers first, order as tiebreak", () => {
		const layers = [
			layer({ id: "low", priority: 1, order: 1 }),
			layer({ id: "low-later", priority: 1, order: 2 }),
			layer({ id: "high", priority: 9, order: 3 }),
		];
		const result = applyEffectBudget(layers, { maxLayers: 2, minPriority: 0 });
		expect(result.kept.map((l) => l.id)).toEqual(["low", "high"]);
		expect(result.dropped).toEqual(["low-later"]);
	});

	it("collapse to fallback keeps the background renderable when cost exceeds the ceiling", () => {
		const registry = createDefaultEffectRegistry();
		const plan = buildRenderPlan(
			{
				background: background([
					layer({
						id: "over-budget",
						effectType: "mesh",
						priority: 1,
						order: 1,
						blendMode: "overlay",
						params: { stops: Array.from({ length: 10 }, (_, index) => index) },
					}),
				]),
				capabilities: {
					...DEFAULT_CAPABILITIES,
					maxBackgroundLayers: 8,
					maxEffectCostUnits: 6,
				},
				policy: DEFAULT_RUNTIME_POLICY,
			},
			registry,
		);
		expect(plan.backgroundLayers).toHaveLength(0);
		const vars = buildBackgroundCssVariables(plan);
		expect(vars["--esds-bg-fallback"]).toBe("#202020");
		expect(vars["--esds-bg-images"]).toContain("linear-gradient(#202020");
	});
	it("drops the last layer when that layer alone exceeds the effect cost ceiling", () => {
		const result = applyEffectBudget(
			[
				{
					...layer({
						id: "only",
						effectType: "mesh",
						blendMode: "overlay",
					}),
					stopCount: 10,
				},
			],
			{ maxLayers: 8, minPriority: 0, maxCostUnits: 6 },
		);

		expect(result.kept).toEqual([]);
		expect(result.dropped).toEqual(["only"]);
	});
});

describe("P1-E: device-class budgets (ADR-009 §4)", () => {
	it("android default budget is stricter than desktop on the same composition", () => {
		const layers = Array.from({ length: 7 }, (_, i) =>
			layer({ id: `l${i}`, priority: 10 - i, order: i + 1 }),
		);
		const desktop = applyEffectBudget(layers, publicBudgetForDevice("desktop"));
		const android = applyEffectBudget(layers, publicBudgetForDevice("android"));
		expect(desktop.kept).toHaveLength(7);
		expect(android.kept.length).toBeLessThan(desktop.kept.length);
		expect(android.kept.length).toBe(DEVICE_EFFECT_BUDGETS.android.maxLayers);
	});

	it("the rendered subset changes while the composition data is untouched", () => {
		const composition = background([
			layer({ id: "a", priority: 5, order: 1 }),
			layer({ id: "b", priority: 4, order: 2 }),
			layer({ id: "c", priority: 3, order: 3 }),
			layer({ id: "d", priority: 2, order: 4 }),
			layer({ id: "e", priority: 1, order: 5 }),
			layer({ id: "f", priority: 0, order: 6 }),
		]);
		const registry = createDefaultEffectRegistry();
		const desktopPlan = buildRenderPlan(
			{
				background: composition,
				capabilities: {
					...DEFAULT_CAPABILITIES,
					maxBackgroundLayers: publicBudgetForDevice("desktop").maxLayers,
					maxEffectCostUnits: publicBudgetForDevice("desktop").maxCostUnits ?? 24,
				},
				policy: DEFAULT_RUNTIME_POLICY,
			},
			registry,
		);
		const androidPlan = buildRenderPlan(
			{
				background: composition,
				capabilities: {
					...DEFAULT_CAPABILITIES,
					maxBackgroundLayers: publicBudgetForDevice("android").maxLayers,
					maxEffectCostUnits: publicBudgetForDevice("android").maxCostUnits ?? 16,
				},
				policy: DEFAULT_RUNTIME_POLICY,
			},
			registry,
		);
		expect(androidPlan.backgroundLayers.length).toBeLessThan(
			desktopPlan.backgroundLayers.length,
		);
		expect(composition.composition.layers).toHaveLength(6);
	});
	it("applies the Android cost ceiling in the actual render-plan path", () => {
		const costly = (id: string, priority: number, order: number) =>
			layer({
				id,
				effectType: "mesh",
				priority,
				order,
				blendMode: "overlay",
				params: { stops: Array.from({ length: 10 }, (_, index) => index) },
			});
		const composition = background([
			costly("highest", 30, 1),
			costly("middle", 20, 2),
			costly("lowest", 10, 3),
		]);
		const registry = createDefaultEffectRegistry();
		const desktopBudget = publicBudgetForDevice("desktop");
		const androidBudget = publicBudgetForDevice("android");
		const desktopPlan = buildRenderPlan(
			{
				background: composition,
				capabilities: {
					...DEFAULT_CAPABILITIES,
					maxBackgroundLayers: desktopBudget.maxLayers,
					maxEffectCostUnits: desktopBudget.maxCostUnits ?? 24,
				},
				policy: { ...DEFAULT_RUNTIME_POLICY, minLayerPriority: desktopBudget.minPriority },
			},
			registry,
		);
		const androidPlan = buildRenderPlan(
			{
				background: composition,
				capabilities: {
					...DEFAULT_CAPABILITIES,
					maxBackgroundLayers: androidBudget.maxLayers,
					maxEffectCostUnits: androidBudget.maxCostUnits ?? 16,
				},
				policy: { ...DEFAULT_RUNTIME_POLICY, minLayerPriority: androidBudget.minPriority },
			},
			registry,
		);

		expect(desktopPlan.backgroundLayers.map((entry) => entry.id)).toEqual([
			"highest",
			"middle",
			"lowest",
		]);
		expect(androidPlan.backgroundLayers.map((entry) => entry.id)).toEqual([
			"highest",
			"middle",
		]);
		expect(androidPlan.degraded).toContain("layer:lowest");
		expect(composition.composition.layers).toHaveLength(3);
	});
});
