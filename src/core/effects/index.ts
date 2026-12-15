export type { EffectProvider, RegistryValidationResult } from "./registry";
export { EffectRegistry, coreEffectProvider, createDefaultEffectRegistry } from "./registry";

export {
	applyEffectBudget,
	isUnsafeLayerDescriptor,
	DEFAULT_EFFECT_BUDGET,
	DEVICE_EFFECT_BUDGETS,
	estimateLayerCost,
	budgetForDevice,
} from "./runtime";
export type { EffectBudget } from "./runtime";
