export type {
	AdapterCapabilities,
	AdapterKind,
	PlannedBackgroundLayer,
	RenderPlan,
	RenderPlanInput,
	RuntimePolicy,
	SemanticStyleEntry,
} from "./types";
export { DEFAULT_CAPABILITIES, DEFAULT_RUNTIME_POLICY } from "./types";
export {
	buildRenderPlan,
	isCombinationAutoStyleAllowed,
	serializeRenderPlan,
} from "./build-render-plan";
export {
	buildScopedStylesheet,
	cssVariablesToRule,
	listOwnedCssVariableNames,
	ESDS_ROOT_CLASS,
} from "./stylesheet";
export {
	createStyleSession,
	replacePalette,
	replaceBackground,
} from "./apply";
export type { StyleSession, SessionInput, SessionResult } from "./apply";
