export type {
	BackgroundV1,
	BackgroundFallback,
	BackgroundSchemaVersion,
	LayerDescriptor,
	CoreEffectType,
} from "./types";
export { validateBackgroundV1 } from "./validate";

export {
	buildBackgroundCssVariables,
	buildBackgroundScopeRule,
	layerToBackgroundImage,
} from "./engine";
export type { CssVariableMap as BackgroundCssVariableMap } from "./engine";
