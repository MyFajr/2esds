import { describe, expect, it } from "vitest";
import { applyEffectBudget, estimateLayerCost } from "../../../src/core/effects/runtime";
import type { PlannedBackgroundLayer } from "../../../src/core/visualization/types";

function layer(
	id: string,
	effectType: string,
	priority: number,
	order: number,
): PlannedBackgroundLayer {
	return {
		id,
		providerId: "test",
		effectType,
		params: {},
		opacity: 1,
		blendMode: "normal",
		order,
		priority,
		status: "applied",
	};
}

describe("effect budget cost model", () => {
	it("estimates solid cheaper than noise", () => {
		expect(estimateLayerCost(layer("a", "solid", 1, 0))).toBeLessThan(
			estimateLayerCost(layer("b", "noise", 1, 0)),
		);
	});

	it("drops low-priority heavy layers when over maxCostUnits", () => {
		const layers = [
			layer("solid", "solid", 10, 0),
			layer("noise", "noise", 1, 1),
			layer("blur", "blur", 2, 2),
		];
		const { kept, dropped } = applyEffectBudget(layers, {
			maxLayers: 8,
			minPriority: 0,
			maxCostUnits: 6,
		});
		expect(kept.some((l) => l.id === "solid")).toBe(true);
		expect(dropped.length).toBeGreaterThan(0);
	});
});
