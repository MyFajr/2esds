/**
 * Effect Runtime helpers (Stage 4.5) — budget-aware selection of layers.
 * Pure. Does not execute scripts or load network resources.
 */

import type { LayerDescriptor } from "../background/types";
import type { PlannedBackgroundLayer } from "../visualization/types";

export interface EffectBudget {
	/** Maximum layers to keep after sorting by priority. */
	readonly maxLayers: number;
	/** Drop layers with priority strictly below this value. */
	readonly minPriority: number;
}

export const DEFAULT_EFFECT_BUDGET: EffectBudget = Object.freeze({
	maxLayers: 8,
	minPriority: 0,
});

/**
 * Apply a budget to planned layers. Deterministic: higher priority kept first.
 */
export function applyEffectBudget(
	layers: readonly PlannedBackgroundLayer[],
	budget: EffectBudget = DEFAULT_EFFECT_BUDGET,
): { readonly kept: readonly PlannedBackgroundLayer[]; readonly dropped: readonly string[] } {
	const eligible = layers.filter((l) => l.priority >= budget.minPriority);
	const droppedLow = layers
		.filter((l) => l.priority < budget.minPriority)
		.map((l) => l.id);

	const sorted = [...eligible].sort((a, b) => b.priority - a.priority);
	const kept = sorted.slice(0, Math.max(0, budget.maxLayers));
	const droppedBudget = sorted.slice(Math.max(0, budget.maxLayers)).map((l) => l.id);

	// Restore paint order among kept
	const keptOrdered = [...kept].sort((a, b) => a.order - b.order);
	return {
		kept: keptOrdered,
		dropped: [...droppedLow, ...droppedBudget],
	};
}

/**
 * True if a raw layer descriptor looks unsafe (raw CSS / script keys).
 */
export function isUnsafeLayerDescriptor(layer: LayerDescriptor): boolean {
	const params = layer.params;
	if (typeof params !== "object" || params === null) return true;
	if ("rawCss" in params || "script" in params || "css" in params) return true;
	const json = JSON.stringify(params).toLowerCase();
	if (json.includes("url(") || json.includes("<script") || json.includes("javascript:")) {
		return true;
	}
	return false;
}
